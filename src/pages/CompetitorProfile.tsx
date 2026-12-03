import { useState, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { ArrowLeft, Trophy, Target, Timer, Medal, Snowflake, Globe, Award, Crown, Sparkles, MapPin, Zap } from 'lucide-react';
import clsx from 'clsx';
import { useLocation } from '../context/LocationContext';
import { computeAllGlobes, type CompetitorGlobeStats } from '../utils/globes';
import { getFirstName } from '../utils/formatName';

export const CompetitorProfile = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const compId = Number(id);
    const { location } = useLocation();

    const initialTab = (searchParams.get('tab') as 'profile' | 'ski' | 'palmares') || 'profile';
    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
    const [activeTab, setActiveTab] = useState<'profile' | 'ski' | 'palmares'>(initialTab);

    const competitor = useLiveQuery(() => db.competitors.get(compId), [compId]);
    const allCompetitors = useLiveQuery(() => db.competitors.toArray());
    const allRacesInDb = useLiveQuery(() => db.races.toArray());
    const allEvents = useLiveQuery(() => db.events.where('location').equals(location).toArray(), [location]);
    const allEventsGlobal = useLiveQuery(() => db.events.toArray());

    const globesResult = useMemo(() => {
        if (!allCompetitors || !allEventsGlobal || !allRacesInDb) return null;
        return computeAllGlobes(allCompetitors, allEventsGlobal, allRacesInDb);
    }, [allCompetitors, allEventsGlobal, allRacesInDb]);

    const globeStats = globesResult?.getCompetitorStats(compId);

    if (!competitor || !allRacesInDb || !allEvents) return null;

    // Years for filter
    const availableYears = Array.from(new Set(allEvents.map(e => new Date(e.date).getFullYear()))).sort((a, b) => b - a);

    // Filter Logic - Races for the competitor
    const competitorsRaces = allRacesInDb.filter(r => r.competitorId === compId && r.totalTime);

    const filteredRaces = competitorsRaces.filter(race => {
        const event = allEvents.find(e => e.id === race.eventId);
        if (!event) return false;
        if (selectedYear === 'all') return true;
        return new Date(event.date).getFullYear() === selectedYear;
    });

    // Stats Calculation
    let totalRaces = filteredRaces.length;
    let podiums = 0;

    // Shooting
    let proneShots = 0, proneHits = 0;
    let standShots = 0, standHits = 0;

    // Times
    let bestTime = Infinity;
    let bestSkiTime = Infinity;

    filteredRaces.forEach(race => {
        const event = allEvents.find(e => e.id === race.eventId);
        if (!event) return;

        // Podiums Logic
        const eventRaces = allRacesInDb.filter(r => r.eventId === race.eventId && r.totalTime);
        eventRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
        const rank = eventRaces.findIndex(r => r.id === race.id) + 1;

        if (rank > 0 && rank <= 3) podiums++;

        // Shooting Stats
        if (event.type === 'individual') {
            if (race.shooting1) { proneShots += 5; proneHits += (5 - race.shooting1.errors); }
            if (race.shooting2) { proneShots += 5; proneHits += (5 - race.shooting2.errors); }
            if (race.shooting3) { standShots += 5; standHits += (5 - race.shooting3.errors); }
            if (race.shooting4) { standShots += 5; standHits += (5 - race.shooting4.errors); }
        } else {
            if (race.shooting1) { proneShots += 5; proneHits += (5 - race.shooting1.errors); }
            if (race.shooting2) { standShots += 5; standHits += (5 - race.shooting2.errors); }
        }

        // Best Total Time
        if (race.totalTime && race.totalTime < bestTime) bestTime = race.totalTime;

        // Best Ski Time
        const s = race.splits;
        if (s && s.start && s.finish) {
            let shootTime = 0;
            if (s.shoot1 && s.lap1) shootTime += (s.shoot1 - s.lap1);
            if (s.shoot2 && s.lap2) shootTime += (s.shoot2 - s.lap2);
            if (s.shoot3 && s.lap3) shootTime += (s.shoot3 - s.lap3);
            if (s.shoot4 && s.lap4) shootTime += (s.shoot4 - s.lap4);

            const ski = (race.totalTime || 0) - shootTime;
            if (ski > 0 && ski < bestSkiTime) bestSkiTime = ski;
        }
    });

    const pronePct = proneShots > 0 ? Math.round((proneHits / proneShots) * 100) : 0;
    const standPct = standShots > 0 ? Math.round((standHits / standShots) * 100) : 0;
    const totalPct = (proneShots + standShots) > 0 ? Math.round(((proneHits + standHits) / (proneShots + standShots)) * 100) : 0;

    const formatTime = (ms: number) => {
        if (ms === Infinity) return '-';
        return new Date(ms).toISOString().slice(14, 21);
    };

    return (
        <div className="space-y-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate('/competitors')}
                        className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                        title="Retour aux concurrents"
                    >
                        <ArrowLeft className="w-6 h-6" />
                    </button>
                    <div>
                        <h1 className="text-3xl font-bold flex items-center gap-3">
                            {competitor.name}
                            {globeStats && globeStats.grosGlobesCount > 0 && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-black bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                    <Crown className="w-3.5 h-3.5 text-amber-400" />
                                    {globeStats.grosGlobesCount} Gros Globe{globeStats.grosGlobesCount > 1 ? 's' : ''}
                                </span>
                            )}
                        </h1>
                        <p className="text-slate-400">
                            {activeTab === 'palmares'
                                ? 'Palmarès complet des Globes et Titres'
                                : `Statistiques ${selectedYear === 'all' ? 'Globales' : selectedYear}`}
                        </p>
                    </div>
                </div>

                {/* Tabs & Year Selector */}
                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex bg-slate-800 p-1 rounded-xl border border-white/5">
                        <button
                            onClick={() => setActiveTab('profile')}
                            className={clsx(
                                "px-4 py-1.5 rounded-lg text-sm font-semibold transition-all",
                                activeTab === 'profile' ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:text-white"
                            )}
                        >
                            Profil
                        </button>
                        <button
                            onClick={() => setActiveTab('ski')}
                            className={clsx(
                                "px-4 py-1.5 rounded-lg text-sm font-semibold transition-all",
                                activeTab === 'ski' ? "bg-blue-600 text-white shadow" : "text-slate-400 hover:text-white"
                            )}
                        >
                            Temps de Ski
                        </button>
                        <button
                            onClick={() => setActiveTab('palmares')}
                            className={clsx(
                                "px-4 py-1.5 rounded-lg text-sm font-semibold transition-all flex items-center gap-1.5",
                                activeTab === 'palmares'
                                    ? "bg-gradient-to-r from-amber-500 to-yellow-600 text-slate-950 font-black shadow-lg shadow-amber-500/20"
                                    : "text-slate-400 hover:text-amber-400"
                            )}
                        >
                            <Trophy className="w-4 h-4" />
                            Palmarès & Globes
                        </button>
                    </div>

                    {activeTab !== 'palmares' && (
                        <div className="flex items-center gap-2 bg-slate-800 p-1 rounded-xl overflow-x-auto border border-white/5">
                            <button
                                onClick={() => setSelectedYear('all')}
                                className={clsx(
                                    "px-4 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
                                    selectedYear === 'all' ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"
                                )}
                            >
                                Global
                            </button>
                            {availableYears.map(year => (
                                <button
                                    key={year}
                                    onClick={() => setSelectedYear(year)}
                                    className={clsx(
                                        "px-4 py-1.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap",
                                        selectedYear === year ? "bg-white/10 text-white" : "text-slate-400 hover:text-white"
                                    )}
                                >
                                    {year}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {activeTab === 'profile' ? (
                <>
                    {/* Main Stats Grid */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                        <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center">
                            <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center text-blue-400 mb-3">
                                <Medal className="w-6 h-6" />
                            </div>
                            <div className="text-3xl font-bold text-white">{totalRaces}</div>
                            <div className="text-sm text-slate-400">Courses</div>
                        </div>

                        <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center">
                            <div className="w-12 h-12 rounded-full bg-yellow-500/20 flex items-center justify-center text-yellow-500 mb-3">
                                <Trophy className="w-6 h-6" />
                            </div>
                            <div className="text-3xl font-bold text-white">{podiums}</div>
                            <div className="text-sm text-slate-400">Podiums</div>
                        </div>

                        <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center">
                            <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 mb-3">
                                <Timer className="w-6 h-6" />
                            </div>
                            <div className="text-3xl font-bold text-white font-mono">
                                {formatTime(bestTime)}
                            </div>
                            <div className="text-sm text-slate-400">Meilleur Temps</div>
                        </div>

                        <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center">
                            <div className="w-12 h-12 rounded-full bg-emerald-500/20 flex items-center justify-center text-emerald-400 mb-3">
                                <Target className="w-6 h-6" />
                            </div>
                            <div className="text-3xl font-bold text-white">{totalPct}%</div>
                            <div className="text-sm text-slate-400">Précision Tir</div>
                        </div>
                    </div>

                    {/* Shooting Breakdown */}
                    <div className="glass-panel p-6 rounded-2xl">
                        <h2 className="text-xl font-semibold mb-6 flex items-center gap-2">
                            <Target className="w-5 h-5 text-emerald-400" />
                            Détail du Tir
                        </h2>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="p-4 bg-white/5 rounded-xl text-center">
                                <div className="text-slate-400 text-sm mb-1">Couché</div>
                                <div className="text-2xl font-bold text-white">{pronePct}%</div>
                                <div className="text-xs text-slate-500 mt-1">{proneHits}/{proneShots} touches</div>
                            </div>
                            <div className="p-4 bg-white/5 rounded-xl text-center">
                                <div className="text-slate-400 text-sm mb-1">Debout</div>
                                <div className="text-2xl font-bold text-white">{standPct}%</div>
                                <div className="text-xs text-slate-500 mt-1">{standHits}/{standShots} touches</div>
                            </div>
                            <div className="p-4 bg-white/5 rounded-xl text-center">
                                <div className="text-slate-400 text-sm mb-1">Total</div>
                                <div className="text-2xl font-bold text-white">{totalPct}%</div>
                                <div className="text-xs text-slate-500 mt-1">{proneHits + standHits}/{proneShots + standShots} touches</div>
                            </div>
                        </div>
                    </div>

                    {/* Recent Races Table */}
                    <div className="glass-panel rounded-2xl overflow-hidden">
                        <h2 className="text-xl font-semibold p-6 border-b border-white/10 flex items-center gap-2">
                            <Timer className="w-5 h-5 text-blue-400" />
                            Historique des Courses
                        </h2>
                        <table className="w-full text-left">
                            <thead className="bg-white/5 text-slate-400 font-medium">
                                <tr>
                                    <th className="p-4">Événement</th>
                                    <th className="p-4">Type</th>
                                    <th className="p-4 text-center">Fautes</th>
                                    <th className="p-4 text-right">Temps</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {filteredRaces.map(race => {
                                    const event = allEvents.find(e => e.id === race.eventId);
                                    return (
                                        <tr
                                            key={race.id}
                                            onClick={() => navigate(`/competitors/${compId}/analysis/${race.id}`)}
                                            className="hover:bg-white/10 transition-colors cursor-pointer"
                                        >
                                            <td className="p-4">
                                                <div className="font-medium text-white">{event?.name || 'Événement Inconnu'}</div>
                                                <div className="text-xs text-slate-500">{event ? new Date(event.date).toLocaleDateString() : '-'}</div>
                                            </td>
                                            <td className="p-4 capitalize text-slate-300">
                                                {event?.type || 'Sprint'}
                                            </td>
                                            <td className="p-4 text-center">
                                                <div className="flex flex-col items-center">
                                                    <span className={`font-bold ${race.penaltyCount === 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                                        {race.penaltyCount}
                                                    </span>
                                                    <span className="text-[10px] text-slate-400">
                                                        {event?.type === 'individual'
                                                            ? `C: ${10 - ((race.shooting1?.errors || 0) + (race.shooting2?.errors || 0))} | D: ${10 - ((race.shooting3?.errors || 0) + (race.shooting4?.errors || 0))}`
                                                            : `C: ${5 - (race.shooting1?.errors || 0)} | D: ${5 - (race.shooting2?.errors || 0)}`
                                                        }
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="p-4 text-right font-mono">
                                                {race.totalTime ? new Date(race.totalTime).toISOString().slice(14, 21) : '-'}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            ) : activeTab === 'ski' ? (
                <SkiAnalysisView races={filteredRaces} allEvents={allEvents} navigate={navigate} />
            ) : (
                <CompetitorPalmaresView
                    competitor={competitor}
                    globeStats={globeStats}
                    navigate={navigate}
                />
            )}
        </div>
    );
};

const CompetitorPalmaresView = ({
    competitor,
    globeStats,
    navigate
}: {
    competitor: any;
    globeStats?: CompetitorGlobeStats;
    navigate: any;
}) => {
    const grosCount = globeStats?.grosGlobesCount || 0;
    const petitsCount = globeStats?.petitsGlobesCount || 0;
    const winsCount = globeStats?.totalWins || 0;
    const podiumsCount = globeStats?.totalPodiums || 0;
    const wonGlobes = globeStats?.wonGlobes || [];
    const yearlyRankings = globeStats?.yearlyRankings || [];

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

const SkiAnalysisView = ({ races, allEvents, navigate }: { races: any[], allEvents: any[], navigate: any }) => {
    const data = races.map(race => {
        if (!race.splits || !race.splits.shoot1 || !race.splits.lap1 || !race.splits.shoot2 || !race.splits.lap2 || !race.totalTime) return null;
        const s = race.splits;
        let shootTime = 0;
        if (s.shoot1 && s.lap1) shootTime += (s.shoot1 - s.lap1);
        if (s.shoot2 && s.lap2) shootTime += (s.shoot2 - s.lap2);
        if (s.shoot3 && s.lap3) shootTime += (s.shoot3 - s.lap3);
        if (s.shoot4 && s.lap4) shootTime += (s.shoot4 - s.lap4);

        const startVal = race.splits.start || 0;
        const finishVal = race.splits.finish || race.totalTime || 0;
        const totalDuration = (finishVal > 1000000000000 === startVal > 1000000000000) ? finishVal - startVal : finishVal;
        const skiTime = totalDuration - shootTime;
        const event = allEvents.find(e => e.id === race.eventId);
        return { ...race, skiTime, eventName: event?.name, eventDate: event?.date };
    }).filter(d => d !== null).sort((a, b) => a!.skiTime - b!.skiTime);

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center bg-gradient-to-br from-cyan-900/30 to-blue-900/10">
                    <div className="w-12 h-12 rounded-full bg-cyan-500/20 flex items-center justify-center text-cyan-400 mb-3">
                        <Snowflake className="w-6 h-6" />
                    </div>
                    <div className="text-3xl font-bold text-white font-mono">
                        {data[0] ? new Date(data[0].skiTime).toISOString().slice(14, 21) : '-'}
                    </div>
                    <div className="text-sm text-slate-400">Meilleur Temps Ski</div>
                    {data[0] && <div className="text-xs text-slate-500 mt-1">{data[0].eventName}</div>}
                </div>

                <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center">
                    <div className="w-12 h-12 rounded-full bg-purple-500/20 flex items-center justify-center text-purple-400 mb-3">
                        <Timer className="w-6 h-6" />
                    </div>
                    <div className="text-3xl font-bold text-white font-mono">
                        {data.length > 0
                            ? new Date(data.reduce((acc, curr) => acc + curr!.skiTime, 0) / data.length).toISOString().slice(14, 21)
                            : '-'
                        }
                    </div>
                    <div className="text-sm text-slate-400">Temps Moyen Ski</div>
                </div>
            </div>

            <div className="glass-panel rounded-2xl overflow-hidden">
                <h2 className="text-xl font-semibold p-6 border-b border-white/10 flex items-center gap-2">
                    <Snowflake className="w-5 h-5 text-cyan-400" />
                    Classement par Temps de Ski
                </h2>
                <table className="w-full text-left">
                    <thead className="bg-white/5 text-slate-400 font-medium">
                        <tr>
                            <th className="p-4 w-10">#</th>
                            <th className="p-4">Événement</th>
                            <th className="p-4 text-right">Temps Ski</th>
                            <th className="p-4 text-right text-xs text-slate-500">Écart</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {data.map((row, idx) => (
                            <tr
                                key={row!.id}
                                onClick={() => navigate(`/competitors/${races[0].competitorId}/analysis/${row!.id}`)}
                                className="hover:bg-white/10 transition-colors cursor-pointer"
                            >
                                <td className="p-4 font-bold text-slate-500">{idx + 1}</td>
                                <td className="p-4">
                                    <div className="font-medium text-white">{row!.eventName}</div>
                                    <div className="text-xs text-slate-500">{new Date(row!.eventDate).toLocaleDateString()}</div>
                                </td>
                                <td className="p-4 text-right font-mono font-bold text-cyan-400">
                                    {new Date(row!.skiTime).toISOString().slice(14, 21)}
                                </td>
                                <td className="p-4 text-right font-mono text-slate-500 text-xs">
                                    {idx === 0 ? '-' : `+${((row!.skiTime - data[0]!.skiTime) / 1000).toFixed(1)}s`}
                                </td>
                            </tr>
                        ))}
                        {data.length === 0 && (
                            <tr>
                                <td colSpan={4} className="p-8 text-center text-slate-500 italic">
                                    Pas assez de données pour calculer les temps de ski
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
    );
};
