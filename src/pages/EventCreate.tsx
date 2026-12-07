import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowLeft, Save, Shuffle, Users, MapPin } from 'lucide-react';
import { db, type Competitor, type RaceMode } from '../db/db';
import { RelayTeamSetup } from '../components/RelayTeamSetup';
import { useLocation } from '../context/LocationContext';
import toast from 'react-hot-toast';
import { getFirstName } from '../utils/formatName';

interface Duel {
    p1: Competitor;
    p2?: Competitor; // Can be undefined if odd number or solo mode
}

export const EventCreate = () => {
    const navigate = useNavigate();
    const { type: urlType } = useParams<{ type: RaceMode }>();
    const type: RaceMode = urlType || 'sprint'; // Default to sprint if no type in URL
    const { location } = useLocation();

    const competitors = useLiveQuery(() => db.competitors.toArray());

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
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [duels, setDuels] = useState<Duel[]>([]);
    const [step, setStep] = useState<1 | 2>(1); // 1: Select, 2: Pair

    // Relay specific states
    const [team1, setTeam1] = useState<number[]>([]);
    const [team2, setTeam2] = useState<number[]>([]);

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
            // List mode
            selectedCompetitors.forEach(c => {
                newDuels.push({ p1: c, p2: undefined });
            });
        } else {
            // Pair mode (Sprint / Individual)
            if (selectedIds.length < 2) {
                // If only 1 selected but pair mode, just add as solo
                newDuels.push({ p1: selectedCompetitors[0] });
            } else {
                const shuffled = [...selectedCompetitors].sort(() => Math.random() - 0.5);
                for (let i = 0; i < shuffled.length; i += 2) {
                    newDuels.push({
                        p1: shuffled[i],
                        p2: shuffled[i + 1] // might be undefined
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
                ...(type === 'relay' && { team1, team2 }),
                ...(type === 'individual' && usePenaltyLoops ? { usePenaltyLoops: true } : {})
            });

            if (type === 'relay') {
                // Create races for relay
                const racePromises: Promise<number>[] = [];

                // Team 1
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

                // Team 2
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
                // Existing code for other types
                const racePromises = duels.flatMap(duel => {
                    const race1 = {
                        eventId: eventId as number,
                        competitorId: duel.p1.id!,
                        opponentId: duel.p2?.id,
                        mode: type,
                        splits: {},
                        shooting1: { errors: 0 },
                        shooting2: { errors: 0 },
                        ...(type === 'individual' ? {
                            shooting3: { errors: 0 },
                            shooting4: { errors: 0 },
                        } : {}),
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
                            ...(type === 'individual' ? {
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
        <div className="space-y-8 max-w-4xl mx-auto">
            <div className="flex items-center gap-4">
                <button onClick={() => navigate(`/events/${type}`)} className="p-2 hover:bg-white/10 rounded-lg transition-colors">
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
                            <div className="w-full px-4 py-2 bg-slate-800/50 border border-white/10 rounded-lg text-slate-300 capitalize">
                                {type === 'sprint' && 'Sprint (Duel)'}
                                {type === 'individual' && 'Individuel (Duel)'}
                                {type === 'pursuit' && 'Poursuite (Liste)'}
                                {type === 'relay' && 'Relais (Liste)'}
                            </div>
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

                            <div className="max-h-[400px] overflow-y-auto space-y-2 pr-2">
                                {competitors?.map(c => (
                                    <div
                                        key={c.id}
                                        onClick={() => toggleSelection(c.id!)}
                                        className={`flex items-center justify-between p-3 rounded-xl cursor-pointer transition-all ${selectedIds.includes(c.id!)
                                            ? 'bg-blue-600/20 border border-blue-500/50'
                                            : 'bg-slate-800/50 border border-transparent hover:bg-slate-800'
                                            }`}
                                    >
                                        <span className="font-medium">{getFirstName(c.name)}</span>
                                        {selectedIds.includes(c.id!) && <div className="w-2 h-2 bg-blue-500 rounded-full" />}
                                    </div>
                                ))}
                            </div>

                            <button
                                onClick={generateDuels}
                                disabled={selectedIds.length < 1 || !name}
                                className="w-full mt-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-medium flex items-center justify-center gap-2 transition-all"
                            >
                                <Shuffle className="w-4 h-4" />
                                {type === 'pursuit' ? 'Générer la liste' : 'Générer les duels'}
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
                        {type === 'pursuit' ? 'Liste de départ' : 'Duels Générés'}
                    </h2>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {duels.map((duel, idx) => (
                            <div key={idx} className="bg-slate-800/50 border border-white/5 p-4 rounded-xl flex items-center justify-center gap-4">
                                <span className="font-medium text-white">{getFirstName(duel.p1.name)}</span>
                                {duel.p2 ? (
                                    <>
                                        <span className="text-slate-500 text-xs font-bold uppercase tracking-wider">VS</span>
                                        <span className="font-medium text-white">{getFirstName(duel.p2.name)}</span>
                                    </>
                                ) : (
                                    <em className="text-slate-500 text-sm">Solo</em>
                                )}
                            </div>
                        ))}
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
