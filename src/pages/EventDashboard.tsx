import { useState, useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type BiathlonEvent, type Race } from '../db/db';
import {
    ArrowLeft,
    Play,
    Flag,
    Edit,
    Trash2,
    Save,
    Plus,
    Trophy,
    Snowflake,
    Target,
    Zap,
    MapPin,
    Calendar,
    BarChart3,
} from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Modal } from '../components/ui/Modal';
import { getFirstName } from '../utils/formatName';
import { EventSessionStats } from '../components/EventSessionStats';
import { VisualPodium } from '../components/VisualPodium';
import { ShootingTargetsMini } from '../components/ShootingTargetsMini';
import { computeEventRecordBadges, type RecordTag } from '../utils/eventRecords';

const POINTS_SYSTEM: Record<number, number[]> = {
    0: [5, 3, 1],
    1: [10, 7, 5, 3, 1],
    2: [20, 14, 10, 6, 3],
    3: [50, 35, 25, 15, 10],
    4: [100, 80, 60, 40, 20, 16, 12, 8],
    5: [200, 140, 100, 60, 40, 30, 20, 10, 5, 2],
};

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

function getWinPriority(level: number): number {
    if (level === 5) return 6;
    if (level === 4) return 5;
    if (level === 3) return 4;
    if (level === 2) return 3;
    if (level === 1 || level === 10) return 2;
    if (level === 0 || level === 11) return 1;
    if (level === 12) return 0;
    return -1;
}

function getRacePoints(event: BiathlonEvent, rank: number): number {
    if (rank <= 0) return 0;
    if (event.level >= 10) {
        if (event.level === 10) return rank === 1 ? 10 : 4;
        if (event.level === 11) return rank === 1 ? 5 : 2;
        if (event.level === 12) return rank === 1 ? 3 : 1;
        return 0;
    }
    const scale = POINTS_SYSTEM[event.level] || [];
    let p = scale[rank - 1] || 0;
    if (event.type === 'individual') {
        p = Math.ceil(p * 1.5);
    }
    return p;
}

function getDuration(end: number | undefined, start: number): number | null {
    if (end === undefined) return null;
    const isEndTs = end > 1000000000000;
    const isStartTs = start > 1000000000000;
    const diff = isEndTs === isStartTs ? end - start : end;
    return diff > 0 ? diff : null;
}

function formatMs(ms: number | null | undefined): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '-';
    return new Date(ms).toISOString().slice(14, 21);
}

function computeLeaderIds(
    eventsSubset: BiathlonEvent[],
    allRaces: Race[],
    applyTieBreaker: boolean
): Set<number> {
    if (eventsSubset.length === 0) return new Set();

    const compScores = new Map<number, { pointsList: number[]; wins: number; podiums: number; winsByPriority: number[] }>();

    for (const ev of eventsSubset) {
        const evRaces = allRaces.filter(r => r.eventId === ev.id && (r.totalTime || r.rank));
        if (evRaces.length === 0) continue;

        if (ev.type !== 'relay') {
            evRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
        }

        evRaces.forEach((race, idx) => {
            const rank = (ev.type === 'relay' && race.rank) ? race.rank : idx + 1;
            const pts = getRacePoints(ev, rank);
            let entry = compScores.get(race.competitorId);
            if (!entry) {
                entry = { pointsList: [], wins: 0, podiums: 0, winsByPriority: [0, 0, 0, 0, 0, 0, 0] };
                compScores.set(race.competitorId, entry);
            }
            entry.pointsList.push(pts);
            if (rank === 1) {
                entry.wins++;
                const prio = getWinPriority(ev.level ?? 0);
                if (prio >= 0) entry.winsByPriority[prio]++;
            }
            if (rank <= 3) entry.podiums++;
        });
    }

    const standings = Array.from(compScores.entries())
        .map(([competitorId, data]) => {
            const totalPoints = [...data.pointsList]
                .sort((a, b) => b - a)
                .slice(0, 10)
                .reduce((sum, p) => sum + p, 0);
            return { competitorId, totalPoints, ...data };
        })
        .filter(s => s.totalPoints > 0);

    if (standings.length === 0) return new Set();

    if (!applyTieBreaker) {
        const maxPts = Math.max(...standings.map(s => s.totalPoints));
        return new Set(standings.filter(s => s.totalPoints === maxPts).map(s => s.competitorId));
    }

    standings.sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        for (let i = 6; i >= 0; i--) {
            if (b.winsByPriority[i] !== a.winsByPriority[i]) {
                return b.winsByPriority[i] - a.winsByPriority[i];
            }
        }
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.podiums - a.podiums;
    });

    const top = standings[0];
    const winners = standings.filter(s =>
        s.totalPoints === top.totalPoints &&
        s.wins === top.wins &&
        s.podiums === top.podiums &&
        s.winsByPriority.every((v, i) => v === top.winsByPriority[i])
    );
    return new Set(winners.map(w => w.competitorId));
}

