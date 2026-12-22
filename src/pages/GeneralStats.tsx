import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { Trophy, Star, Crown, MapPin, Calendar, ArrowRight, Globe } from 'lucide-react';
import clsx from 'clsx';
import { useLocation } from '../context/LocationContext';
import { getFirstName } from '../utils/formatName';
import { computeBibCarries, computeSeasonProgression } from '../utils/bibs';
import { SeasonProgressionChart } from '../components/SeasonProgressionChart';

export const GeneralStats = () => {
    const navigate = useNavigate();
    const { location } = useLocation();
    const competitors = useLiveQuery(() => db.competitors.toArray());
    const events = useLiveQuery(() => db.events.where('location').equals(location).toArray(), [location]);
    const allRaces = useLiveQuery(() => db.races.toArray());
    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');

    if (!competitors || !events || !allRaces) return null;

    const availableYears = Array.from(new Set(events.map(e => new Date(e.date).getFullYear()))).sort((a, b) => b - a);

    const filteredEvents = selectedYear === 'all'
        ? events
        : events.filter(e => new Date(e.date).getFullYear() === selectedYear);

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
        eventRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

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
                if (event.type === 'individual') points = Math.ceil(points * 1.5);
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

    const top3 = competitorStats.slice(0, 3);
    const leaderPoints = top3[0]?.totalPoints || 1;

    const compNameMap = new Map<number, string>();
    competitors.forEach(c => {
        if (c.id !== undefined) compNameMap.set(c.id, c.name);
    });
    const siteBibs = computeBibCarries(events, allRaces, location);
    const getVioletBibCount = (compId?: number): number => {
        if (compId === undefined) return 0;
        const summary = selectedYear === 'all'
            ? siteBibs.totalsByCompetitor.get(compId)
            : siteBibs.bySeason.get(selectedYear)?.byCompetitor.get(compId);
        return summary?.violetBibByLocation[location] ?? summary?.violetBibRaces ?? 0;
    };
    const progressionData = selectedYear !== 'all'
        ? computeSeasonProgression(filteredEvents, allRaces, 7)
        : null;

    return (
        <div className="space-y-8 pb-8">
            {/* HERO BANNER */}
            <section className="relative overflow-hidden rounded-3xl border border-yellow-500/25 bg-gradient-to-br from-slate-900/95 via-amber-950/35 to-slate-900/90 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-yellow-500/20 blur-3xl" />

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
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300 text-xs font-semibold">
                                    <Calendar className="w-3.5 h-3.5 text-yellow-400" />
                                    {filteredEvents.length} événement{filteredEvents.length > 1 ? 's' : ''}
                                </span>
                            </div>
                            <h1 className="text-3xl sm:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 via-white to-amber-400 flex items-center gap-3">
                                <Crown className="w-8 h-8 sm:w-9 sm:h-9 text-yellow-400 shrink-0" />
                                <span>Classement Général · {selectedYear === 'all' ? 'Global' : selectedYear}</span>
                            </h1>
                            <p className="text-slate-400 text-sm sm:text-base">
                                Toutes spécialités confondues sur <strong className="text-slate-200">{location}</strong> · Top 10 meilleurs résultats par saison
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <button
                                onClick={() => navigate('/events')}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-slate-200 transition-all"
                            >
                                <span>Événements</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                            </button>
                            <button
                                onClick={() => navigate('/global-rankings')}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-500/40 text-xs font-black text-yellow-300 transition-all"
                            >
                                <Globe className="w-3.5 h-3.5" />
                                <span>Super Classement</span>
                            </button>
                        </div>
                    </div>

                    {/* Year Filter Pills */}
                    <div className="pt-4 border-t border-white/10 flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 mr-1">Saison :</span>
                        <button
                            onClick={() => setSelectedYear('all')}
                            className={clsx(
                                'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all border',
                                selectedYear === 'all'
                                    ? 'bg-yellow-500 text-slate-950 border-yellow-400 font-black shadow'
                                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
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
                                    selectedYear === year
                                        ? 'bg-yellow-500 text-slate-950 border-yellow-400 font-black shadow'
                                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                )}
                            >
                                {year}
                            </button>
                        ))}
                    </div>
                </div>
            </section>

            {competitorStats.length === 0 ? (
                <div className="glass-panel p-12 rounded-3xl text-center border border-white/10">
                    <Trophy className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <h3 className="text-xl font-semibold text-slate-400 mb-2">Aucune statistique</h3>
                    <p className="text-slate-500">Aucun événement sur {location} pour cette période</p>
                </div>
            ) : (
                <>
                    {/* MODERNIZED PODIUM */}
                    {top3.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
                            {/* 2nd */}
                            {top3[1] && (
                                <div
                                    onClick={() => navigate(`/competitors/${top3[1].id}`)}
                                    className="order-2 md:order-1 p-6 rounded-3xl border border-slate-300/30 border-t-4 border-t-slate-300 bg-gradient-to-b from-slate-300/15 via-slate-900/80 to-slate-950/90 hover:scale-[1.02] transition-all cursor-pointer group"
                                >
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="w-10 h-10 rounded-2xl bg-slate-300/20 border border-slate-300/35 flex items-center justify-center text-xl font-black text-slate-200">2</span>
                                        <span className="text-xs font-mono font-bold text-slate-400">-{leaderPoints - top3[1].totalPoints} pts</span>
                                    </div>
                                    <div className="text-center my-3">
                                        <h3 className="text-2xl font-black text-white group-hover:text-slate-200">{getFirstName(top3[1].name)}</h3>
                                        <div className="text-4xl font-black font-mono text-slate-200 mt-1">
                                            {top3[1].totalPoints}<span className="text-sm text-slate-400 ml-1">pts</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center">
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Courses</div><div className="font-bold text-white">{top3[1].racesCount}</div></div>
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Vict.</div><div className="font-bold text-emerald-400">{top3[1].wins}</div></div>
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Pod.</div><div className="font-bold text-blue-400">{top3[1].podiums}</div></div>
                                    </div>
                                </div>
                            )}

                            {/* 1st */}
                            {top3[0] && (
                                <div
                                    onClick={() => navigate(`/competitors/${top3[0].id}`)}
                                    className="order-1 md:order-2 p-7 rounded-3xl border border-yellow-500/45 border-t-4 border-t-yellow-400 bg-gradient-to-b from-yellow-500/20 via-amber-950/30 to-slate-950/90 hover:scale-[1.03] transition-all cursor-pointer group shadow-2xl shadow-yellow-500/10 relative overflow-hidden"
                                >
                                    <div className="pointer-events-none absolute -top-12 -right-12 w-36 h-36 bg-yellow-400/15 rounded-full blur-2xl" />
                                    <div className="relative flex items-center justify-between mb-4">
                                        <span className="w-11 h-11 rounded-2xl bg-yellow-500 text-slate-950 flex items-center justify-center text-2xl font-black shadow-lg shadow-yellow-500/30">1</span>
                                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-yellow-500/20 border border-yellow-400/40 text-xs font-black text-yellow-300">
                                            <Crown className="w-3.5 h-3.5" /> Leader
                                        </span>
                                    </div>
                                    <div className="relative text-center my-4">
                                        <h3 className="text-3xl font-black text-white group-hover:text-yellow-300 transition-colors">{getFirstName(top3[0].name)}</h3>
                                        <div className="text-5xl font-black font-mono bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-amber-500 mt-1">
                                            {top3[0].totalPoints}<span className="text-base text-yellow-400/80 ml-1">pts</span>
                                        </div>
                                    </div>
                                    <div className="relative grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center">
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Courses</div><div className="text-lg font-bold text-white">{top3[0].racesCount}</div></div>
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Vict.</div><div className="text-lg font-bold text-emerald-400">{top3[0].wins}</div></div>
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Pod.</div><div className="text-lg font-bold text-blue-400">{top3[0].podiums}</div></div>
                                    </div>
                                </div>
                            )}

                            {/* 3rd */}
                            {top3[2] && (
                                <div
                                    onClick={() => navigate(`/competitors/${top3[2].id}`)}
                                    className="order-3 p-6 rounded-3xl border border-amber-700/35 border-t-4 border-t-amber-600 bg-gradient-to-b from-amber-700/15 via-slate-900/80 to-slate-950/90 hover:scale-[1.02] transition-all cursor-pointer group"
                                >
                                    <div className="flex items-center justify-between mb-4">
                                        <span className="w-10 h-10 rounded-2xl bg-amber-700/25 border border-amber-600/35 flex items-center justify-center text-xl font-black text-amber-500">3</span>
                                        <span className="text-xs font-mono font-bold text-slate-400">-{leaderPoints - top3[2].totalPoints} pts</span>
                                    </div>
                                    <div className="text-center my-3">
                                        <h3 className="text-2xl font-black text-white group-hover:text-amber-400">{getFirstName(top3[2].name)}</h3>
                                        <div className="text-4xl font-black font-mono text-amber-400 mt-1">
                                            {top3[2].totalPoints}<span className="text-sm text-amber-500/80 ml-1">pts</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center">
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Courses</div><div className="font-bold text-white">{top3[2].racesCount}</div></div>
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Vict.</div><div className="font-bold text-emerald-400">{top3[2].wins}</div></div>
                                        <div><div className="text-[10px] text-slate-400 uppercase font-bold">Pod.</div><div className="font-bold text-blue-400">{top3[2].podiums}</div></div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* SEASON PROGRESSION CHART */}
                    {progressionData && progressionData.events.length >= 2 && (
                        <SeasonProgressionChart
                            data={progressionData}
                            competitorNameMap={compNameMap}
                            title={`Course au Globe ${location} ${selectedYear}`}
                            subtitle={`Évolution des points sur ${progressionData.events.length} événements à ${location}`}
                            accent="violet"
                        />
                    )}

                    {/* MODERNIZED FULL RANKINGS TABLE */}
                    <div className="rounded-3xl border border-white/10 bg-slate-900/65 backdrop-blur-md overflow-hidden shadow-xl">
                        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <h2 className="text-xl font-black text-white flex items-center gap-2.5">
                                <Star className="w-6 h-6 text-yellow-400" />
                                Classement Complet · {location}
                            </h2>
                            <span className="text-xs text-slate-400 font-medium">
                                {competitorStats.length} athlète{competitorStats.length > 1 ? 's' : ''} classé{competitorStats.length > 1 ? 's' : ''}
                            </span>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-white/[0.04] text-slate-400 text-xs uppercase tracking-wider font-bold">
                                    <tr>
                                        <th className="px-4 sm:px-6 py-4 w-20 text-center">Rang</th>
                                        <th className="px-4 sm:px-6 py-4">Athlète</th>
                                        <th className="hidden md:table-cell px-4 py-4 w-44">Écart visuel</th>
                                        <th className="hidden sm:table-cell px-4 py-4 text-center">Courses</th>
                                        <th className="hidden md:table-cell px-4 py-4 text-center">🟣 Violet</th>
                                        <th className="hidden sm:table-cell px-4 py-4 text-center">Victoires</th>
                                        <th className="hidden sm:table-cell px-4 py-4 text-center">Podiums</th>
                                        <th className="px-4 sm:px-6 py-4 text-right">Points</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {competitorStats.map((c, idx) => {
                                        const pct = leaderPoints > 0 ? Math.max(5, Math.round((c.totalPoints / leaderPoints) * 100)) : 0;
                                        const v = getVioletBibCount(c.id);
                                        return (
                                            <tr
                                                key={c.id}
                                                onClick={() => navigate(`/competitors/${c.id}`)}
                                                className="hover:bg-white/[0.07] transition-colors cursor-pointer group"
                                            >
                                                <td className="px-4 sm:px-6 py-4 text-center">
                                                    <span className={clsx(
                                                        'inline-flex items-center justify-center w-9 h-9 rounded-xl font-black text-sm',
                                                        idx === 0 ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/40'
                                                            : idx === 1 ? 'bg-slate-300/20 text-slate-200 border border-slate-300/30'
                                                                : idx === 2 ? 'bg-amber-700/25 text-amber-400 border border-amber-600/30'
                                                                    : 'bg-white/5 text-slate-400'
                                                    )}>
                                                        {idx + 1}
                                                    </span>
                                                </td>
                                                <td className="px-4 sm:px-6 py-4">
                                                    <div className="font-bold text-base text-white group-hover:text-yellow-300 transition-colors">
                                                        {getFirstName(c.name)}
                                                    </div>
                                                </td>
                                                <td className="hidden md:table-cell px-4 py-4">
                                                    <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                                                        <div
                                                            className={clsx(
                                                                'h-full rounded-full',
                                                                idx === 0 ? 'bg-gradient-to-r from-yellow-400 to-amber-500' : 'bg-gradient-to-r from-blue-500 to-cyan-400'
                                                            )}
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                </td>
                                                <td className="hidden sm:table-cell px-4 py-4 text-center text-slate-300 font-semibold font-mono">{c.racesCount}</td>
                                                <td className="hidden md:table-cell px-4 py-4 text-center">
                                                    {v > 0 ? (
                                                        <span
                                                            title={`${v} course${v > 1 ? 's' : ''} disputée${v > 1 ? 's' : ''} avec le Dossard Violet (${location})`}
                                                            className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-violet-500/20 text-violet-300 border border-violet-500/40 font-mono font-bold text-xs"
                                                        >
                                                            {v}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-600 text-xs">—</span>
                                                    )}
                                                </td>
                                                <td className="hidden sm:table-cell px-4 py-4 text-center">
                                                    <span className={clsx('inline-flex items-center justify-center min-w-[2rem] h-8 px-2 rounded-lg font-bold text-sm', c.wins > 0 ? 'bg-emerald-500/20 text-emerald-400' : 'text-slate-600')}>
                                                        {c.wins}
                                                    </span>
                                                </td>
                                                <td className="hidden sm:table-cell px-4 py-4 text-center">
                                                    <span className={clsx('inline-flex items-center justify-center min-w-[2rem] h-8 px-2 rounded-lg font-bold text-sm', c.podiums > 0 ? 'bg-blue-500/20 text-blue-400' : 'text-slate-600')}>
                                                        {c.podiums}
                                                    </span>
                                                </td>
                                                <td className="px-4 sm:px-6 py-4 text-right">
                                                    <span className="text-xl font-black font-mono bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-amber-500">
                                                        {c.totalPoints}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};
