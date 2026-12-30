import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type RaceMode } from '../db/db';
import { Trophy, Star, Timer, Target, Snowflake, Zap, MapPin, Calendar, ArrowRight, Users } from 'lucide-react';
import clsx from 'clsx';
import { useLocation } from '../context/LocationContext';
import { getFirstName } from '../utils/formatName';
import { computeBibCarries, computeSeasonProgression } from '../utils/bibs';
import { SeasonProgressionChart } from '../components/SeasonProgressionChart';
import { getSpecialtyDiscipline, isIndividualLike } from '../utils/raceRules';

interface StatsByTypeProps {
    type: RaceMode;
    title: string;
}

const MODE_THEME: Record<RaceMode, {
    icon: typeof Zap;
    heroBg: string;
    heroGlow: string;
    pillActive: string;
    badge: string;
}> = {
    sprint: {
        icon: Zap,
        heroBg: 'from-slate-900/95 via-blue-950/55 to-slate-900/90',
        heroGlow: 'bg-blue-500/20',
        pillActive: 'bg-blue-500 text-white border-blue-400',
        badge: 'bg-blue-500/20 text-blue-300 border-blue-400/35',
    },
    short_sprint: {
        icon: Zap,
        heroBg: 'from-slate-900/95 via-sky-950/55 to-slate-900/90',
        heroGlow: 'bg-sky-500/20',
        pillActive: 'bg-sky-500 text-slate-950 border-sky-400 font-black',
        badge: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
    },
    pursuit: {
        icon: Timer,
        heroBg: 'from-slate-900/95 via-purple-950/55 to-slate-900/90',
        heroGlow: 'bg-purple-500/20',
        pillActive: 'bg-purple-500 text-white border-purple-400',
        badge: 'bg-purple-500/20 text-purple-300 border-purple-400/35',
    },
    individual: {
        icon: Target,
        heroBg: 'from-slate-900/95 via-amber-950/45 to-slate-900/90',
        heroGlow: 'bg-amber-500/20',
        pillActive: 'bg-amber-500 text-slate-950 border-amber-400 font-black',
        badge: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
    },
    short_individual: {
        icon: Target,
        heroBg: 'from-slate-900/95 via-cyan-950/50 to-slate-900/90',
        heroGlow: 'bg-cyan-500/20',
        pillActive: 'bg-cyan-500 text-slate-950 border-cyan-400 font-black',
        badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/35',
    },
    relay: {
        icon: Users,
        heroBg: 'from-slate-900/95 via-emerald-950/50 to-slate-900/90',
        heroGlow: 'bg-emerald-500/20',
        pillActive: 'bg-emerald-500 text-slate-950 border-emerald-400 font-black',
        badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
    },
};

