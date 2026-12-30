import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Globe, Crown, MapPin, Calendar, Zap, Trophy, Medal, Flag, Users, Target, Timer, Snowflake } from 'lucide-react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Race } from '../db/db';
import clsx from 'clsx';
import { getFirstName } from '../utils/formatName';
import { getShootingPosture, getSpecialtyDiscipline, isIndividualLike } from '../utils/raceRules';
import { computeBibCarries, computeSeasonProgression } from '../utils/bibs';
import { SeasonProgressionChart } from '../components/SeasonProgressionChart';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { motion } from 'framer-motion';

function formatChronoMs(ms: number): string {
    if (!ms || ms <= 0 || !isFinite(ms)) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0
        ? `${mins}:${String(secs).padStart(2, '0')}.${tenths}`
        : `${secs}.${tenths}s`;
}

function extractValidLaps(race: Race, isIndiv: boolean): { lapNum: number; time: number }[] {
    const s = race.splits || {};
    const startVal = s.start || 0;
    const finishVal = s.finish || race.totalTime || 0;
    const getDur = (end: number | undefined, start: number) => {
        if (end === undefined) return null;
        return (end > 1e12) === (start > 1e12) ? end - start : end;
    };
    const totalDuration = getDur(finishVal, startVal) || race.totalTime || finishVal;
    const laps: { lapNum: number; time: number }[] = [];

    const l1 = getDur(s.lap1, startVal);
    if (l1 && l1 > 10000 && l1 < 3600000) laps.push({ lapNum: 1, time: l1 });

    if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) {
        const l2 = s.lap2 - s.shoot1;
        if (l2 > 10000 && l2 < 3600000) laps.push({ lapNum: 2, time: l2 });
    }

    const getLastLap = (lastShoot?: number) => {
        if (lastShoot === undefined) return null;
        if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) return s.finish - lastShoot;
        if (lastShoot < 1e12 && totalDuration > lastShoot) return totalDuration - lastShoot;
        if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime && startVal + race.totalTime > lastShoot) return startVal + race.totalTime - lastShoot;
        return null;
    };

    if (isIndiv) {
        if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) {
            const l3 = s.lap3 - s.shoot2;
            if (l3 > 10000 && l3 < 3600000) laps.push({ lapNum: 3, time: l3 });
        }
        if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) {
            const l4 = s.lap4 - s.shoot3;
            if (l4 > 10000 && l4 < 3600000) laps.push({ lapNum: 4, time: l4 });
        }
        const l5 = getLastLap(s.shoot4);
        if (l5 && l5 > 10000 && l5 < 3600000) laps.push({ lapNum: 5, time: l5 });
    } else {
        const l3 = getLastLap(s.shoot2);
        if (l3 && l3 > 10000 && l3 < 3600000) laps.push({ lapNum: 3, time: l3 });
    }

    return laps;
}

const DISCIPLINE_ORDER = ['sprint', 'pursuit', 'individual', 'relay'] as const;

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    short_sprint: 'Sprint Court',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    short_individual: 'Individuel Court',
    relay: 'Relais',
};

const POINTS_SYSTEM: Record<number, number[]> = {
    0: [5, 3, 1],
    1: [10, 7, 5, 3, 1],
    2: [20, 14, 10, 6, 3],
    3: [50, 35, 25, 15, 10],
    4: [100, 80, 60, 40, 20, 16, 12, 8],
    5: [200, 140, 100, 60, 40, 30, 20, 10, 5, 2],
};

const getWinPriority = (level: number) => {
    if (level === 5) return 6;
    if (level === 4) return 5;
    if (level === 3) return 4;
    if (level === 2) return 3;
    if (level === 1 || level === 10) return 2;
    if (level === 0 || level === 11) return 1;
    if (level === 12) return 0;
    return -1;
};

