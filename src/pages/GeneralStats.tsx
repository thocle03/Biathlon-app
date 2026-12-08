import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { Trophy, Star, Crown, MapPin } from 'lucide-react';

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

    // Get all years
    const availableYears = Array.from(new Set(events.map(e => new Date(e.date).getFullYear()))).sort((a, b) => b - a);

    const filteredEvents = selectedYear === 'all'
        ? events
        : events.filter(e => new Date(e.date).getFullYear() === selectedYear);

    // Calculate Global Standings based on filteredEvents (ALL TYPES)
    const eventRankings = new Map<number, { competitorId: number; rank: number; points: number }[]>();

    // Points system config
    const POINTS_SYSTEM = {
        0: [5, 3, 1], // Level 0 - Only top 3
        1: [10, 7, 5, 3, 1], // Level 1
        2: [20, 14, 10, 6, 3], // Level 2
        3: [50, 35, 25, 15, 10], // Level 3
        4: [100, 80, 60, 40, 20, 16, 12, 8], // Level 4
        5: [200, 140, 100, 60, 40, 30, 20, 10, 5, 2] // Level 5
    };

    filteredEvents.forEach(event => {
        const eventRaces = allRaces.filter(r => r.eventId === event.id && r.totalTime);
        eventRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

        const rankings = eventRaces.map((race, idx) => {
            let rank = idx + 1;
            // Use explicit rank from DB if available (Critical for Relay)
            if (race.rank) {
                rank = race.rank;
            }

            let points = 0;
            // Relay specific point logic
            if (event.level >= 10) {
                if (event.level === 10) points = (rank === 1) ? 10 : 4;
                else if (event.level === 11) points = (rank === 1) ? 5 : 2;
                else if (event.level === 12) points = (rank === 1) ? 3 : 1;
            } else {
                // Standard logic
                const scale = POINTS_SYSTEM[event.level as keyof typeof POINTS_SYSTEM] || [];
                points = scale[rank - 1] || 0;

                // Individual Bonus: 1.5x (arrondi au supérieur)
                if (event.type === 'individual') {
                    points = Math.ceil(points * 1.5);
                }
            }

            return { competitorId: race.competitorId, rank, points };
        });

        eventRankings.set(event.id!, rankings);
    });

    // Aggregate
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
                    const level = event.level ?? 0;
                    const p = getWinPriority(level);
                    if (p >= 0 && p < 7) winsByPriority[p]++;
                }
                if (perf.rank <= 3) podiums++;
            }
        });

        // Rule: Top 10 per year
        pointsByYear.forEach(points => {
            const sorted = [...points].sort((a, b) => b - a);
            totalPoints += sorted.slice(0, 10).reduce((sum, p) => sum + p, 0);
        });

        return { ...c, totalPoints, wins, podiums, racesCount, winsByPriority };
    }).filter(c => c.totalPoints > 0 || c.racesCount > 0);

    // Sort by points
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

    const compNameMap = new Map<number, string>();
    competitors.forEach(c => {
        if (c.id !== undefined) compNameMap.set(c.id, c.name);
    });
    const siteBibs = computeBibCarries(events, allRaces, location);
    const getYellowBibCount = (compId?: number): number => {
        if (compId === undefined) return 0;
        const summary = selectedYear === 'all'
            ? siteBibs.totalsByCompetitor.get(compId)
            : siteBibs.bySeason.get(selectedYear)?.byCompetitor.get(compId);
        return summary?.yellowBibRaces || 0;
    };
    const progressionData = selectedYear !== 'all'
        ? computeSeasonProgression(filteredEvents, allRaces, 7)
        : null;

    return (
        <div className="space-y-6 md:space-y-8 p-0 md:p-0">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                <div>
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-3xl md:text-4xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-yellow-500 flex items-center gap-3">
                            <Crown className="w-8 h-8 md:w-10 md:h-10 text-yellow-500" />
                            Classement Général - {selectedYear === 'all' ? 'Global' : selectedYear}
                        </h1>
                        <button
                            type="button"
                            onClick={() => navigate('/select-location')}
                            title="Changer de lieu"
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-sm font-bold transition-all"
                        >
                            <MapPin className="w-4 h-4" />
                            <span>{location}</span>
                        </button>
                    </div>
                    <p className="text-slate-400 mt-1 md:mt-2 text-sm md:text-base text-center lg:text-left">Toutes spécialités confondues sur {location}</p>
                </div>

                <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-lg overflow-x-auto max-w-full scrollbar-hide shrink-0">
                    <button
                        onClick={() => setSelectedYear('all')}
                        className={`px-4 py-1.5 rounded-md text-xs md:sm font-medium transition-all whitespace-nowrap ${selectedYear === 'all' ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}
                    >
                        Global
                    </button>
                    {availableYears.map(year => (
                        <button
                            key={year}
                            onClick={() => setSelectedYear(year)}
                            className={`px-4 py-1.5 rounded-md text-xs md:sm font-medium transition-all whitespace-nowrap ${selectedYear === year ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-white'}`}
                        >
                            {year}
                        </button>
                    ))}
                </div>
            </div>

            {competitorStats.length === 0 ? (
                <div className="glass-panel p-12 rounded-2xl text-center">
                    <Trophy className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <h3 className="text-xl font-semibold text-slate-400 mb-2">Aucune statistique</h3>
                    <p className="text-slate-500">Aucun événement pour cette période</p>
                </div>
            ) : (
                <>
                    {/* Top 3 Podium */}
                    {top3.length > 0 && (
                        <div className="flex flex-col md:grid md:grid-cols-3 gap-6">
                            {/* 2nd Place */}
                            {top3[1] && (
                                <div className="glass-panel p-4 md:p-6 rounded-2xl border-t-4 border-t-slate-400 hover:scale-105 transition-transform cursor-pointer order-2 md:order-1" onClick={() => navigate(`/competitors/${top3[1].id}`)}>
                                    <div className="text-center">
                                        <div className="w-14 h-14 md:w-20 md:h-20 mx-auto rounded-full bg-slate-400/20 flex items-center justify-center mb-3">
                                            <span className="text-2xl md:text-4xl font-black text-slate-400">2</span>
                                        </div>
                                        <h3 className="text-lg md:text-2xl font-bold mb-1">{getFirstName(top3[1].name)}</h3>
                                        <div className="text-3xl md:text-5xl font-black bg-clip-text text-transparent bg-gradient-to-r from-slate-300 to-slate-500 mb-3">
                                            {top3[1].totalPoints}
                                        </div>
                                        <div className="flex justify-center gap-4 text-[10px] md:text-sm">
                                            <div>
                                                <div className="text-slate-400">Victoires</div>
                                                <div className="text-base md:text-xl font-bold text-emerald-400">{top3[1].wins}</div>
                                            </div>
                                            <div>
                                                <div className="text-slate-400">Podiums</div>
                                                <div className="text-base md:text-xl font-bold text-blue-400">{top3[1].podiums}</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* 1st Place */}
                            {top3[0] && (
                                <div className="glass-panel p-6 md:p-8 rounded-2xl border-t-4 border-t-yellow-500 hover:scale-105 transition-transform cursor-pointer order-1 md:order-2 relative overflow-hidden" onClick={() => navigate(`/competitors/${top3[0].id}`)}>
                                    <div className="absolute top-0 right-0 w-40 h-40 bg-yellow-500/10 rounded-full -mr-20 -mt-20" />
                                    <div className="text-center relative">
                                        <Crown className="w-8 h-8 md:w-12 md:h-12 mx-auto text-yellow-500 mb-1" />
                                        <div className="w-16 h-16 md:w-24 md:h-24 mx-auto rounded-full bg-yellow-500/20 flex items-center justify-center mb-3 ring-4 ring-yellow-500/30">
                                            <span className="text-3xl md:text-5xl font-black text-yellow-500">1</span>
                                        </div>
                                        <h3 className="text-xl md:text-3xl font-bold mb-1">{getFirstName(top3[0].name)}</h3>
                                        <div className="text-4xl md:text-6xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-yellow-500 mb-3">
                                            {top3[0].totalPoints}
                                        </div>
                                        <div className="flex justify-center gap-4 md:gap-6 text-[10px] md:text-sm">
                                            <div>
                                                <div className="text-slate-400">Victoires</div>
                                                <div className="text-xl md:text-2xl font-bold text-emerald-400">{top3[0].wins}</div>
                                            </div>
                                            <div>
                                                <div className="text-slate-400">Podiums</div>
                                                <div className="text-xl md:text-2xl font-bold text-blue-400">{top3[0].podiums}</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* 3rd Place */}
                            {top3[2] && (
                                <div className="glass-panel p-4 md:p-6 rounded-2xl border-t-4 border-t-amber-700 hover:scale-105 transition-transform cursor-pointer order-3 md:order-3" onClick={() => navigate(`/competitors/${top3[2].id}`)}>
                                    <div className="text-center">
                                        <div className="w-14 h-14 md:w-20 md:h-20 mx-auto rounded-full bg-amber-700/20 flex items-center justify-center mb-3">
                                            <span className="text-2xl md:text-4xl font-black text-amber-700">3</span>
                                        </div>
                                        <h3 className="text-lg md:text-2xl font-bold mb-1">{getFirstName(top3[2].name)}</h3>
                                        <div className="text-3xl md:text-5xl font-black bg-clip-text text-transparent bg-gradient-to-r from-amber-600 to-amber-800 mb-3">
                                            {top3[2].totalPoints}
                                        </div>
                                        <div className="flex justify-center gap-4 text-[10px] md:text-sm">
                                            <div>
                                                <div className="text-slate-400">Victoires</div>
                                                <div className="text-base md:text-xl font-bold text-emerald-400">{top3[2].wins}</div>
                                            </div>
                                            <div>
                                                <div className="text-slate-400">Podiums</div>
                                                <div className="text-base md:text-xl font-bold text-blue-400">{top3[2].podiums}</div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Season Progression Chart */}
                    {progressionData && progressionData.events.length >= 2 && (
                        <SeasonProgressionChart
                            data={progressionData}
                            competitorNameMap={compNameMap}
                            title={`Course au Globe ${location} ${selectedYear}`}
                            subtitle={`Évolution des points sur ${progressionData.events.length} événements à ${location}`}
                            accent="yellow"
                        />
                    )}

                    {/* Full Rankings Table */}
                    <div className="glass-panel p-4 md:p-8 rounded-2xl border-t-4 border-t-blue-500">
                        <h2 className="text-xl md:text-2xl font-semibold mb-4 md:mb-6 flex items-center gap-2">
                            <Star className="w-5 h-5 md:w-6 md:h-6 text-blue-500" />
                            Classement Complet
                        </h2>

                        <div className="overflow-x-auto scrollbar-hide">
                            <table className="w-full">
                                <thead className="border-b border-white/10">
                                    <tr className="text-left text-slate-400 text-xs md:text-sm">
                                        <th className="pb-3 font-medium">Rang</th>
                                        <th className="pb-3 font-medium">Concurrent</th>
                                        <th className="hidden sm:table-cell pb-3 font-medium text-center">Courses</th>
                                        <th className="hidden md:table-cell pb-3 font-medium text-center">🟡 Jaune</th>
                                        <th className="hidden sm:table-cell pb-3 font-medium text-center">Victoires</th>
                                        <th className="hidden sm:table-cell pb-3 font-medium text-center">Podiums</th>
                                        <th className="pb-3 font-medium text-right">Points</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {competitorStats.map((c, idx) => (
                                        <tr key={c.id} className="hover:bg-white/5 transition-colors cursor-pointer" onClick={() => navigate(`/competitors/${c.id}`)}>
                                            <td className="py-3 md:py-4">
                                                <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center font-bold text-sm md:text-base ${idx === 0 ? 'bg-yellow-500/20 text-yellow-500' : idx === 1 ? 'bg-slate-400/20 text-slate-400' : idx === 2 ? 'bg-amber-700/20 text-amber-700' : 'bg-white/5 text-slate-400'}`}>
                                                    {idx + 1}
                                                </div>
                                            </td>
                                            <td className="py-3 md:py-4">
                                                <div className="font-semibold text-sm md:text-lg truncate max-w-[120px] md:max-w-none">{getFirstName(c.name)}</div>
                                            </td>
                                            <td className="hidden sm:table-cell py-4 text-center text-slate-300">{c.racesCount}</td>
                                            <td className="hidden md:table-cell py-4 text-center">
                                                {(() => {
                                                    const y = getYellowBibCount(c.id);
                                                    return y > 0 ? (
                                                        <span
                                                            title={`${y} course${y > 1 ? 's' : ''} en Dossard Jaune à ${location}`}
                                                            className="inline-flex items-center justify-center px-2.5 py-1 rounded-lg bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 font-mono font-bold text-xs"
                                                        >
                                                            {y}
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-600 text-xs">—</span>
                                                    );
                                                })()}
                                            </td>
                                            <td className="hidden sm:table-cell py-4 text-center">
                                                <span className="inline-flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs md:text-sm">
                                                    {c.wins}
                                                </span>
                                            </td>
                                            <td className="hidden sm:table-cell py-4 text-center">
                                                <span className="inline-flex items-center justify-center w-7 h-7 md:w-8 md:h-8 rounded-full bg-blue-500/20 text-blue-400 font-bold text-xs md:text-sm">
                                                    {c.podiums}
                                                </span>
                                            </td>
                                            <td className="py-3 md:py-4 text-right">
                                                <span className="text-lg md:text-2xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-yellow-500">
                                                    {c.totalPoints}
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};