export const StatsByType = ({ type, title }: StatsByTypeProps) => {
    const navigate = useNavigate();
    const { location } = useLocation();
    const competitors = useLiveQuery(() => db.competitors.toArray());
    const events = useLiveQuery(() => db.events.where('location').equals(location).toArray(), [location]);
    const allRaces = useLiveQuery(() => db.races.toArray());
    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');

    if (!competitors || !events || !allRaces) return null;

    const theme = MODE_THEME[type] || MODE_THEME.sprint;
    const TypeIcon = theme.icon;

    const typeEvents = events.filter(e => e.type === type || (!e.type && type === 'sprint'));
    const availableYears = Array.from(new Set(typeEvents.map(e => new Date(e.date).getFullYear()))).sort((a, b) => b - a);

    const filteredEvents = selectedYear === 'all'
        ? typeEvents
        : typeEvents.filter(e => new Date(e.date).getFullYear() === selectedYear);

    const eventRankings = new Map<number, { competitorId: number; rank: number; points: number }[]>();

    const POINTS_SYSTEM = {
        0: [5, 3, 1],
        1: [10, 7, 5, 3, 1],
        2: [20, 14, 10, 6, 3],
        3: [50, 35, 25, 15, 10],
        4: [100, 80, 60, 40, 20, 16, 12, 8],
        5: [200, 140, 100, 60, 40, 30, 20, 10, 5, 2]
    };

    filteredEvents.forEach(event => {
        const eventRaces = allRaces.filter(r => r.eventId === event.id && r.totalTime);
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
                const scale = POINTS_SYSTEM[event.level as keyof typeof POINTS_SYSTEM] || [];
                points = scale[rank - 1] || 0;
                if (isIndividualLike(event.type)) points = Math.ceil(points * 1.5);
            }
            return { competitorId: race.competitorId, rank, points };
        });

        eventRankings.set(event.id!, rankings);
    });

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

    const eventMap = new Map(filteredEvents.map(e => [e.id, e]));

    const competitorStats = competitors.map(c => {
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
                if (!pointsByYear.has(year)) pointsByYear.set(year, []);
                pointsByYear.get(year)?.push(perf.points);

                racesCount++;
                if (perf.rank === 1) {
                    wins++;
                    const p = getWinPriority(event.level ?? 0);
                    if (p >= 0 && p < 7) winsByPriority[p]++;
                }
                if (perf.rank <= 3) podiums++;
            }
        });

        pointsByYear.forEach(points => {
            const sorted = [...points].sort((a, b) => b - a);
            totalPoints += sorted.slice(0, 10).reduce((sum, p) => sum + p, 0);
        });

        return { ...c, totalPoints, wins, podiums, racesCount, winsByPriority };
    }).filter(c => c.totalPoints > 0 || c.racesCount > 0);

    competitorStats.sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        for (let i = 6; i >= 0; i--) {
            if (b.winsByPriority[i] !== a.winsByPriority[i]) return b.winsByPriority[i] - a.winsByPriority[i];
        }
        if (b.wins !== a.wins) return b.wins - a.wins;
        if (b.podiums !== a.podiums) return b.podiums - a.podiums;
        return a.name.localeCompare(b.name);
    });

    const filteredEventIds = filteredEvents.map(e => e.id);
    const currentPeriodRaces = allRaces.filter(r => filteredEventIds.includes(r.eventId));

    const compNameMap = new Map<number, string>();
    competitors.forEach(c => {
        if (c.id !== undefined) compNameMap.set(c.id, c.name);
    });
    const siteBibs = computeBibCarries(events, allRaces, location);
    const getRedBibCount = (compId?: number): number => {
        if (compId === undefined) return 0;
        const summary = selectedYear === 'all'
            ? siteBibs.totalsByCompetitor.get(compId)
            : siteBibs.bySeason.get(selectedYear)?.byCompetitor.get(compId);
        return summary?.redBibByDiscipline[getSpecialtyDiscipline(type)] || 0;
    };
    const progressionData = selectedYear !== 'all'
        ? computeSeasonProgression(filteredEvents, allRaces, 7)
        : null;

    // Calculate Best Laps & Averages (timestamp-safe!)
    const racePerformances: { competitorId: number; avgTime: number; raceId: number; lapsCount: number }[] = [];
    const allLaps = currentPeriodRaces.flatMap(race => {
        const s = race.splits || {};
        const laps: { competitorId: number; time: number; lapNum: number; raceId: number }[] = [];
        const startVal = s.start || 0;
        const getDur = (end: number | undefined, start: number) => {
            if (end === undefined) return null;
            return (end > 1e12) === (start > 1e12) ? end - start : end;
        };

        const l1 = getDur(s.lap1, startVal);
        if (l1 && l1 > 10000 && l1 < 3600000) laps.push({ competitorId: race.competitorId, time: l1, lapNum: 1, raceId: race.id! });

        if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) {
            const l2 = s.lap2 - s.shoot1;
            if (l2 > 10000 && l2 < 3600000) laps.push({ competitorId: race.competitorId, time: l2, lapNum: 2, raceId: race.id! });
        }

        const finishVal = s.finish || race.totalTime || 0;
        const totalDuration = getDur(finishVal, startVal) || finishVal;
        const getLastLap = (lastShoot?: number) => {
            if (lastShoot === undefined) return null;
            if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) return s.finish - lastShoot;
            if (lastShoot < 1e12 && totalDuration > lastShoot) return totalDuration - lastShoot;
            if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime && startVal + race.totalTime > lastShoot) return startVal + race.totalTime - lastShoot;
            return null;
        };

        if (type === 'individual') {
            if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) {
                const l3 = s.lap3 - s.shoot2;
                if (l3 > 10000 && l3 < 3600000) laps.push({ competitorId: race.competitorId, time: l3, lapNum: 3, raceId: race.id! });
            }
            if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) {
                const l4 = s.lap4 - s.shoot3;
                if (l4 > 10000 && l4 < 3600000) laps.push({ competitorId: race.competitorId, time: l4, lapNum: 4, raceId: race.id! });
            }
            const l5 = getLastLap(s.shoot4);
            if (l5 && l5 > 10000 && l5 < 3600000) laps.push({ competitorId: race.competitorId, time: l5, lapNum: 5, raceId: race.id! });
        } else {
            const l3 = getLastLap(s.shoot2);
            if (l3 && l3 > 10000 && l3 < 3600000) laps.push({ competitorId: race.competitorId, time: l3, lapNum: 3, raceId: race.id! });
        }

        const expectedLaps = type === 'individual' ? 5 : 3;
        if (laps.length === expectedLaps) {
            const avgTime = laps.reduce((acc, l) => acc + l.time, 0) / expectedLaps;
            racePerformances.push({ competitorId: race.competitorId, avgTime, raceId: race.id!, lapsCount: expectedLaps });
        }

        return laps;
    }).sort((a, b) => a.time - b.time);

    const bestAvgs = racePerformances.sort((a, b) => a.avgTime - b.avgTime).slice(0, 6);

    const bestShooters = competitors.map(c => {
        const cRaces = currentPeriodRaces.filter(r => r.competitorId === c.id && r.totalTime);
        let shots = 0;
        let hits = 0;
        cRaces.forEach(r => {
            if (type === 'individual') {
                if (r.shooting1) { shots += 5; hits += 5 - r.shooting1.errors; }
                if (r.shooting2) { shots += 5; hits += 5 - r.shooting2.errors; }
                if (r.shooting3) { shots += 5; hits += 5 - r.shooting3.errors; }
                if (r.shooting4) { shots += 5; hits += 5 - r.shooting4.errors; }
            } else {
                if (r.shooting1) { shots += 5; hits += 5 - r.shooting1.errors; }
                if (r.shooting2) { shots += 5; hits += 5 - r.shooting2.errors; }
            }
        });
        return { ...c, accuracy: shots > 0 ? (hits / shots) * 100 : 0, shots, racesCount: cRaces.length };
    }).filter(c => c.shots > 0).sort((a, b) => b.accuracy - a.accuracy || b.shots - a.shots);

    const bestTimeOverall = currentPeriodRaces.filter(r => r.totalTime).sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0))[0];
    const bestLapOverall = allLaps[0];
    const bestShooterOverall = bestShooters[0];
    const leaderPoints = competitorStats[0]?.totalPoints || 1;

    const formatTime = (ms: number) => {
        if (!ms) return '—';
        return new Date(ms).toISOString().slice(14, 21);
    };

    return (
        <div className="space-y-8 pb-8">
            {/* HERO BANNER */}
            <section className={clsx('relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br p-6 sm:p-8 shadow-2xl', theme.heroBg)}>
                <div className={clsx('pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl', theme.heroGlow)} />

                <div className="relative space-y-5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                        <div className="space-y-2.5">
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => navigate('/select-location')}
                                    title="Changer de lieu"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-xs font-black transition-all"
                                >
                                    <MapPin className="w-3.5 h-3.5" />
                                    <span>{location}</span>
                                </button>
                                <span className={clsx('inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-black', theme.badge)}>
                                    <TypeIcon className="w-3.5 h-3.5" />
                                    {filteredEvents.length} événement{filteredEvents.length > 1 ? 's' : ''}
                                </span>
                            </div>

                            <h1 className="text-3xl sm:text-4xl font-black text-white">
                                Statistiques {title} · {selectedYear === 'all' ? 'Général' : selectedYear}
                            </h1>
                            <p className="text-slate-400 text-sm sm:text-base">
                                Classement de spécialité, records chronos, tir et tours les plus rapides sur <strong className="text-slate-200">{location}</strong>
                            </p>
                        </div>

                        <button
                            onClick={() => navigate(`/events/${type}`)}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-slate-200 transition-all self-start lg:self-auto"
                        >
                            <Calendar className="w-4 h-4" />
                            <span>Événements {title}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {/* Season Filter Pills */}
                    <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">Saison :</span>
                        <button
                            onClick={() => setSelectedYear('all')}
                            className={clsx(
                                'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                selectedYear === 'all' ? theme.pillActive : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                            )}
                        >
                            Global
                        </button>
                        {availableYears.map(year => (
                            <button
                                key={year}
                                onClick={() => setSelectedYear(year)}
                                className={clsx(
                                    'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                    selectedYear === year ? theme.pillActive : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                )}
                            >
                                {year}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {/* 3 KPI SUMMARY CARDS */}
            {competitorStats.length > 0 && type !== 'relay' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div
                        onClick={() => bestTimeOverall?.competitorId && navigate(`/competitors/${bestTimeOverall.competitorId}`)}
                        className="p-6 rounded-3xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/15 via-slate-900/80 to-slate-900/60 cursor-pointer hover:border-emerald-400/60 transition-all group"
                    >
                        <div className="flex items-center justify-between text-emerald-400 text-xs font-black uppercase tracking-wider mb-2">
                            <span>Record Chrono</span>
                            <Timer className="w-5 h-5" />
                        </div>
                        <div className="text-3xl font-black font-mono text-white">
                            {formatTime(bestTimeOverall?.totalTime || 0)}
                        </div>
                        <div className="text-sm font-bold text-emerald-300 mt-1 group-hover:underline">
                            {getFirstName(competitors.find(c => c.id === bestTimeOverall?.competitorId)?.name) || '—'}
                        </div>
                    </div>

                    <div
                        onClick={() => bestShooterOverall?.id && navigate(`/competitors/${bestShooterOverall.id}`)}
                        className="p-6 rounded-3xl border border-blue-500/35 bg-gradient-to-br from-blue-500/15 via-slate-900/80 to-slate-900/60 cursor-pointer hover:border-blue-400/60 transition-all group"
                    >
                        <div className="flex items-center justify-between text-blue-400 text-xs font-black uppercase tracking-wider mb-2">
                            <span>Précision Max</span>
                            <Target className="w-5 h-5" />
                        </div>
                        <div className="text-3xl font-black font-mono text-white">
                            {bestShooterOverall ? `${bestShooterOverall.accuracy.toFixed(1)}%` : '—'}
                        </div>
                        <div className="text-sm font-bold text-blue-300 mt-1 group-hover:underline">
                            {getFirstName(bestShooterOverall?.name) || '—'}
                        </div>
                    </div>

                    <div
                        onClick={() => bestLapOverall?.competitorId && navigate(`/competitors/${bestLapOverall.competitorId}`)}
                        className="p-6 rounded-3xl border border-cyan-500/35 bg-gradient-to-br from-cyan-500/15 via-slate-900/80 to-slate-900/60 cursor-pointer hover:border-cyan-400/60 transition-all group"
                    >
                        <div className="flex items-center justify-between text-cyan-400 text-xs font-black uppercase tracking-wider mb-2">
                            <span>Meilleur Tour</span>
                            <Snowflake className="w-5 h-5" />
                        </div>
                        <div className="text-3xl font-black font-mono text-white">
                            {formatTime(bestLapOverall?.time || 0)}
                        </div>
                        <div className="text-sm font-bold text-cyan-300 mt-1 group-hover:underline">
                            {getFirstName(competitors.find(c => c.id === bestLapOverall?.competitorId)?.name) || '—'}
                        </div>
                    </div>
                </div>
            )}

            {competitorStats.length === 0 ? (
                <div className="glass-panel p-12 rounded-3xl text-center border border-white/10">
                    <Trophy className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <h3 className="text-xl font-semibold text-slate-400 mb-2">Aucune statistique</h3>
                    <p className="text-slate-500">Aucun événement {title.toLowerCase()} pour cette période</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                    {/* Left Column */}
                    {type !== 'relay' && (
                        <div className="lg:col-span-1 space-y-6">
                            {/* Best Times */}
                            <div className="rounded-3xl border border-white/10 bg-slate-900/65 p-6">
                                <h2 className="text-lg font-black text-white mb-4 flex items-center gap-2">
                                    <Timer className="w-5 h-5 text-emerald-400" />
                                    Meilleurs Temps
                                </h2>
                                <div className="space-y-2.5">
                                    {currentPeriodRaces
                                        .filter(r => r.totalTime)
                                        .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0))
                                        .slice(0, 5)
                                        .map((race, idx) => {
                                            const competitor = competitors.find(c => c.id === race.competitorId);
                                            return (
                                                <div key={race.id} className="flex justify-between items-center p-3 rounded-xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer" onClick={() => navigate(`/competitors/${competitor?.id}`)}>
                                                    <div className="flex items-center gap-3">
                                                        <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                            {idx + 1}
                                                        </span>
                                                        <span className="font-bold text-sm text-white">{getFirstName(competitor?.name)}</span>
                                                    </div>
                                                    <span className="font-mono text-emerald-400 font-bold text-sm">
                                                        {formatTime(race.totalTime || 0)}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                </div>
                            </div>

                            {/* Best Laps */}
                            <div className="rounded-3xl border border-white/10 bg-slate-900/65 p-6">
                                <h2 className="text-lg font-black text-white mb-4 flex items-center gap-2">
                                    <Snowflake className="w-5 h-5 text-cyan-400" />
                                    Meilleurs Tours
                                </h2>
                                <div className="space-y-2.5">
                                    {allLaps.slice(0, 5).map((lap, idx) => {
                                        const competitor = competitors.find(c => c.id === lap.competitorId);
                                        return (
                                            <div key={`${lap.raceId}-${lap.lapNum}`} className="flex justify-between items-center p-3 rounded-xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer" onClick={() => navigate(`/competitors/${competitor?.id}/analysis/${lap.raceId}`)}>
                                                <div className="flex items-center gap-3">
                                                    <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                        {idx + 1}
                                                    </span>
                                                    <div>
                                                        <div
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (competitor?.id) navigate(`/competitors/${competitor.id}`);
                                                            }}
                                                            className="font-bold text-sm text-white hover:text-cyan-300"
                                                        >
                                                            {getFirstName(competitor?.name)}
                                                        </div>
                                                        <div className="text-[10px] text-slate-500 uppercase font-bold">Tour {lap.lapNum}</div>
                                                    </div>
                                                </div>
                                                <span className="font-mono text-cyan-300 font-bold text-sm">
                                                    {formatTime(lap.time)}
                                                </span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Best Shooters */}
                            <div className="rounded-3xl border border-white/10 bg-slate-900/65 p-6">
                                <h2 className="text-lg font-black text-white mb-4 flex items-center gap-2">
                                    <Target className="w-5 h-5 text-blue-400" />
                                    Meilleurs Tireurs
                                </h2>
                                <div className="space-y-2.5">
                                    {bestShooters.slice(0, 5).map((c, idx) => (
                                        <div key={c.id} className="flex justify-between items-center p-3 rounded-xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer" onClick={() => navigate(`/competitors/${c.id}`)}>
                                            <div className="flex items-center gap-3">
                                                <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                    {idx + 1}
                                                </span>
                                                <span className="font-bold text-sm text-white">{getFirstName(c.name)}</span>
                                            </div>
                                            <span className="font-mono font-bold text-blue-300 text-sm">
                                                {c.accuracy.toFixed(1)}%
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Right Column */}
                    <div className={type === 'relay' ? 'lg:col-span-3' : 'lg:col-span-2'}>
                        <div className="space-y-6">
                            {progressionData && progressionData.events.length >= 2 && (
                                <SeasonProgressionChart
                                    data={progressionData}
                                    competitorNameMap={compNameMap}
                                    title={`Course au Petit Globe ${title} (${location}) ${selectedYear}`}
                                    subtitle={`Évolution des points sur ${progressionData.events.length} courses de ${title.toLowerCase()}`}
                                    accent="red"
                                />
                            )}

                            <div className="rounded-3xl border border-white/10 bg-slate-900/65 overflow-hidden shadow-xl">
                                <div className="p-6 border-b border-white/10 flex items-center justify-between">
                                    <h2 className="text-xl font-black text-white flex items-center gap-2.5">
                                        <Star className="w-5 h-5 text-yellow-400" />
                                        Classement {title}
                                    </h2>
                                    <span className="text-xs text-slate-400">{competitorStats.length} classés</span>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left">
                                        <thead className="bg-white/[0.04] text-slate-400 text-xs uppercase tracking-wider font-bold">
                                            <tr>
                                                <th className="px-4 py-3.5 text-center w-16">Rang</th>
                                                <th className="px-4 py-3.5">Athlète</th>
                                                <th className="hidden xl:table-cell px-4 py-3.5 w-32">Écart</th>
                                                <th className="px-3 py-3.5 text-center">Courses</th>
                                                <th className="px-3 py-3.5 text-center">🔴 Rouge</th>
                                                <th className="hidden sm:table-cell px-3 py-3.5 text-center">Vict.</th>
                                                <th className="hidden sm:table-cell px-3 py-3.5 text-center">Pod.</th>
                                                <th className="px-4 py-3.5 text-right">Points</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {competitorStats.map((c, idx) => {
                                                const r = getRedBibCount(c.id);
                                                const pct = leaderPoints > 0 ? Math.max(5, Math.round((c.totalPoints / leaderPoints) * 100)) : 0;
                                                return (
                                                    <tr key={c.id} className="hover:bg-white/[0.07] transition-colors cursor-pointer group" onClick={() => navigate(`/competitors/${c.id}`)}>
                                                        <td className="px-4 py-3.5 text-center">
                                                            <span className={clsx(
                                                                'inline-flex items-center justify-center w-8 h-8 rounded-xl font-black text-xs',
                                                                idx === 0 ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/40'
                                                                    : idx === 1 ? 'bg-slate-300/20 text-slate-200 border border-slate-300/30'
                                                                        : idx === 2 ? 'bg-amber-700/25 text-amber-400 border border-amber-600/30'
                                                                            : 'bg-white/5 text-slate-400'
                                                            )}>
                                                                {idx + 1}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-3.5 font-bold text-white group-hover:text-cyan-300 transition-colors">
                                                            {getFirstName(c.name)}
                                                        </td>
                                                        <td className="hidden xl:table-cell px-4 py-3.5">
                                                            <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                                                                <div className="h-full rounded-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${pct}%` }} />
                                                            </div>
                                                        </td>
                                                        <td className="px-3 py-3.5 text-center text-slate-300 font-mono text-sm">{c.racesCount}</td>
                                                        <td className="px-3 py-3.5 text-center">
                                                            {r > 0 ? (
                                                                <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono font-bold text-xs">
                                                                    {r}
                                                                </span>
                                                            ) : (
                                                                <span className="text-slate-600 text-xs">—</span>
                                                            )}
                                                        </td>
                                                        <td className="hidden sm:table-cell px-3 py-3.5 text-center font-mono font-bold text-emerald-400 text-sm">{c.wins}</td>
                                                        <td className="hidden sm:table-cell px-3 py-3.5 text-center font-mono font-bold text-blue-400 text-sm">{c.podiums}</td>
                                                        <td className="px-4 py-3.5 text-right font-mono font-black text-xl bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-amber-500">
                                                            {c.totalPoints}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>

                            {type !== 'relay' && bestAvgs.length > 0 && (
                                <div className="rounded-3xl border border-white/10 bg-slate-900/65 p-6">
                                    <h2 className="text-lg font-black text-white mb-4 flex items-center gap-2">
                                        <Zap className="w-5 h-5 text-emerald-400" />
                                        Meilleures Moyennes par Tour ({type === 'individual' ? '5 tours' : '3 tours'})
                                    </h2>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {bestAvgs.map((avg, idx) => {
                                            const competitor = competitors.find(c => c.id === avg.competitorId);
                                            return (
                                                <div key={`${avg.raceId}-avg-${idx}`} className="flex justify-between items-center p-3.5 rounded-2xl bg-black/25 hover:bg-white/10 border border-white/5 transition-colors cursor-pointer" onClick={() => navigate(`/competitors/${competitor?.id}/analysis/${avg.raceId}`)}>
                                                    <div className="flex items-center gap-3">
                                                        <span className={clsx('w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs', idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-600 text-white' : 'bg-white/10 text-slate-400')}>
                                                            {idx + 1}
                                                        </span>
                                                        <div>
                                                            <div
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    if (competitor?.id) navigate(`/competitors/${competitor.id}`);
                                                                }}
                                                                className="font-bold text-sm text-white hover:text-emerald-300"
                                                            >
                                                                {getFirstName(competitor?.name)}
                                                            </div>
                                                            <div className="text-[10px] text-slate-500 uppercase">Moyenne / tour</div>
                                                        </div>
                                                    </div>
                                                    <div className="font-mono text-emerald-400 font-black text-base">
                                                        {formatTime(avg.avgTime)}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
