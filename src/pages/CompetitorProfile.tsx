import { useState, useMemo, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type BiathlonEvent, type Race } from '../db/db';
import {
    ArrowLeft,
    Trophy,
    Target,
    Timer,
    Medal,
    Snowflake,
    Globe,
    Award,
    Crown,
    Sparkles,
    MapPin,
    Zap,
    Flame,
    Brain,
    Crosshair,
    TrendingUp,
    TrendingDown,
    Minus,
    Swords,
    Gauge,
    Activity,
    ChevronRight,
    Calendar,
    CheckCircle2,
    Pencil,
    Check,
    X
} from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { useLocation } from '../context/LocationContext';
import { computeAllGlobes, getEventPoints, type CompetitorGlobeStats } from '../utils/globes';
import { getFirstName } from '../utils/formatName';
import { getShootingPosture, isIndividualLike } from '../utils/raceRules';
import { goBack } from '../utils/navigation';
import { getCachedAiAnalysis, type AthleteAiProfile } from '../utils/aiEngine';
import { computeBibCarries, type BibHistoryBySeason, type CompetitorBibSummary } from '../utils/bibs';
import { CompetitorShootingAnalysis } from '../components/CompetitorShootingAnalysis';
import { CompetitorClutchCard } from '../components/CompetitorClutchCard';
import { CompetitorTrophyRoom } from '../components/CompetitorTrophyRoom';
import { GrosGlobePodiumTrophySvg } from '../components/TrophyArtworks';

interface ComputedRaceMetrics {
    race: Race;
    event: BiathlonEvent;
    year: number;
    location: string;
    discipline: string;
    rank: number;
    participants: number;
    winnerTime: number;
    gapToWinner: number;
    points: number;
    proneHits: number;
    proneShots: number;
    standHits: number;
    standShots: number;
    totalHits: number;
    totalShots: number;
    errors: number;
    cleanStages: number; // number of 5/5 stages
    isCleanRace: boolean;
    laps: number[]; // ms per lap
    expectedLaps: number;
    skiTime: number | null; // pure ski time in ms
    avgLapTime: number | null;
    fastestLap: { lapIndex: number; time: number } | null;
    rangeTime: number | null; // total time spent at range (incl. penalty loops in sprint/pursuit)
    rangeVisits: number;
    skiRankInEvent: number | null;
    skiFieldSize: number;
}

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    short_sprint: 'Sprint Court',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    short_individual: 'Individuel Court',
    relay: 'Relais',
};

const DISCIPLINE_STYLES: Record<string, { badge: string; text: string; border: string; bg: string }> = {
    sprint: {
        badge: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
        text: 'text-blue-400',
        border: 'border-blue-500/30',
        bg: 'from-blue-500/15 via-slate-900/80 to-slate-900/60',
    },
    short_sprint: {
        badge: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
        text: 'text-sky-400',
        border: 'border-sky-500/30',
        bg: 'from-sky-500/15 via-slate-900/80 to-slate-900/60',
    },
    pursuit: {
        badge: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
        text: 'text-purple-400',
        border: 'border-purple-500/30',
        bg: 'from-purple-500/15 via-slate-900/80 to-slate-900/60',
    },
    individual: {
        badge: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
        text: 'text-amber-400',
        border: 'border-amber-500/30',
        bg: 'from-amber-500/15 via-slate-900/80 to-slate-900/60',
    },
    short_individual: {
        badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
        text: 'text-cyan-400',
        border: 'border-cyan-500/30',
        bg: 'from-cyan-500/15 via-slate-900/80 to-slate-900/60',
    },
    relay: {
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        text: 'text-emerald-400',
        border: 'border-emerald-500/30',
        bg: 'from-emerald-500/15 via-slate-900/80 to-slate-900/60',
    },
};

function formatClock(ms?: number | null): string {
    if (!ms || ms <= 0 || !isFinite(ms)) return '—';
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0
        ? `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`
        : `${secs}.${tenths}s`;
}

function formatSec(ms?: number | null): string {
    if (!ms || ms <= 0 || !isFinite(ms)) return '—';
    return `${(ms / 1000).toFixed(1)}s`;
}

/**
 * Timestamp-safe extraction of laps, pure ski time, and range time.
 * Works identically for live-chronometer races (absolute Unix ms) and manually entered races (relative ms).
 */
function extractSkiSplits(race: Race, event: BiathlonEvent) {
    const s = race.splits;
    const disc = event.type || 'sprint';
    const isIndividual = isIndividualLike(disc);
    const expectedLaps = isIndividual ? 5 : 3;

    if (!s || disc === 'relay') {
        return { laps: [] as number[], expectedLaps, skiTime: null, avgLapTime: null, fastestLap: null, rangeTime: null, rangeVisits: 0 };
    }

    const startVal = s.start || 0;
    const finishVal = s.finish || race.totalTime || 0;
    const totalDuration =
        s.finish !== undefined && (s.finish > 1e12) === (startVal > 1e12)
            ? s.finish - startVal
            : race.totalTime || finishVal;

    const validLap = (v: number | null): number | null =>
        v !== null && v > 10000 && v < 3600000 ? v : null;

    const validShoot = (a?: number, b?: number): number | null =>
        a !== undefined && b !== undefined && b > a && b - a > 3000 && b - a < 600000 ? b - a : null;

    const rawLaps: (number | null)[] = [];
    const shootDurs: number[] = [];

    const l1 = s.lap1 !== undefined && s.lap1 > startVal ? s.lap1 - startVal : null;
    rawLaps.push(validLap(l1));

    const sh1 = validShoot(s.lap1, s.shoot1);
    if (sh1 !== null) shootDurs.push(sh1);

    const l2 = s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1 ? s.lap2 - s.shoot1 : null;
    rawLaps.push(validLap(l2));

    const sh2 = validShoot(s.lap2, s.shoot2);
    if (sh2 !== null) shootDurs.push(sh2);

    let lastShoot: number | undefined = s.shoot2;

    if (isIndividual) {
        const l3 = s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2 ? s.lap3 - s.shoot2 : null;
        rawLaps.push(validLap(l3));

        const sh3 = validShoot(s.lap3, s.shoot3);
        if (sh3 !== null) shootDurs.push(sh3);

        const l4 = s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3 ? s.lap4 - s.shoot3 : null;
        rawLaps.push(validLap(l4));

        const sh4 = validShoot(s.lap4, s.shoot4);
        if (sh4 !== null) shootDurs.push(sh4);

        lastShoot = s.shoot4;
    }

    // Final lap (Lap 3 in sprint/pursuit, Lap 5 in individual)
    let lastLap: number | null = null;
    if (lastShoot !== undefined) {
        if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) {
            lastLap = s.finish - lastShoot;
        } else if (lastShoot < 1e12 && totalDuration > lastShoot) {
            lastLap = totalDuration - lastShoot;
        } else if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime && startVal + race.totalTime > lastShoot) {
            lastLap = startVal + race.totalTime - lastShoot;
        }
    }
    rawLaps.push(validLap(lastLap));

    const cleanLaps = rawLaps.filter((x): x is number => x !== null);
    const hasAllLaps = cleanLaps.length === expectedLaps;
    const rangeTime = shootDurs.length > 0 ? shootDurs.reduce((a, b) => a + b, 0) : null;

    let skiTime: number | null = null;
    if (hasAllLaps) {
        skiTime = cleanLaps.reduce((a, b) => a + b, 0);
    } else if (rangeTime !== null && shootDurs.length >= 2 && totalDuration > rangeTime) {
        // Fallback when partial splits exist
        const fallbackSki = totalDuration - rangeTime;
        if (fallbackSki > 20000) skiTime = fallbackSki;
    }

    const avgLapTime = cleanLaps.length > 0
        ? cleanLaps.reduce((a, b) => a + b, 0) / cleanLaps.length
        : null;

    let fastestLap: { lapIndex: number; time: number } | null = null;
    rawLaps.forEach((t, idx) => {
        if (t !== null && (!fastestLap || t < fastestLap.time)) {
            fastestLap = { lapIndex: idx + 1, time: t };
        }
    });

    return {
        laps: hasAllLaps ? cleanLaps : [],
        expectedLaps,
        skiTime,
        avgLapTime,
        fastestLap,
        rangeTime,
        rangeVisits: shootDurs.length,
    };
}