export const EventDashboard = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const eventId = Number(id);

    const event = useLiveQuery(() => db.events.get(eventId), [eventId]);
    const races = useLiveQuery(() => db.races.where('eventId').equals(eventId).toArray(), [eventId]);
    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState('');
    const [editDate, setEditDate] = useState('');
    const [editLevel, setEditLevel] = useState(1);

    // Add Duel State
    const [isAddDuelOpen, setIsAddDuelOpen] = useState(false);
    const [newDuelP1, setNewDuelP1] = useState<number | ''>('');
    const [newDuelP2, setNewDuelP2] = useState<number | ''>('');

    const bibLeaders = useMemo(() => {
        if (!event || !allEvents || !allRaces) {
            return {
                yellowIds: new Set<number>(),
                violetIds: new Set<number>(),
                redIds: new Set<number>(),
                isCurrentYear: false,
                eventYear: new Date().getFullYear(),
            };
        }

        const eventYear = new Date(event.date).getFullYear();
        const currentYear = new Date().getFullYear();
        const isCurrentYear = eventYear === currentYear;

        const yearEvents = allEvents.filter(e => new Date(e.date).getFullYear() === eventYear);
        const eventLoc = event.location || 'Feucherolles';
        const eventType = event.type || 'sprint';

        // 1. Yellow Bib: Global Overall Season Leader
        const yellowIds = computeLeaderIds(yearEvents, allRaces, isCurrentYear);

        // 2. Violet Bib: Location Overall Season Leader (all disciplines on eventLoc)
        const locationEvents = yearEvents.filter(
            e => (e.location || 'Feucherolles') === eventLoc
        );
        const violetIds = computeLeaderIds(locationEvents, allRaces, isCurrentYear);

        // 3. Red Bib: Location + Discipline Season Leader
        const disciplineEvents = yearEvents.filter(
            e => (e.location || 'Feucherolles') === eventLoc && (e.type || 'sprint') === eventType
        );
        const redIds = computeLeaderIds(disciplineEvents, allRaces, isCurrentYear);

        return { yellowIds, violetIds, redIds, isCurrentYear, eventYear };
    }, [event, allEvents, allRaces]);

    const eventAnalytics = useMemo(() => {
        if (!event || !races || !competitors || event.type === 'relay') return null;

        const isIndividual = event.type === 'individual';
        const totalShots = isIndividual ? 20 : 10;
        const compMap = new Map(competitors.map(c => [c.id!, c]));

        const completed = races
            .filter(r => r.totalTime && r.totalTime > 0)
            .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

        if (completed.length === 0) return null;

        const winnerTime = completed[0].totalTime || 0;

        type FastestLapInfo = { time: number; lapNum: number; competitorId: number; raceId: number };
        type FastestSkiInfo = { time: number; competitorId: number; raceId: number };
        let fastestLap = null as FastestLapInfo | null;
        let fastestSki = null as FastestSkiInfo | null;

        const detailedRows = completed.map((race, idx) => {
            const rank = idx + 1;
            const points = getRacePoints(event, rank);
            const s = race.splits || {};
            const startVal = s.start || 0;
            const finishVal = s.finish || race.totalTime || 0;
            const totalDuration = getDuration(finishVal, startVal) || race.totalTime || 0;

            const laps: { num: number; time: number }[] = [];
            const l1 = getDuration(s.lap1, startVal);
            if (l1 && l1 > 2000 && l1 < 600000) laps.push({ num: 1, time: l1 });
            if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) laps.push({ num: 2, time: s.lap2 - s.shoot1 });
            const lastShoot = isIndividual ? s.shoot4 : s.shoot2;
            const lastLapNum = isIndividual ? 5 : 3;
            if (isIndividual) {
                if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) laps.push({ num: 3, time: s.lap3 - s.shoot2 });
                if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) laps.push({ num: 4, time: s.lap4 - s.shoot3 });
            }
            if (lastShoot !== undefined) {
                let lastLapTime: number | null = null;
                if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) {
                    lastLapTime = s.finish - lastShoot;
                } else if (lastShoot < 1e12 && totalDuration > lastShoot) {
                    lastLapTime = totalDuration - lastShoot;
                } else if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime) {
                    const absFinish = startVal + race.totalTime;
                    if (absFinish > lastShoot) lastLapTime = absFinish - lastShoot;
                }
                if (lastLapTime && lastLapTime > 2000 && lastLapTime < 600000) {
                    laps.push({ num: lastLapNum, time: lastLapTime });
                }
            }

            let bestPersonalLap: { num: number; time: number } | null = null;
            for (const l of laps) {
                if (!bestPersonalLap || l.time < bestPersonalLap.time) bestPersonalLap = l;
                if (!fastestLap || l.time < fastestLap.time) {
                    fastestLap = { time: l.time, lapNum: l.num, competitorId: race.competitorId, raceId: race.id! };
                }
            }

            const expectedLaps = isIndividual ? 5 : 3;
            const skiTime = laps.length === expectedLaps ? laps.reduce((acc, l) => acc + l.time, 0) : null;
            if (skiTime !== null && (!fastestSki || skiTime < fastestSki.time)) {
                fastestSki = { time: skiTime, competitorId: race.competitorId, raceId: race.id! };
            }

            const proneErrors = isIndividual
                ? (race.shooting1?.errors || 0) + (race.shooting2?.errors || 0)
                : (race.shooting1?.errors || 0);
            const standErrors = isIndividual
                ? (race.shooting3?.errors || 0) + (race.shooting4?.errors || 0)
                : (race.shooting2?.errors || 0);
            const errors = proneErrors + standErrors;
            const hits = Math.max(0, totalShots - errors);
            const accuracy = (hits / totalShots) * 100;

            return {
                race,
                competitor: compMap.get(race.competitorId),
                rank,
                points,
                gapMs: (race.totalTime || 0) - winnerTime,
                errors,
                hits,
                totalShots,
                proneHits: (isIndividual ? 10 : 5) - proneErrors,
                standHits: (isIndividual ? 10 : 5) - standErrors,
                accuracy,
                bestPersonalLap,
                skiTime,
            };
        });

        const maxHits = Math.max(...detailedRows.map(r => r.hits));
        const bestShooters = detailedRows.filter(r => r.hits === maxHits);

        return {
            detailedRows,
            fastestLap,
            fastestSki,
            bestShooters,
            winner: detailedRows[0],
            secondGapMs: detailedRows[1] ? detailedRows[1].gapMs : null,
        };
    }, [event, races, competitors]);

    const eventRecordBadges = useMemo(() => {
        if (!event || !allEvents || !allRaces) return null;
        return computeEventRecordBadges(event, allEvents, allRaces);
    }, [event, allEvents, allRaces]);

    const renderRecordPills = (tags?: RecordTag[]) => {
        if (!tags || tags.length === 0) return null;
        return (
            <div className="flex flex-wrap items-center justify-end gap-1 mt-1">
                {tags.map((t, idx) => (
                    <span
                        key={`${t.kind}-${idx}`}
                        title={t.title}
                        className={clsx(
                            'px-1.5 py-[1px] rounded-md text-[10px] font-black border leading-tight whitespace-nowrap',
                            t.kind === 'site'
                                ? 'bg-yellow-500/20 border-yellow-400/50 text-yellow-300'
                                : t.kind === 'year'
                                    ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-300'
                                    : 'bg-fuchsia-500/15 border-fuchsia-400/45 text-fuchsia-300'
                        )}
                    >
                        {t.label}
                    </span>
                ))}
            </div>
        );
    };

    if (!event) return null;

    const isMassStart = event.type === 'pursuit' || event.type === 'relay';
    const eventType = event.type || 'sprint';
    const disciplineLabel = DISCIPLINE_LABELS[eventType] || eventType;
    const compMap = new Map((competitors || []).map(c => [c.id!, c]));

    const eventLocation = event.location || 'Feucherolles';
    const participantIds = new Set((races || []).map(r => r.competitorId));
    const hasYellowInEvent = Array.from(bibLeaders.yellowIds).some(cid => participantIds.has(cid));
    const hasVioletInEvent = Array.from(bibLeaders.violetIds).some(cid => participantIds.has(cid));
    const hasRedInEvent = Array.from(bibLeaders.redIds).some(cid => participantIds.has(cid));

    const getBibRoles = (competitorId?: number): ('yellow' | 'violet' | 'red')[] => {
        if (!competitorId) return [];
        const roles: ('yellow' | 'violet' | 'red')[] = [];
        if (bibLeaders.yellowIds.has(competitorId)) roles.push('yellow');
        if (bibLeaders.violetIds.has(competitorId)) roles.push('violet');
        if (bibLeaders.redIds.has(competitorId)) roles.push('red');
        return roles;
    };

    const getBibRole = (competitorId?: number): 'yellow' | 'violet' | 'red' | null => {
        const roles = getBibRoles(competitorId);
        return roles[0] || null;
    };

    const renderBibName = (competitorId: number | undefined, fallbackName?: string, extraClass = '') => {
        const name = getFirstName(fallbackName || compMap.get(competitorId || -1)?.name);
        const roles = getBibRoles(competitorId);
        const role = roles[0] || null;

        return (
            <span className={clsx('inline-flex items-center gap-1.5', extraClass)}>
                <span
                    className={clsx(
                        'font-bold transition-colors',
                        role === 'yellow'
                            ? 'text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.35)]'
                            : role === 'violet'
                                ? 'text-violet-400 drop-shadow-[0_0_8px_rgba(167,139,250,0.35)]'
                                : role === 'red'
                                    ? 'text-red-400 drop-shadow-[0_0_8px_rgba(248,113,113,0.35)]'
                                    : 'text-white'
                    )}
                >
                    {name || 'Inconnu'}
                </span>
                {roles.length > 0 && (
                    <span className="inline-flex items-center gap-1 shrink-0">
                        {roles.includes('yellow') && (
                            <span
                                title={bibLeaders.isCurrentYear ? `Dossard Jaune · N°1 Mondial ${bibLeaders.eventYear}` : `Dossard Jaune · Gros Globe ${bibLeaders.eventYear}`}
                                className="w-2.5 h-2.5 rounded-full bg-yellow-400 ring-2 ring-yellow-400/30 shrink-0"
                            />
                        )}
                        {roles.includes('violet') && (
                            <span
                                title={bibLeaders.isCurrentYear ? `Dossard Violet · Leader ${eventLocation} ${bibLeaders.eventYear}` : `Dossard Violet · Petit Globe ${eventLocation} ${bibLeaders.eventYear}`}
                                className="w-2.5 h-2.5 rounded-full bg-violet-400 ring-2 ring-violet-400/30 shrink-0"
                            />
                        )}
                        {roles.includes('red') && (
                            <span
                                title={bibLeaders.isCurrentYear ? `Dossard Rouge · Leader ${disciplineLabel} (${eventLocation}) ${bibLeaders.eventYear}` : `Dossard Rouge · Petit Globe ${disciplineLabel} (${eventLocation}) ${bibLeaders.eventYear}`}
                                className="w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-red-500/30 shrink-0"
                            />
                        )}
                    </span>
                )}
            </span>
        );
    };

    const startEditing = () => {
        setEditName(event.name);
        setEditDate(new Date(event.date).toISOString().split('T')[0]);
        setEditLevel(event.level);
        setIsEditing(true);
    };

    const saveDetails = async () => {
        if (!editName.trim()) {
            toast.error("Le nom ne peut pas être vide");
            return;
        }
        await db.events.update(eventId, {
            name: editName,
            date: new Date(editDate),
            level: editLevel
        });
        setIsEditing(false);
        toast.success("Modifications enregistrées");
    };

    const handleAddDuel = async () => {
        if (!newDuelP1) {
            toast.error("Sélectionnez au moins un concurrent");
            return;
        }

        const race1 = {
            eventId: eventId,
            competitorId: Number(newDuelP1),
            opponentId: newDuelP2 ? Number(newDuelP2) : undefined,
            mode: event.type,
            splits: {},
            shooting1: { errors: 0 },
            shooting2: { errors: 0 },
            ...(event.type === 'individual' ? {
                shooting3: { errors: 0 },
                shooting4: { errors: 0 },
            } : {}),
            penaltyCount: 0,
        };

        if (newDuelP2) {
            const race2 = {
                eventId: eventId,
                competitorId: Number(newDuelP2),
                opponentId: Number(newDuelP1),
                mode: event.type,
                splits: {},
                shooting1: { errors: 0 },
                shooting2: { errors: 0 },
                ...(event.type === 'individual' ? {
                    shooting3: { errors: 0 },
                    shooting4: { errors: 0 },
                } : {}),
                penaltyCount: 0,
            };
            await db.transaction('rw', db.races, async () => {
                await db.races.add(race1);
                await db.races.add(race2);
            });
        } else {
            await db.races.add(race1);
        }

        toast.success("Ajouté !");
        setIsAddDuelOpen(false);
        setNewDuelP1('');
        setNewDuelP2('');
    };

    const handleDeleteEvent = async () => {
        if (!window.confirm("Êtes-vous sûr de vouloir supprimer cet événement ?")) {
            return;
        }

        try {
            await db.transaction('rw', db.events, db.races, async () => {
                await db.races.where('eventId').equals(eventId).delete();
                await db.events.delete(eventId);
            });

            toast.success("Événement supprimé");
            navigate('/events');
        } catch (error) {
            console.error(error);
            toast.error("Erreur lors de la suppression");
        }
    };

    const processDuels = () => {
        const processedIds = new Set<number>();
        const d = [];
        if (races && competitors) {
            for (const race of races) {
                if (processedIds.has(race.id!)) continue;
                const duel = {
                    race1: race,
                    r1Name: getFirstName(compMap.get(race.competitorId)?.name),
                    race2: race.opponentId ? races.find(r => r.id !== race.id && r.competitorId === race.opponentId) : null,
                    r2Name: race.opponentId ? getFirstName(compMap.get(race.opponentId)?.name) : 'Solo',
                };
                processedIds.add(race.id!);
                if (duel.race2) processedIds.add(duel.race2.id!);
                d.push(duel);
            }
        }
        return d;
    };

    const duels = processDuels();

    const handleDeleteDuel = async (duel: any) => {
        if (!window.confirm("Supprimer ?")) return;
        try {
            await db.transaction('rw', db.races, async () => {
                await db.races.delete(duel.race1.id!);
                if (duel.race2) await db.races.delete(duel.race2.id!);
            });
            toast.success("Supprimé");
        } catch {
            toast.error("Erreur suppression");
        }
    };

    return (
        <div className="space-y-8 pb-16">
            {/* Header + Edit / Delete / Launch Mass Start Controls */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate(`/events/${eventType}`)}
                        className="p-2.5 hover:bg-white/10 rounded-xl transition-colors border border-white/5"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>
                    <div>
                        {isEditing ? (
                            <div className="space-y-2">
                                <input
                                    value={editName}
                                    onChange={e => setEditName(e.target.value)}
                                    className="text-2xl md:text-3xl font-bold bg-slate-800 border border-white/10 rounded px-3 py-1 w-full"
                                />
                                <div className="flex items-center gap-2">
                                    <input
                                        type="date"
                                        value={editDate}
                                        onChange={e => setEditDate(e.target.value)}
                                        className="bg-slate-800 border border-white/10 rounded px-2 py-1 text-sm text-slate-300"
                                    />
                                    <select
                                        value={editLevel}
                                        onChange={e => setEditLevel(Number(e.target.value))}
                                        className="bg-slate-800 border border-white/10 rounded px-2 py-1 text-sm text-slate-300"
                                    >
                                        <option value={0}>Niveau 0</option>
                                        <option value={1}>Niveau 1</option>
                                        <option value={2}>Niveau 2</option>
                                        <option value={3}>Niveau 3</option>
                                        <option value={4}>Niveau 4</option>
                                        <option value={5}>Niveau 5</option>
                                    </select>
                                    <button
                                        onClick={saveDetails}
                                        className="p-1.5 bg-green-500/20 text-green-500 rounded hover:bg-green-500 hover:text-white transition-colors"
                                    >
                                        <Save className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <>
                                <h1 className="text-3xl md:text-4xl font-black text-white flex items-center gap-3">
                                    {event.name}
                                    <button
                                        onClick={startEditing}
                                        className="p-1.5 text-slate-500 hover:text-white transition-colors"
                                        title="Modifier l'événement"
                                    >
                                        <Edit className="w-5 h-5" />
                                    </button>
                                </h1>
                                <div className="flex flex-wrap items-center gap-3 text-slate-400 text-sm mt-1.5">
                                    <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 font-semibold text-xs">
                                        {disciplineLabel}
                                    </span>
                                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold text-xs">
                                        Niveau {event.level}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                                        {event.location || 'Feucherolles'}
                                    </span>
                                    <span className="inline-flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                                        {new Date(event.date).toLocaleDateString()}
                                    </span>
                                </div>
                            </>
                        )}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {isMassStart && event.type !== 'relay' && (
                        <button
                            onClick={() => navigate(`/race-mass/${eventId}`)}
                            className="bg-emerald-500 hover:bg-emerald-400 text-white px-5 py-2.5 rounded-xl font-bold shadow-lg flex items-center gap-2 transition-all"
                        >
                            <Play className="w-5 h-5" />
                            INTERFACE COURSE
                        </button>
                    )}
                    <button
                        onClick={handleDeleteEvent}
                        className="p-2.5 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded-xl transition-all"
                        title="Supprimer l'événement"
                    >
                        <Trash2 className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Yellow / Violet / Red Bib Legend */}
            {(hasYellowInEvent || hasVioletInEvent || hasRedInEvent) && (
                <div className="flex flex-wrap items-center gap-2.5">
                    {hasYellowInEvent && (
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-yellow-500/15 border border-yellow-500/40 text-xs font-bold text-yellow-300">
                            <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
                            <span>
                                {bibLeaders.isCurrentYear
                                    ? `Dossard Jaune • N°1 Mondial ${bibLeaders.eventYear}`
                                    : `Dossard Jaune • Gros Globe ${bibLeaders.eventYear}`}
                            </span>
                        </div>
                    )}
                    {hasVioletInEvent && (
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-violet-500/15 border border-violet-500/40 text-xs font-bold text-violet-300">
                            <span className="w-2.5 h-2.5 rounded-full bg-violet-400" />
                            <span>
                                {bibLeaders.isCurrentYear
                                    ? `Dossard Violet • Leader ${eventLocation} ${bibLeaders.eventYear}`
                                    : `Dossard Violet • Globe ${eventLocation} ${bibLeaders.eventYear}`}
                            </span>
                        </div>
                    )}
                    {hasRedInEvent && (
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-red-500/15 border border-red-500/40 text-xs font-bold text-red-300">
                            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                            <span>
                                {bibLeaders.isCurrentYear
                                    ? `Dossard Rouge • Leader ${disciplineLabel} (${eventLocation}) ${bibLeaders.eventYear}`
                                    : `Dossard Rouge • Petit Globe ${disciplineLabel} (${eventLocation}) ${bibLeaders.eventYear}`}
                            </span>
                        </div>
                    )}
                </div>
            )}

            {/* Event Highlights Cards (Non-Relay) */}
            {eventAnalytics && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {/* Winner */}
                    <div
                        onClick={() => navigate(`/competitors/${eventAnalytics.winner.race.competitorId}`)}
                        className="glass-panel p-5 rounded-2xl border border-yellow-500/30 border-l-4 border-l-yellow-400 bg-yellow-500/5 cursor-pointer hover:bg-yellow-500/10 transition-all"
                    >
                        <div className="flex items-center gap-2 text-yellow-400 text-xs font-bold uppercase tracking-wider mb-2">
                            <Trophy className="w-4 h-4" />
                            <span>Vainqueur</span>
                        </div>
                        <div className="text-xl font-black">
                            {renderBibName(eventAnalytics.winner.race.competitorId, eventAnalytics.winner.competitor?.name)}
                        </div>
                        <div className="flex items-center justify-between mt-2 text-xs">
                            <span className="font-mono font-bold text-emerald-400 text-sm">
                                {formatMs(eventAnalytics.winner.race.totalTime)}
                            </span>
                            <span className="text-slate-400">
                                {eventAnalytics.secondGapMs !== null
                                    ? `+${(eventAnalytics.secondGapMs / 1000).toFixed(1)}s sur le 2e`
                                    : `+${eventAnalytics.winner.points} pts`}
                            </span>
                        </div>
                    </div>

                    {/* Fastest Lap */}
                    <div
                        onClick={() => eventAnalytics.fastestLap && navigate(`/competitors/${eventAnalytics.fastestLap.competitorId}`)}
                        className={clsx(
                            'glass-panel p-5 rounded-2xl border border-cyan-500/30 border-l-4 border-l-cyan-400 bg-cyan-500/5 transition-all',
                            eventAnalytics.fastestLap && 'cursor-pointer hover:bg-cyan-500/10'
                        )}
                    >
                        <div className="flex items-center gap-2 text-cyan-400 text-xs font-bold uppercase tracking-wider mb-2">
                            <Snowflake className="w-4 h-4" />
                            <span>Tour le plus rapide</span>
                        </div>
                        {eventAnalytics.fastestLap ? (
                            <>
                                <div className="text-2xl font-black font-mono text-white">
                                    {formatMs(eventAnalytics.fastestLap.time)}
                                </div>
                                <div className="flex items-center justify-between mt-1.5 text-xs">
                                    <span>{renderBibName(eventAnalytics.fastestLap.competitorId)}</span>
                                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 font-bold">
                                        Tour {eventAnalytics.fastestLap.lapNum}
                                    </span>
                                </div>
                            </>
                        ) : (
                            <div className="text-slate-500 text-sm italic">Données indisponibles</div>
                        )}
                    </div>

                    {/* Best Shooter(s) */}
                    <div
                        onClick={() => eventAnalytics.bestShooters[0] && navigate(`/competitors/${eventAnalytics.bestShooters[0].race.competitorId}`)}
                        className="glass-panel p-5 rounded-2xl border border-emerald-500/30 border-l-4 border-l-emerald-400 bg-emerald-500/5 cursor-pointer hover:bg-emerald-500/10 transition-all"
                    >
                        <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-2">
                            <Target className="w-4 h-4" />
                            <span>Meilleur Tireur</span>
                        </div>
                        <div className="flex items-baseline gap-2">
                            <span className="text-2xl font-black font-mono text-white">
                                {eventAnalytics.bestShooters[0].hits}/{eventAnalytics.bestShooters[0].totalShots}
                            </span>
                            <span className="text-xs font-bold text-emerald-400">
                                ({eventAnalytics.bestShooters[0].accuracy.toFixed(0)}%)
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-xs">
                            {eventAnalytics.bestShooters.map((bs, idx) => (
                                <span
                                    key={bs.race.id}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        navigate(`/competitors/${bs.race.competitorId}`);
                                    }}
                                    className="hover:underline"
                                >
                                    {renderBibName(bs.race.competitorId, bs.competitor?.name)}
                                    {idx < eventAnalytics.bestShooters.length - 1 && <span className="text-slate-500">,</span>}
                                </span>
                            ))}
                        </div>
                    </div>

                    {/* Fastest Total Ski Time */}
                    <div
                        onClick={() => eventAnalytics.fastestSki && navigate(`/competitors/${eventAnalytics.fastestSki.competitorId}`)}
                        className={clsx(
                            'glass-panel p-5 rounded-2xl border border-purple-500/30 border-l-4 border-l-purple-400 bg-purple-500/5 transition-all',
                            eventAnalytics.fastestSki && 'cursor-pointer hover:bg-purple-500/10'
                        )}
                    >
                        <div className="flex items-center gap-2 text-purple-400 text-xs font-bold uppercase tracking-wider mb-2">
                            <Zap className="w-4 h-4" />
                            <span>Meilleur Temps Ski</span>
                        </div>
                        {eventAnalytics.fastestSki ? (
                            <>
                                <div className="text-2xl font-black font-mono text-white">
                                    {formatMs(eventAnalytics.fastestSki.time)}
                                </div>
                                <div className="flex items-center justify-between mt-1.5 text-xs">
                                    <span>{renderBibName(eventAnalytics.fastestSki.competitorId)}</span>
                                    <span className="text-slate-400">Hors tir</span>
                                </div>
                            </>
                        ) : (
                            <div className="text-slate-500 text-sm italic">Données indisponibles</div>
                        )}
                    </div>
                </div>
            )}

            {/* 3-Step Visual Olympic Podium */}
            {eventAnalytics && eventAnalytics.detailedRows.length >= 2 && (
                <VisualPodium
                    title={`Podium — ${event.name}`}
                    subtitle={`${disciplineLabel} · ${event.location || 'Feucherolles'} · ${new Date(event.date).toLocaleDateString('fr-FR')}`}
                    entries={eventAnalytics.detailedRows.slice(0, 3).map((row) => ({
                        id: row.race.id!,
                        rank: row.rank as 1 | 2 | 3,
                        firstName: getFirstName(row.competitor?.name || compMap.get(row.race.competitorId)?.name),
                        bibRole: getBibRole(row.race.competitorId),
                        bibRoles: getBibRoles(row.race.competitorId),
                        primaryValue: formatMs(row.race.totalTime),
                        secondaryValue: row.rank === 1 ? `+${row.points} pts` : `+${(row.gapMs / 1000).toFixed(1)}s · +${row.points} pts`,
                        onClick: () => navigate(`/competitors/${row.race.competitorId}`),
                    }))}
                />
            )}

            {/* Detailed Leaderboard */}
            <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 border-t-4 border-t-yellow-500 bg-slate-900/50">
                <div className="p-6 border-b border-white/10 flex items-center justify-between">
                    <h2 className="text-xl font-black text-white flex items-center gap-2.5">
                        <Flag className="w-5 h-5 text-yellow-500" />
                        Classement de l'Événement
                    </h2>
                    {eventAnalytics && (
                        <span className="text-xs font-semibold text-slate-400">
                            {eventAnalytics.detailedRows.length} classé{eventAnalytics.detailedRows.length > 1 ? 's' : ''}
                        </span>
                    )}
                </div>

                {event.type === 'relay' ? (
                    <div className="p-6 space-y-4">
                        {[1, 2].map(teamId => {
                            const teamRaces = races?.filter(r => r.teamId === teamId) || [];
                            if (!teamRaces.length) return null;

                            const isWinner = teamRaces.some(r => r.rank === 1);
                            const isLoser = teamRaces.some(r => r.rank === 2);
                            if (!isWinner && !isLoser) return null;

                            const points = getRacePoints(event, isWinner ? 1 : 2);

                            return (
                                <div key={teamId} className={`p-4 rounded-2xl border-l-4 ${isWinner ? 'bg-yellow-500/10 border-yellow-500' : 'bg-slate-800/60 border-slate-600'}`}>
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className={`font-bold text-lg flex items-center gap-2 ${isWinner ? 'text-yellow-400' : 'text-slate-400'}`}>
                                            {isWinner ? <Flag className="w-5 h-5 fill-current" /> : null}
                                            {isWinner ? 'VICTOIRE ÉQUIPE ' + teamId : 'ÉQUIPE ' + teamId}
                                        </h3>
                                        <span className="font-black text-yellow-400 bg-yellow-500/15 border border-yellow-500/30 px-3 py-1 rounded-lg text-sm">
                                            +{points} pts
                                        </span>
                                    </div>
                                    <div className="space-y-1.5 pl-4 border-l border-white/10">
                                        {teamRaces.map(r => (
                                            <div
                                                key={r.id}
                                                onClick={() => navigate(`/competitors/${r.competitorId}`)}
                                                className="text-sm hover:opacity-80 cursor-pointer transition-opacity"
                                            >
                                                {renderBibName(r.competitorId)}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}

                        {!races?.some(r => r.rank) && (
                            <div className="text-center py-8 text-slate-500 text-sm italic">
                                En attente de résultats...
                            </div>
                        )}
                    </div>
                ) : eventAnalytics ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead className="bg-white/5 border-b border-white/10 text-xs uppercase text-slate-400 tracking-wider">
                                <tr>
                                    <th className="p-4 text-center w-14">#</th>
                                    <th className="p-4">Athlète</th>
                                    <th className="p-4 text-center">Tir</th>
                                    <th className="hidden md:table-cell p-4 text-right">Meilleur Tour</th>
                                    <th className="p-4 text-right">Chrono</th>
                                    <th className="p-4 text-right">Points</th>
                                    <th className="p-4 text-center w-24">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {eventAnalytics.detailedRows.map(row => {
                                    const isEventBestLap =
                                        eventAnalytics.fastestLap &&
                                        row.bestPersonalLap &&
                                        eventAnalytics.fastestLap.raceId === row.race.id &&
                                        eventAnalytics.fastestLap.lapNum === row.bestPersonalLap.num;

                                    return (
                                        <tr
                                            key={row.race.id}
                                            onClick={() => navigate(`/competitors/${row.race.competitorId}`)}
                                            className="hover:bg-white/10 transition-colors cursor-pointer group"
                                        >
                                            <td className="p-4 text-center">
                                                <span className={clsx(
                                                    'inline-flex items-center justify-center w-8 h-8 rounded-xl font-black text-sm',
                                                    row.rank === 1
                                                        ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/40'
                                                        : row.rank === 2
                                                            ? 'bg-slate-300/20 text-slate-200 border border-slate-300/30'
                                                            : row.rank === 3
                                                                ? 'bg-amber-700/25 text-amber-400 border border-amber-600/30'
                                                                : 'bg-white/5 text-slate-400'
                                                )}>
                                                    {row.rank}
                                                </span>
                                            </td>
                                            <td className="p-4">
                                                <div className="text-base">
                                                    {renderBibName(row.race.competitorId, row.competitor?.name)}
                                                </div>
                                            </td>
                                            <td className="p-4 text-center">
                                                <ShootingTargetsMini
                                                    race={row.race}
                                                    isIndividual={event.type === 'individual'}
                                                    compact
                                                />
                                            </td>
                                            <td className="hidden md:table-cell p-4 text-right font-mono">
                                                {row.bestPersonalLap ? (
                                                    <div>
                                                        <div className="inline-flex items-center gap-1.5">
                                                            {isEventBestLap && (
                                                                <Snowflake className="w-3.5 h-3.5 text-cyan-400" />
                                                            )}
                                                            <span className={clsx(
                                                                'font-bold',
                                                                isEventBestLap ? 'text-cyan-300' : 'text-slate-300'
                                                            )}>
                                                                {formatMs(row.bestPersonalLap.time)}
                                                            </span>
                                                        </div>
                                                        {renderRecordPills(eventRecordBadges?.bestLapByRaceId.get(row.race.id!))}
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-600">-</span>
                                                )}
                                            </td>
                                            <td className="p-4 text-right font-mono">
                                                <div className="font-bold text-emerald-400 text-base">
                                                    {formatMs(row.race.totalTime)}
                                                </div>
                                                <div className="text-[11px] text-slate-500">
                                                    {row.rank === 1 ? 'Vainqueur' : `+${(row.gapMs / 1000).toFixed(1)}s`}
                                                </div>
                                                {renderRecordPills(eventRecordBadges?.totalByRaceId.get(row.race.id!))}
                                            </td>
                                            <td className="p-4 text-right">
                                                {row.points > 0 ? (
                                                    <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-yellow-500/15 border border-yellow-500/30 font-mono font-black text-yellow-400 text-sm">
                                                        +{row.points} pts
                                                    </span>
                                                ) : (
                                                    <span className="font-mono text-xs text-slate-600">0 pt</span>
                                                )}
                                            </td>
                                            <td className="p-4 text-center">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        title="Modifier les temps manuellement"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            navigate(`/race/manual/${row.race.id}`);
                                                        }}
                                                        className="p-2 rounded-lg bg-white/5 hover:bg-amber-500/20 text-slate-400 hover:text-amber-300 transition-colors"
                                                    >
                                                        <Edit className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        title="Analyse tour par tour"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            navigate(`/competitors/${row.race.competitorId}/analysis/${row.race.id}`);
                                                        }}
                                                        className="p-2 rounded-lg bg-white/5 hover:bg-blue-500/20 text-slate-400 hover:text-blue-300 transition-colors"
                                                    >
                                                        <BarChart3 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="text-center py-10 text-slate-500 text-sm italic">
                        En attente de résultats...
                    </div>
                )}
            </div>

            {/* Session Deep-Dive Stats: Top 3 Ski, Top 3 5/5 Prone & Standing Speed, Top 3 per Lap & Insights */}
            {event.type !== 'relay' && races && competitors && (
                <EventSessionStats
                    event={event}
                    races={races}
                    competitors={competitors}
                    recordBadges={eventRecordBadges}
                    renderBibName={renderBibName}
                    onSelectCompetitor={(cid) => navigate(`/competitors/${cid}`)}
                />
            )}

            {/* Duels / Participants & Race Entry Controls */}
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <h2 className="text-xl font-bold text-white">
                        {event.type === 'relay' ? 'Équipes & Lancement du Relais' : isMassStart ? 'Participants & Saisie' : 'Duels, Chrono & Saisie Manuelle'}
                    </h2>

                    {event.type === 'relay' ? (
                        <button
                            onClick={() => setIsAddDuelOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white rounded-xl transition-all text-sm font-bold"
                        >
                            <Edit className="w-4 h-4" />
                            SAISIE RÉSULTAT RAPIDE
                        </button>
                    ) : (
                        <button
                            onClick={() => setIsAddDuelOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-600/20 text-blue-400 hover:bg-blue-600 hover:text-white rounded-xl transition-all text-sm font-medium"
                        >
                            <Plus className="w-4 h-4" />
                            {isMassStart ? 'Ajouter Participant' : 'Ajouter Duel'}
                        </button>
                    )}
                </div>

                {event.type === 'relay' ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {[1, 2].map(teamId => {
                            const teamRaces = races?.filter(r => r.teamId === teamId).sort((a, b) => (a.passageNumber || 0) - (b.passageNumber || 0));
                            if (!teamRaces?.length) return null;

                            return (
                                <div key={teamId} className={`glass-panel p-6 rounded-2xl border-t-4 ${teamId === 1 ? 'border-blue-500' : 'border-emerald-500'}`}>
                                    <h3 className="text-xl font-bold mb-4">Équipe {teamId}</h3>
                                    <div className="space-y-2">
                                        {teamRaces.map((r, idx) => (
                                            <div
                                                key={r.id}
                                                onClick={() => navigate(`/competitors/${r.competitorId}`)}
                                                className="flex items-center gap-2 text-slate-300 hover:text-white cursor-pointer transition-colors"
                                            >
                                                <span className="w-6 h-6 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold">{idx + 1}</span>
                                                {renderBibName(r.competitorId)}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}

                        <div className="md:col-span-2 mt-2">
                            <button
                                onClick={() => navigate(`/race-relay/${eventId}`)}
                                className="w-full py-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xl shadow-lg flex items-center justify-center gap-3 transition-transform hover:scale-[1.01]"
                            >
                                <Play className="w-6 h-6 fill-current" />
                                LANCER LE RELAIS
                            </button>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {duels.map((duel, idx) => (
                            <div key={idx} className="glass-panel p-5 rounded-2xl flex items-center justify-between gap-4 group relative border border-white/5">
                                <button
                                    onClick={() => handleDeleteDuel(duel)}
                                    className="absolute top-2 right-2 p-1 text-slate-600 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                                    title="Supprimer ce duel"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>

                                <div className="flex-1 flex items-center justify-between gap-4">
                                    <div
                                        onClick={() => navigate(`/competitors/${duel.race1.competitorId}`)}
                                        className="flex-1 text-right text-lg cursor-pointer hover:opacity-80 transition-opacity"
                                    >
                                        {renderBibName(duel.race1.competitorId, duel.r1Name)}
                                    </div>
                                    {!isMassStart && (
                                        <>
                                            <div className="px-2.5 py-1 bg-white/5 rounded text-xs font-bold text-slate-500 uppercase">VS</div>
                                            <div
                                                onClick={() => duel.race2 && navigate(`/competitors/${duel.race2.competitorId}`)}
                                                className={clsx('flex-1 text-left text-lg', duel.race2 && 'cursor-pointer hover:opacity-80 transition-opacity')}
                                            >
                                                {duel.race2 ? (
                                                    renderBibName(duel.race2.competitorId, duel.r2Name)
                                                ) : (
                                                    <span className="text-slate-500 italic text-sm">Solo</span>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>

                                {!isMassStart ? (
                                    <div className="flex flex-col gap-2 shrink-0">
                                        <button
                                            onClick={() => navigate(event.type === 'individual' ? `/race-individual/${duel.race1.id}` : `/race/${duel.race1.id}`)}
                                            className="flex items-center justify-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg font-medium shadow-lg shadow-blue-900/20 transition-all hover:scale-105"
                                        >
                                            <Play className="w-4 h-4 fill-current" />
                                            Lancer
                                        </button>
                                        <div className="flex gap-1 justify-center">
                                            <button
                                                onClick={() => navigate(`/race/manual/${duel.race1.id}`)}
                                                className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 text-xs rounded-lg font-medium transition-all hover:text-white"
                                            >
                                                <Edit className="w-3 h-3" /> {duel.r1Name}
                                            </button>
                                            {duel.race2 && (
                                                <button
                                                    onClick={() => navigate(`/race/manual/${duel.race2!.id}`)}
                                                    className="flex-1 flex items-center justify-center gap-1 px-2 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 text-xs rounded-lg font-medium transition-all hover:text-white"
                                                >
                                                    <Edit className="w-3 h-3" /> {duel.r2Name}
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => navigate(`/race/manual/${duel.race1.id}`)}
                                        className="flex items-center gap-1.5 px-3 py-1.5 bg-white/5 hover:bg-white/10 text-slate-300 text-xs rounded-lg font-medium transition-all hover:text-white shrink-0"
                                    >
                                        <Edit className="w-3.5 h-3.5" /> Saisie
                                    </button>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Add Duel / Relay Quick Result Modal */}
            <Modal isOpen={isAddDuelOpen} onClose={() => setIsAddDuelOpen(false)} title={event.type === 'relay' ? "Résultat du Relais" : isMassStart ? "Ajouter Concurrent" : "Ajouter un Duel"}>
                {event.type === 'relay' ? (
                    <div className="space-y-4 text-center">
                        <h3 className="text-lg font-bold mb-4">Qui a gagné le relais ?</h3>
                        <div className="grid grid-cols-2 gap-4">
                            <button
                                onClick={async () => {
                                    await db.transaction('rw', db.races, async () => {
                                        const team1Races = races?.filter(r => r.teamId === 1) || [];
                                        const team2Races = races?.filter(r => r.teamId === 2) || [];

                                        for (const r of team1Races) {
                                            await db.races.update(r.id!, {
                                                rank: 1,
                                                totalTime: r.totalTime || 1,
                                                splits: { ...r.splits, finish: Date.now() }
                                            });
                                        }
                                        for (const r of team2Races) {
                                            await db.races.update(r.id!, {
                                                rank: 2,
                                                totalTime: r.totalTime || 1,
                                                splits: { ...r.splits, finish: Date.now() }
                                            });
                                        }
                                    });
                                    toast.success("Victoire Équipe 1 enregistrée 🏆");
                                    setIsAddDuelOpen(false);
                                }}
                                className="p-6 bg-blue-600 hover:bg-blue-500 rounded-xl font-bold text-xl shadow-lg transition-transform hover:scale-105"
                            >
                                ÉQUIPE 1
                            </button>

                            <button
                                onClick={async () => {
                                    await db.transaction('rw', db.races, async () => {
                                        const team1Races = races?.filter(r => r.teamId === 1) || [];
                                        const team2Races = races?.filter(r => r.teamId === 2) || [];

                                        for (const r of team2Races) {
                                            await db.races.update(r.id!, {
                                                rank: 1,
                                                totalTime: r.totalTime || 1,
                                                splits: { ...r.splits, finish: Date.now() }
                                            });
                                        }
                                        for (const r of team1Races) {
                                            await db.races.update(r.id!, {
                                                rank: 2,
                                                totalTime: r.totalTime || 1,
                                                splits: { ...r.splits, finish: Date.now() }
                                            });
                                        }
                                    });
                                    toast.success("Victoire Équipe 2 enregistrée 🏆");
                                    setIsAddDuelOpen(false);
                                }}
                                className="p-6 bg-emerald-600 hover:bg-emerald-500 rounded-xl font-bold text-xl shadow-lg transition-transform hover:scale-105"
                            >
                                ÉQUIPE 2
                            </button>
                        </div>
                        <p className="text-slate-400 text-sm mt-4">
                            Note : Cela attribuera automatiquement la victoire et les points à tous les membres de l'équipe gagnante.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-400 mb-1">Concurrent 1</label>
                            <select
                                value={newDuelP1}
                                onChange={e => setNewDuelP1(Number(e.target.value))}
                                className="w-full px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-white font-medium focus:outline-none focus:border-blue-500"
                            >
                                <option value="">Sélectionner...</option>
                                {competitors?.map(c => (
                                    <option key={c.id} value={c.id}>{getFirstName(c.name)}</option>
                                ))}
                            </select>
                        </div>

                        {!isMassStart && (
                            <>
                                <div className="flex items-center justify-center text-slate-500 font-bold text-sm uppercase">VS</div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-400 mb-1">Concurrent 2 (Optionnel)</label>
                                    <select
                                        value={newDuelP2}
                                        onChange={e => setNewDuelP2(Number(e.target.value))}
                                        className="w-full px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-white font-medium focus:outline-none focus:border-blue-500"
                                    >
                                        <option value="">Solo</option>
                                        {competitors?.filter(c => c.id !== newDuelP1).map(c => (
                                            <option key={c.id} value={c.id}>{getFirstName(c.name)}</option>
                                        ))}
                                    </select>
                                </div>
                            </>
                        )}

                        <button
                            onClick={handleAddDuel}
                            disabled={!newDuelP1}
                            className="w-full mt-4 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold transition-all shadow-lg shadow-blue-900/20"
                        >
                            {isMassStart ? 'Ajouter' : 'Créer le duel'}
                        </button>
                    </div>
                )}
            </Modal>
        </div>
    );
};
