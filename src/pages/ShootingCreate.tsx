import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    db,
    type ShootingFormat,
    type ShootingRelayTeam,
    type ShootingWeapon,
} from '../db/db';
import {
    SHOOTING_FORMAT_META,
    SHOOTING_PRESTIGE_LEVELS,
    SHOOTING_WEAPON_META,
    buildGroupMatches,
    computeAutoShootingHandicaps,
    computeShootingGlobalStats,
    createMatchParticipant,
    generateAllPoolMatches,
    generateBracketMatches,
    getPrestigeEloMultiplier,
    orderBySeeding,
    splitIntoPools,
} from '../utils/shootingStats';
import { getFirstName } from '../utils/formatName';
import { goBack } from '../utils/navigation';
import {
    ArrowLeft,
    Crosshair,
    Users,
    Trophy,
    Check,
    Shuffle,
    Sparkles,
    Plus,
    Calendar,
    MapPin,
} from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';

const todayLocalDate = () => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

const QUICK_LOCATIONS = ['Feucherolles', 'Meribel', 'Le Home', 'Jardin', 'Stand de Tir'];

export const ShootingCreate = () => {
    const navigate = useNavigate();
    const competitors = useLiveQuery(() => db.competitors.toArray());
    const contests = useLiveQuery(() => db.shootingContests.toArray());
    const matches = useLiveQuery(() => db.shootingMatches.toArray());

    const [name, setName] = useState('');
    const [dateStr, setDateStr] = useState(todayLocalDate);
    const [location, setLocation] = useState('Feucherolles');
    const [weapon, setWeapon] = useState<ShootingWeapon>('rifle');
    const [format, setFormat] = useState<ShootingFormat>('poules_ko');
    const [shotsPerMatch, setShotsPerMatch] = useState<number>(10);
    const [playersPerMatch, setPlayersPerMatch] = useState<2 | 3>(2);
    const [prestige, setPrestige] = useState<number>(2);
    const [seedingMode, setSeedingMode] = useState<'seeded' | 'random'>('seeded');
    const [numPools, setNumPools] = useState<number>(2);
    const [doubleRoundRobin, setDoubleRoundRobin] = useState<boolean>(false);
    const [knockoutWinsRequired, setKnockoutWinsRequired] = useState<1 | 2 | 3>(1);
    const [handicapsEnabled, setHandicapsEnabled] = useState<boolean>(false);
    const [handicaps, setHandicaps] = useState<Record<number, number>>({});
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [newAthleteName, setNewAthleteName] = useState('');

    // Relay specific team setup (2 or 3 teams)
    const [relayTeamCount, setRelayTeamCount] = useState<2 | 3>(2);
    const [relayAssignments, setRelayAssignments] = useState<Record<number, number>>({}); // competitorId -> teamId (1..3)

    const eloMap = useMemo(() => {
        return computeShootingGlobalStats(competitors || [], contests || [], matches || [], { weapon }).eloMap;
    }, [competitors, contests, matches, weapon]);

    const sortedCompetitors = useMemo(() => {
        return [...(competitors || [])]
            .filter(c => c.id !== undefined)
            .sort((a, b) => {
                const hasA = eloMap.has(a.id!);
                const hasB = eloMap.has(b.id!);
                if (hasA !== hasB) return hasB ? 1 : -1;
                if (hasA && hasB) {
                    const diff = (eloMap.get(b.id!) || 0) - (eloMap.get(a.id!) || 0);
                    if (diff !== 0) return diff;
                }
                return a.name.localeCompare(b.name);
            });
    }, [competitors, eloMap]);

    const toggleParticipant = (cid: number) => {
        setSelectedIds(prev => (prev.includes(cid) ? prev.filter(id => id !== cid) : [...prev, cid]));
    };

    const handleQuickAddAthlete = async () => {
        const trimmed = newAthleteName.trim();
        if (!trimmed) return;
        const id = await db.competitors.add({
            name: trimmed,
            totalRaces: 0,
            podiums: 0,
        });
        setSelectedIds(prev => [...prev, Number(id)]);
        setNewAthleteName('');
        toast.success(`${getFirstName(trimmed)} ajouté(e) !`);
    };

    const autoBalanceRelayTeams = () => {
        if (selectedIds.length < relayTeamCount) {
            toast.error(`Sélectionnez au moins ${relayTeamCount} tireurs`);
            return;
        }
        const ordered = orderBySeeding(selectedIds, seedingMode, eloMap);
        const next: Record<number, number> = {};
        ordered.forEach((cid, idx) => {
            const row = Math.floor(idx / relayTeamCount);
            const col = idx % relayTeamCount;
            const teamIdx = row % 2 === 0 ? col : relayTeamCount - 1 - col;
            next[cid] = teamIdx + 1;
        });
        setRelayAssignments(next);
        toast.success(`Équipes réparties (${seedingMode === 'seeded' ? 'équilibré par Elo' : 'aléatoire'}) !`);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (selectedIds.length < 2) {
            toast.error('Sélectionnez au moins 2 tireurs');
            return;
        }

        const defaultTitle = `${SHOOTING_FORMAT_META[format].short} ${SHOOTING_WEAPON_META[weapon].label} • ${location || 'Tir'}`;
        const finalName = name.trim() || defaultTitle;
        const parsedDate = new Date(`${dateStr}T12:00:00`);

        let poolAssignments: Record<string, number[]> | undefined;
        let teams: ShootingRelayTeam[] | undefined;

        if (format === 'poules_ko') {
            const safePools = selectedIds.length <= 5 ? 1 : Math.min(numPools, Math.floor(selectedIds.length / 2));
            poolAssignments = splitIntoPools(selectedIds, safePools, seedingMode, eloMap);
        }

        if (format === 'relay') {
            // Ensure everyone selected is assigned to a team
            const assignCopy = { ...relayAssignments };
            let cursor = 0;
            selectedIds.forEach(cid => {
                if (!assignCopy[cid] || assignCopy[cid] > relayTeamCount) {
                    assignCopy[cid] = (cursor % relayTeamCount) + 1;
                    cursor++;
                }
            });
            teams = Array.from({ length: relayTeamCount }, (_, idx) => ({
                id: idx + 1,
                name: `Équipe ${idx + 1}`,
                memberIds: selectedIds.filter(cid => assignCopy[cid] === idx + 1),
            })).filter(t => t.memberIds.length > 0);

            if (teams.length < 2) {
                toast.error('Il faut au moins 2 équipes avec des tireurs');
                return;
            }
        }

        const cleanedHandicaps: Record<number, number> | undefined = handicapsEnabled
            ? Object.fromEntries(selectedIds.map(id => [id, Math.max(0, Math.round(handicaps[id] || 0))]))
            : undefined;

        const contestId = Number(
            await db.shootingContests.add({
                name: finalName,
                date: parsedDate,
                weapon,
                format,
                shotsPerMatch,
                playersPerMatch: format === 'bracket' ? 2 : playersPerMatch,
                prestige,
                status: 'active',
                participantIds: selectedIds,
                location: location.trim() || 'Stand de Tir',
                poolAssignments,
                teams,
                seedingMode,
                doubleRoundRobin: (format === 'poules_ko' || format === 'league') ? doubleRoundRobin : false,
                knockoutWinsRequired: (format === 'poules_ko' || format === 'bracket') ? knockoutWinsRequired : 1,
                handicapsEnabled,
                handicaps: cleanedHandicaps,
            })
        );

        // Generate initial matches depending on format
        if (format === 'poules_ko' && poolAssignments) {
            const poolMatches = generateAllPoolMatches(
                contestId,
                poolAssignments,
                shotsPerMatch,
                playersPerMatch,
                doubleRoundRobin
            );
            if (poolMatches.length > 0) await db.shootingMatches.bulkAdd(poolMatches);
        } else if (format === 'bracket') {
            const seeded = orderBySeeding(selectedIds, seedingMode, eloMap);
            const koMatches = generateBracketMatches(contestId, seeded, shotsPerMatch, 1, knockoutWinsRequired);
            if (koMatches.length > 0) await db.shootingMatches.bulkAdd(koMatches);
        } else if (format === 'league') {
            const ordered = orderBySeeding(selectedIds, seedingMode, eloMap);
            const leagueMatches = buildGroupMatches(
                contestId,
                ordered,
                shotsPerMatch,
                playersPerMatch,
                'league',
                undefined,
                1,
                doubleRoundRobin
            );
            if (leagueMatches.length > 0) await db.shootingMatches.bulkAdd(leagueMatches);
        } else if (format === 'duels') {
            // Generate 1 initial round of duels/triels; user can freely add more during the session!
            const ordered = orderBySeeding(selectedIds, seedingMode, eloMap);
            const size = playersPerMatch;
            const initial: any[] = [];
            for (let i = 0; i < ordered.length; i += size) {
                const chunk = ordered.slice(i, i + size);
                if (chunk.length >= 2) {
                    initial.push({
                        contestId,
                        stage: 'duel',
                        roundNumber: initial.length + 1,
                        label: `${size === 3 ? 'Triel' : 'Duel'} #${initial.length + 1}`,
                        status: 'pending',
                        participants: chunk.map(cid => createMatchParticipant(cid, shotsPerMatch)),
                    });
                }
            }
            if (initial.length > 0) await db.shootingMatches.bulkAdd(initial);
        } else if (format === 'relay' && teams) {
            // Create 1st relay match with all team members tagged with their teamId
            const participants = teams.flatMap(t =>
                t.memberIds.map(cid => createMatchParticipant(cid, shotsPerMatch, t.id))
            );
            await db.shootingMatches.add({
                contestId,
                stage: 'relay',
                roundNumber: 1,
                label: 'Manche 1 — Relais Tir',
                status: 'pending',
                participants,
            });
        }

        toast.success('Concours de tir créé !', { icon: '🎯' });
        navigate(`/shooting/${contestId}`);
    };

    const prestigeEloMult = getPrestigeEloMultiplier(prestige);

    return (
        <form onSubmit={handleSubmit} className="max-w-5xl mx-auto space-y-7 pb-16">
            {/* Header */}
            <div className="flex items-center gap-4">
                <button
                    type="button"
                    onClick={() => goBack(navigate, '/shooting')}
                    className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer"
                >
                    <ArrowLeft className="w-5 h-5" />
                </button>
                <div>
                    <div className="text-xs font-black uppercase tracking-widest text-amber-400">
                        Concours de Tir • Création
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-black text-white">Nouveau Concours de Tir</h1>
                </div>
            </div>

            {/* 1. Identity: Name, Date, Location */}
            <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="md:col-span-2 space-y-1.5">
                        <label className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Nom du concours
                        </label>
                        <input
                            type="text"
                            value={name}
                            onChange={e => setName(e.target.value)}
                            placeholder={`Ex: ${SHOOTING_FORMAT_META[format].short} ${SHOOTING_WEAPON_META[weapon].label} d'Hiver`}
                            className="w-full bg-slate-900/90 border border-white/15 rounded-xl px-4 py-3 text-white font-semibold focus:outline-none focus:border-amber-400"
                        />
                    </div>
                    <div className="space-y-1.5">
                        <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <Calendar className="w-3.5 h-3.5 text-amber-400" /> Date
                        </label>
                        <input
                            type="date"
                            value={dateStr}
                            onChange={e => setDateStr(e.target.value)}
                            className="w-full bg-slate-900/90 border border-white/15 rounded-xl px-4 py-3 text-white font-semibold focus:outline-none focus:border-amber-400"
                        />
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-amber-400" /> Lieu
                    </label>
                    <div className="flex flex-wrap gap-2">
                        {QUICK_LOCATIONS.map(loc => (
                            <button
                                key={loc}
                                type="button"
                                onClick={() => setLocation(loc)}
                                className={clsx(
                                    'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                                    location === loc
                                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                )}
                            >
                                {loc}
                            </button>
                        ))}
                        <input
                            type="text"
                            value={location}
                            onChange={e => setLocation(e.target.value)}
                            placeholder="Autre lieu..."
                            className="bg-slate-900/90 border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-amber-400"
                        />
                    </div>
                </div>
            </div>

            {/* 2. Weapon & Format */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Weapon */}
                <div className="lg:col-span-4 glass-panel p-6 rounded-3xl border border-white/10 space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
                        <Crosshair className="w-4 h-4 text-amber-400" /> Arme
                    </h2>
                    <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
                        {(['rifle', 'pistol'] as ShootingWeapon[]).map(w => {
                            const meta = SHOOTING_WEAPON_META[w];
                            const active = weapon === w;
                            return (
                                <button
                                    key={w}
                                    type="button"
                                    onClick={() => setWeapon(w)}
                                    className={clsx(
                                        'p-4 rounded-2xl border text-left transition-all flex items-center justify-between cursor-pointer',
                                        active
                                            ? w === 'rifle'
                                                ? 'border-cyan-400 bg-cyan-500/15 ring-2 ring-cyan-400/25'
                                                : 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/25'
                                            : 'border-white/10 bg-slate-900/50 hover:bg-slate-800/60'
                                    )}
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="text-2xl">{meta.emoji}</span>
                                        <div>
                                            <div className="font-black text-white">{meta.label}</div>
                                            <div className="text-xs text-slate-400">
                                                {w === 'rifle' ? 'Tir carabine 5 cibles' : 'Tir pistolet 5 cibles'}
                                            </div>
                                        </div>
                                    </div>
                                    {active && <Check className="w-5 h-5 text-white" />}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Format */}
                <div className="lg:col-span-8 glass-panel p-6 rounded-3xl border border-white/10 space-y-4">
                    <h2 className="text-sm font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-400" /> Format du Tournoi
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {(['poules_ko', 'bracket', 'league', 'duels', 'relay'] as ShootingFormat[]).map(f => {
                            const meta = SHOOTING_FORMAT_META[f];
                            const active = format === f;
                            return (
                                <button
                                    key={f}
                                    type="button"
                                    onClick={() => setFormat(f)}
                                    className={clsx(
                                        'p-3.5 rounded-2xl border text-left transition-all space-y-1 cursor-pointer',
                                        active
                                            ? 'border-amber-400 bg-amber-500/15 ring-2 ring-amber-400/25'
                                            : 'border-white/10 bg-slate-900/50 hover:bg-slate-800/60'
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <span className="font-black text-white text-sm">{meta.label}</span>
                                        {active && <Check className="w-4 h-4 text-amber-300 shrink-0" />}
                                    </div>
                                    <p className="text-xs text-slate-400 leading-snug">{meta.description}</p>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* 3. Match Rules & Prestige */}
            <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    {/* Shots per match */}
                    <div className="space-y-2.5">
                        <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                            Tirs par duel (séries de 5)
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {[5, 10, 15, 20, 25].map(n => (
                                <button
                                    key={n}
                                    type="button"
                                    onClick={() => setShotsPerMatch(n)}
                                    className={clsx(
                                        'px-3.5 py-2 rounded-xl font-mono font-black text-sm border transition-all cursor-pointer',
                                        shotsPerMatch === n
                                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                                            : 'bg-slate-900 text-slate-300 border-white/10 hover:bg-slate-800'
                                    )}
                                >
                                    {n}
                                </button>
                            ))}
                        </div>
                        <div className="text-xs text-slate-400">
                            = <span className="text-white font-bold">{Math.round(shotsPerMatch / 5)} série{shotsPerMatch > 5 ? 's' : ''} de 5 cibles</span> par manche
                        </div>
                    </div>

                    {/* Players per match (2 or 3) */}
                    {format !== 'bracket' && format !== 'relay' && (
                        <div className="space-y-2.5">
                            <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                                Tireurs en même temps
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                                {([2, 3] as const).map(n => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setPlayersPerMatch(n)}
                                        className={clsx(
                                            'p-2.5 rounded-xl text-xs font-black border transition-all cursor-pointer',
                                            playersPerMatch === n
                                                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                                                : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                        )}
                                    >
                                        {n === 2 ? '⚔️ 2 (Duels)' : '🔥 3 (Triels)'}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Seeding + Pools count */}
                    <div className="space-y-2.5">
                        <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                            Tirage & Têtes de série
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setSeedingMode('seeded')}
                                className={clsx(
                                    'p-2.5 rounded-xl text-xs font-black border transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer',
                                    seedingMode === 'seeded'
                                        ? 'bg-amber-500/20 text-amber-200 border-amber-400'
                                        : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                )}
                            >
                                <Sparkles className="w-3.5 h-3.5" /> Têtes de série
                            </button>
                            <button
                                type="button"
                                onClick={() => setSeedingMode('random')}
                                className={clsx(
                                    'p-2.5 rounded-xl text-xs font-black border transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer',
                                    seedingMode === 'random'
                                        ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400'
                                        : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                )}
                            >
                                <Shuffle className="w-3.5 h-3.5" /> Aléatoire
                            </button>
                        </div>

                        {format === 'poules_ko' && (
                            <div className="flex items-center gap-2 pt-1">
                                <span className="text-xs text-slate-400">Nb poules :</span>
                                {[1, 2, 3, 4].map(p => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => setNumPools(p)}
                                        className={clsx(
                                            'w-8 h-8 rounded-lg text-xs font-black border cursor-pointer',
                                            numPools === p
                                                ? 'bg-amber-500 text-slate-950 border-amber-300'
                                                : 'bg-slate-900 text-slate-300 border-white/10'
                                        )}
                                    >
                                        {p}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Aller-Retour (Poules / Championnat) & Manches Gagnantes (Phase Finale) */}
                {(format === 'poules_ko' || format === 'league' || format === 'bracket') && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-white/10">
                        {(format === 'poules_ko' || format === 'league') && (
                            <div className="space-y-2.5">
                                <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    Format des {format === 'poules_ko' ? 'Poules' : 'Rencontres'}
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setDoubleRoundRobin(false)}
                                        className={clsx(
                                            'p-2.5 rounded-xl text-xs font-black border transition-all cursor-pointer',
                                            !doubleRoundRobin
                                                ? 'bg-amber-500/20 text-amber-200 border-amber-400'
                                                : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                        )}
                                    >
                                        ➡️ Aller simple
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDoubleRoundRobin(true)}
                                        className={clsx(
                                            'p-2.5 rounded-xl text-xs font-black border transition-all cursor-pointer',
                                            doubleRoundRobin
                                                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400'
                                                : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                        )}
                                    >
                                        🔄 Aller-Retour (×2)
                                    </button>
                                </div>
                            </div>
                        )}

                        {(format === 'poules_ko' || format === 'bracket') && (
                            <div className="space-y-2.5">
                                <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                                    Tableau Final — Manches gagnantes
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {([
                                        { v: 1 as const, label: '1 manche', sub: 'Sec' },
                                        { v: 2 as const, label: '2 gagn.', sub: 'BO3' },
                                        { v: 3 as const, label: '3 gagn.', sub: 'BO5' },
                                    ]).map(opt => (
                                        <button
                                            key={opt.v}
                                            type="button"
                                            onClick={() => setKnockoutWinsRequired(opt.v)}
                                            className={clsx(
                                                'p-2 rounded-xl text-center border transition-all cursor-pointer',
                                                knockoutWinsRequired === opt.v
                                                    ? 'bg-rose-500/20 text-rose-200 border-rose-400'
                                                    : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                            )}
                                        >
                                            <div className="text-xs font-black">{opt.label}</div>
                                            <div className="text-[10px] opacity-75 font-mono">{opt.sub}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Prestige */}
                <div className="space-y-3 pt-4 border-t border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                            Prestige de la compétition (Coefficient Elo)
                        </span>
                        <span className="text-xs text-amber-300 font-mono font-bold">
                            Impact Elo : ×{prestigeEloMult.toFixed(2)} par duel / manche
                        </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        {SHOOTING_PRESTIGE_LEVELS.map(p => {
                            const active = prestige === p.level;
                            const mult = getPrestigeEloMultiplier(p.level);
                            return (
                                <button
                                    key={p.level}
                                    type="button"
                                    onClick={() => setPrestige(p.level)}
                                    className={clsx(
                                        'p-3 rounded-2xl border text-center transition-all cursor-pointer',
                                        active
                                            ? 'border-amber-400 bg-amber-500/20 ring-2 ring-amber-400/25'
                                            : 'border-white/10 bg-slate-900/50 hover:bg-slate-800/70'
                                    )}
                                >
                                    <div className="text-sm font-black text-amber-300">{p.stars}</div>
                                    <div className="text-[11px] font-bold text-white mt-0.5 truncate">{p.label}</div>
                                    <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                        Elo ×{mult.toFixed(2)}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* 4. Participants Picker */}
            <div className="glass-panel p-6 rounded-3xl border border-white/10 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-black uppercase tracking-wider text-slate-300 flex items-center gap-2">
                        <Users className="w-4 h-4 text-amber-400" />
                        <span>Participants ({selectedIds.length} sélectionné{selectedIds.length > 1 ? 's' : ''})</span>
                    </h2>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setSelectedIds(sortedCompetitors.map(c => c.id!))}
                            className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 cursor-pointer"
                        >
                            Tous
                        </button>
                        <button
                            type="button"
                            onClick={() => setSelectedIds([])}
                            className="px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-400 cursor-pointer"
                        >
                            Aucun
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                    {sortedCompetitors.map(c => {
                        const active = selectedIds.includes(c.id!);
                        const elo = eloMap.get(c.id!);
                        return (
                            <button
                                key={c.id}
                                type="button"
                                onClick={() => toggleParticipant(c.id!)}
                                className={clsx(
                                    'p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer',
                                    active
                                        ? 'bg-amber-500/20 border-amber-400 text-white shadow-md shadow-amber-500/10'
                                        : 'bg-slate-900/60 border-white/10 text-slate-300 hover:bg-slate-800'
                                )}
                            >
                                <div className="min-w-0">
                                    <div className="font-bold text-sm truncate">{getFirstName(c.name)}</div>
                                    <div className="text-[10px] font-mono text-slate-400">
                                        {elo !== undefined ? `Elo ${elo}` : 'Non classé'}
                                    </div>
                                </div>
                                {active && <Check className="w-4 h-4 text-amber-300 shrink-0" />}
                            </button>
                        );
                    })}
                </div>

                {/* Quick Add Competitor */}
                <div className="flex gap-2 pt-2 border-t border-white/10">
                    <input
                        type="text"
                        value={newAthleteName}
                        onChange={e => setNewAthleteName(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                handleQuickAddAthlete();
                            }
                        }}
                        placeholder="Ajouter un nouveau participant..."
                        className="flex-1 bg-slate-900 border border-white/10 rounded-xl px-3.5 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                    />
                    <button
                        type="button"
                        onClick={handleQuickAddAthlete}
                        className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                    >
                        <Plus className="w-4 h-4" /> Ajouter
                    </button>
                </div>

                {/* Optional Level Handicaps (Start Delay in Seconds) */}
                {format !== 'relay' && selectedIds.length >= 2 && (
                    <div className="pt-4 border-t border-white/10 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <label className="flex items-center gap-3 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={handicapsEnabled}
                                    onChange={e => {
                                        const checked = e.target.checked;
                                        setHandicapsEnabled(checked);
                                        if (checked && Object.keys(handicaps).length === 0) {
                                            setHandicaps(computeAutoShootingHandicaps(selectedIds, eloMap, shotsPerMatch));
                                        }
                                    }}
                                    className="w-4 h-4 accent-amber-500 cursor-pointer"
                                />
                                <div>
                                    <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                                        ⚖️ Handicaps de niveau (retard au départ en secondes)
                                    </div>
                                    <div className="text-[11px] text-slate-400">
                                        En cas de gros écart de niveau : les meilleurs partent avec +2s, +3s... de retard au bip (ajusté selon les {shotsPerMatch} tirs).
                                    </div>
                                </div>
                            </label>
                            {handicapsEnabled && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setHandicaps(computeAutoShootingHandicaps(selectedIds, eloMap, shotsPerMatch));
                                        toast.success(`Handicaps recalculés pour ${shotsPerMatch} tirs !`);
                                    }}
                                    className="px-3.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Sparkles className="w-3.5 h-3.5" /> Calcul auto (Elo + {shotsPerMatch} tirs)
                                </button>
                            )}
                        </div>

                        {handicapsEnabled && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {selectedIds.map(cid => {
                                    const c = competitors?.find(x => x.id === cid);
                                    const delay = Math.max(0, Math.round(handicaps[cid] || 0));
                                    return (
                                        <div
                                            key={cid}
                                            className="p-2.5 rounded-xl bg-slate-900/80 border border-white/10 flex items-center justify-between gap-2"
                                        >
                                            <div className="min-w-0">
                                                <div className="font-bold text-xs text-white truncate">{getFirstName(c?.name)}</div>
                                                <div className="text-[10px] font-mono text-slate-400">
                                                    {eloMap.has(cid) ? `Elo ${eloMap.get(cid)}` : 'Non classé (départ 1000)'}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setHandicaps(prev => ({
                                                            ...prev,
                                                            [cid]: Math.max(0, (prev[cid] || 0) - 1),
                                                        }))
                                                    }
                                                    className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 font-black text-sm cursor-pointer"
                                                >
                                                    −
                                                </button>
                                                <span
                                                    className={clsx(
                                                        'min-w-[42px] text-center font-mono font-black text-xs px-1.5 py-1 rounded-lg border',
                                                        delay > 0
                                                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                                                            : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                                                    )}
                                                >
                                                    {delay > 0 ? `+${delay}s` : '0s'}
                                                </span>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setHandicaps(prev => ({
                                                            ...prev,
                                                            [cid]: Math.min(15, (prev[cid] || 0) + 1),
                                                        }))
                                                    }
                                                    className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 font-black text-sm cursor-pointer"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* Relay Team Assignments */}
                {format === 'relay' && selectedIds.length >= 2 && (
                    <div className="pt-4 border-t border-white/10 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-black uppercase text-purple-300">Équipes Relais :</span>
                                {([2, 3] as const).map(n => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setRelayTeamCount(n)}
                                        className={clsx(
                                            'px-3 py-1 rounded-lg text-xs font-bold border cursor-pointer',
                                            relayTeamCount === n
                                                ? 'bg-purple-500 text-white border-purple-300'
                                                : 'bg-slate-900 text-slate-400 border-white/10'
                                        )}
                                    >
                                        {n} équipes
                                    </button>
                                ))}
                            </div>
                            <button
                                type="button"
                                onClick={autoBalanceRelayTeams}
                                className="px-3.5 py-1.5 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-400/40 text-purple-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <Sparkles className="w-3.5 h-3.5" /> Répartir automatiquement
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {selectedIds.map(cid => {
                                const c = competitors?.find(x => x.id === cid);
                                const team = relayAssignments[cid] || 1;
                                return (
                                    <div
                                        key={cid}
                                        className="p-3 rounded-xl bg-slate-900/70 border border-white/10 flex items-center justify-between gap-2"
                                    >
                                        <span className="font-bold text-sm text-white">{getFirstName(c?.name)}</span>
                                        <div className="flex gap-1">
                                            {Array.from({ length: relayTeamCount }, (_, i) => i + 1).map(tid => (
                                                <button
                                                    key={tid}
                                                    type="button"
                                                    onClick={() => setRelayAssignments(prev => ({ ...prev, [cid]: tid }))}
                                                    className={clsx(
                                                        'px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer',
                                                        team === tid
                                                            ? tid === 1
                                                                ? 'bg-cyan-500 text-slate-950'
                                                                : tid === 2
                                                                    ? 'bg-amber-500 text-slate-950'
                                                                    : 'bg-emerald-500 text-slate-950'
                                                            : 'bg-white/5 text-slate-400'
                                                    )}
                                                >
                                                    Éq.{tid}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            {/* Submit Button */}
            <div className="flex justify-end">
                <button
                    type="submit"
                    disabled={selectedIds.length < 2}
                    className="inline-flex items-center gap-2.5 px-8 py-4 rounded-2xl bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 hover:from-amber-400 hover:via-orange-400 hover:to-rose-400 disabled:opacity-40 text-slate-950 font-black text-base shadow-2xl shadow-amber-500/25 transition-all hover:scale-[1.01] cursor-pointer"
                >
                    <Crosshair className="w-5 h-5 stroke-[2.5]" />
                    <span>Créer et lancer le concours ({selectedIds.length} tireurs)</span>
                </button>
            </div>
        </form>
    );
};