export const CompetitorProfile = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const compId = Number(id);
    const { location: activeLocation } = useLocation();

    const initialTab = (searchParams.get('tab') as 'profile' | 'ski' | 'palmares' | 'trophies' | 'shooting') || 'profile';
    const [selectedLocation, setSelectedLocation] = useState<string>(activeLocation);
    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
    const [activeTab, setActiveTab] = useState<'profile' | 'ski' | 'palmares' | 'trophies' | 'shooting'>(initialTab);
    const [isEditingName, setIsEditingName] = useState(false);
    const [editedName, setEditedName] = useState('');
    const [isSavingName, setIsSavingName] = useState(false);

    const selectTab = (tab: 'profile' | 'ski' | 'palmares' | 'trophies' | 'shooting') => {
        setActiveTab(tab);
        const next = new URLSearchParams(searchParams);
        if (tab === 'profile') next.delete('tab');
        else next.set('tab', tab);
        setSearchParams(next, { replace: true });
    };

    useEffect(() => {
        const paramTab = searchParams.get('tab') as 'profile' | 'ski' | 'palmares' | 'trophies' | 'shooting' | null;
        if (paramTab) setActiveTab(paramTab);
    }, [searchParams]);

    useEffect(() => {
        setSelectedYear('all');
        setIsEditingName(false);
    }, [compId]);

    const competitor = useLiveQuery(() => db.competitors.get(compId), [compId]);
    const allCompetitors = useLiveQuery(() => db.competitors.toArray());
    const allRacesInDb = useLiveQuery(() => db.races.toArray());
    const allEventsGlobal = useLiveQuery(() => db.events.toArray());

    const compMap = useMemo(() => {
        const m = new Map<number, string>();
        allCompetitors?.forEach(c => {
            if (c.id !== undefined) m.set(c.id, c.name);
        });
        return m;
    }, [allCompetitors]);

    const globesResult = useMemo(() => {
        if (!allCompetitors || !allEventsGlobal || !allRacesInDb) return null;
        return computeAllGlobes(allCompetitors, allEventsGlobal, allRacesInDb);
    }, [allCompetitors, allEventsGlobal, allRacesInDb]);

    const globeStats = globesResult?.getCompetitorStats(compId);

    const globalBibs = useMemo(() => {
        if (!allEventsGlobal || !allRacesInDb) return null;
        return computeBibCarries(allEventsGlobal, allRacesInDb);
    }, [allEventsGlobal, allRacesInDb]);

    const competitorBibTotals = globalBibs?.totalsByCompetitor.get(compId);

    const aiProfile = useMemo<AthleteAiProfile | null>(() => {
        if (!allCompetitors || !allEventsGlobal || !allRacesInDb || allRacesInDb.length === 0) return null;
        const cached = getCachedAiAnalysis(allCompetitors, allEventsGlobal, allRacesInDb);
        return cached.analysis.allProfiles.find(p => p.id === compId) || null;
    }, [allCompetitors, allEventsGlobal, allRacesInDb, compId]);

    // Enrich ALL completed races of this athlete across all sites
    const allAthleteMetrics = useMemo<ComputedRaceMetrics[]>(() => {
        if (!allEventsGlobal || !allRacesInDb) return [];

        const eventMap = new Map<number, BiathlonEvent>();
        allEventsGlobal.forEach(e => {
            if (e.id !== undefined) eventMap.set(e.id, e);
        });

        // Pre-group completed races by eventId for fast rank & ski-rank lookups
        const racesByEvent = new Map<number, Race[]>();
        allRacesInDb.forEach(r => {
            if (r.totalTime !== undefined) {
                const list = racesByEvent.get(r.eventId) || [];
                list.push(r);
                racesByEvent.set(r.eventId, list);
            }
        });

        // Precompute ski rankings per event
        const skiRankingByEvent = new Map<number, Map<number, { rank: number; fieldSize: number }>>();
        racesByEvent.forEach((evRaces, evId) => {
            const ev = eventMap.get(evId);
            if (!ev || ev.type === 'relay') return;
            const withSki = evRaces
                .map(r => ({ raceId: r.id!, ski: extractSkiSplits(r, ev).skiTime }))
                .filter((x): x is { raceId: number; ski: number } => x.ski !== null && x.ski > 0)
                .sort((a, b) => a.ski - b.ski);
            const map = new Map<number, { rank: number; fieldSize: number }>();
            withSki.forEach((item, idx) => {
                map.set(item.raceId, { rank: idx + 1, fieldSize: withSki.length });
            });
            skiRankingByEvent.set(evId, map);
        });

        const athleteRaces = allRacesInDb.filter(r => r.competitorId === compId && r.totalTime !== undefined);

        const metrics: ComputedRaceMetrics[] = [];

        athleteRaces.forEach(race => {
            const event = eventMap.get(race.eventId);
            if (!event) return;

            const disc = event.type || 'sprint';
            const loc = event.location || 'Feucherolles';
            const year = new Date(event.date).getFullYear();

            const evRaces = [...(racesByEvent.get(race.eventId) || [])];
            if (disc !== 'relay') {
                evRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
            } else {
                evRaces.sort((a, b) => (a.rank || 99) - (b.rank || 99));
            }

            const idx = evRaces.findIndex(r => r.id === race.id);
            const rank = disc === 'relay' && race.rank ? race.rank : idx + 1;
            const winnerTime = evRaces[0]?.totalTime || race.totalTime || 0;
            const gapToWinner = Math.max(0, (race.totalTime || 0) - winnerTime);
            const points = getEventPoints(event, rank);

            // Shooting
            let proneShots = 0, proneHits = 0;
            let standShots = 0, standHits = 0;
            let cleanStages = 0;

            if (disc !== 'relay') {
                const addSt = (stNum: 1 | 2 | 3 | 4, sh?: { errors: number }) => {
                    if (!sh) return;
                    if (sh.errors === 0) cleanStages++;
                    if (getShootingPosture(event, stNum) === 'prone') {
                        proneShots += 5;
                        proneHits += 5 - sh.errors;
                    } else {
                        standShots += 5;
                        standHits += 5 - sh.errors;
                    }
                };
                addSt(1, race.shooting1);
                addSt(2, race.shooting2);
                if (isIndividualLike(disc)) {
                    addSt(3, race.shooting3);
                    addSt(4, race.shooting4);
                }
            }

            const totalShots = proneShots + standShots;
            const totalHits = proneHits + standHits;
            const errors = totalShots - totalHits;
            const isCleanRace = totalShots > 0 && errors === 0;

            const splitsInfo = extractSkiSplits(race, event);
            const skiRankEntry = race.id !== undefined ? skiRankingByEvent.get(race.eventId)?.get(race.id) : undefined;

            metrics.push({
                race,
                event,
                year,
                location: loc,
                discipline: disc,
                rank,
                participants: evRaces.length,
                winnerTime,
                gapToWinner,
                points,
                proneHits,
                proneShots,
                standHits,
                standShots,
                totalHits,
                totalShots,
                errors,
                cleanStages,
                isCleanRace,
                laps: splitsInfo.laps,
                expectedLaps: splitsInfo.expectedLaps,
                skiTime: splitsInfo.skiTime,
                avgLapTime: splitsInfo.avgLapTime,
                fastestLap: splitsInfo.fastestLap,
                rangeTime: splitsInfo.rangeTime,
                rangeVisits: splitsInfo.rangeVisits,
                skiRankInEvent: skiRankEntry?.rank ?? null,
                skiFieldSize: skiRankEntry?.fieldSize ?? 0,
            });
        });

        return metrics.sort((a, b) => new Date(b.event.date).getTime() - new Date(a.event.date).getTime());
    }, [allEventsGlobal, allRacesInDb, compId]);

    // Available locations where this athlete raced (always include activeLocation so selector stays clear)
    const availableLocations = useMemo(() => {
        const set = new Set<string>([activeLocation]);
        allAthleteMetrics.forEach(m => set.add(m.location));
        return Array.from(set);
    }, [allAthleteMetrics, activeLocation]);

    // Metrics filtered by selectedLocation
    const locationScopedMetrics = useMemo(() => {
        if (selectedLocation === 'all') return allAthleteMetrics;
        return allAthleteMetrics.filter(m => m.location === selectedLocation);
    }, [allAthleteMetrics, selectedLocation]);

    // Available years in selectedLocation
    const availableYears = useMemo(() => {
        return Array.from(new Set(locationScopedMetrics.map(m => m.year).filter(y => !isNaN(y)))).sort((a, b) => b - a);
    }, [locationScopedMetrics]);

    // Final filtered metrics (location + year)
    const filteredMetrics = useMemo(() => {
        if (selectedYear === 'all') return locationScopedMetrics;
        return locationScopedMetrics.filter(m => m.year === selectedYear);
    }, [locationScopedMetrics, selectedYear]);

    // Head-to-head rivals in current filter scope
    const headToHeadRivals = useMemo(() => {
        if (!allRacesInDb || filteredMetrics.length === 0) return [];
        const h2h = new Map<number, { wins: number; losses: number; races: number }>();

        filteredMetrics.forEach(m => {
            if (m.discipline === 'relay') return;
            const evRaces = allRacesInDb
                .filter(r => r.eventId === m.event.id && r.totalTime !== undefined)
                .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
            const myTime = m.race.totalTime || 0;
            evRaces.forEach(opp => {
                if (opp.competitorId === compId) return;
                const entry = h2h.get(opp.competitorId) || { wins: 0, losses: 0, races: 0 };
                entry.races += 1;
                if (myTime < (opp.totalTime || Infinity)) entry.wins += 1;
                else if (myTime > (opp.totalTime || 0)) entry.losses += 1;
                h2h.set(opp.competitorId, entry);
            });
        });

        return Array.from(h2h.entries())
            .map(([oppId, stats]) => ({
                oppId,
                firstName: getFirstName(compMap.get(oppId) || `Athlète #${oppId}`),
                ...stats,
                winRate: stats.races > 0 ? Math.round((stats.wins / stats.races) * 100) : 0,
            }))
            .sort((a, b) => b.races - a.races || b.wins - a.wins)
            .slice(0, 4);
    }, [allRacesInDb, filteredMetrics, compId, compMap]);

    if (!competitor || !allRacesInDb || !allEventsGlobal) return null;

    const initials = competitor.name
        .trim()
        .split(/\s+/)
        .map(p => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    const handleLocationChange = (loc: string) => {
        setSelectedLocation(loc);
        setSelectedYear('all');
    };

    const startEditingName = () => {
        setEditedName(competitor.name);
        setIsEditingName(true);
    };

    const cancelEditingName = () => {
        setIsEditingName(false);
        setEditedName('');
    };

    const handleSaveName = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        const trimmed = editedName.trim();
        if (!trimmed) {
            toast.error('Le nom ne peut pas être vide');
            return;
        }
        if (trimmed === competitor.name) {
            setIsEditingName(false);
            return;
        }
        const duplicate = allCompetitors?.some(
            c => c.id !== compId && c.name.trim().toLowerCase() === trimmed.toLowerCase()
        );
        if (duplicate) {
            toast.error('Un concurrent porte déjà ce nom');
            return;
        }
        try {
            setIsSavingName(true);
            await db.competitors.update(compId, { name: trimmed });
            toast.success('Nom modifié avec succès');
            setIsEditingName(false);
        } catch {
            toast.error('Erreur lors de la modification du nom');
        } finally {
            setIsSavingName(false);
        }
    };

    const scopeLabel = selectedLocation === 'all' ? 'Tous les sites' : selectedLocation;

    return (
        <div className="space-y-8 pb-8">
            {/* ATHLETE HERO HEADER */}
            <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/95 via-slate-900/80 to-blue-950/50 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl" />
                {globeStats && globeStats.grosGlobesCount > 0 && (
                    <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-amber-500/10 blur-3xl" />
                )}

                <div className="relative space-y-6">
                    {/* Top Row: Back + Identity + Tabs */}
                    <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
                        <div className="flex items-start sm:items-center gap-4">
                            <button
                                onClick={() => goBack(navigate, '/competitors')}
                                className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors shrink-0 mt-1 sm:mt-0"
                                title="Retour"
                            >
                                <ArrowLeft className="w-5 h-5" />
                            </button>

                            <div className={clsx(
                                'w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center font-black text-xl sm:text-2xl shrink-0 shadow-lg border',
                                globeStats && globeStats.grosGlobesCount > 0
                                    ? 'bg-gradient-to-br from-amber-400 via-yellow-500 to-amber-600 text-slate-950 border-amber-300/60 shadow-amber-500/20'
                                    : 'bg-gradient-to-br from-blue-500 to-cyan-500 text-white border-blue-400/40 shadow-blue-500/20'
                            )}>
                                {initials}
                            </div>

                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    {isEditingName ? (
                                        <form onSubmit={handleSaveName} className="flex items-center gap-2">
                                            <input
                                                type="text"
                                                value={editedName}
                                                onChange={(e) => setEditedName(e.target.value)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Escape') cancelEditingName();
                                                }}
                                                autoFocus
                                                disabled={isSavingName}
                                                placeholder="Nom complet du joueur"
                                                className="px-3 py-1.5 rounded-xl bg-slate-950/90 border border-blue-400/60 text-white text-xl sm:text-2xl font-bold focus:outline-none focus:ring-2 focus:ring-blue-500/50 w-56 sm:w-72"
                                            />
                                            <button
                                                type="submit"
                                                disabled={isSavingName}
                                                title="Enregistrer"
                                                className="p-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold transition-colors disabled:opacity-50"
                                            >
                                                <Check className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={cancelEditingName}
                                                disabled={isSavingName}
                                                title="Annuler"
                                                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        </form>
                                    ) : (
                                        <div className="flex items-center gap-2">
                                            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                                                {competitor.name}
                                            </h1>
                                            <button
                                                type="button"
                                                onClick={startEditingName}
                                                title="Modifier le nom du joueur"
                                                className="p-1.5 rounded-xl bg-white/5 hover:bg-blue-500/20 border border-white/10 hover:border-blue-400/40 text-slate-400 hover:text-blue-300 transition-all"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                        </div>
                                    )}
                                    {globeStats && globeStats.grosGlobesCount > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                            <Crown className="w-3.5 h-3.5 text-amber-400" />
                                            {globeStats.grosGlobesCount} Gros Globe{globeStats.grosGlobesCount > 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {globeStats && globeStats.petitsGlobesCount > 0 && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                                            <Globe className="w-3.5 h-3.5 text-cyan-400" />
                                            {globeStats.petitsGlobesCount} Petit{globeStats.petitsGlobesCount > 1 ? 's' : ''} Globe{globeStats.petitsGlobesCount > 1 ? 's' : ''}
                                        </span>
                                    )}
                                    {aiProfile && (
                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-violet-500/15 text-violet-300 border border-violet-500/30">
                                            <span>{aiProfile.archetypeEmoji}</span>
                                            <span>{aiProfile.archetype}</span>
                                        </span>
                                    )}
                                </div>
                                <p className="text-slate-400 text-sm mt-1">
                                    {activeTab === 'palmares'
                                        ? 'Palmarès complet des Globes de Cristal et classements annuels'
                                        : activeTab === 'trophies'
                                            ? 'Salle des Trophées personnelle · Globes de Cristal, Coupes par site, Médailles & Exploits'
                                            : activeTab === 'shooting'
                                                ? 'Analyse complète du tir · Balle par balle (dès le 17/12/2026), par lieu & par épreuve'
                                                : activeTab === 'ski'
                                                    ? `Télémétrie & vitesse de ski · ${scopeLabel}${selectedYear !== 'all' ? ` · ${selectedYear}` : ''}`
                                                    : `Fiche athlète & statistiques · ${scopeLabel}${selectedYear !== 'all' ? ` · ${selectedYear}` : ''}`}
                                </p>
                            </div>
                        </div>

                        {/* Main Navigation Tabs */}
                        <div className="flex flex-wrap bg-slate-950/70 p-1.5 rounded-2xl border border-white/10 w-fit">
                            <button
                                onClick={() => selectTab('profile')}
                                className={clsx(
                                    'px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2',
                                    activeTab === 'profile'
                                        ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-600/25'
                                        : 'text-slate-400 hover:text-white'
                                )}
                            >
                                <Activity className="w-4 h-4" />
                                <span>Profil</span>
                            </button>
                            <button
                                onClick={() => selectTab('ski')}
                                className={clsx(
                                    'px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2',
                                    activeTab === 'ski'
                                        ? 'bg-gradient-to-r from-cyan-500 to-sky-500 text-slate-950 font-black shadow-lg shadow-cyan-500/25'
                                        : 'text-slate-400 hover:text-cyan-300'
                                )}
                            >
                                <Snowflake className="w-4 h-4" />
                                <span>Temps de Ski</span>
                            </button>
                            <button
                                onClick={() => selectTab('palmares')}
                                className={clsx(
                                    'px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2',
                                    activeTab === 'palmares'
                                        ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black shadow-lg shadow-amber-500/25'
                                        : 'text-slate-400 hover:text-amber-300'
                                )}
                            >
                                <Trophy className="w-4 h-4" />
                                <span>Palmarès & Globes</span>
                            </button>
                            <button
                                onClick={() => selectTab('trophies')}
                                className={clsx(
                                    'px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2',
                                    activeTab === 'trophies'
                                        ? 'bg-gradient-to-r from-yellow-400 via-amber-400 to-orange-400 text-slate-950 font-black shadow-lg shadow-yellow-500/25'
                                        : 'text-slate-400 hover:text-yellow-300'
                                )}
                            >
                                <Crown className="w-4 h-4" />
                                <span>Vitrine Trophées</span>
                            </button>
                            <button
                                onClick={() => selectTab('shooting')}
                                className={clsx(
                                    'px-4 py-2 rounded-xl text-sm font-bold transition-all flex items-center gap-2',
                                    activeTab === 'shooting'
                                        ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-slate-950 font-black shadow-lg shadow-emerald-500/25'
                                        : 'text-slate-400 hover:text-emerald-300'
                                )}
                            >
                                <Target className="w-4 h-4" />
                                <span>Analyse Tir</span>
                            </button>
                        </div>
                    </div>

                    {/* Filter Bar (Location + Year) for Profile & Ski tabs */}
                    {activeTab !== 'palmares' && activeTab !== 'trophies' && activeTab !== 'shooting' && (
                        <div className="pt-4 border-t border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-3">
                            {/* Location Selector */}
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1.5 flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-blue-400" />
                                    Site :
                                </span>
                                <button
                                    onClick={() => handleLocationChange('all')}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                        selectedLocation === 'all'
                                            ? 'bg-blue-500/20 text-blue-200 border-blue-400/50'
                                            : 'bg-white/5 text-slate-400 border-white/5 hover:text-white hover:bg-white/10'
                                    )}
                                >
                                    Tous les sites
                                </button>
                                {availableLocations.map(loc => (
                                    <button
                                        key={loc}
                                        onClick={() => handleLocationChange(loc)}
                                        className={clsx(
                                            'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                            selectedLocation === loc
                                                ? 'bg-blue-600 text-white border-blue-400/50 shadow'
                                                : 'bg-white/5 text-slate-400 border-white/5 hover:text-white hover:bg-white/10'
                                        )}
                                    >
                                        {loc}
                                    </button>
                                ))}
                            </div>

                            {/* Year Selector */}
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1.5 flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                                    Saison :
                                </span>
                                <button
                                    onClick={() => setSelectedYear('all')}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                        selectedYear === 'all'
                                            ? 'bg-white/15 text-white border-white/25'
                                            : 'bg-white/5 text-slate-400 border-white/5 hover:text-white hover:bg-white/10'
                                    )}
                                >
                                    Global
                                </button>
                                {availableYears.map(year => (
                                    <button
                                        key={year}
                                        onClick={() => setSelectedYear(year)}
                                        className={clsx(
                                            'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                            selectedYear === year
                                                ? 'bg-white/15 text-white border-white/25'
                                                : 'bg-white/5 text-slate-400 border-white/5 hover:text-white hover:bg-white/10'
                                        )}
                                    >
                                        {year}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </section>

            {/* TAB CONTENT */}
            {activeTab === 'profile' ? (
                <div className="space-y-8">
                    <CompetitorOverviewTab
                        compId={compId}
                        metrics={filteredMetrics}
                        aiProfile={aiProfile}
                        headToHeadRivals={headToHeadRivals}
                        showLocationBadge={selectedLocation === 'all'}
                        scopeLabel={scopeLabel}
                        navigate={navigate}
                        onOpenSkiTab={() => selectTab('ski')}
                    />
                    <CompetitorClutchCard
                        compId={compId}
                        allEvents={allEventsGlobal || []}
                        allRaces={allRacesInDb || []}
                    />
                </div>
            ) : activeTab === 'ski' ? (
                <SkiAnalysisView
                    compId={compId}
                    metrics={filteredMetrics}
                    showLocationBadge={selectedLocation === 'all'}
                    scopeLabel={scopeLabel}
                    navigate={navigate}
                />
            ) : activeTab === 'trophies' ? (
                <CompetitorTrophyRoom
                    compId={compId}
                    competitorName={competitor.name}
                    allEvents={allEventsGlobal || []}
                    allRaces={allRacesInDb || []}
                    globeStats={globeStats}
                    bibTotals={competitorBibTotals}
                    navigate={navigate}
                />
            ) : activeTab === 'shooting' ? (
                <CompetitorShootingAnalysis
                    compId={compId}
                    competitorName={competitor.name}
                    allEvents={allEventsGlobal || []}
                    allRaces={allRacesInDb || []}
                />
            ) : (
                <CompetitorPalmaresView
                    competitor={competitor}
                    globeStats={globeStats}
                    bibTotals={competitorBibTotals}
                    bibsBySeason={globalBibs?.bySeason}
                    navigate={navigate}
                />
            )}
        </div>
    );
};

/* ============================================================================
 * TAB 1: PROFIL (OVERVIEW)
 * ==========================================================================*/
const CompetitorOverviewTab = ({
    compId,
    metrics,
    aiProfile,
    headToHeadRivals,
    showLocationBadge,
    scopeLabel,
    navigate,
    onOpenSkiTab,
}: {
    compId: number;
    metrics: ComputedRaceMetrics[];
    aiProfile: AthleteAiProfile | null;
    headToHeadRivals: { oppId: number; firstName: string; wins: number; losses: number; races: number; winRate: number }[];
    showLocationBadge: boolean;
    scopeLabel: string;
    navigate: any;
    onOpenSkiTab: () => void;
}) => {
    const [historyDiscFilter, setHistoryDiscFilter] = useState<string>('all');

    const summary = useMemo(() => {
        const totalRaces = metrics.length;
        const wins = metrics.filter(m => m.rank === 1).length;
        const podiums = metrics.filter(m => m.rank > 0 && m.rank <= 3).length;
        const totalPoints = metrics.reduce((acc, m) => acc + m.points, 0);
        const avgRank = totalRaces > 0
            ? metrics.reduce((acc, m) => acc + m.rank, 0) / totalRaces
            : null;
        const bestRank = totalRaces > 0 ? Math.min(...metrics.map(m => m.rank)) : null;

        let proneShots = 0, proneHits = 0;
        let standShots = 0, standHits = 0;
        let cleanRaces = 0;
        let cleanStages = 0;
        let totalRangeMs = 0;
        let totalRangeVisits = 0;
        let bestTime = Infinity;
        let bestTimeEvent = '';
        let bestSkiTime = Infinity;

        const nonRelayRaces = metrics.filter(m => m.discipline !== 'relay');

        metrics.forEach(m => {
            proneShots += m.proneShots;
            proneHits += m.proneHits;
            standShots += m.standShots;
            standHits += m.standHits;
            if (m.isCleanRace) cleanRaces += 1;
            cleanStages += m.cleanStages;

            if (m.rangeTime && m.rangeVisits > 0) {
                totalRangeMs += m.rangeTime;
                totalRangeVisits += m.rangeVisits;
            }
            if (m.race.totalTime && m.race.totalTime < bestTime && m.discipline !== 'relay') {
                bestTime = m.race.totalTime;
                bestTimeEvent = m.event.name;
            }
            if (m.skiTime && m.skiTime < bestSkiTime) {
                bestSkiTime = m.skiTime;
            }
        });

        const totalShots = proneShots + standShots;
        const totalHits = proneHits + standHits;
        const totalErrors = totalShots - totalHits;
        const pronePct = proneShots > 0 ? (proneHits / proneShots) * 100 : 0;
        const standPct = standShots > 0 ? (standHits / standShots) * 100 : 0;
        const totalPct = totalShots > 0 ? (totalHits / totalShots) * 100 : 0;
        const avgErrorsPerRace = nonRelayRaces.length > 0 ? totalErrors / nonRelayRaces.length : null;
        const avgRangePerVisit = totalRangeVisits > 0 ? totalRangeMs / totalRangeVisits : null;

        // Per-discipline breakdown
        const byDisc = (['sprint', 'pursuit', 'individual', 'relay'] as const)
            .map(disc => {
                const list = metrics.filter(m => m.discipline === disc);
                if (list.length === 0) return null;
                const dWins = list.filter(m => m.rank === 1).length;
                const dPodiums = list.filter(m => m.rank <= 3).length;
                const dPts = list.reduce((a, b) => a + b.points, 0);
                const dAvgRank = list.reduce((a, b) => a + b.rank, 0) / list.length;
                const dHits = list.reduce((a, b) => a + b.totalHits, 0);
                const dShots = list.reduce((a, b) => a + b.totalShots, 0);
                const dBest = Math.min(...list.map(m => m.race.totalTime || Infinity));
                return {
                    disc,
                    races: list.length,
                    wins: dWins,
                    podiums: dPodiums,
                    points: dPts,
                    avgRank: dAvgRank,
                    shootPct: dShots > 0 ? (dHits / dShots) * 100 : null,
                    bestTime: dBest,
                };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);

        return {
            totalRaces,
            wins,
            podiums,
            podiumRate: totalRaces > 0 ? Math.round((podiums / totalRaces) * 100) : 0,
            winRate: totalRaces > 0 ? Math.round((wins / totalRaces) * 100) : 0,
            totalPoints,
            avgRank,
            bestRank,
            proneShots,
            proneHits,
            pronePct,
            standShots,
            standHits,
            standPct,
            totalShots,
            totalHits,
            totalPct,
            cleanRaces,
            cleanStages,
            avgErrorsPerRace,
            avgRangePerVisit,
            bestTime,
            bestTimeEvent,
            bestSkiTime,
            byDisc,
        };
    }, [metrics]);

    const historyDisciplines = useMemo(
        () => Array.from(new Set(metrics.map(m => m.discipline))),
        [metrics]
    );

    const visibleHistory = useMemo(
        () => historyDiscFilter === 'all' ? metrics : metrics.filter(m => m.discipline === historyDiscFilter),
        [metrics, historyDiscFilter]
    );

    return (
        <div className="space-y-8">
            {/* 4 GRADIENT KPI CARDS (matching Palmarès & Globes style) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Courses & Points */}
                <div className="p-6 rounded-3xl border border-blue-500/35 bg-gradient-to-br from-blue-500/20 via-slate-900/80 to-slate-900/60 shadow-xl shadow-blue-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-blue-400">Activité</span>
                        <Medal className="w-6 h-6 text-blue-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-4xl font-black text-blue-300 font-mono">{summary.totalRaces}</div>
                        <div className="text-sm font-bold text-white mt-0.5">
                            Course{summary.totalRaces > 1 ? 's' : ''} disputée{summary.totalRaces > 1 ? 's' : ''}
                        </div>
                    </div>
                    <div className="text-[11px] text-blue-200/75 flex items-center justify-between">
                        <span>{summary.totalPoints} pts accumulés</span>
                        {summary.avgRank !== null && (
                            <span className="font-mono font-bold text-blue-300">Moy. #{summary.avgRank.toFixed(1)}</span>
                        )}
                    </div>
                </div>

                {/* Victoires & Podiums */}
                <div className="p-6 rounded-3xl border border-amber-500/40 bg-gradient-to-br from-amber-500/20 via-yellow-500/5 to-slate-900/60 shadow-xl shadow-amber-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-400">Palmarès</span>
                        <Trophy className="w-6 h-6 text-yellow-500" />
                    </div>
                    <div className="my-3">
                        <div className="flex items-baseline gap-2">
                            <span className="text-4xl font-black text-amber-300 font-mono">{summary.wins}</span>
                            <span className="text-sm font-bold text-amber-200/80">vict.</span>
                            <span className="text-slate-600">·</span>
                            <span className="text-2xl font-black text-white font-mono">{summary.podiums}</span>
                            <span className="text-xs font-semibold text-slate-300">pod.</span>
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">
                            {summary.podiumRate}% de podiums
                        </div>
                    </div>
                    <div className="text-[11px] text-amber-200/70">
                        {summary.bestRank !== null
                            ? `Meilleur rang : ${summary.bestRank === 1 ? '🥇 1er' : summary.bestRank === 2 ? '🥈 2e' : summary.bestRank === 3 ? '🥉 3e' : `#${summary.bestRank}`}`
                            : 'Aucune course'}
                    </div>
                </div>

                {/* Précision Tir */}
                <div className="p-6 rounded-3xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/20 via-slate-900/80 to-slate-900/60 shadow-xl shadow-emerald-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Tir</span>
                        <Target className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-4xl font-black text-emerald-300 font-mono">
                            {summary.totalShots > 0 ? `${Math.round(summary.totalPct)}%` : '—'}
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">
                            Précision Globale
                        </div>
                    </div>
                    <div className="text-[11px] text-emerald-200/75 flex items-center justify-between">
                        <span>{summary.totalHits}/{summary.totalShots} cibles</span>
                        <span className="font-bold text-emerald-300">{summary.cleanRaces} sans-faute</span>
                    </div>
                </div>

                {/* Meilleur Chrono & Ski */}
                <div
                    onClick={onOpenSkiTab}
                    className="p-6 rounded-3xl border border-purple-500/35 bg-gradient-to-br from-purple-500/20 via-slate-900/80 to-slate-900/60 shadow-xl shadow-purple-500/5 flex flex-col justify-between cursor-pointer hover:border-purple-400/60 transition-all group"
                >
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-purple-400">Chrono</span>
                        <Timer className="w-6 h-6 text-purple-400 group-hover:scale-110 transition-transform" />
                    </div>
                    <div className="my-3">
                        <div className="text-3xl sm:text-4xl font-black text-purple-200 font-mono">
                            {formatClock(summary.bestTime === Infinity ? null : summary.bestTime)}
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5 truncate">
                            Record Personnel
                        </div>
                    </div>
                    <div className="text-[11px] text-purple-200/75 flex items-center justify-between gap-2">
                        <span className="truncate">
                            {summary.bestSkiTime !== Infinity
                                ? `Ski : ${formatClock(summary.bestSkiTime)}`
                                : summary.bestTimeEvent || 'Aucun chrono'}
                        </span>
                        <span className="text-cyan-300 font-bold shrink-0">Ski →</span>
                    </div>
                </div>
            </div>

            {/* AI FORM & INSIGHTS CARD (if available) */}
            {aiProfile && (
                <div className="p-6 rounded-3xl border border-violet-500/35 bg-gradient-to-r from-violet-600/15 via-indigo-950/50 to-slate-900/80 shadow-xl">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                        <div className="space-y-2 flex-1">
                            <div className="flex flex-wrap items-center gap-2.5">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/20 border border-violet-400/40 text-violet-200 text-xs font-black uppercase tracking-wider">
                                    <Brain className="w-3.5 h-3.5 text-violet-300" />
                                    Profil IA
                                </span>
                                <span className={clsx(
                                    'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold border',
                                    aiProfile.trendStatus === 'surging'
                                        ? 'bg-orange-500/20 text-orange-300 border-orange-500/40'
                                        : aiProfile.trendStatus === 'rising'
                                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                            : aiProfile.trendStatus === 'declining'
                                                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                                : 'bg-slate-500/20 text-slate-300 border-slate-500/30'
                                )}>
                                    {aiProfile.trendStatus === 'surging' && <Flame className="w-3.5 h-3.5" />}
                                    {aiProfile.trendStatus === 'rising' && <TrendingUp className="w-3.5 h-3.5" />}
                                    {aiProfile.trendStatus === 'declining' && <TrendingDown className="w-3.5 h-3.5" />}
                                    {aiProfile.trendStatus === 'stable' && <Minus className="w-3.5 h-3.5" />}
                                    {aiProfile.trendStatus === 'surging'
                                        ? 'En feu'
                                        : aiProfile.trendStatus === 'rising'
                                            ? 'En progression'
                                            : aiProfile.trendStatus === 'declining'
                                                ? 'En retrait'
                                                : 'Forme stable'}
                                </span>
                                <span className="text-xs text-slate-400">
                                    {aiProfile.archetypeEmoji} {aiProfile.archetype}
                                </span>
                            </div>

                            <p className="text-sm text-slate-200 leading-relaxed">
                                {aiProfile.aiSummary}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 shrink-0">
                            <div className="px-4 py-3 rounded-2xl bg-black/30 border border-white/10 text-center min-w-[92px]">
                                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Forme</div>
                                <div className="text-2xl font-black font-mono text-violet-300">
                                    {Math.round(aiProfile.formScore)}
                                </div>
                            </div>
                            <div className="px-4 py-3 rounded-2xl bg-black/30 border border-white/10 text-center min-w-[92px]">
                                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Régularité</div>
                                <div className="text-2xl font-black font-mono text-cyan-300">
                                    {Math.round(aiProfile.consistencyScore)}
                                </div>
                            </div>
                            <div className="px-4 py-3 rounded-2xl bg-black/30 border border-white/10 text-center min-w-[92px]">
                                <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">Δ Tir</div>
                                <div className={clsx(
                                    'text-xl font-black font-mono',
                                    aiProfile.shootingDelta > 0.5 ? 'text-emerald-400' : aiProfile.shootingDelta < -0.5 ? 'text-rose-400' : 'text-slate-300'
                                )}>
                                    {aiProfile.shootingDelta >= 0 ? '+' : ''}{aiProfile.shootingDelta.toFixed(1)}%
                                </div>
                            </div>
                            <button
                                onClick={() => navigate('/ai-predictions')}
                                className="px-4 py-3 rounded-2xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-200 hover:text-white text-xs font-bold transition-all flex items-center gap-1.5"
                            >
                                <span>Labo IA</span>
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* SHOOTING ANALYTICS + HEAD-TO-HEAD RIVALS */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Shooting Detailed Panel */}
                <div className="lg:col-span-7 p-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md space-y-6">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                                <Crosshair className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-xl font-black text-white">Analyse Complète du Tir</h2>
                                <p className="text-xs text-slate-400">Précision couché, debout & efficacité au pas de tir</p>
                            </div>
                        </div>
                        {summary.cleanRaces > 0 && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {summary.cleanRaces} sans-faute
                            </span>
                        )}
                    </div>

                    {/* Visual Progress Bars: Prone / Standing / Total */}
                    <div className="space-y-4">
                        {[
                            {
                                label: 'Tir Couché',
                                pct: summary.pronePct,
                                hits: summary.proneHits,
                                shots: summary.proneShots,
                                bar: 'from-blue-500 to-cyan-400',
                                text: 'text-cyan-300',
                            },
                            {
                                label: 'Tir Debout',
                                pct: summary.standPct,
                                hits: summary.standHits,
                                shots: summary.standShots,
                                bar: 'from-purple-500 to-fuchsia-400',
                                text: 'text-purple-300',
                            },
                            {
                                label: 'Total Cumulé',
                                pct: summary.totalPct,
                                hits: summary.totalHits,
                                shots: summary.totalShots,
                                bar: 'from-emerald-500 to-teal-400',
                                text: 'text-emerald-300',
                            },
                        ].map(item => (
                            <div key={item.label} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2">
                                <div className="flex items-center justify-between text-sm">
                                    <span className="font-bold text-slate-200">{item.label}</span>
                                    <div className="flex items-center gap-3">
                                        <span className="text-xs text-slate-400 font-mono">
                                            {item.hits}/{item.shots} cibles
                                        </span>
                                        <span className={clsx('font-mono font-black text-base', item.text)}>
                                            {item.shots > 0 ? `${item.pct.toFixed(1)}%` : '—'}
                                        </span>
                                    </div>
                                </div>
                                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                                    <div
                                        className={clsx('h-full rounded-full bg-gradient-to-r transition-all duration-500', item.bar)}
                                        style={{ width: `${Math.min(100, Math.max(0, item.pct))}%` }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Mini Shooting Stats Footer */}
                    <div className="grid grid-cols-3 gap-3 pt-2">
                        <div className="p-3.5 rounded-2xl bg-black/25 border border-white/5 text-center">
                            <div className="text-xl font-black font-mono text-emerald-300">{summary.cleanStages}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">Tirs à 5/5</div>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-black/25 border border-white/5 text-center">
                            <div className="text-xl font-black font-mono text-amber-300">
                                {summary.avgErrorsPerRace !== null ? summary.avgErrorsPerRace.toFixed(2) : '—'}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">Fautes / course</div>
                        </div>
                        <div className="p-3.5 rounded-2xl bg-black/25 border border-white/5 text-center">
                            <div className="text-xl font-black font-mono text-cyan-300">
                                {formatSec(summary.avgRangePerVisit)}
                            </div>
                            <div className="text-[11px] text-slate-400 mt-0.5">Moy. / passage tir</div>
                        </div>
                    </div>
                </div>

                {/* Head-to-Head Rivals */}
                <div className="lg:col-span-5 p-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md flex flex-col justify-between space-y-5">
                    <div className="space-y-5">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
                                <Swords className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-xl font-black text-white">Face-à-Face (Rivaux)</h2>
                                <p className="text-xs text-slate-400">Bilan direct contre les adversaires les plus croisés</p>
                            </div>
                        </div>

                        {headToHeadRivals.length === 0 ? (
                            <div className="py-10 text-center text-sm text-slate-500 italic">
                                Pas encore assez de courses communes dans ce filtre.
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {headToHeadRivals.map(rival => {
                                    const winPct = rival.races > 0 ? (rival.wins / rival.races) * 100 : 50;
                                    const isLeading = rival.wins > rival.losses;
                                    const isTie = rival.wins === rival.losses;

                                    return (
                                        <div
                                            key={rival.oppId}
                                            onClick={() => navigate(`/competitors/${rival.oppId}`)}
                                            className="p-3.5 rounded-2xl bg-white/[0.03] hover:bg-white/10 border border-white/5 hover:border-white/15 cursor-pointer transition-all group space-y-2"
                                        >
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-white group-hover:text-blue-300 transition-colors">
                                                        vs {rival.firstName}
                                                    </span>
                                                    <span className="text-[11px] text-slate-500">
                                                        ({rival.races} duel{rival.races > 1 ? 's' : ''})
                                                    </span>
                                                </div>
                                                <span className={clsx(
                                                    'font-mono font-black text-sm px-2.5 py-0.5 rounded-lg',
                                                    isLeading
                                                        ? 'bg-emerald-500/15 text-emerald-300'
                                                        : isTie
                                                            ? 'bg-slate-500/20 text-slate-300'
                                                            : 'bg-rose-500/15 text-rose-300'
                                                )}>
                                                    {rival.wins} - {rival.losses}
                                                </span>
                                            </div>
                                            <div className="h-2 w-full rounded-full bg-rose-500/30 overflow-hidden flex">
                                                <div
                                                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all"
                                                    style={{ width: `${winPct}%` }}
                                                />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div className="text-[11px] text-slate-500 text-center pt-2 border-t border-white/5">
                        Cliquez sur un rival pour ouvrir sa fiche complète
                    </div>
                </div>
            </div>

            {/* PERFORMANCE BY DISCIPLINE */}
            {summary.byDisc.length > 0 && (
                <div className="space-y-4">
                    <div className="flex items-center gap-3">
                        <Zap className="w-6 h-6 text-blue-400" />
                        <div>
                            <h2 className="text-2xl font-black text-white">Bilan par Spécialité</h2>
                            <p className="text-xs text-slate-400">Performances détaillées sur {scopeLabel}</p>
                        </div>
                    </div>

                    <div className={clsx(
                        'grid grid-cols-1 md:grid-cols-2 gap-4',
                        summary.byDisc.length >= 4 ? 'xl:grid-cols-4' : summary.byDisc.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-2'
                    )}>
                        {summary.byDisc.map(d => {
                            const st = DISCIPLINE_STYLES[d.disc] || DISCIPLINE_STYLES.sprint;
                            return (
                                <div
                                    key={d.disc}
                                    className={clsx(
                                        'p-5 rounded-3xl border bg-gradient-to-br transition-all hover:scale-[1.01]',
                                        st.border,
                                        st.bg
                                    )}
                                >
                                    <div className="flex items-center justify-between mb-4">
                                        <span className={clsx('px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider border', st.badge)}>
                                            {DISCIPLINE_LABELS[d.disc] || d.disc}
                                        </span>
                                        <span className="text-xs font-mono font-bold text-slate-300">
                                            {d.races} course{d.races > 1 ? 's' : ''}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 text-center mb-4">
                                        <div className="p-2 rounded-xl bg-black/25">
                                            <div className="text-lg font-black font-mono text-amber-300">{d.wins}</div>
                                            <div className="text-[10px] text-slate-400 uppercase">Vict.</div>
                                        </div>
                                        <div className="p-2 rounded-xl bg-black/25">
                                            <div className="text-lg font-black font-mono text-white">{d.podiums}</div>
                                            <div className="text-[10px] text-slate-400 uppercase">Pod.</div>
                                        </div>
                                        <div className="p-2 rounded-xl bg-black/25">
                                            <div className={clsx('text-lg font-black font-mono', st.text)}>{d.points}</div>
                                            <div className="text-[10px] text-slate-400 uppercase">Pts</div>
                                        </div>
                                    </div>

                                    <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                                        <span className="text-slate-400">
                                            Rang moy. <strong className="text-white font-mono">#{d.avgRank.toFixed(1)}</strong>
                                            {d.shootPct !== null && (
                                                <> · Tir <strong className="text-emerald-300 font-mono">{Math.round(d.shootPct)}%</strong></>
                                            )}
                                        </span>
                                        <span className="font-mono font-bold text-slate-200">
                                            {formatClock(d.bestTime === Infinity ? null : d.bestTime)}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* RACE HISTORY TABLE */}
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md overflow-hidden">
                <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <Timer className="w-6 h-6 text-blue-400" />
                        <div>
                            <h2 className="text-xl font-black text-white">Historique des Courses</h2>
                            <p className="text-xs text-slate-400">
                                Cliquez sur une ligne pour ouvrir l'analyse complète tour par tour
                            </p>
                        </div>
                    </div>

                    {historyDisciplines.length > 1 && (
                        <div className="flex flex-wrap gap-1.5">
                            <button
                                onClick={() => setHistoryDiscFilter('all')}
                                className={clsx(
                                    'px-3 py-1 rounded-xl text-xs font-bold transition-all',
                                    historyDiscFilter === 'all' ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-400 hover:text-white'
                                )}
                            >
                                Tout ({metrics.length})
                            </button>
                            {historyDisciplines.map(disc => (
                                <button
                                    key={disc}
                                    onClick={() => setHistoryDiscFilter(disc)}
                                    className={clsx(
                                        'px-3 py-1 rounded-xl text-xs font-bold transition-all',
                                        historyDiscFilter === disc ? 'bg-blue-600 text-white' : 'bg-white/5 text-slate-400 hover:text-white'
                                    )}
                                >
                                    {DISCIPLINE_LABELS[disc] || disc}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-white/[0.04] text-slate-400 text-xs uppercase tracking-wider font-bold">
                            <tr>
                                <th className="p-4 w-20">Rang</th>
                                <th className="p-4">Événement</th>
                                <th className="p-4 text-center">Tir & Fautes</th>
                                <th className="p-4 text-right">Points</th>
                                <th className="p-4 text-right">Temps / Écart</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {visibleHistory.map(m => {
                                const st = DISCIPLINE_STYLES[m.discipline] || DISCIPLINE_STYLES.sprint;
                                return (
                                    <tr
                                        key={m.race.id}
                                        onClick={() => navigate(`/competitors/${compId}/analysis/${m.race.id}`)}
                                        className="hover:bg-white/[0.07] transition-colors cursor-pointer group"
                                    >
                                        <td className="p-4">
                                            <span className={clsx(
                                                'inline-flex items-center justify-center px-2.5 py-1 rounded-xl text-xs font-black font-mono',
                                                m.rank === 1
                                                    ? 'bg-yellow-500 text-slate-950 shadow-sm shadow-yellow-500/30'
                                                    : m.rank === 2
                                                        ? 'bg-slate-300 text-slate-950'
                                                        : m.rank === 3
                                                            ? 'bg-amber-600 text-white'
                                                            : 'bg-white/10 text-slate-200'
                                            )}>
                                                {m.rank === 1 ? '🥇 1er' : m.rank === 2 ? '🥈 2e' : m.rank === 3 ? '🥉 3e' : `#${m.rank}`}
                                            </span>
                                            <div className="text-[10px] text-slate-500 mt-1 pl-1">
                                                sur {m.participants}
                                            </div>
                                        </td>

                                        <td className="p-4">
                                            <div className="font-bold text-white group-hover:text-blue-300 transition-colors">
                                                {m.event.name}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 mt-1">
                                                <span className={clsx('text-[10px] font-bold px-2 py-0.5 rounded-full border', st.badge)}>
                                                    {DISCIPLINE_LABELS[m.discipline] || m.discipline}
                                                </span>
                                                {showLocationBadge && (
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/10">
                                                        📍 {m.location}
                                                    </span>
                                                )}
                                                <span className="text-xs text-slate-500">
                                                    {new Date(m.event.date).toLocaleDateString('fr-FR', {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric',
                                                    })}
                                                </span>
                                            </div>
                                        </td>

                                        <td className="p-4 text-center">
                                            {m.totalShots > 0 ? (
                                                <div className="flex flex-col items-center">
                                                    <span className={clsx(
                                                        'px-2.5 py-0.5 rounded-full text-xs font-black font-mono border',
                                                        m.errors === 0
                                                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                                                            : m.errors <= 2
                                                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                                : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                                    )}>
                                                        {m.errors === 0 ? '✓ 0 faute' : `${m.errors} faute${m.errors > 1 ? 's' : ''}`}
                                                    </span>
                                                    <span className="text-[11px] text-slate-400 font-mono mt-1">
                                                        C: {m.proneHits}/{m.proneShots} · D: {m.standHits}/{m.standShots}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-500">—</span>
                                            )}
                                        </td>

                                        <td className="p-4 text-right">
                                            {m.points > 0 ? (
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 font-mono font-black text-xs text-amber-300">
                                                    +{m.points} pts
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-600 font-mono">0 pt</span>
                                            )}
                                        </td>

                                        <td className="p-4 text-right">
                                            <div className="font-mono font-bold text-white">
                                                {formatClock(m.race.totalTime)}
                                            </div>
                                            <div className="text-[11px] font-mono mt-0.5">
                                                {m.rank === 1 ? (
                                                    <span className="text-emerald-400 font-bold">Vainqueur</span>
                                                ) : (
                                                    <span className="text-slate-500">+{formatSec(m.gapToWinner)}</span>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {visibleHistory.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="p-10 text-center text-slate-500 italic">
                                        Aucune course enregistrée pour cette sélection.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

/* ============================================================================
 * TAB 2: TEMPS DE SKI (SKI & TELEMETRY ANALYSIS)
 * ==========================================================================*/
const SkiAnalysisView = ({
    compId,
    metrics,
    showLocationBadge,
    scopeLabel,
    navigate,
}: {
    compId: number;
    metrics: ComputedRaceMetrics[];
    showLocationBadge: boolean;
    scopeLabel: string;
    navigate: any;
}) => {
    const [discFilter, setDiscFilter] = useState<string>('all');
    const [sortBy, setSortBy] = useState<'skiTime' | 'avgLap' | 'date'>('skiTime');

    const skiRowsAll = useMemo(
        () => metrics.filter(m => m.skiTime !== null && m.skiTime > 0 && m.discipline !== 'relay'),
        [metrics]
    );

    const availableDiscs = useMemo(
        () => Array.from(new Set(skiRowsAll.map(r => r.discipline))),
        [skiRowsAll]
    );

    const filteredSkiRows = useMemo(() => {
        const list = discFilter === 'all' ? skiRowsAll : skiRowsAll.filter(r => r.discipline === discFilter);
        return [...list].sort((a, b) => {
            if (sortBy === 'avgLap') return (a.avgLapTime || Infinity) - (b.avgLapTime || Infinity);
            if (sortBy === 'date') return new Date(b.event.date).getTime() - new Date(a.event.date).getTime();
            return (a.skiTime || Infinity) - (b.skiTime || Infinity);
        });
    }, [skiRowsAll, discFilter, sortBy]);

    const skiStats = useMemo(() => {
        if (filteredSkiRows.length === 0) return null;

        const bestSkiRow = [...filteredSkiRows].sort((a, b) => (a.skiTime || Infinity) - (b.skiTime || Infinity))[0];
        const avgSkiMs = filteredSkiRows.reduce((acc, r) => acc + (r.skiTime || 0), 0) / filteredSkiRows.length;

        // Fastest single lap
        let fastestLap: { time: number; lapIndex: number; eventName: string; discipline: string } | null = null;
        const allLapTimes: number[] = [];
        filteredSkiRows.forEach(r => {
            r.laps.forEach((t, idx) => {
                allLapTimes.push(t);
                if (!fastestLap || t < fastestLap.time) {
                    fastestLap = {
                        time: t,
                        lapIndex: idx + 1,
                        eventName: r.event.name,
                        discipline: r.discipline,
                    };
                }
            });
        });

        const avgLapMs = allLapTimes.length > 0
            ? allLapTimes.reduce((a, b) => a + b, 0) / allLapTimes.length
            : null;

        // Ski ranks in events
        const withSkiRank = filteredSkiRows.filter(r => r.skiRankInEvent !== null);
        const bestSkiCount = withSkiRank.filter(r => r.skiRankInEvent === 1).length;
        const avgSkiRank = withSkiRank.length > 0
            ? withSkiRank.reduce((acc, r) => acc + (r.skiRankInEvent || 0), 0) / withSkiRank.length
            : null;

        // Range time vs ski time share
        const withRange = filteredSkiRows.filter(r => r.rangeTime !== null && r.rangeTime > 0 && r.skiTime !== null);
        const avgRangeTotal = withRange.length > 0
            ? withRange.reduce((acc, r) => acc + (r.rangeTime || 0), 0) / withRange.length
            : null;
        const totalSkiAll = withRange.reduce((acc, r) => acc + (r.skiTime || 0), 0);
        const totalRangeAll = withRange.reduce((acc, r) => acc + (r.rangeTime || 0), 0);
        const skiSharePct = totalSkiAll + totalRangeAll > 0
            ? (totalSkiAll / (totalSkiAll + totalRangeAll)) * 100
            : null;

        // Lap-by-lap pacing profile (Tour 1, Tour 2, Tour 3... based on max laps in filtered races)
        const maxLaps = Math.max(0, ...filteredSkiRows.map(r => r.laps.length));
        const lapProfile: { lapNumber: number; avgMs: number; bestMs: number; count: number }[] = [];
        for (let i = 0; i < maxLaps; i++) {
            const vals = filteredSkiRows.map(r => r.laps[i]).filter((v): v is number => v !== undefined && v > 0);
            if (vals.length > 0) {
                lapProfile.push({
                    lapNumber: i + 1,
                    avgMs: vals.reduce((a, b) => a + b, 0) / vals.length,
                    bestMs: Math.min(...vals),
                    count: vals.length,
                });
            }
        }

        // Pacing verdict (Tour 1 vs final lap of 3-lap races, or first vs last lap)
        let pacingVerdict: { label: string; desc: string; tone: string } | null = null;
        if (lapProfile.length >= 3) {
            const first = lapProfile[0].avgMs;
            const last = lapProfile[lapProfile.length - 1].avgMs;
            const diffSec = (last - first) / 1000;
            if (diffSec <= -1.5) {
                pacingVerdict = {
                    label: 'Finisseur (Negative Split)',
                    desc: `Dernier tour ${Math.abs(diffSec).toFixed(1)}s plus rapide que le Tour 1`,
                    tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-500/35',
                };
            } else if (diffSec >= 2.5) {
                pacingVerdict = {
                    label: 'Départ Rapide',
                    desc: `Tour 1 plus rapide de ${diffSec.toFixed(1)}s que le dernier tour`,
                    tone: 'text-amber-300 bg-amber-500/15 border-amber-500/35',
                };
            } else {
                pacingVerdict = {
                    label: 'Allure Métronome',
                    desc: `Effort très régulier (écart de ${Math.abs(diffSec).toFixed(1)}s entre T1 et final)`,
                    tone: 'text-cyan-300 bg-cyan-500/15 border-cyan-500/35',
                };
            }
        }

        // Season evolution (average lap time per year)
        const byYearMap = new Map<number, { laps: number[]; races: number; skiWins: number }>();
        filteredSkiRows.forEach(r => {
            const entry = byYearMap.get(r.year) || { laps: [], races: 0, skiWins: 0 };
            entry.races += 1;
            if (r.skiRankInEvent === 1) entry.skiWins += 1;
            if (r.avgLapTime) entry.laps.push(r.avgLapTime);
            byYearMap.set(r.year, entry);
        });
        const seasonEvolution = Array.from(byYearMap.entries())
            .map(([year, d]) => ({
                year,
                avgLapMs: d.laps.length > 0 ? d.laps.reduce((a, b) => a + b, 0) / d.laps.length : null,
                races: d.races,
                skiWins: d.skiWins,
            }))
            .filter(x => x.avgLapMs !== null)
            .sort((a, b) => a.year - b.year);

        return {
            bestSkiRow,
            avgSkiMs,
            fastestLap: fastestLap as { time: number; lapIndex: number; eventName: string; discipline: string } | null,
            avgLapMs,
            bestSkiCount,
            avgSkiRank,
            avgRangeTotal,
            skiSharePct,
            lapProfile,
            pacingVerdict,
            seasonEvolution,
        };
    }, [filteredSkiRows]);

    const referenceSkiTime = skiStats?.bestSkiRow?.skiTime || 0;

    return (
        <div className="space-y-8">
            {/* Discipline Sub-Filter for accurate Ski Time comparison */}
            {availableDiscs.length > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-slate-900/60 border border-white/10">
                    <div className="text-xs text-slate-400">
                        <strong className="text-white">Filtrer par format</strong> pour comparer des distances identiques sur {scopeLabel} :
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        <button
                            onClick={() => setDiscFilter('all')}
                            className={clsx(
                                'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                discFilter === 'all'
                                    ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-black'
                                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                            )}
                        >
                            Tous ({skiRowsAll.length})
                        </button>
                        {availableDiscs.map(disc => (
                            <button
                                key={disc}
                                onClick={() => setDiscFilter(disc)}
                                className={clsx(
                                    'px-3 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                    discFilter === disc
                                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-black'
                                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                )}
                            >
                                {DISCIPLINE_LABELS[disc] || disc} ({skiRowsAll.filter(r => r.discipline === disc).length})
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* 4 GRADIENT SKI KPI CARDS (matching Palmarès & Globes style) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Best Pure Ski Time */}
                <div className="p-6 rounded-3xl border border-cyan-500/40 bg-gradient-to-br from-cyan-500/20 via-sky-500/5 to-slate-900/60 shadow-xl shadow-cyan-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-cyan-400">Record Ski</span>
                        <Snowflake className="w-6 h-6 text-cyan-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-3xl sm:text-4xl font-black text-cyan-300 font-mono">
                            {formatClock(skiStats?.bestSkiRow?.skiTime)}
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">Meilleur Temps Ski</div>
                    </div>
                    <div className="text-[11px] text-cyan-200/75 truncate">
                        {skiStats?.bestSkiRow
                            ? `${skiStats.bestSkiRow.event.name}`
                            : 'Pas de temps intermédiaires'}
                    </div>
                </div>

                {/* Fastest Single Lap */}
                <div className="p-6 rounded-3xl border border-blue-500/35 bg-gradient-to-br from-blue-500/20 via-slate-900/80 to-slate-900/60 shadow-xl shadow-blue-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-blue-400">Vitesse Pure</span>
                        <Zap className="w-6 h-6 text-blue-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-3xl sm:text-4xl font-black text-blue-300 font-mono">
                            {formatClock(skiStats?.fastestLap?.time)}
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">
                            Tour le Plus Rapide
                        </div>
                    </div>
                    <div className="text-[11px] text-blue-200/75 truncate">
                        {skiStats?.fastestLap
                            ? `Tour ${skiStats.fastestLap.lapIndex} · ${skiStats.fastestLap.eventName}`
                            : 'Données de tours indisponibles'}
                    </div>
                </div>

                {/* Average Pace & Ski Rank */}
                <div className="p-6 rounded-3xl border border-purple-500/35 bg-gradient-to-br from-purple-500/20 via-slate-900/80 to-slate-900/60 shadow-xl shadow-purple-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-purple-400">Allure</span>
                        <Gauge className="w-6 h-6 text-purple-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-3xl sm:text-4xl font-black text-purple-300 font-mono">
                            {formatClock(skiStats?.avgLapMs)}
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">Rythme Moyen / Tour</div>
                    </div>
                    <div className="text-[11px] text-purple-200/75 flex items-center justify-between">
                        <span>
                            {skiStats?.avgSkiRank !== null && skiStats?.avgSkiRank !== undefined
                                ? `Rang ski moy. #${skiStats.avgSkiRank.toFixed(1)}`
                                : `Moy. ski : ${formatClock(skiStats?.avgSkiMs)}`}
                        </span>
                        {skiStats && skiStats.bestSkiCount > 0 && (
                            <span className="font-bold text-amber-300">{skiStats.bestSkiCount}× 1er ski</span>
                        )}
                    </div>
                </div>

                {/* Ski vs Range Breakdown */}
                <div className="p-6 rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-500/20 via-slate-900/80 to-slate-900/60 shadow-xl shadow-amber-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-400">Répartition</span>
                        <Timer className="w-6 h-6 text-amber-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-3xl sm:text-4xl font-black text-amber-300 font-mono">
                            {skiStats?.skiSharePct !== null && skiStats?.skiSharePct !== undefined
                                ? `${Math.round(skiStats.skiSharePct)}%`
                                : '—'}
                        </div>
                        <div className="text-sm font-bold text-white mt-0.5">Part Ski vs Pas de Tir</div>
                    </div>
                    <div className="text-[11px] text-amber-200/75">
                        {skiStats?.avgRangeTotal
                            ? `Temps pas de tir moy. : ${formatClock(skiStats.avgRangeTotal)}`
                            : 'Hors pas de tir & pénalités'}
                    </div>
                </div>
            </div>

            {/* LAP PACING PROFILE + SEASON EVOLUTION */}
            {skiStats && (skiStats.lapProfile.length > 0 || skiStats.seasonEvolution.length > 1) && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Pacing by Lap */}
                    {skiStats.lapProfile.length > 0 && (
                        <div className={clsx(
                            'p-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md space-y-5',
                            skiStats.seasonEvolution.length > 1 ? 'lg:col-span-7' : 'lg:col-span-12'
                        )}>
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                                        <Activity className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h2 className="text-xl font-black text-white">Gestion de l'Effort par Tour</h2>
                                        <p className="text-xs text-slate-400">Comparaison de l'allure moyenne et record tour par tour</p>
                                    </div>
                                </div>

                                {skiStats.pacingVerdict && (
                                    <span className={clsx('px-3 py-1 rounded-full text-xs font-bold border self-start sm:self-auto', skiStats.pacingVerdict.tone)}>
                                        {skiStats.pacingVerdict.label}
                                    </span>
                                )}
                            </div>

                            {skiStats.pacingVerdict && (
                                <p className="text-xs text-slate-300 bg-white/[0.03] border border-white/5 px-3.5 py-2.5 rounded-xl">
                                    {skiStats.pacingVerdict.desc}
                                </p>
                            )}

                            <div className="space-y-3">
                                {(() => {
                                    const fastestAvg = Math.min(...skiStats.lapProfile.map(l => l.avgMs));
                                    const slowestAvg = Math.max(...skiStats.lapProfile.map(l => l.avgMs));
                                    const span = Math.max(1000, slowestAvg - fastestAvg);

                                    return skiStats.lapProfile.map(lap => {
                                        // Shorter time = higher speed bar (between 62% and 100%)
                                        const speedScore = 100 - ((lap.avgMs - fastestAvg) / span) * 38;
                                        const isFastest = lap.avgMs === fastestAvg;

                                        return (
                                            <div key={lap.lapNumber} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2">
                                                <div className="flex items-center justify-between text-xs sm:text-sm">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-black text-white">Tour {lap.lapNumber}</span>
                                                        {isFastest && (
                                                            <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                                                                Le + rapide
                                                            </span>
                                                        )}
                                                        <span className="text-[11px] text-slate-500">({lap.count}×)</span>
                                                    </div>
                                                    <div className="flex items-center gap-3 font-mono">
                                                        <span className="text-[11px] text-slate-400">
                                                            Record : <strong className="text-cyan-300">{formatClock(lap.bestMs)}</strong>
                                                        </span>
                                                        <span className="font-black text-white text-sm">
                                                            {formatClock(lap.avgMs)}
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="h-2.5 w-full rounded-full bg-slate-800 overflow-hidden">
                                                    <div
                                                        className={clsx(
                                                            'h-full rounded-full transition-all duration-500',
                                                            isFastest
                                                                ? 'bg-gradient-to-r from-cyan-400 to-blue-500'
                                                                : 'bg-gradient-to-r from-slate-500 to-blue-400/70'
                                                        )}
                                                        style={{ width: `${Math.min(100, Math.max(20, speedScore))}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    });
                                })()}
                            </div>
                        </div>
                    )}

                    {/* Season-by-Season Ski Speed Evolution */}
                    {skiStats.seasonEvolution.length > 1 && (
                        <div className="lg:col-span-5 p-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md space-y-5">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400">
                                    <TrendingUp className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-xl font-black text-white">Évolution par Saison</h2>
                                    <p className="text-xs text-slate-400">Temps moyen par tour d'année en année</p>
                                </div>
                            </div>

                            <div className="space-y-3">
                                {(() => {
                                    const bestYrMs = Math.min(...skiStats.seasonEvolution.map(s => s.avgLapMs!));
                                    const worstYrMs = Math.max(...skiStats.seasonEvolution.map(s => s.avgLapMs!));
                                    const span = Math.max(1000, worstYrMs - bestYrMs);

                                    return skiStats.seasonEvolution.map((s, idx) => {
                                        const prev = idx > 0 ? skiStats.seasonEvolution[idx - 1].avgLapMs! : null;
                                        const deltaSec = prev !== null ? (s.avgLapMs! - prev) / 1000 : null;
                                        const barPct = 100 - ((s.avgLapMs! - bestYrMs) / span) * 40;
                                        const isBestYear = s.avgLapMs === bestYrMs;

                                        return (
                                            <div key={s.year} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2">
                                                <div className="flex items-center justify-between text-xs sm:text-sm">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-mono font-black text-white text-base">{s.year}</span>
                                                        <span className="text-[11px] text-slate-500">({s.races} c.)</span>
                                                        {s.skiWins > 0 && (
                                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                                                {s.skiWins}× 1er ski
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2 font-mono">
                                                        {deltaSec !== null && (
                                                            <span className={clsx(
                                                                'text-[11px] font-bold',
                                                                deltaSec < -0.2 ? 'text-emerald-400' : deltaSec > 0.2 ? 'text-rose-400' : 'text-slate-400'
                                                            )}>
                                                                {deltaSec > 0 ? '+' : ''}{deltaSec.toFixed(1)}s
                                                            </span>
                                                        )}
                                                        <span className={clsx('font-black', isBestYear ? 'text-cyan-300' : 'text-white')}>
                                                            {formatClock(s.avgLapMs)}/t
                                                        </span>
                                                    </div>
                                                </div>
                                                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                                                    <div
                                                        className={clsx(
                                                            'h-full rounded-full',
                                                            isBestYear
                                                                ? 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                                                                : 'bg-gradient-to-r from-purple-500 to-blue-400'
                                                        )}
                                                        style={{ width: `${Math.min(100, Math.max(25, barPct))}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    });
                                })()}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* SKI TELEMETRY TABLE */}
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md overflow-hidden">
                <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <Snowflake className="w-6 h-6 text-cyan-400" />
                        <div>
                            <h2 className="text-xl font-black text-white">Classement & Télémétrie Temps de Ski</h2>
                            <p className="text-xs text-slate-400">
                                Temps pur sur les skis (hors pas de tir & pénalités) · Cliquez pour analyser la course
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 bg-slate-950/60 p-1 rounded-xl border border-white/10 text-xs">
                        <button
                            onClick={() => setSortBy('skiTime')}
                            className={clsx(
                                'px-3 py-1.5 rounded-lg font-bold transition-all',
                                sortBy === 'skiTime' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                            )}
                        >
                            Temps Ski
                        </button>
                        <button
                            onClick={() => setSortBy('avgLap')}
                            className={clsx(
                                'px-3 py-1.5 rounded-lg font-bold transition-all',
                                sortBy === 'avgLap' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                            )}
                        >
                            Moy. / Tour
                        </button>
                        <button
                            onClick={() => setSortBy('date')}
                            className={clsx(
                                'px-3 py-1.5 rounded-lg font-bold transition-all',
                                sortBy === 'date' ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:text-white'
                            )}
                        >
                            Date
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-white/[0.04] text-slate-400 text-xs uppercase tracking-wider font-bold">
                            <tr>
                                <th className="p-4 w-12">#</th>
                                <th className="p-4">Événement</th>
                                <th className="p-4">Détail des Tours</th>
                                <th className="p-4 text-center">Rang Ski</th>
                                <th className="p-4 text-right">Pas de Tir</th>
                                <th className="p-4 text-right">Temps Ski</th>
                                <th className="p-4 text-right">Écart</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {filteredSkiRows.map((row, idx) => {
                                const st = DISCIPLINE_STYLES[row.discipline] || DISCIPLINE_STYLES.sprint;
                                const bestLapInRace = row.laps.length > 0 ? Math.min(...row.laps) : null;
                                const gapMs = (row.skiTime || 0) - referenceSkiTime;

                                return (
                                    <tr
                                        key={row.race.id}
                                        onClick={() => navigate(`/competitors/${compId}/analysis/${row.race.id}`)}
                                        className="hover:bg-white/[0.07] transition-colors cursor-pointer group"
                                    >
                                        <td className="p-4 font-mono font-black text-slate-500">
                                            {idx + 1}
                                        </td>

                                        <td className="p-4">
                                            <div className="font-bold text-white group-hover:text-cyan-300 transition-colors">
                                                {row.event.name}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2 mt-1">
                                                <span className={clsx('text-[10px] font-bold px-2 py-0.5 rounded-full border', st.badge)}>
                                                    {DISCIPLINE_LABELS[row.discipline] || row.discipline}
                                                </span>
                                                {showLocationBadge && (
                                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/5 text-slate-300 border border-white/10">
                                                        📍 {row.location}
                                                    </span>
                                                )}
                                                <span className="text-xs text-slate-500">
                                                    {new Date(row.event.date).toLocaleDateString('fr-FR', {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric',
                                                    })}
                                                </span>
                                            </div>
                                        </td>

                                        <td className="p-4">
                                            {row.laps.length > 0 ? (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {row.laps.map((lapMs, li) => {
                                                        const isBest = bestLapInRace === lapMs;
                                                        return (
                                                            <span
                                                                key={li}
                                                                className={clsx(
                                                                    'px-2 py-0.5 rounded-lg text-[11px] font-mono border',
                                                                    isBest
                                                                        ? 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40 font-bold'
                                                                        : 'bg-white/5 text-slate-300 border-white/10'
                                                                )}
                                                            >
                                                                T{li + 1} {formatClock(lapMs)}
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-slate-500 italic">Tours partiels</span>
                                            )}
                                        </td>

                                        <td className="p-4 text-center">
                                            {row.skiRankInEvent !== null ? (
                                                <span className={clsx(
                                                    'inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-black font-mono',
                                                    row.skiRankInEvent === 1
                                                        ? 'bg-cyan-500 text-slate-950'
                                                        : row.skiRankInEvent <= 3
                                                            ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                                                            : 'bg-white/5 text-slate-300'
                                                )}>
                                                    {row.skiRankInEvent === 1 ? '⚡ 1er' : `#${row.skiRankInEvent}`}
                                                    <span className="text-[10px] opacity-70 ml-1">/{row.skiFieldSize}</span>
                                                </span>
                                            ) : (
                                                <span className="text-xs text-slate-500">—</span>
                                            )}
                                        </td>

                                        <td className="p-4 text-right font-mono text-xs text-amber-300/90">
                                            {formatClock(row.rangeTime)}
                                        </td>

                                        <td className="p-4 text-right">
                                            <div className="font-mono font-black text-cyan-300 text-base">
                                                {formatClock(row.skiTime)}
                                            </div>
                                            {row.avgLapTime && (
                                                <div className="text-[10px] font-mono text-slate-400">
                                                    {formatClock(row.avgLapTime)}/tour
                                                </div>
                                            )}
                                        </td>

                                        <td className="p-4 text-right font-mono text-xs">
                                            {gapMs <= 50 ? (
                                                <span className="text-emerald-400 font-bold">Record</span>
                                            ) : (
                                                <span className="text-slate-400">+{formatSec(gapMs)}</span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredSkiRows.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="p-10 text-center text-slate-500 italic">
                                        Pas assez de temps intermédiaires enregistrés pour analyser les temps de ski dans cette sélection.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

/* ============================================================================
 * TAB 3: PALMARÈS & GLOBES
 * ==========================================================================*/
const CompetitorPalmaresView = ({
    competitor,
    globeStats,
    bibTotals,
    bibsBySeason,
    navigate
}: {
    competitor: any;
    globeStats?: CompetitorGlobeStats;
    bibTotals?: CompetitorBibSummary;
    bibsBySeason?: Map<number, BibHistoryBySeason>;
    navigate: any;
}) => {
    const grosCount = globeStats?.grosGlobesCount || 0;
    const petitsCount = globeStats?.petitsGlobesCount || 0;
    const winsCount = globeStats?.totalWins || 0;
    const podiumsCount = globeStats?.totalPodiums || 0;
    const wonGlobes = globeStats?.wonGlobes || [];
    const grosGlobePodiums = globeStats?.grosGlobePodiums || [];
    const yearlyRankings = globeStats?.yearlyRankings || [];
    const yellowTotal = bibTotals?.yellowBibRaces || 0;
    const violetTotal = bibTotals?.violetBibRaces || 0;
    const violetByLoc = bibTotals?.violetBibByLocation || {};
    const redTotal = bibTotals?.totalRedBibRaces || 0;
    const redByDisc = bibTotals?.redBibByDiscipline || {};
    const allBibSeasons = bibsBySeason
        ? Array.from(bibsBySeason.entries())
            .map(([year, data]) => ({ year, summary: data.byCompetitor.get(competitor.id) }))
            .filter(x => x.summary && (x.summary.yellowBibRaces > 0 || x.summary.violetBibRaces > 0 || x.summary.totalRedBibRaces > 0))
            .sort((a, b) => b.year - a.year)
        : [];

    return (
        <div className="space-y-10">
            {/* 4 Metrics Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="p-6 rounded-3xl border border-amber-500/40 bg-gradient-to-br from-amber-500/20 via-yellow-500/5 to-slate-900/60 shadow-xl shadow-amber-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-400">Trophée Suprême</span>
                        <Trophy className="w-6 h-6 text-yellow-500" />
                    </div>
                    <div className="my-3">
                        <div className="text-4xl font-black text-amber-300 font-mono">{grosCount}</div>
                        <div className="text-sm font-bold text-white mt-0.5">Gros Globe{grosCount > 1 ? 's' : ''} de Cristal</div>
                    </div>
                    <div className="text-[11px] text-amber-200/70">N°1 du classement général mondial</div>
                </div>

                <div className="p-6 rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/15 via-slate-900/80 to-slate-900/60 shadow-xl shadow-cyan-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-cyan-400">Titres Annexes</span>
                        <Globe className="w-6 h-6 text-cyan-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-4xl font-black text-cyan-300 font-mono">{petitsCount}</div>
                        <div className="text-sm font-bold text-white mt-0.5">Petit{petitsCount > 1 ? 's' : ''} Globe{petitsCount > 1 ? 's' : ''}</div>
                    </div>
                    <div className="text-[11px] text-cyan-200/70">Lieux et spécialités de course</div>
                </div>

                <div className="p-6 rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-slate-900/80 to-slate-900/60 shadow-xl shadow-emerald-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Courses</span>
                        <Crown className="w-6 h-6 text-emerald-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-4xl font-black text-emerald-300 font-mono">{winsCount}</div>
                        <div className="text-sm font-bold text-white mt-0.5">Victoire{winsCount > 1 ? 's' : ''} en Course</div>
                    </div>
                    <div className="text-[11px] text-emerald-200/70">1ères places toutes compétitions</div>
                </div>

                <div className="p-6 rounded-3xl border border-purple-500/30 bg-gradient-to-br from-purple-500/15 via-slate-900/80 to-slate-900/60 shadow-xl shadow-purple-500/5 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-purple-400">Boîte</span>
                        <Award className="w-6 h-6 text-purple-400" />
                    </div>
                    <div className="my-3">
                        <div className="text-4xl font-black text-purple-300 font-mono">{podiumsCount}</div>
                        <div className="text-sm font-bold text-white mt-0.5">Podium{podiumsCount > 1 ? 's' : ''} au Total</div>
                    </div>
                    <div className="text-[11px] text-purple-200/70">Top 3 sur l'ensemble des courses</div>
                </div>
            </div>

            {/* Bibs Carried Section (Dossard Jaune, Dossards Violets & Dossards Rouges) */}
            {(yellowTotal > 0 || violetTotal > 0 || redTotal > 0) && (
                <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                            <h2 className="text-xl font-black text-white flex items-center gap-2">
                                <span>🟡🟣🔴</span>
                                <span>Dossards de Leader Portés</span>
                            </h2>
                            <p className="text-xs text-slate-400">
                                Courses disputées comme leader mondial (Jaune), leader d'un lieu (Violet) ou leader d'une spécialité (Rouge)
                            </p>
                        </div>
                        <button
                            onClick={() => navigate('/globes?tab=bibs')}
                            className="text-xs font-bold text-violet-300 hover:text-violet-200 transition-colors flex items-center gap-1 self-start sm:self-auto"
                        >
                            <span>Historique complet des dossards</span>
                            <span>→</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Yellow Bib Total */}
                        <div className="p-5 rounded-2xl border border-yellow-500/35 bg-gradient-to-br from-yellow-500/15 to-amber-500/5 flex items-center justify-between">
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider text-yellow-400">Dossard Jaune</div>
                                <div className="text-3xl font-black font-mono text-yellow-300 mt-1">
                                    {yellowTotal} <span className="text-sm font-bold text-yellow-200/70">course{yellowTotal > 1 ? 's' : ''}</span>
                                </div>
                                <div className="text-[11px] text-yellow-200/70 mt-1">N°1 mondial au départ</div>
                            </div>
                            <div className="w-12 h-12 rounded-2xl bg-yellow-500/20 border border-yellow-400/40 flex items-center justify-center text-2xl shrink-0">
                                🟡
                            </div>
                        </div>

                        {/* Violet Bib Total & Location Breakdown */}
                        <div className="p-5 rounded-2xl border border-violet-500/35 bg-gradient-to-br from-violet-500/15 to-purple-500/5 flex flex-col justify-between gap-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <div className="text-xs font-black uppercase tracking-wider text-violet-400">Dossards Violets</div>
                                    <div className="text-3xl font-black font-mono text-violet-300 mt-1">
                                        {violetTotal} <span className="text-sm font-bold text-violet-200/70">course{violetTotal > 1 ? 's' : ''}</span>
                                    </div>
                                </div>
                                <div className="w-12 h-12 rounded-2xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-2xl shrink-0">
                                    🟣
                                </div>
                            </div>
                            {Object.keys(violetByLoc).length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                                    {Object.entries(violetByLoc).map(([loc, count]) => (
                                        <span
                                            key={loc}
                                            className="px-2 py-0.5 rounded-lg bg-violet-500/20 border border-violet-500/30 text-[11px] font-bold text-violet-200 font-mono"
                                        >
                                            {loc} : {count}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Red Bib Total & Specialty Breakdown */}
                        <div className="p-5 rounded-2xl border border-rose-500/35 bg-gradient-to-br from-rose-500/15 to-red-500/5 flex flex-col justify-between gap-3">
                            <div className="flex items-center justify-between">
                                <div>
                                    <div className="text-xs font-black uppercase tracking-wider text-rose-400">Dossards Rouges</div>
                                    <div className="text-3xl font-black font-mono text-rose-300 mt-1">
                                        {redTotal} <span className="text-sm font-bold text-rose-200/70">course{redTotal > 1 ? 's' : ''}</span>
                                    </div>
                                </div>
                                <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-2xl shrink-0">
                                    🔴
                                </div>
                            </div>
                            {Object.keys(redByDisc).length > 0 && (
                                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-white/10">
                                    {Object.entries(redByDisc).map(([disc, count]) => (
                                        <span
                                            key={disc}
                                            className="px-2 py-0.5 rounded-lg bg-rose-500/20 border border-rose-500/30 text-[11px] font-bold text-rose-200 font-mono"
                                        >
                                            {DISCIPLINE_LABELS[disc] || disc} : {count}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Per-season bib history */}
                    {allBibSeasons.length > 0 && (
                        <div className="pt-3 border-t border-white/10">
                            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                                Détail par saison (y compris saison en cours)
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {allBibSeasons.map(({ year, summary }) => (
                                    <div
                                        key={year}
                                        className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-black/30 border border-white/10 text-xs"
                                    >
                                        <span className="font-mono font-black text-white">{year}</span>
                                        {summary!.yellowBibRaces > 0 && (
                                            <span className="px-2 py-0.5 rounded-md bg-yellow-500/20 text-yellow-300 font-mono font-bold">
                                                🟡 {summary!.yellowBibRaces}
                                            </span>
                                        )}
                                        {Object.entries(summary!.violetBibByLocation || {}).map(([loc, cnt]) => (
                                            <span key={loc} className="px-2 py-0.5 rounded-md bg-violet-500/20 text-violet-300 font-mono font-bold">
                                                🟣 {loc} {cnt}
                                            </span>
                                        ))}
                                        {Object.entries(summary!.redBibByDiscipline).map(([disc, cnt]) => (
                                            <span key={disc} className="px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 font-mono font-bold">
                                                🔴 {DISCIPLINE_LABELS[disc] || disc} {cnt}
                                            </span>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Won Globes Section */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <Trophy className="w-6 h-6 text-yellow-500" />
                        <h2 className="text-2xl font-black text-white">Globes & Titres Remportés</h2>
                    </div>
                    <button
                        onClick={() => navigate('/globes')}
                        className="text-xs font-bold text-amber-400 hover:text-amber-300 transition-colors flex items-center gap-1.5"
                    >
                        <span>Voir le tableau complet des globes</span>
                        <span>→</span>
                    </button>
                </div>

                {wonGlobes.length === 0 ? (
                    <div className="glass-panel p-8 rounded-3xl border border-white/5 text-center text-slate-400 space-y-2">
                        <p className="text-base font-semibold">Aucun globe de cristal remporté pour le moment.</p>
                        <p className="text-xs text-slate-500">
                            Les globes sont attribués à l'issue de chaque saison terminée au(x) vainqueur(s) des classements généraux.
                        </p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {wonGlobes.map(g => {
                            const isGros = g.type === 'gros';
                            const isLieu = g.category === 'location';

                            return (
                                <div
                                    key={g.id}
                                    className={clsx(
                                        "p-6 rounded-3xl border relative overflow-hidden transition-all hover:scale-[1.02]",
                                        isGros
                                            ? "border-amber-500/50 bg-gradient-to-br from-amber-500/25 via-yellow-500/10 to-slate-900 shadow-xl shadow-amber-500/10"
                                            : isLieu
                                                ? "border-cyan-500/40 bg-gradient-to-br from-cyan-500/20 via-slate-900/90 to-slate-950"
                                                : "border-purple-500/40 bg-gradient-to-br from-purple-500/20 via-slate-900/90 to-slate-950"
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <span className={clsx(
                                            "px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider",
                                            isGros ? "bg-amber-500 text-slate-950" : isLieu ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40" : "bg-purple-500/20 text-purple-300 border border-purple-500/40"
                                        )}>
                                            {isGros ? '🏆 Gros Globe' : isLieu ? '📍 Globe Lieu' : '⚡ Globe Spécialité'}
                                        </span>
                                        <span className="font-mono font-black text-xs text-slate-400">
                                            Saison {g.year}
                                        </span>
                                    </div>

                                    <div className="my-4">
                                        <h3 className="text-xl font-black text-white">{g.title}</h3>
                                        <p className="text-xs text-slate-300/80 mt-1">{g.subtitle}</p>
                                    </div>

                                    <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                                        <span className="font-bold text-slate-400">Score vainqueur</span>
                                        <span className={clsx("font-mono font-black text-sm", isGros ? "text-amber-400" : isLieu ? "text-cyan-400" : "text-purple-400")}>
                                            {g.points} pts
                                        </span>
                                    </div>

                                    {isGros && g.isTie && (
                                        <div className="mt-3 pt-2 border-t border-white/10 text-[11px] font-bold text-amber-300 flex items-center gap-1.5 flex-wrap">
                                            <span>🤝</span>
                                            <span>Ex-æquo avec</span>
                                            {g.winners.filter(w => w.id !== competitor.id).map((w, idx, arr) => (
                                                <span key={w.id}>
                                                    <button
                                                        type="button"
                                                        onClick={() => navigate(`/competitors/${w.id}?tab=palmares`)}
                                                        className="underline decoration-amber-400/60 hover:text-white transition-colors"
                                                    >
                                                        {getFirstName(w.name)}
                                                    </button>
                                                    {idx < arr.length - 1 ? ', ' : ''}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Gros Globe Podiums (#2 Argent & #3 Bronze) Section */}
            {grosGlobePodiums.length > 0 && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <Medal className="w-6 h-6 text-slate-200" />
                            <h2 className="text-2xl font-black text-white">Podiums du Gros Globe (2e &amp; 3e Mondial)</h2>
                        </div>
                        <button
                            onClick={() => navigate(`/competitors/${competitor.id}?tab=trophies`)}
                            className="text-xs font-bold text-amber-400 hover:text-amber-300 transition-colors flex items-center gap-1.5"
                        >
                            <span>Voir dans la Vitrine Trophées</span>
                            <span>→</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {grosGlobePodiums.map(pod => {
                            const isSilver = pod.rank === 2;
                            return (
                                <div
                                    key={pod.id}
                                    onClick={() => navigate(`/competitors/${competitor.id}?tab=trophies`)}
                                    className={clsx(
                                        "p-5 rounded-3xl border relative overflow-hidden transition-all hover:scale-[1.02] cursor-pointer flex items-center gap-4",
                                        isSilver
                                            ? "border-slate-300/45 bg-gradient-to-br from-slate-200/15 via-slate-900/90 to-slate-950 shadow-xl shadow-slate-300/5"
                                            : "border-amber-600/45 bg-gradient-to-br from-amber-700/20 via-slate-900/90 to-slate-950 shadow-xl shadow-amber-700/10"
                                    )}
                                >
                                    <div className="shrink-0">
                                        <GrosGlobePodiumTrophySvg rank={pod.rank} year={pod.year} size={64} />
                                    </div>
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span
                                                className={clsx(
                                                    "px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider",
                                                    isSilver
                                                        ? "bg-slate-200/20 text-slate-100 border border-slate-300/40"
                                                        : "bg-amber-600/20 text-amber-300 border border-amber-500/40"
                                                )}
                                            >
                                                {isSilver ? '🥈 2e Mondial' : '🥉 3e Mondial'}
                                            </span>
                                            <span className="font-mono font-black text-xs text-slate-400">
                                                {pod.year}
                                            </span>
                                        </div>
                                        <h3 className="text-lg font-black text-white truncate">
                                            Podium Gros Globe {pod.year}
                                        </h3>
                                        <div className="flex items-center justify-between text-xs pt-1 border-t border-white/10">
                                            <span className="font-mono font-black text-white">{pod.points} pts</span>
                                            {pod.gapToWinner > 0 && (
                                                <span className="font-mono text-rose-300">-{pod.gapToWinner} pts sur #1</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Yearly Rankings History */}
            <div className="space-y-4">
                <div className="flex items-center gap-3">
                    <Sparkles className="w-6 h-6 text-yellow-500" />
                    <div>
                        <h2 className="text-2xl font-black text-white">Positions aux Classements Généraux par Année</h2>
                        <p className="text-xs text-slate-400">Bilan des saisons passées closes (tous lieux et disciplines confondus)</p>
                    </div>
                </div>

                {yearlyRankings.length === 0 ? (
                    <div className="glass-panel p-6 rounded-2xl text-center text-slate-500 italic">
                        Aucune saison close enregistrée pour ce concurrent.
                    </div>
                ) : (
                    <div className="space-y-4">
                        {yearlyRankings.map(yr => {
                            const isChampion = yr.globalRank === 1;

                            return (
                                <div
                                    key={yr.year}
                                    className={clsx(
                                        "p-6 rounded-3xl border transition-all",
                                        isChampion
                                            ? "border-amber-500/40 bg-gradient-to-r from-amber-500/10 via-slate-900 to-slate-900 shadow-lg shadow-amber-500/5"
                                            : "border-white/10 bg-slate-900/50"
                                    )}
                                >
                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/10">
                                        <div className="flex items-center gap-4">
                                            <div className="text-3xl font-black text-white font-mono">
                                                {yr.year}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-xs text-slate-400 font-bold uppercase tracking-wider">Général Mondial :</span>
                                                    <span className={clsx(
                                                        "px-2.5 py-0.5 rounded-lg text-xs font-black",
                                                        yr.globalRank === 1 ? "bg-yellow-500 text-slate-950" : yr.globalRank === 2 ? "bg-slate-300 text-slate-950" : yr.globalRank === 3 ? "bg-amber-700 text-white" : "bg-white/10 text-white"
                                                    )}>
                                                        {yr.globalRank === 1 ? '🥇 1er' : yr.globalRank === 2 ? '🥈 2e' : yr.globalRank === 3 ? '🥉 3e' : `#${yr.globalRank}`}
                                                    </span>
                                                    <span className="text-xs text-slate-400">
                                                        sur {yr.globalParticipants} athlètes ({yr.globalPoints} pts)
                                                    </span>
                                                </div>
                                                <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                                                    <span>{yr.racesCount} courses</span>
                                                    <span>•</span>
                                                    <span>{yr.wins} victoires</span>
                                                    <span>•</span>
                                                    <span>{yr.podiums} podiums</span>
                                                </div>
                                            </div>
                                        </div>

                                        {isChampion && (
                                            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black text-xs self-start md:self-auto">
                                                <Trophy className="w-4 h-4 text-amber-400" />
                                                Vainqueur du Gros Globe {yr.year}
                                            </div>
                                        )}
                                    </div>

                                    {/* Breakdown by Location and Discipline */}
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                                        {/* Locations */}
                                        <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2">
                                            <div className="text-xs font-bold text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                                                <MapPin className="w-3.5 h-3.5" />
                                                Classements par Lieu
                                            </div>
                                            <div className="space-y-1.5 text-xs">
                                                {yr.locationRankings.map(loc => (
                                                    <div key={loc.location} className="flex items-center justify-between p-1.5 rounded-lg bg-black/20">
                                                        <span className="font-semibold text-slate-200">{loc.location}</span>
                                                        <span className="font-mono">
                                                            <strong className={loc.rank === 1 ? "text-amber-400" : "text-white"}>
                                                                {loc.rank === 1 ? '1er' : `${loc.rank}e`}
                                                            </strong>{' '}
                                                            <span className="text-slate-500">({loc.points} pts)</span>
                                                        </span>
                                                    </div>
                                                ))}
                                                {yr.locationRankings.length === 0 && (
                                                    <div className="text-slate-500 italic py-1">Aucune course par lieu</div>
                                                )}
                                            </div>
                                        </div>

                                        {/* Disciplines */}
                                        <div className="p-4 rounded-2xl bg-white/5 border border-white/5 space-y-2">
                                            <div className="text-xs font-bold text-purple-400 uppercase tracking-wider flex items-center gap-1.5">
                                                <Zap className="w-3.5 h-3.5" />
                                                Classements par Spécialité
                                            </div>
                                            <div className="space-y-1.5 text-xs">
                                                {yr.disciplineRankings.map(disc => (
                                                    <div key={`${disc.location}-${disc.discipline}`} className="flex items-center justify-between p-1.5 rounded-lg bg-black/20">
                                                        <span className="font-semibold text-slate-200">
                                                            {disc.discipline} <span className="text-slate-400 text-[11px]">({disc.location})</span>
                                                        </span>
                                                        <span className="font-mono">
                                                            <strong className={disc.rank === 1 ? "text-amber-400" : "text-white"}>
                                                                {disc.rank === 1 ? '1er' : `${disc.rank}e`}
                                                            </strong>{' '}
                                                            <span className="text-slate-500">({disc.points} pts)</span>
                                                        </span>
                                                    </div>
                                                ))}
                                                {yr.disciplineRankings.length === 0 && (
                                                    <div className="text-slate-500 italic py-1">Aucune course par discipline</div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
};
