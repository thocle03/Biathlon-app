import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Save, Shuffle, Users, MapPin, Trophy, Timer } from 'lucide-react';
import clsx from 'clsx';
import { db, type Competitor, type RaceMode } from '../db/db';
import { RelayTeamSetup } from '../components/RelayTeamSetup';
import { useLocation } from '../context/LocationContext';
import toast from 'react-hot-toast';
import { getFirstName } from '../utils/formatName';
import { getCachedAiAnalysis } from '../utils/aiEngine';
import { getDisciplineLabel, isIndividualLike, isMeribelLocation, isSprintLike } from '../utils/raceRules';
import { goBack } from '../utils/navigation';

interface Duel {
    p1: Competitor;
    p2?: Competitor;
}

export const EventCreate = () => {
    const navigate = useNavigate();
    const { type: urlType } = useParams<{ type: RaceMode }>();
    const { location } = useLocation();
    const isMeribel = isMeribelLocation(location);
    const [sprintVariant, setSprintVariant] = useState<'sprint' | 'short_sprint'>(
        urlType === 'short_sprint' ? 'short_sprint' : 'sprint'
    );

    useEffect(() => {
        if (urlType === 'short_sprint') setSprintVariant('short_sprint');
        else if (urlType === 'sprint') setSprintVariant('sprint');
    }, [urlType]);

    // At Méribel: classic Individual does not exist (always Individuel Court),
    // and Sprint can toggle directly between Sprint (grand tour) & Sprint Court (petit tour).
    const type: RaceMode =
        isMeribel && isIndividualLike(urlType)
            ? 'short_individual'
            : isMeribel && isSprintLike(urlType)
                ? sprintVariant
                : (urlType || 'sprint');

    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const getTodayDateString = () => {
        const now = new Date();
        const y = now.getFullYear();
        const m = String(now.getMonth() + 1).padStart(2, '0');
        const d = String(now.getDate()).padStart(2, '0');
        return `${y}-${m}-${d}`;
    };

    const [name, setName] = useState('');
    const [date, setDate] = useState(getTodayDateString);
    const [level, setLevel] = useState(1);
    const [usePenaltyLoops, setUsePenaltyLoops] = useState(false);
    const [pairingMode, setPairingMode] = useState<'random' | 'seeded'>('random');
    const [importedSprintId, setImportedSprintId] = useState<string>('');
    const [pursuitOffsets, setPursuitOffsets] = useState<Record<number, number>>({});
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [duels, setDuels] = useState<Duel[]>([]);
    const [step, setStep] = useState<1 | 2>(1);

    // Relay specific states
    const [team1, setTeam1] = useState<number[]>([]);
    const [team2, setTeam2] = useState<number[]>([]);

    // AI power ratings for Seeded duels ("Têtes de série") — uses Indice IA Spécial Méribel at Méribel!
    const seedRatingMap = useMemo(() => {
        const m = new Map<number, number>();
        if (!competitors || !allEvents || !allRaces || allRaces.length === 0) return m;
        const ai = getCachedAiAnalysis(competitors, allEvents, allRaces).analysis;
        const meribelById = new Map(ai.meribelRanking.map(r => [r.id, r.meribelIndex]));
        const useMeribel = isMeribelLocation(location);
        ai.allProfiles.forEach(p => {
            if (useMeribel && meribelById.has(p.id)) {
                m.set(p.id, meribelById.get(p.id)!);
            } else {
                m.set(p.id, p.formScore * 0.55 + p.careerPowerRating * 0.45);
            }
        });
        return m;
    }, [competitors, allEvents, allRaces, location]);

    // Completed Sprints (incl. Sprint Court) available to import start offsets for a Pursuit
    const availableSprints = useMemo(() => {
        if (type !== 'pursuit' || !allEvents || !allRaces) return [];
        return allEvents
            .filter(e => isSprintLike(e.type) && allRaces.some(r => r.eventId === e.id && r.totalTime && r.totalTime > 0))
            .sort((a, b) => {
                // Prefer current location first, then newest date
                const locA = (a.location || 'Feucherolles') === location ? 1 : 0;
                const locB = (b.location || 'Feucherolles') === location ? 1 : 0;
                if (locB !== locA) return locB - locA;
                return new Date(b.date).getTime() - new Date(a.date).getTime();
            });
    }, [type, allEvents, allRaces, location]);

    const handleImportSprintOffsets = (sprintIdStr: string) => {
        setImportedSprintId(sprintIdStr);
        if (!sprintIdStr || !allRaces) {
            setPursuitOffsets({});
            return;
        }
        const sId = Number(sprintIdStr);
        const sprintRaces = allRaces
            .filter(r => r.eventId === sId && r.totalTime && r.totalTime > 0)
            .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

        if (sprintRaces.length === 0) return;

        const winnerTime = sprintRaces[0].totalTime!;
        const offsets: Record<number, number> = {};
        const ids: number[] = [];

        sprintRaces.forEach(r => {
            if (!ids.includes(r.competitorId)) {
                ids.push(r.competitorId);
                // Round to nearest 0.1s (100ms) cleanly
                offsets[r.competitorId] = Math.max(0, Math.round((r.totalTime! - winnerTime) / 100) * 100);
            }
        });

        setSelectedIds(ids);
        setPursuitOffsets(offsets);
        setStep(1);
        toast.success(`${ids.length} coureurs et leurs écarts de départ importés !`);
    };

    const toggleSelection = (id: number) => {
        if (selectedIds.includes(id)) {
            setSelectedIds(ids => ids.filter(i => i !== id));
        } else {
            setSelectedIds(ids => [...ids, id]);
        }
    };

    const generateDuels = () => {
        if (selectedIds.length < 1) {
            toast.error("Sélectionnez au moins 1 concurrent");
            return;
        }

        const selectedCompetitors = competitors?.filter(c => c.id && selectedIds.includes(c.id)) || [];
        const newDuels: Duel[] = [];

        if (type === 'pursuit' || type === 'relay') {
            // Order Pursuit start list by imported startOffset ascending
            const ordered = [...selectedCompetitors].sort(
                (a, b) => (pursuitOffsets[a.id!] || 0) - (pursuitOffsets[b.id!] || 0)
            );
            ordered.forEach(c => {
                newDuels.push({ p1: c, p2: undefined });
            });
        } else {
            // Pair mode (Sprint / Individual)
            if (selectedIds.length < 2) {
                newDuels.push({ p1: selectedCompetitors[0] });
            } else if (pairingMode === 'seeded') {
                // Têtes de série: sort ascending by rating so the 2 highest-rated favorites race in the FINAL duel!
                const rankedAsc = [...selectedCompetitors].sort(
                    (a, b) => (seedRatingMap.get(a.id!) ?? 50) - (seedRatingMap.get(b.id!) ?? 50)
                );
                // If odd count, lowest rated runs solo first so top seeds stay paired
                let start = 0;
                if (rankedAsc.length % 2 === 1) {
                    newDuels.push({ p1: rankedAsc[0], p2: undefined });
                    start = 1;
                }
                for (let i = start; i < rankedAsc.length; i += 2) {
                    newDuels.push({
                        p1: rankedAsc[i],
                        p2: rankedAsc[i + 1],
                    });
                }
            } else {
                const shuffled = [...selectedCompetitors].sort(() => Math.random() - 0.5);
                for (let i = 0; i < shuffled.length; i += 2) {
                    newDuels.push({
                        p1: shuffled[i],
                        p2: shuffled[i + 1],
                    });
                }
            }
        }

        setDuels(newDuels);
        setStep(2);
    };

    const saveEvent = async () => {
        if (!name.trim()) {
            toast.error("Donnez un nom à l'événement");
            return;
        }

        try {
            const eventId = await db.events.add({
                name,
                date: new Date(date),
                level,
                status: 'active',
                type: type,
                location,
                ...(type === 'relay' && { team1, team2, relayTotalLegs: team1.length }),
                ...(type === 'individual' && usePenaltyLoops ? { usePenaltyLoops: true } : {})
            });

            if (type === 'relay') {
                const racePromises: Promise<number>[] = [];
                team1.forEach((competitorId, index) => {
                    racePromises.push(db.races.add({
                        eventId: eventId as number,
                        competitorId,
                        mode: 'relay',
                        splits: {},
                        shooting1: { errors: 0 },
                        shooting2: { errors: 0 },
                        penaltyCount: 0,
                        teamId: 1,
                        passageNumber: index + 1
                    }));
                });
                team2.forEach((competitorId, index) => {
                    racePromises.push(db.races.add({
                        eventId: eventId as number,
                        competitorId,
                        mode: 'relay',
                        splits: {},
                        shooting1: { errors: 0 },
                        shooting2: { errors: 0 },
                        penaltyCount: 0,
                        teamId: 2,
                        passageNumber: index + 1
                    }));
                });
                await Promise.all(racePromises);
            } else {
                const racePromises = duels.flatMap(duel => {
                    const race1 = {
                        eventId: eventId as number,
                        competitorId: duel.p1.id!,
                        opponentId: duel.p2?.id,
                        mode: type,
                        splits: {},
                        shooting1: { errors: 0 },
                        shooting2: { errors: 0 },
                        ...(isIndividualLike(type) ? {
                            shooting3: { errors: 0 },
                            shooting4: { errors: 0 },
                        } : {}),
                        ...(type === 'pursuit' && pursuitOffsets[duel.p1.id!] !== undefined
                            ? { startOffset: pursuitOffsets[duel.p1.id!] }
                            : {}),
                        penaltyCount: 0,
                    };

                    const promises = [db.races.add(race1)];

                    if (duel.p2) {
                        const race2 = {
                            eventId: eventId as number,
                            competitorId: duel.p2.id!,
                            opponentId: duel.p1.id,
                            mode: type,
                            splits: {},
                            shooting1: { errors: 0 },
                            shooting2: { errors: 0 },
                            ...(isIndividualLike(type) ? {
                                shooting3: { errors: 0 },
                                shooting4: { errors: 0 },
                            } : {}),
                            penaltyCount: 0,
                        };
                        promises.push(db.races.add(race2));
                    }

                    return promises;
                });

                await Promise.all(racePromises);
            }

            toast.success("Événement créé !");
            navigate(`/events/${eventId}`);
        } catch (e) {
            console.error(e);
            toast.error("Erreur lors de la création");
        }
    };

    return (
        <div className="space-y-8 max-w-4xl mx-auto pb-8">
            <div className="flex items-center gap-4">
                <button onClick={() => goBack(navigate, `/events/${type}`)} className="p-2 hover:bg-white/10 rounded-lg transition-colors">
                    <ArrowLeft className="w-6 h-6" />
                </button>
                <div className="flex-1 flex items-center justify-between">
                    <h1 className="text-3xl font-bold">Nouvel Événement</h1>
                    <div className="bg-slate-800 px-3 py-1 rounded-full text-xs font-medium text-slate-400 border border-white/5 flex items-center gap-2">
                        <MapPin className="w-3 h-3" />
                        {location}
                    </div>
                </div>
            </div>

            <div className={`grid grid-cols-1 ${type === 'relay' ? '' : 'lg:grid-cols-2'} gap-8`}>
                {/* Settings Panel */}
                <div className="space-y-6">
                    <div className="glass-panel p-6 rounded-2xl space-y-4">
                        <h2 className="text-xl font-semibold mb-4">Configuration</h2>

                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">Nom de l'événement</label>
                            <input
                                value={name}
                                onChange={e => setName(e.target.value)}
                                className="w-full px-4 py-2 bg-slate-800 border border-white/10 rounded-lg focus:outline-none focus:border-blue-500 transition-colors"
                                placeholder="ex: Coupe du Monde - Étape 1"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">Date</label>
                            <input
                                type="date"
                                value={date}
                                onChange={e => setDate(e.target.value)}
                                className="w-full px-4 py-2 bg-slate-800 border border-white/10 rounded-lg focus:outline-none focus:border-blue-500 transition-colors"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">Type de course</label>
                            {isMeribel && isSprintLike(urlType) ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <button
                                        type="button"
                                        onClick={() => setSprintVariant('sprint')}
                                        className={clsx(
                                            'p-3 rounded-xl border text-left transition-all cursor-pointer',
                                            type === 'sprint'
                                                ? 'bg-blue-500/20 border-blue-400 text-white shadow-lg shadow-blue-500/15'
                                                : 'bg-slate-800/60 border-white/10 text-slate-400 hover:bg-slate-800 hover:text-white'
                                        )}
                                    >
                                        <div className="font-black text-sm">Sprint Classique</div>
                                        <div className="text-[11px] opacity-80 mt-0.5">Grand tour · 2 tirs debout · Tours pénalité</div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSprintVariant('short_sprint')}
                                        className={clsx(
                                            'p-3 rounded-xl border text-left transition-all cursor-pointer',
                                            type === 'short_sprint'
                                                ? 'bg-sky-500/20 border-sky-400 text-white shadow-lg shadow-sky-500/15'
                                                : 'bg-slate-800/60 border-white/10 text-slate-400 hover:bg-slate-800 hover:text-white'
                                        )}
                                    >
                                        <div className="font-black text-sm">🏔️ Sprint Court</div>
                                        <div className="text-[11px] opacity-80 mt-0.5">Petit tour · Couché + Debout · Tours pénalité</div>
                                    </button>
                                </div>
                            ) : (
                                <div className="w-full px-4 py-2 bg-slate-800/50 border border-white/10 rounded-lg text-slate-300">
                                    {type === 'sprint' && (isMeribel ? 'Sprint (Duel · 2 tirs debout)' : 'Sprint (Duel)')}
                                    {type === 'short_sprint' && `${getDisciplineLabel('short_sprint')} (Duel · Petit tour · Couché + Debout · Tours de pénalité)`}
                                    {type === 'individual' && 'Individuel (Duel)'}
                                    {type === 'short_individual' && `${getDisciplineLabel('short_individual')} (Duel · Petit tour · C–D–C–D · +15s / faute · Méribel)`}
                                    {type === 'pursuit' && (isMeribel ? 'Poursuite (Départs décalés · 2 tirs debout)' : 'Poursuite (Départs décalés)')}
                                    {type === 'relay' && (isMeribel ? 'Relais (Équipes · Tir debout uniquement)' : 'Relais (Équipes)')}
                                </div>
                            )}
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">Niveau (Points)</label>
                            <select
                                value={level}
                                onChange={e => setLevel(Number(e.target.value))}
                                className="w-full px-4 py-2 bg-slate-800 border border-white/10 rounded-lg"
                            >
                                {type === 'relay' ? (
                                    <>
                                        <option value={10}>Niveau Or (10 pts Gagnant / 4 pts Perdant)</option>
                                        <option value={11}>Niveau Argent (5 pts Gagnant / 2 pts Perdant)</option>
                                        <option value={12}>Niveau Bronze (3 pts Gagnant / 1 pt Perdant)</option>
                                    </>
                                ) : (
                                    <>
                                        <option value={0}>Niveau 0 (5 pts - Top 3)</option>
                                        <option value={1}>Niveau 1 (10 pts - Top 5)</option>
                                        <option value={2}>Niveau 2 (20 pts - Top 5)</option>
                                        <option value={3}>Niveau 3 (50 pts - Top 5)</option>
                                        <option value={4}>Niveau 4 (100 pts - Top 8)</option>
                                        <option value={5}>Niveau 5 (200 pts - Top 10)</option>
                                    </>
                                )}
                            </select>
                        </div>

                        {/* Pursuit: Import Start Offsets from a Sprint */}
                        {type === 'pursuit' && availableSprints.length > 0 && (
                            <div className="p-4 rounded-xl bg-purple-500/10 border border-purple-500/30 space-y-2">
                                <label className="text-xs font-bold text-purple-300 flex items-center gap-1.5">
                                    <Timer className="w-4 h-4" />
                                    Importer les écarts depuis un Sprint (optionnel)
                                </label>
                                <select
                                    value={importedSprintId}
                                    onChange={(e) => handleImportSprintOffsets(e.target.value)}
                                    className="w-full px-3 py-2 bg-slate-900 border border-purple-500/30 rounded-lg text-xs text-white"
                                >
                                    <option value="">— Départs manuels (0s par défaut) —</option>
                                    {availableSprints.map(ev => (
                                        <option key={ev.id} value={ev.id}>
                                            {ev.name} ({ev.location || 'Feucherolles'} · {new Date(ev.date).toLocaleDateString('fr-FR')})
                                        </option>
                                    ))}
                                </select>
                                <p className="text-[11px] text-purple-200/75">
                                    Sélectionne automatiquement les participants du Sprint et pré-remplit leurs décalages de départ réels.
                                </p>
                            </div>
                        )}

                        {type === 'short_individual' && (
                            <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 text-xs leading-relaxed">
                                <div className="font-bold text-cyan-300">
                                    Règles Individuel Court (Méribel)
                                </div>
                                <div className="text-cyan-200/80 mt-0.5">
                                    Ordre des tirs : <strong>Couché → Debout → Couché → Debout</strong> (20 balles). Pénalité fixe de <strong>+15 secondes par balle manquée</strong> (pas de tours de pénalité).
                                </div>
                            </div>
                        )}

                        {type === 'individual' && (
                            <label className="flex items-start gap-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 cursor-pointer hover:bg-amber-500/15 transition-colors">
                                <input
                                    type="checkbox"
                                    checked={usePenaltyLoops}
                                    onChange={(e) => setUsePenaltyLoops(e.target.checked)}
                                    className="mt-0.5 h-4 w-4 rounded border-amber-400/50 bg-slate-900 text-amber-500 focus:ring-amber-500"
                                />
                                <div className="text-xs leading-relaxed">
                                    <div className="font-bold text-amber-300">
                                        Tours de pénalité (sans +15s / faute)
                                    </div>
                                    <div className="text-amber-200/75 mt-0.5">
                                        Option rare (en cas d'oubli) : à cocher uniquement si les athlètes ont couru des tours de pénalité sur la piste. Aucune pénalité de +15s ne sera ajoutée au chrono.
                                    </div>
                                </div>
                            </label>
                        )}
                    </div>
                </div>

                {/* Competitor Selection - Hide for Relay */}
                {type !== 'relay' && (
                    <div className="space-y-6">
                        <div className="glass-panel p-6 rounded-2xl">
                            <div className="flex items-center justify-between mb-4">
                                <h2 className="text-xl font-semibold">Concurrents</h2>
                                <span className="text-sm text-slate-400">{selectedIds.length} sélectionnés</span>
                            </div>

                            <div className="max-h-[360px] overflow-y-auto space-y-2 pr-2">
                                {competitors?.map(c => {
                                    const offsetMs = pursuitOffsets[c.id!];
                                    return (
                                        <div
                                            key={c.id}
                                            onClick={() => toggleSelection(c.id!)}
                                            className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all ${selectedIds.includes(c.id!)
                                                ? 'bg-blue-600/20 border border-blue-500/50'
                                                : 'bg-slate-800/50 border border-transparent hover:bg-slate-800'
                                                }`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <span className="font-medium">{getFirstName(c.name)}</span>
                                                {type === 'pursuit' && offsetMs !== undefined && (
                                                    <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-purple-500/20 text-purple-300 border border-purple-500/30">
                                                        +{(offsetMs / 1000).toFixed(1)}s
                                                    </span>
                                                )}
                                            </div>
                                            {selectedIds.includes(c.id!) && <div className="w-2 h-2 bg-blue-500 rounded-full" />}
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Pairing Mode Selector for Duels (Sprint / Short Sprint / Individual / Short Individual) */}
                            {(isSprintLike(type) || isIndividualLike(type)) && (
                                <div className="mt-5 p-3 rounded-xl bg-slate-900/60 border border-white/10 space-y-2">
                                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                        Mode de tirage des duels
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 text-xs">
                                        <button
                                            type="button"
                                            onClick={() => setPairingMode('random')}
                                            className={clsx(
                                                'py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 border transition-all',
                                                pairingMode === 'random'
                                                    ? 'bg-blue-600 text-white border-blue-400'
                                                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                                            )}
                                        >
                                            <Shuffle className="w-3.5 h-3.5" />
                                            <span>Aléatoire</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPairingMode('seeded')}
                                            className={clsx(
                                                'py-2 px-3 rounded-lg font-bold flex items-center justify-center gap-1.5 border transition-all',
                                                pairingMode === 'seeded'
                                                    ? 'bg-amber-500 text-slate-950 border-amber-400 font-black'
                                                    : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                                            )}
                                        >
                                            <Trophy className="w-3.5 h-3.5" />
                                            <span>Têtes de série</span>
                                        </button>
                                    </div>
                                    {pairingMode === 'seeded' && (
                                        <p className="text-[11px] text-amber-300/85">
                                            Les favoris (d'après les perfs IA) sont réunis dans le dernier duel final !
                                        </p>
                                    )}
                                </div>
                            )}

                            <button
                                onClick={generateDuels}
                                disabled={selectedIds.length < 1 || !name}
                                className="w-full mt-5 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold flex items-center justify-center gap-2 transition-all"
                            >
                                {pairingMode === 'seeded' && type !== 'pursuit' ? <Trophy className="w-4 h-4" /> : <Shuffle className="w-4 h-4" />}
                                {type === 'pursuit'
                                    ? 'Générer la liste de départ'
                                    : pairingMode === 'seeded'
                                        ? 'Générer les duels (Têtes de série)'
                                        : 'Générer les duels aléatoires'}
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Relay Team Setup */}
            {type === 'relay' && (
                <div className="animate-in fade-in slide-in-from-bottom-4">
                    <RelayTeamSetup
                        competitors={competitors || []}
                        team1={team1}
                        team2={team2}
                        onTeam1Change={setTeam1}
                        onTeam2Change={setTeam2}
                        location={location}
                    />

                    <button
                        onClick={saveEvent}
                        disabled={!name || team1.length === 0 || team1.length !== team2.length}
                        className="w-full mt-8 py-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold text-lg shadow-lg shadow-emerald-900/20 transition-all hover:scale-[1.02] flex items-center justify-center gap-2"
                    >
                        <Save className="w-5 h-5" />
                        Créer le Relais
                    </button>
                </div>
            )}

            {/* Duel Confirmation (Non-Relay) */}
            {type !== 'relay' && step === 2 && (
                <div className="glass-panel p-6 rounded-2xl animate-in fade-in slide-in-from-bottom-4">
                    <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                        <Users className="w-5 h-5 text-blue-400" />
                        {type === 'pursuit'
                            ? 'Liste de départ (avec décalages)'
                            : pairingMode === 'seeded'
                                ? 'Duels Têtes de série (Finale en dernier)'
                                : 'Duels Générés'}
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {duels.map((duel, idx) => {
                            const isFinalSeeded = pairingMode === 'seeded' && type !== 'pursuit' && idx === duels.length - 1 && duels.length > 1;
                            const offset1 = pursuitOffsets[duel.p1.id!];
                            return (
                                <div
                                    key={idx}
                                    className={clsx(
                                        'border p-4 rounded-xl flex items-center justify-between gap-3',
                                        isFinalSeeded
                                            ? 'bg-amber-500/15 border-amber-500/40'
                                            : 'bg-slate-800/50 border-white/5'
                                    )}
                                >
                                    <span className="text-xs font-mono font-bold text-slate-500">
                                        {type === 'pursuit' ? `#${idx + 1}` : isFinalSeeded ? '🏆 Finale' : `Duel ${idx + 1}`}
                                    </span>
                                    <div className="flex items-center justify-center gap-3 flex-1">
                                        <span className="font-bold text-white">{getFirstName(duel.p1.name)}</span>
                                        {duel.p2 ? (
                                            <>
                                                <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">VS</span>
                                                <span className="font-bold text-white">{getFirstName(duel.p2.name)}</span>
                                            </>
                                        ) : type === 'pursuit' ? (
                                            <span className="font-mono text-xs font-bold text-purple-300 bg-purple-500/20 px-2 py-0.5 rounded-md">
                                                +{(offset1 ? offset1 / 1000 : 0).toFixed(1)}s
                                            </span>
                                        ) : (
                                            <em className="text-slate-500 text-sm">Solo</em>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <button
                        onClick={saveEvent}
                        className="w-full mt-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-lg shadow-lg shadow-emerald-900/20 transition-all hover:scale-[1.02] flex items-center justify-center gap-2"
                    >
                        <Save className="w-5 h-5" />
                        Créer l'événement
                    </button>
                </div>
            )}
        </div>
    );
};