export const GlobalRankings = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const paramLoc = searchParams.get('location');
    const rawParamType = searchParams.get('type');
    const paramType = rawParamType && rawParamType !== 'all' ? getSpecialtyDiscipline(rawParamType) : rawParamType;

    // null means "use default (most recent year with completed races)"
    const [selectedYear, setSelectedYear] = useState<number | 'all' | null>(
        paramLoc || paramType ? 'all' : null
    );
    const [selectedLocation, setSelectedLocation] = useState<string>(paramLoc || 'all');
    const [selectedType, setSelectedType] = useState<string>(paramType || 'all');
    const [selectedChronoFormat, setSelectedChronoFormat] = useState<string | null>(null);

    useEffect(() => {
        if (paramLoc || paramType) {
            setSelectedYear('all');
            setSelectedLocation(paramLoc || 'all');
            setSelectedType(paramType || 'all');
        }
    }, [paramLoc, paramType]);

    if (!competitors || !allEvents || !allRaces) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <div className="text-slate-400 animate-pulse text-lg">Chargement du Super Classement Général...</div>
            </div>
        );
    }

    // Only consider events that have at least one completed race (totalTime or rank for relay)
    const eventIdsWithStats = new Set(
        allRaces
            .filter(r => r.totalTime || r.rank)
            .map(r => r.eventId)
    );
    const eventsWithStats = allEvents.filter(e => e.id !== undefined && eventIdsWithStats.has(e.id));

    // 1. Available Years (sorted descending)
    const availableYears = Array.from(
        new Set(eventsWithStats.map(e => new Date(e.date).getFullYear()))
    ).sort((a, b) => b - a);

    const currentYear = new Date().getFullYear();
    const defaultYear: number | 'all' = availableYears.includes(currentYear)
        ? currentYear
        : (availableYears[0] ?? 'all');

    const effectiveYear: number | 'all' =
        selectedYear === null
            ? defaultYear
            : (selectedYear === 'all' || availableYears.includes(selectedYear))
                ? selectedYear
                : defaultYear;

    // Events matching selected year
    const eventsForYear = effectiveYear === 'all'
        ? eventsWithStats
        : eventsWithStats.filter(e => new Date(e.date).getFullYear() === effectiveYear);

    // 2. Available Locations for that year (sorted by event count desc, then alphabetically)
    const locationCounts = new Map<string, number>();
    eventsForYear.forEach(e => {
        const loc = e.location || 'Feucherolles';
        locationCounts.set(loc, (locationCounts.get(loc) || 0) + 1);
    });
    const availableLocations = Array.from(locationCounts.keys()).sort((a, b) => {
        const diff = (locationCounts.get(b) || 0) - (locationCounts.get(a) || 0);
        return diff !== 0 ? diff : a.localeCompare(b);
    });

    const effectiveLocation =
        selectedLocation !== 'all' && availableLocations.includes(selectedLocation)
            ? selectedLocation
            : 'all';

    // Events matching selected year + location
    const eventsForYearAndLoc = effectiveLocation === 'all'
        ? eventsForYear
        : eventsForYear.filter(e => (e.location || 'Feucherolles') === effectiveLocation);

    // 3. Available Specialties for that year + location (short_sprint -> sprint, short_individual -> individual)
    const typeCounts = new Map<string, number>();
    eventsForYearAndLoc.forEach(e => {
        const t = getSpecialtyDiscipline(e.type);
        typeCounts.set(t, (typeCounts.get(t) || 0) + 1);
    });
    const availableTypes = Array.from(typeCounts.keys()).sort((a, b) => {
        const ia = DISCIPLINE_ORDER.indexOf(a as typeof DISCIPLINE_ORDER[number]);
        const ib = DISCIPLINE_ORDER.indexOf(b as typeof DISCIPLINE_ORDER[number]);
        if (ia !== -1 && ib !== -1) return ia - ib;
        if (ia !== -1) return -1;
        if (ib !== -1) return 1;
        return a.localeCompare(b);
    });

    const effectiveType =
        selectedType !== 'all' && availableTypes.includes(selectedType)
            ? selectedType
            : 'all';

    // Final filtered events (grouped by specialty: sprint includes short_sprint, individual includes short_individual)
    const filteredEvents = effectiveType === 'all'
        ? eventsForYearAndLoc
        : eventsForYearAndLoc.filter(e => getSpecialtyDiscipline(e.type) === effectiveType);

    // Bib carries (Yellow for general, Red for specific discipline) & Season Progression Chart
    const compNameMap = new Map<number, string>();
    competitors.forEach(c => {
        if (c.id !== undefined) compNameMap.set(c.id, c.name);
    });

    const bibData = computeBibCarries(allEvents, allRaces);

    const bibScope: 'yellow' | 'violet' | 'red' =
        effectiveType !== 'all'
            ? 'red'
            : effectiveLocation !== 'all'
                ? 'violet'
                : 'yellow';

    const getBibCount = (compId?: number): number => {
        if (compId === undefined) return 0;
        const summary = effectiveYear === 'all'
            ? bibData.totalsByCompetitor.get(compId)
            : bibData.bySeason.get(effectiveYear)?.byCompetitor.get(compId);
        if (!summary) return 0;
        if (bibScope === 'yellow') return summary.yellowBibRaces;
        if (bibScope === 'violet') return summary.violetBibByLocation[effectiveLocation] || 0;
        const specType = getSpecialtyDiscipline(effectiveType);
        if (effectiveLocation !== 'all') {
            return summary.redBibByLocationDiscipline[`${effectiveLocation}___${specType}`] || 0;
        }
        return summary.redBibByDiscipline[specType] || 0;
    };

    const progressionData = effectiveYear !== 'all'
        ? computeSeasonProgression(filteredEvents, allRaces, 7)
        : null;

    // Compute rankings for filtered events
    const eventRankings = new Map<number, { competitorId: number; rank: number; points: number }[]>();
    let totalRacesCount = 0;

    filteredEvents.forEach(event => {
        const eventRaces = allRaces.filter(r => r.eventId === event.id && (r.totalTime || r.rank));
        totalRacesCount += eventRaces.length;

        if (event.type !== 'relay') {
            eventRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
        }

        const rankings = eventRaces.map((race, idx) => {
            let rank = idx + 1;
            if (race.rank) rank = race.rank;

            let points = 0;
            if (event.level >= 10) {
                if (event.level === 10) points = (rank === 1) ? 10 : 4;
                else if (event.level === 11) points = (rank === 1) ? 5 : 2;
                else if (event.level === 12) points = (rank === 1) ? 3 : 1;
            } else {
                const scale = POINTS_SYSTEM[event.level] || [];
                points = scale[rank - 1] || 0;

                if (isIndividualLike(event.type)) {
                    points = Math.ceil(points * 1.5);
                }
            }

            return { competitorId: race.competitorId, rank, points };
        });

        eventRankings.set(event.id!, rankings);
    });

    const eventMap = new Map(filteredEvents.map(e => [e.id!, e]));

    const stats = competitors
        .map(c => {
            let totalPoints = 0;
            let wins = 0;
            let podiums = 0;
            let racesCount = 0;
            const winsByPriority = [0, 0, 0, 0, 0, 0, 0];
            const pointsByYear = new Map<number, number[]>();

            eventRankings.forEach((rankings, eventId) => {
                const event = eventMap.get(eventId);
                if (!event) return;
                const year = new Date(event.date).getFullYear();

                const perf = rankings.find(r => r.competitorId === c.id);
                if (perf) {
                    racesCount++;
                    if (!pointsByYear.has(year)) pointsByYear.set(year, []);
                    pointsByYear.get(year)?.push(perf.points);

                    if (perf.rank === 1) {
                        wins++;
                        const level = event.level ?? 0;
                        const prio = getWinPriority(level);
                        if (prio >= 0) winsByPriority[prio]++;
                    }
                    if (perf.rank <= 3) podiums++;
                }
            });

            // Rule: Top 10 results per year
            pointsByYear.forEach(points => {
                const sorted = [...points].sort((a, b) => b - a);
                totalPoints += sorted.slice(0, 10).reduce((sum, p) => sum + p, 0);
            });

            return { ...c, totalPoints, wins, podiums, racesCount, winsByPriority };
        })
        .filter(c => c.totalPoints > 0 || c.racesCount > 0)
        .sort((a, b) => {
            if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;

            for (let i = 6; i >= 0; i--) {
                if (b.winsByPriority[i] !== a.winsByPriority[i]) {
                    return b.winsByPriority[i] - a.winsByPriority[i];
                }
            }

            if (b.wins !== a.wins) return b.wins - a.wins;
            if (b.podiums !== a.podiums) return b.podiums - a.podiums;
            return a.name.localeCompare(b.name);
        });

    const leaderPoints = stats[0]?.totalPoints || 1;

    const scopeParts = [
        effectiveYear === 'all' ? 'Toutes les saisons' : `Saison ${effectiveYear}`,
        effectiveLocation === 'all' ? 'Tous les lieux' : effectiveLocation,
        effectiveType === 'all' ? 'Toutes les épreuves' : (DISCIPLINE_LABELS[effectiveType] || effectiveType),
    ];

    const handleYearChange = (year: number | 'all') => {
        setSelectedYear(year);
        setSelectedLocation('all');
        setSelectedType('all');
    };

    const handleLocationChange = (loc: string) => {
        setSelectedLocation(loc);
        setSelectedType('all');
    };

    return (
        <div className="w-full space-y-8 pb-16">
            {/* Hero Header */}
            <div className="glass-panel p-6 md:p-8 rounded-3xl border border-yellow-500/20 bg-gradient-to-br from-yellow-500/10 via-slate-900/80 to-slate-900/90 relative overflow-hidden">
                <div className="absolute -top-24 -right-24 w-72 h-72 bg-yellow-500/10 rounded-full blur-3xl pointer-events-none" />
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start sm:items-center gap-4">
                        <div className="p-3.5 md:p-4 bg-gradient-to-br from-yellow-400/25 to-amber-600/20 border border-yellow-500/30 rounded-2xl shadow-lg shadow-yellow-500/10 shrink-0">
                            <Globe className="w-8 h-8 md:w-10 md:h-10 text-yellow-400" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                                    Classement Officiel
                                </span>
                                <span className="text-xs text-slate-400 font-medium">
                                    {scopeParts.join(' • ')}
                                </span>
                            </div>
                            <h1 className="text-3xl md:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 via-amber-400 to-yellow-600 flex items-center gap-3">
                                Super Classement Général
                                <Crown className="w-7 h-7 text-yellow-500 fill-current shrink-0 hidden sm:inline" />
                            </h1>
                            <p className="text-slate-400 text-sm md:text-base mt-1">
                                Vue globale multi-lieux et multi-disciplines — cliquez sur n'importe quel athlète pour ouvrir sa fiche.
                            </p>
                        </div>
                    </div>

                    {/* Quick KPI Pills */}
                    <div className="grid grid-cols-3 gap-3 shrink-0">
                        <div className="px-4 py-3 rounded-2xl bg-slate-900/70 border border-white/10 text-center">
                            <div className="flex items-center justify-center gap-1.5 text-yellow-400 text-xs font-bold uppercase tracking-wider mb-0.5">
                                <Flag className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Épreuves</span>
                            </div>
                            <div className="text-xl md:text-2xl font-black text-white">{filteredEvents.length}</div>
                        </div>
                        <div className="px-4 py-3 rounded-2xl bg-slate-900/70 border border-white/10 text-center">
                            <div className="flex items-center justify-center gap-1.5 text-cyan-400 text-xs font-bold uppercase tracking-wider mb-0.5">
                                <Users className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Classés</span>
                            </div>
                            <div className="text-xl md:text-2xl font-black text-white">{stats.length}</div>
                        </div>
                        <div className="px-4 py-3 rounded-2xl bg-slate-900/70 border border-white/10 text-center">
                            <div className="flex items-center justify-center gap-1.5 text-emerald-400 text-xs font-bold uppercase tracking-wider mb-0.5">
                                <Medal className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Départs</span>
                            </div>
                            <div className="text-xl md:text-2xl font-black text-white">{totalRacesCount}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Cascading Filters Panel: 1. Année -> 2. Lieu -> 3. Type d'épreuve */}
            <div className="glass-panel p-5 md:p-6 rounded-3xl border border-white/10 bg-slate-900/60 space-y-5">
                {/* Row 1: Season / Year */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-yellow-400 sm:w-36 shrink-0">
                        <Calendar className="w-4 h-4" />
                        <span>Saison</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {availableYears.map(year => (
                            <button
                                key={year}
                                type="button"
                                onClick={() => handleYearChange(year)}
                                className={clsx(
                                    "px-4 py-2 rounded-xl text-sm font-bold transition-all",
                                    effectiveYear === year
                                        ? "bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950 shadow-lg shadow-yellow-500/20"
                                        : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/5"
                                )}
                            >
                                {year}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => handleYearChange('all')}
                            className={clsx(
                                "px-4 py-2 rounded-xl text-sm font-bold transition-all",
                                effectiveYear === 'all'
                                    ? "bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950 shadow-lg shadow-yellow-500/20"
                                    : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/5"
                            )}
                        >
                            Global (Toutes)
                        </button>
                    </div>
                </div>

                {/* Row 2: Location (filtered by selected year) */}
                {availableLocations.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-4 border-t border-white/5">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-cyan-400 sm:w-36 shrink-0">
                            <MapPin className="w-4 h-4" />
                            <span>Lieu</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => handleLocationChange('all')}
                                className={clsx(
                                    "px-4 py-1.5 rounded-xl text-sm font-semibold transition-all",
                                    effectiveLocation === 'all'
                                        ? "bg-cyan-500 text-slate-950 font-bold shadow-lg shadow-cyan-500/20"
                                        : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/5"
                                )}
                            >
                                Tous les lieux ({eventsForYear.length})
                            </button>
                            {availableLocations.map(loc => (
                                <button
                                    key={loc}
                                    type="button"
                                    onClick={() => handleLocationChange(loc)}
                                    className={clsx(
                                        "px-4 py-1.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5",
                                        effectiveLocation === loc
                                            ? "bg-cyan-500 text-slate-950 font-bold shadow-lg shadow-cyan-500/20"
                                            : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/5"
                                    )}
                                >
                                    <span>{loc}</span>
                                    <span className={clsx(
                                        "text-[11px] px-1.5 py-0.2 rounded-md",
                                        effectiveLocation === loc ? "bg-black/20 text-slate-950" : "bg-white/10 text-slate-400"
                                    )}>
                                        {locationCounts.get(loc)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Row 3: Discipline / Type (filtered by selected year + location) */}
                {availableTypes.length > 0 && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-4 border-t border-white/5">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-purple-400 sm:w-36 shrink-0">
                            <Zap className="w-4 h-4" />
                            <span>Épreuve</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setSelectedType('all')}
                                className={clsx(
                                    "px-4 py-1.5 rounded-xl text-sm font-semibold transition-all",
                                    effectiveType === 'all'
                                        ? "bg-purple-500 text-white font-bold shadow-lg shadow-purple-500/20"
                                        : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/5"
                                )}
                            >
                                Toutes ({eventsForYearAndLoc.length})
                            </button>
                            {availableTypes.map(type => (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => setSelectedType(type)}
                                    className={clsx(
                                        "px-4 py-1.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5",
                                        effectiveType === type
                                            ? "bg-purple-500 text-white font-bold shadow-lg shadow-purple-500/20"
                                            : "bg-white/5 text-slate-300 hover:text-white hover:bg-white/10 border border-white/5"
                                    )}
                                >
                                    <span>{DISCIPLINE_LABELS[type] || type}</span>
                                    <span className={clsx(
                                        "text-[11px] px-1.5 py-0.2 rounded-md",
                                        effectiveType === type ? "bg-black/25 text-white" : "bg-white/10 text-slate-400"
                                    )}>
                                        {typeCounts.get(type)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {stats.length === 0 ? (
                <div className="glass-panel p-14 rounded-3xl text-center border border-white/10">
                    <Trophy className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <h3 className="text-xl font-bold text-slate-300 mb-2">Aucun résultat disponible</h3>
                    <p className="text-slate-500">Aucune course enregistrée pour cette sélection.</p>
                </div>
            ) : (
                <>
                    {/* Top 3 Visual 3-Step Podium Stage */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end pt-2">
                        {/* 2nd Place */}
                        {stats[1] && (
                            <motion.div
                                initial={{ opacity: 0, y: 24 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.45, delay: 0.08 }}
                                onClick={() => navigate(`/competitors/${stats[1].id}`)}
                                className="order-2 md:order-1 flex flex-col items-center cursor-pointer group"
                            >
                                <div className="w-full glass-panel p-6 rounded-t-3xl rounded-b-xl border border-slate-300/30 border-t-4 border-t-slate-300 bg-gradient-to-b from-slate-300/15 via-slate-900/80 to-slate-950/90 group-hover:-translate-y-1.5 transition-all">
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="w-11 h-11 rounded-2xl bg-slate-300/20 border border-slate-300/30 flex items-center justify-center text-2xl font-black text-slate-200">
                                            🥈
                                        </span>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                            -{leaderPoints - stats[1].totalPoints} pts
                                        </span>
                                    </div>
                                    <div className="text-center my-4">
                                        <h3 className="text-2xl md:text-3xl font-black text-white group-hover:text-slate-200 transition-colors">
                                            {getFirstName(stats[1].name)}
                                        </h3>
                                        <div className="text-4xl md:text-5xl font-black bg-clip-text text-transparent bg-gradient-to-r from-slate-200 to-slate-400 mt-2 font-mono">
                                            <AnimatedNumber value={stats[1].totalPoints} />
                                            <span className="text-base font-bold text-slate-400 ml-1">pts</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center">
                                        <div>
                                            <div className="text-[11px] text-slate-400 uppercase font-semibold">Courses</div>
                                            <div className="text-lg font-bold text-white">{stats[1].racesCount}</div>
                                        </div>
                                        <div>
                                            <div className="text-[11px] text-slate-400 uppercase font-semibold">Victoires</div>
                                            <div className="text-lg font-bold text-emerald-400">{stats[1].wins}</div>
                                        </div>
                                        <div>
                                            <div className="text-[11px] text-slate-400 uppercase font-semibold">Podiums</div>
                                            <div className="text-lg font-bold text-blue-400">{stats[1].podiums}</div>
                                        </div>
                                    </div>
                                </div>
                                <div className="w-[92%] py-2 rounded-b-2xl bg-gradient-to-r from-slate-300 via-slate-200 to-slate-400 text-slate-950 font-mono font-black text-sm text-center shadow-lg">
                                    #2 · ARGENT
                                </div>
                            </motion.div>
                        )}

                        {/* 1st Place */}
                        {stats[0] && (
                            <motion.div
                                initial={{ opacity: 0, y: 28 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.45 }}
                                onClick={() => navigate(`/competitors/${stats[0].id}`)}
                                className="order-1 md:order-2 flex flex-col items-center cursor-pointer group"
                            >
                                <div className="w-full glass-panel p-7 md:p-8 rounded-t-3xl rounded-b-xl border border-yellow-500/45 border-t-4 border-t-yellow-400 bg-gradient-to-b from-yellow-500/20 via-amber-500/5 to-slate-950/90 shadow-2xl shadow-yellow-500/15 group-hover:-translate-y-1.5 transition-all relative overflow-hidden">
                                    <div className="absolute top-0 right-0 w-40 h-40 bg-yellow-500/10 rounded-full -mr-16 -mt-16 blur-xl pointer-events-none" />
                                    <div className="relative z-10">
                                        <div className="flex items-center justify-between mb-3">
                                            <span className="w-12 h-12 rounded-2xl bg-yellow-500 text-slate-950 flex items-center justify-center text-2xl font-black shadow-lg shadow-yellow-500/30">
                                                🥇
                                            </span>
                                            <Crown className="w-9 h-9 text-yellow-400 fill-yellow-400/30 animate-bounce" />
                                        </div>
                                        <div className="text-center my-5">
                                            <h3 className="text-3xl md:text-4xl font-black text-yellow-300 drop-shadow-[0_0_12px_rgba(250,204,21,0.35)]">
                                                {getFirstName(stats[0].name)}
                                            </h3>
                                            <div className="text-5xl md:text-6xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 via-yellow-400 to-amber-500 mt-2 font-mono">
                                                <AnimatedNumber value={stats[0].totalPoints} />
                                                <span className="text-lg font-bold text-yellow-400/80 ml-1">pts</span>
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-3 gap-2 pt-4 border-t border-yellow-500/20 text-center">
                                            <div>
                                                <div className="text-[11px] text-slate-400 uppercase font-semibold">Courses</div>
                                                <div className="text-xl font-bold text-white">{stats[0].racesCount}</div>
                                            </div>
                                            <div>
                                                <div className="text-[11px] text-slate-400 uppercase font-semibold">Victoires</div>
                                                <div className="text-xl font-bold text-emerald-400">{stats[0].wins}</div>
                                            </div>
                                            <div>
                                                <div className="text-[11px] text-slate-400 uppercase font-semibold">Podiums</div>
                                                <div className="text-xl font-bold text-blue-400">{stats[0].podiums}</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                {(() => {
                                    const isYellowBibScope =
                                        effectiveYear !== 'all' &&
                                        effectiveLocation === 'all' &&
                                        effectiveType === 'all';
                                    const isVioletBibScope =
                                        effectiveLocation !== 'all' && effectiveType === 'all';
                                    const isRedBibScope = effectiveType !== 'all';
                                    const pedestalCls = isYellowBibScope
                                        ? 'from-yellow-300 via-amber-400 to-yellow-600 text-slate-950 shadow-yellow-500/20'
                                        : isVioletBibScope
                                            ? 'from-violet-400 via-purple-500 to-fuchsia-600 text-white shadow-violet-500/25'
                                            : isRedBibScope
                                                ? 'from-red-500 via-rose-500 to-red-700 text-white shadow-red-500/25'
                                                : 'from-amber-400 via-yellow-500 to-amber-700 text-slate-950 shadow-amber-500/20';
                                    const pedestalLabel = isYellowBibScope
                                        ? '#1 · DOSSARD JAUNE'
                                        : isVioletBibScope
                                            ? '#1 · DOSSARD VIOLET'
                                            : isRedBibScope
                                                ? '#1 · DOSSARD ROUGE'
                                                : '#1 · LEADER HISTORIQUE';
                                    return (
                                        <div
                                            className={clsx(
                                                'w-[94%] py-3.5 rounded-b-2xl bg-gradient-to-r font-mono font-black text-base text-center shadow-xl',
                                                pedestalCls
                                            )}
                                        >
                                            {pedestalLabel}
                                        </div>
                                    );
                                })()}
                            </motion.div>
                        )}

                        {/* 3rd Place */}
                        {stats[2] && (
                            <motion.div
                                initial={{ opacity: 0, y: 24 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.45, delay: 0.16 }}
                                onClick={() => navigate(`/competitors/${stats[2].id}`)}
                                className="order-3 md:order-3 flex flex-col items-center cursor-pointer group"
                            >
                                <div className="w-full glass-panel p-6 rounded-t-3xl rounded-b-xl border border-amber-700/35 border-t-4 border-t-amber-600 bg-gradient-to-b from-amber-700/15 via-slate-900/80 to-slate-950/90 group-hover:-translate-y-1.5 transition-all">
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="w-11 h-11 rounded-2xl bg-amber-700/25 border border-amber-600/30 flex items-center justify-center text-2xl font-black text-amber-500">
                                            🥉
                                        </span>
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                            -{leaderPoints - stats[2].totalPoints} pts
                                        </span>
                                    </div>
                                    <div className="text-center my-4">
                                        <h3 className="text-2xl md:text-3xl font-black text-white group-hover:text-amber-400 transition-colors">
                                            {getFirstName(stats[2].name)}
                                        </h3>
                                        <div className="text-4xl md:text-5xl font-black bg-clip-text text-transparent bg-gradient-to-r from-amber-400 to-amber-700 mt-2 font-mono">
                                            <AnimatedNumber value={stats[2].totalPoints} />
                                            <span className="text-base font-bold text-amber-500/80 ml-1">pts</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center">
                                        <div>
                                            <div className="text-[11px] text-slate-400 uppercase font-semibold">Courses</div>
                                            <div className="text-lg font-bold text-white">{stats[2].racesCount}</div>
                                        </div>
                                        <div>
                                            <div className="text-[11px] text-slate-400 uppercase font-semibold">Victoires</div>
                                            <div className="text-lg font-bold text-emerald-400">{stats[2].wins}</div>
                                        </div>
                                        <div>
                                            <div className="text-[11px] text-slate-400 uppercase font-semibold">Podiums</div>
                                            <div className="text-lg font-bold text-blue-400">{stats[2].podiums}</div>
                                        </div>
                                    </div>
                                </div>
                                <div className="w-[90%] py-1.5 rounded-b-2xl bg-gradient-to-r from-orange-400 via-amber-600 to-amber-800 text-white font-mono font-black text-xs text-center shadow-lg">
                                    #3 · BRONZE
                                </div>
                            </motion.div>
                        )}
                    </div>

                    {/* Season Progression Chart (Course au Gros Globe) */}
                    {progressionData && progressionData.events.length >= 2 && (
                        <SeasonProgressionChart
                            data={progressionData}
                            competitorNameMap={compNameMap}
                            title={
                                effectiveType === 'all'
                                    ? `Course au ${effectiveLocation === 'all' ? 'Gros Globe' : `Globe ${effectiveLocation}`} ${effectiveYear}`
                                    : `Course au Petit Globe ${DISCIPLINE_LABELS[effectiveType] || effectiveType} ${effectiveYear}`
                            }
                            subtitle={`Évolution cumulée des points sur ${progressionData.events.length} événements (${effectiveLocation === 'all' ? 'Tous lieux' : effectiveLocation})`}
                            accent={bibScope}
                        />
                    )}

                    {/* Full Standings Table */}
                    <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 bg-slate-900/60">
                        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <h2 className="text-xl md:text-2xl font-black text-white flex items-center gap-3">
                                <Trophy className="w-6 h-6 text-yellow-500" />
                                Classement Complet
                            </h2>
                            <span className="text-xs font-medium text-slate-400">
                                {stats.length} athlète{stats.length > 1 ? 's' : ''} classé{stats.length > 1 ? 's' : ''} • Top 10 courses par saison
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-white/5 border-b border-white/10">
                                    <tr className="text-slate-400 text-xs uppercase tracking-wider">
                                        <th className="px-4 md:px-6 py-4 font-bold w-20 text-center">Rang</th>
                                        <th className="px-4 md:px-6 py-4 font-bold">Athlète</th>
                                        <th className="hidden md:table-cell px-4 py-4 font-bold w-48">Progression</th>
                                        <th className="px-3 md:px-5 py-4 font-bold text-center">Courses</th>
                                        <th className="hidden md:table-cell px-4 py-4 font-bold text-center">
                                            {bibScope === 'yellow' ? '🟡 Jaune' : bibScope === 'violet' ? '🟣 Violet' : '🔴 Rouge'}
                                        </th>
                                        <th className="hidden sm:table-cell px-4 md:px-5 py-4 font-bold text-center">Victoires</th>
                                        <th className="hidden sm:table-cell px-4 md:px-5 py-4 font-bold text-center">Podiums</th>
                                        <th className="px-4 md:px-6 py-4 font-bold text-right">Points</th>
                                        <th className="hidden lg:table-cell px-6 py-4 font-bold text-right">Écart</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {stats.map((c, idx) => {
                                        const pct = leaderPoints > 0 ? Math.max(4, Math.round((c.totalPoints / leaderPoints) * 100)) : 0;
                                        const gap = leaderPoints - c.totalPoints;

                                        return (
                                            <tr
                                                key={c.id}
                                                onClick={() => navigate(`/competitors/${c.id}`)}
                                                className="hover:bg-white/10 transition-colors cursor-pointer group"
                                            >
                                                <td className="px-4 md:px-6 py-4 text-center">
                                                    <span
                                                        className={clsx(
                                                            "inline-flex items-center justify-center w-9 h-9 rounded-xl font-black text-sm",
                                                            idx === 0
                                                                ? "bg-yellow-500/20 text-yellow-400 border border-yellow-500/40"
                                                                : idx === 1
                                                                    ? "bg-slate-300/20 text-slate-200 border border-slate-300/30"
                                                                    : idx === 2
                                                                        ? "bg-amber-700/25 text-amber-400 border border-amber-600/30"
                                                                        : "bg-white/5 text-slate-400"
                                                        )}
                                                    >
                                                        {idx + 1}
                                                    </span>
                                                </td>
                                                <td className="px-4 md:px-6 py-4">
                                                    <div className="font-bold text-base md:text-lg text-white group-hover:text-yellow-400 transition-colors">
                                                        {getFirstName(c.name)}
                                                    </div>
                                                </td>
                                                <td className="hidden md:table-cell px-4 py-4">
                                                    <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                                                        <div
                                                            className={clsx(
                                                                "h-full rounded-full transition-all duration-500",
                                                                idx === 0
                                                                    ? "bg-gradient-to-r from-yellow-400 to-amber-500"
                                                                    : idx === 1
                                                                        ? "bg-gradient-to-r from-slate-300 to-slate-400"
                                                                        : idx === 2
                                                                            ? "bg-gradient-to-r from-amber-500 to-amber-700"
                                                                            : "bg-gradient-to-r from-blue-500 to-cyan-400"
                                                            )}
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                </td>
                                                <td className="px-3 md:px-5 py-4 text-center text-slate-300 font-semibold">
                                                    {c.racesCount}
                                                </td>
                                                <td className="hidden md:table-cell px-4 py-4 text-center">
                                                    {(() => {
                                                        const bibs = getBibCount(c.id);
                                                        if (bibs === 0) return <span className="text-slate-600 font-mono text-xs">—</span>;
                                                        return (
                                                            <span
                                                                title={
                                                                    bibScope === 'yellow'
                                                                        ? `${bibs} course${bibs > 1 ? 's' : ''} disputée${bibs > 1 ? 's' : ''} avec le Dossard Jaune`
                                                                        : bibScope === 'violet'
                                                                            ? `${bibs} course${bibs > 1 ? 's' : ''} disputée${bibs > 1 ? 's' : ''} avec le Dossard Violet (${effectiveLocation})`
                                                                            : `${bibs} course${bibs > 1 ? 's' : ''} disputée${bibs > 1 ? 's' : ''} avec le Dossard Rouge`
                                                                }
                                                                className={clsx(
                                                                    'inline-flex items-center justify-center gap-1 px-2.5 py-1 rounded-lg font-mono font-black text-xs border',
                                                                    bibScope === 'yellow'
                                                                        ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
                                                                        : bibScope === 'violet'
                                                                            ? 'bg-violet-500/20 text-violet-300 border-violet-500/40'
                                                                            : 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                                                                )}
                                                            >
                                                                {bibs}
                                                            </span>
                                                        );
                                                    })()}
                                                </td>
                                                <td className="hidden sm:table-cell px-4 md:px-5 py-4 text-center">
                                                    <span
                                                        className={clsx(
                                                            "inline-flex items-center justify-center min-w-[2rem] h-8 px-2 rounded-lg font-bold text-sm",
                                                            c.wins > 0 ? "bg-emerald-500/20 text-emerald-400" : "text-slate-600"
                                                        )}
                                                    >
                                                        {c.wins}
                                                    </span>
                                                </td>
                                                <td className="hidden sm:table-cell px-4 md:px-5 py-4 text-center">
                                                    <span
                                                        className={clsx(
                                                            "inline-flex items-center justify-center min-w-[2rem] h-8 px-2 rounded-lg font-bold text-sm",
                                                            c.podiums > 0 ? "bg-blue-500/20 text-blue-400" : "text-slate-600"
                                                        )}
                                                    >
                                                        {c.podiums}
                                                    </span>
                                                </td>
                                                <td className="px-4 md:px-6 py-4 text-right font-mono font-black text-xl md:text-2xl bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-amber-500">
                                                    {c.totalPoints}
                                                </td>
                                                <td className="hidden lg:table-cell px-6 py-4 text-right font-mono text-xs font-bold">
                                                    {idx === 0 ? (
                                                        <span className="px-2.5 py-1 rounded-full bg-yellow-500/20 text-yellow-300 border border-yellow-500/30">
                                                            Leader
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-500">-{gap} pts</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* ===============================================================
                     * FILTER-AWARE STATS & PERFORMANCES PANEL
                     * - Shooting Accuracy ALWAYS displayed (all filter combos)
                     * - Best Total Times, Best Laps & Best Avg Lap Pace displayed
                     *   ONLY when BOTH a specific Location AND a specific non-relay
                     *   Discipline are selected (apples-to-apples track comparison!)
                     * =============================================================*/}
                    {(() => {
                        const filteredEventIds = new Set(filteredEvents.map(e => e.id!));
                        const periodNonRelayRaces = allRaces.filter(r => {
                            if (!filteredEventIds.has(r.eventId)) return false;
                            const ev = eventMap.get(r.eventId);
                            return Boolean(ev && ev.type !== 'relay');
                        });

                        // 1. Shooting Accuracy Leaderboard (always valid for any filter!)
                        const shooterRaw = competitors.map(c => {
                            let proneHits = 0, proneShots = 0;
                            let standHits = 0, standShots = 0;
                            let racesWithShoot = 0;
                            periodNonRelayRaces.forEach(r => {
                                if (r.competitorId !== c.id) return;
                                const ev = eventMap.get(r.eventId);
                                const isIndiv = isIndividualLike(ev?.type);
                                let counted = false;
                                const addSt = (stNum: 1 | 2 | 3 | 4, score?: { errors: number }) => {
                                    if (!score) return;
                                    const hits = Math.max(0, 5 - score.errors);
                                    if (getShootingPosture(ev, stNum) === 'prone') {
                                        proneHits += hits;
                                        proneShots += 5;
                                    } else {
                                        standHits += hits;
                                        standShots += 5;
                                    }
                                    counted = true;
                                };
                                addSt(1, r.shooting1);
                                addSt(2, r.shooting2);
                                if (isIndiv) {
                                    addSt(3, r.shooting3);
                                    addSt(4, r.shooting4);
                                }
                                if (counted) racesWithShoot++;
                            });
                            const hits = proneHits + standHits;
                            const shots = proneShots + standShots;
                            return {
                                id: c.id!,
                                name: c.name,
                                hits,
                                shots,
                                accuracy: shots > 0 ? (hits / shots) * 100 : 0,
                                pronePct: proneShots > 0 ? (proneHits / proneShots) * 100 : null,
                                standPct: standShots > 0 ? (standHits / standShots) * 100 : null,
                                racesWithShoot,
                            };
                        });

                        const maxShotsInScope = shooterRaw.reduce((m, s) => Math.max(m, s.shots), 0);
                        const minShotsRequired = maxShotsInScope >= 10 ? 10 : 5;
                        const bestShooters = shooterRaw
                            .filter(s => s.shots >= minShotsRequired)
                            .sort((a, b) => b.accuracy - a.accuracy || b.shots - a.shots);

                        const showTrackTimeStats =
                            effectiveLocation !== 'all' &&
                            effectiveType !== 'all' &&
                            effectiveType !== 'relay';

                        const distinctRawFormats = Array.from(
                            new Set<string>(
                                filteredEvents
                                    .filter(e => e.type !== 'relay')
                                    .map(e => e.type || 'sprint')
                            )
                        );
                        const activeChronoFormat =
                            distinctRawFormats.length > 1
                                ? (selectedChronoFormat && distinctRawFormats.includes(selectedChronoFormat)
                                    ? selectedChronoFormat
                                    : distinctRawFormats[0])
                                : (distinctRawFormats[0] || effectiveType);

                        const chronoRaces = distinctRawFormats.length > 1
                            ? periodNonRelayRaces.filter(r => (eventMap.get(r.eventId)?.type || 'sprint') === activeChronoFormat)
                            : periodNonRelayRaces;

                        const isIndiv = isIndividualLike(effectiveType);
                        const expectedLaps = isIndiv ? 5 : 3;

                        // 2, 3, 4. Total Times, Best Laps, Best Lap Averages (apples-to-apples track format!)
                        const bestTotalTimes = showTrackTimeStats
                            ? chronoRaces
                                .filter(r => r.totalTime && r.totalTime > 0)
                                .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0))
                                .slice(0, 5)
                            : [];

                        const allLaps: { competitorId: number; raceId: number; eventId: number; lapNum: number; time: number }[] = [];
                        const bestAvgs: { competitorId: number; raceId: number; eventId: number; avgTime: number }[] = [];

                        if (showTrackTimeStats) {
                            for (const r of chronoRaces) {
                                if (!r.id) continue;
                                const laps = extractValidLaps(r, isIndiv);
                                for (const l of laps) {
                                    allLaps.push({
                                        competitorId: r.competitorId,
                                        raceId: r.id,
                                        eventId: r.eventId,
                                        lapNum: l.lapNum,
                                        time: l.time,
                                    });
                                }
                                if (laps.length === expectedLaps) {
                                    const avgTime = laps.reduce((acc, l) => acc + l.time, 0) / expectedLaps;
                                    bestAvgs.push({
                                        competitorId: r.competitorId,
                                        raceId: r.id,
                                        eventId: r.eventId,
                                        avgTime,
                                    });
                                }
                            }
                            allLaps.sort((a, b) => a.time - b.time);
                            bestAvgs.sort((a, b) => a.avgTime - b.avgTime);
                        }

                        const topLaps = allLaps.slice(0, 5);
                        const topAvgs = bestAvgs.slice(0, 5);

                        if (bestShooters.length === 0 && !showTrackTimeStats) return null;

                        const scopeSubtitle = [
                            effectiveYear === 'all' ? 'Toutes saisons' : `Saison ${effectiveYear}`,
                            effectiveLocation === 'all' ? 'Tous les lieux' : effectiveLocation,
                            effectiveType === 'all' ? 'Toutes épreuves' : (DISCIPLINE_LABELS[effectiveType] || effectiveType),
                        ].join(' · ');

                        return (
                            <section className="space-y-5 pt-2">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1">
                                    <div>
                                        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
                                            <Target className="w-6 h-6 text-cyan-400" />
                                            <span>
                                                {showTrackTimeStats
                                                    ? `Performances & Chronos — ${DISCIPLINE_LABELS[activeChronoFormat] || activeChronoFormat} ${effectiveLocation}`
                                                    : 'Précision au Tir de la Sélection'}
                                            </span>
                                        </h2>
                                        <p className="text-xs text-slate-400 mt-0.5">{scopeSubtitle}</p>
                                    </div>
                                    {showTrackTimeStats && distinctRawFormats.length > 1 ? (
                                        <div className="flex items-center gap-1.5 bg-slate-900/80 p-1 rounded-xl border border-white/10 self-start sm:self-auto">
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-2">
                                                Chronos :
                                            </span>
                                            {distinctRawFormats.map(fmt => (
                                                <button
                                                    key={fmt}
                                                    type="button"
                                                    onClick={() => setSelectedChronoFormat(fmt)}
                                                    className={clsx(
                                                        'px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer',
                                                        activeChronoFormat === fmt
                                                            ? 'bg-emerald-500 text-slate-950 font-black'
                                                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                                                    )}
                                                >
                                                    {DISCIPLINE_LABELS[fmt] || fmt}
                                                </button>
                                            ))}
                                        </div>
                                    ) : !showTrackTimeStats && effectiveType !== 'relay' && (
                                        <span className="text-[11px] text-slate-400 bg-white/5 border border-white/10 px-3 py-1.5 rounded-xl self-start sm:self-auto">
                                            Filtre sur un <strong className="text-slate-200">lieu</strong> + une <strong className="text-slate-200">épreuve</strong> pour afficher les chronos & tours
                                        </span>
                                    )}
                                </div>

                                {showTrackTimeStats ? (
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                        {/* CARD 1: Meilleurs Temps Totaux */}
                                        <div className="rounded-3xl border border-emerald-500/25 bg-slate-900/70 p-6 shadow-xl">
                                            <div className="flex items-center justify-between mb-4">
                                                <h3 className="text-lg font-black text-white flex items-center gap-2">
                                                    <Timer className="w-5 h-5 text-emerald-400" />
                                                    Meilleurs Temps Totaux
                                                </h3>
                                                <span className="text-[11px] font-bold text-emerald-300/80 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-0.5 rounded-full">
                                                    Top {bestTotalTimes.length}
                                                </span>
                                            </div>
                                            {bestTotalTimes.length === 0 ? (
                                                <p className="text-sm text-slate-500 italic py-4">Aucun chrono enregistré.</p>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    {bestTotalTimes.map((race, idx) => {
                                                        const comp = competitors.find(c => c.id === race.competitorId);
                                                        const ev = eventMap.get(race.eventId);
                                                        return (
                                                            <div
                                                                key={race.id}
                                                                onClick={() => comp?.id && race.id && navigate(`/competitors/${comp.id}/analysis/${race.id}`)}
                                                                className="flex items-center justify-between p-3 rounded-2xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer group"
                                                            >
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                                        {idx + 1}
                                                                    </span>
                                                                    <div className="min-w-0">
                                                                        <div
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                if (comp?.id) navigate(`/competitors/${comp.id}`);
                                                                            }}
                                                                            className="font-bold text-sm text-white group-hover:text-emerald-300 truncate"
                                                                        >
                                                                            {getFirstName(comp?.name)}
                                                                        </div>
                                                                        <div className="text-[11px] text-slate-400 truncate">
                                                                            {ev?.name}{ev ? ` · ${new Date(ev.date).getFullYear()}` : ''}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <span className="font-mono font-black text-emerald-400 text-base shrink-0 ml-3">
                                                                    {formatChronoMs(race.totalTime || 0)}
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>

                                        {/* CARD 2: Meilleurs Tireurs */}
                                        <div className="rounded-3xl border border-blue-500/25 bg-slate-900/70 p-6 shadow-xl">
                                            <div className="flex items-center justify-between mb-4">
                                                <h3 className="text-lg font-black text-white flex items-center gap-2">
                                                    <Target className="w-5 h-5 text-blue-400" />
                                                    Meilleurs Tireurs
                                                </h3>
                                                <span className="text-[11px] font-bold text-blue-300/80 bg-blue-500/10 border border-blue-500/25 px-2.5 py-0.5 rounded-full">
                                                    Min. {minShotsRequired} tirs
                                                </span>
                                            </div>
                                            {bestShooters.length === 0 ? (
                                                <p className="text-sm text-slate-500 italic py-4">Pas encore de statistiques de tir.</p>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    {bestShooters.slice(0, 5).map((s, idx) => (
                                                        <div
                                                            key={s.id}
                                                            onClick={() => navigate(`/competitors/${s.id}`)}
                                                            className="flex items-center justify-between p-3 rounded-2xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer group"
                                                        >
                                                            <div className="flex items-center gap-3 min-w-0">
                                                                <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                                    {idx + 1}
                                                                </span>
                                                                <div className="min-w-0">
                                                                    <div className="font-bold text-sm text-white group-hover:text-blue-300 truncate">
                                                                        {getFirstName(s.name)}
                                                                    </div>
                                                                    <div className="text-[11px] text-slate-400 flex items-center gap-2">
                                                                        <span>{s.hits}/{s.shots} cibles</span>
                                                                        {s.pronePct !== null && s.standPct !== null && (
                                                                            <span className="text-slate-500">
                                                                                (C {Math.round(s.pronePct)}% · D {Math.round(s.standPct)}%)
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            <span className="font-mono font-black text-blue-300 text-base shrink-0 ml-3">
                                                                {s.accuracy.toFixed(1)}%
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        {/* CARD 3: Meilleurs Tours */}
                                        <div className="rounded-3xl border border-cyan-500/25 bg-slate-900/70 p-6 shadow-xl">
                                            <div className="flex items-center justify-between mb-4">
                                                <h3 className="text-lg font-black text-white flex items-center gap-2">
                                                    <Snowflake className="w-5 h-5 text-cyan-400" />
                                                    Meilleurs Tours
                                                </h3>
                                                <span className="text-[11px] font-bold text-cyan-300/80 bg-cyan-500/10 border border-cyan-500/25 px-2.5 py-0.5 rounded-full">
                                                    Tour le plus rapide
                                                </span>
                                            </div>
                                            {topLaps.length === 0 ? (
                                                <p className="text-sm text-slate-500 italic py-4">Aucun temps de tour enregistré.</p>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    {topLaps.map((lap, idx) => {
                                                        const comp = competitors.find(c => c.id === lap.competitorId);
                                                        const ev = eventMap.get(lap.eventId);
                                                        return (
                                                            <div
                                                                key={`${lap.raceId}-${lap.lapNum}`}
                                                                onClick={() => comp?.id && navigate(`/competitors/${comp.id}/analysis/${lap.raceId}`)}
                                                                className="flex items-center justify-between p-3 rounded-2xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer group"
                                                            >
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                                        {idx + 1}
                                                                    </span>
                                                                    <div className="min-w-0">
                                                                        <div
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                if (comp?.id) navigate(`/competitors/${comp.id}`);
                                                                            }}
                                                                            className="font-bold text-sm text-white group-hover:text-cyan-300 truncate"
                                                                        >
                                                                            {getFirstName(comp?.name)}
                                                                        </div>
                                                                        <div className="text-[11px] text-slate-400 truncate">
                                                                            Tour {lap.lapNum}{ev ? ` · ${ev.name}` : ''}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <span className="font-mono font-black text-cyan-300 text-base shrink-0 ml-3">
                                                                    {formatChronoMs(lap.time)}
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>

                                        {/* CARD 4: Meilleures Moyennes par Tour (3 tours ou 5 tours) */}
                                        <div className="rounded-3xl border border-amber-500/25 bg-slate-900/70 p-6 shadow-xl">
                                            <div className="flex items-center justify-between mb-4">
                                                <h3 className="text-lg font-black text-white flex items-center gap-2">
                                                    <Zap className="w-5 h-5 text-amber-400" />
                                                    Meilleures Moyennes / Tour ({expectedLaps} tours)
                                                </h3>
                                                <span className="text-[11px] font-bold text-amber-300/80 bg-amber-500/10 border border-amber-500/25 px-2.5 py-0.5 rounded-full">
                                                    Rythme ski pur
                                                </span>
                                            </div>
                                            {topAvgs.length === 0 ? (
                                                <p className="text-sm text-slate-500 italic py-4">Aucune course complète avec tous les temps de tour.</p>
                                            ) : (
                                                <div className="space-y-2.5">
                                                    {topAvgs.map((avg, idx) => {
                                                        const comp = competitors.find(c => c.id === avg.competitorId);
                                                        const ev = eventMap.get(avg.eventId);
                                                        return (
                                                            <div
                                                                key={`${avg.raceId}-avg-${idx}`}
                                                                onClick={() => comp?.id && navigate(`/competitors/${comp.id}/analysis/${avg.raceId}`)}
                                                                className="flex items-center justify-between p-3 rounded-2xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer group"
                                                            >
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                                        {idx + 1}
                                                                    </span>
                                                                    <div className="min-w-0">
                                                                        <div
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                if (comp?.id) navigate(`/competitors/${comp.id}`);
                                                                            }}
                                                                            className="font-bold text-sm text-white group-hover:text-amber-300 truncate"
                                                                        >
                                                                            {getFirstName(comp?.name)}
                                                                        </div>
                                                                        <div className="text-[11px] text-slate-400 truncate">
                                                                            Moy. / tour{ev ? ` · ${ev.name}` : ''}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <span className="font-mono font-black text-amber-300 text-base shrink-0 ml-3">
                                                                    {formatChronoMs(avg.avgTime)}
                                                                </span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ) : (
                                    /* Shooting-only full-width card when Location or Discipline is not narrowed down */
                                    bestShooters.length > 0 && (
                                        <div className="rounded-3xl border border-blue-500/25 bg-slate-900/70 p-6 shadow-xl">
                                            <div className="flex items-center justify-between mb-4">
                                                <h3 className="text-lg font-black text-white flex items-center gap-2">
                                                    <Target className="w-5 h-5 text-blue-400" />
                                                    Meilleurs Tireurs (Précision Globale)
                                                </h3>
                                                <span className="text-[11px] font-bold text-blue-300/80 bg-blue-500/10 border border-blue-500/25 px-2.5 py-0.5 rounded-full">
                                                    Min. {minShotsRequired} tirs · Top {Math.min(8, bestShooters.length)}
                                                </span>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                                {bestShooters.slice(0, 8).map((s, idx) => (
                                                    <div
                                                        key={s.id}
                                                        onClick={() => navigate(`/competitors/${s.id}`)}
                                                        className="flex items-center justify-between p-3.5 rounded-2xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer group"
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs shrink-0', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                                {idx + 1}
                                                            </span>
                                                            <div className="min-w-0">
                                                                <div className="font-bold text-sm text-white group-hover:text-blue-300 truncate">
                                                                    {getFirstName(s.name)}
                                                                </div>
                                                                <div className="text-[11px] text-slate-400 flex items-center gap-2">
                                                                    <span>{s.hits}/{s.shots} cibles</span>
                                                                    {s.pronePct !== null && s.standPct !== null && (
                                                                        <span className="text-slate-500">
                                                                            (Couché {Math.round(s.pronePct)}% · Debout {Math.round(s.standPct)}%)
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <span className="font-mono font-black text-blue-300 text-lg shrink-0 ml-3">
                                                            {s.accuracy.toFixed(1)}%
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )
                                )}
                            </section>
                        );
                    })()}
                </>
            )}
        </div>
    );
};
