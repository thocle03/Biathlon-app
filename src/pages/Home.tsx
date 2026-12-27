import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
    Users,
    Trophy,
    Timer,
    Zap,
    Target,
    MapPin,
    Globe,
    Brain,
    Star,
    Crown,
    Flame,
    Award,
    ArrowRight,
    Calendar,
    Plus,
    Settings,
    Sparkles,
    ChevronRight,
    Crosshair,
    BarChart3,
    TrendingUp
} from 'lucide-react';
import clsx from 'clsx';
import { useLocation } from '../context/LocationContext';
import { getEventPoints } from '../utils/globes';
import { getFirstName } from '../utils/formatName';
import { getCachedAiAnalysis } from '../utils/aiEngine';
import { isIndividualLike, isMeribelLocation } from '../utils/raceRules';

const formatDuration = (ms?: number) => {
    if (!ms || ms <= 0 || !isFinite(ms)) return '--:--';
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0
        ? `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`
        : `${secs}.${tenths}s`;
};

const DISCIPLINE_META: Record<string, {
    label: string;
    shortDesc: string;
    icon: typeof Zap;
    accentText: string;
    accentBg: string;
    accentBorder: string;
    badgeCls: string;
    gradient: string;
}> = {
    sprint: {
        label: 'Sprint',
        shortDesc: 'Duels explosifs · 2 tirs (10 balles)',
        icon: Zap,
        accentText: 'text-blue-400',
        accentBg: 'bg-blue-500/15',
        accentBorder: 'border-blue-500/30',
        badgeCls: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
        gradient: 'from-blue-500/20 via-cyan-500/10 to-transparent',
    },
    short_sprint: {
        label: 'Sprint Court',
        shortDesc: 'Exclusif Méribel · Petit tour · C–D · Pénalités',
        icon: Zap,
        accentText: 'text-sky-400',
        accentBg: 'bg-sky-500/15',
        accentBorder: 'border-sky-500/30',
        badgeCls: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
        gradient: 'from-sky-500/20 via-cyan-500/10 to-transparent',
    },
    pursuit: {
        label: 'Poursuite',
        shortDesc: 'Départs décalés · Confrontation directe',
        icon: Timer,
        accentText: 'text-purple-400',
        accentBg: 'bg-purple-500/15',
        accentBorder: 'border-purple-500/30',
        badgeCls: 'bg-purple-500/20 text-purple-300 border-purple-500/30',
        gradient: 'from-purple-500/20 via-fuchsia-500/10 to-transparent',
    },
    individual: {
        label: 'Individuel',
        shortDesc: 'Format long · 4 tirs (20 balles)',
        icon: Target,
        accentText: 'text-amber-400',
        accentBg: 'bg-amber-500/15',
        accentBorder: 'border-amber-500/30',
        badgeCls: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
        gradient: 'from-amber-500/20 via-orange-500/10 to-transparent',
    },
    short_individual: {
        label: 'Individuel Court',
        shortDesc: 'Exclusif Méribel · C-D-C-D · +15s / faute',
        icon: Target,
        accentText: 'text-cyan-400',
        accentBg: 'bg-cyan-500/15',
        accentBorder: 'border-cyan-500/30',
        badgeCls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
        gradient: 'from-cyan-500/20 via-sky-500/10 to-transparent',
    },
    relay: {
        label: 'Relais',
        shortDesc: 'Épreuve collective · Esprit d\'équipe',
        icon: Users,
        accentText: 'text-emerald-400',
        accentBg: 'bg-emerald-500/15',
        accentBorder: 'border-emerald-500/30',
        badgeCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
        gradient: 'from-emerald-500/20 via-teal-500/10 to-transparent',
    },
};

export const Home = () => {
    const navigate = useNavigate();
    const { location } = useLocation();
    const [podiumScope, setPodiumScope] = useState<'season' | 'alltime'>('season');

    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());
    const competitors = useLiveQuery(() => db.competitors.toArray());

    const compMap = useMemo(() => {
        const map = new Map<number, string>();
        competitors?.forEach(c => {
            if (c.id !== undefined) map.set(c.id, c.name);
        });
        return map;
    }, [competitors]);

    const aiData = useMemo(() => {
        if (!competitors || !allEvents || !allRaces || allRaces.length === 0) return null;
        return getCachedAiAnalysis(competitors, allEvents, allRaces);
    }, [competitors, allEvents, allRaces]);

    const dashboardStats = useMemo(() => {
        if (!allEvents || !allRaces || !competitors) return null;

        const locationEvents = allEvents.filter(e => (e.location || 'Feucherolles') === location);
        const locationEventIds = new Set(locationEvents.map(e => e.id));
        const locationRaces = allRaces.filter(r => locationEventIds.has(r.eventId) && r.totalTime !== undefined);

        // Years at location
        const siteYears = Array.from(
            new Set(locationEvents.map(e => new Date(e.date).getFullYear()).filter(y => !isNaN(y)))
        ).sort((a, b) => b - a);
        const latestSiteYear = siteYears[0] || new Date().getFullYear();

        // Active athletes at location
        const siteAthleteIds = new Set(locationRaces.map(r => r.competitorId));

        // Shooting stats at location
        let totalShots = 0;
        let totalHits = 0;
        let cleanShoots = 0;
        const shooterAcc = new Map<number, { hits: number; shots: number; races: number }>();
        const winsByCompSite = new Map<number, { wins: number; podiums: number; races: number }>();

        // Points at location (all-time & latest season) + per discipline
        const sitePointsAll = new Map<number, { points: number; wins: number; podiums: number; races: number }>();
        const sitePointsSeason = new Map<number, { points: number; wins: number; podiums: number; races: number }>();
        const discPointsLatest = new Map<string, Map<number, number>>();
        const discRaceCounts: Record<string, number> = { sprint: 0, pursuit: 0, individual: 0, relay: 0 };

        // Recent events with winner info
        const sortedLocationEvents = [...locationEvents].sort(
            (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
        );

        const eventWinnerMap = new Map<number, { winnerId: number; winnerTime: number; participants: number }>();

        locationEvents.forEach(ev => {
            const evYear = new Date(ev.date).getFullYear();
            const disc = ev.type || 'sprint';
            const evRaces = allRaces.filter(r => r.eventId === ev.id && r.totalTime !== undefined);
            if (evRaces.length === 0) return;

            discRaceCounts[disc] = (discRaceCounts[disc] || 0) + evRaces.length;

            if (disc !== 'relay') {
                evRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
            } else {
                evRaces.sort((a, b) => (a.rank || 99) - (b.rank || 99));
            }

            if (ev.id !== undefined && evRaces[0]) {
                eventWinnerMap.set(ev.id, {
                    winnerId: evRaces[0].competitorId,
                    winnerTime: evRaces[0].totalTime || 0,
                    participants: evRaces.length,
                });
            }

            evRaces.forEach((r, idx) => {
                const rank = (disc === 'relay' && r.rank) ? r.rank : idx + 1;
                const pts = getEventPoints(ev, rank);
                const cid = r.competitorId;

                // All-time site points
                const curAll = sitePointsAll.get(cid) || { points: 0, wins: 0, podiums: 0, races: 0 };
                curAll.points += pts;
                curAll.races += 1;
                if (rank === 1) curAll.wins += 1;
                if (rank <= 3) curAll.podiums += 1;
                sitePointsAll.set(cid, curAll);

                // Wins map
                const wEntry = winsByCompSite.get(cid) || { wins: 0, podiums: 0, races: 0 };
                wEntry.races += 1;
                if (rank === 1) wEntry.wins += 1;
                if (rank <= 3) wEntry.podiums += 1;
                winsByCompSite.set(cid, wEntry);

                // Latest season site points
                if (evYear === latestSiteYear) {
                    const curSeason = sitePointsSeason.get(cid) || { points: 0, wins: 0, podiums: 0, races: 0 };
                    curSeason.points += pts;
                    curSeason.races += 1;
                    if (rank === 1) curSeason.wins += 1;
                    if (rank <= 3) curSeason.podiums += 1;
                    sitePointsSeason.set(cid, curSeason);
                }

                // Discipline points (all-time on site for leader display, or latest year if exists)
                if (!discPointsLatest.has(disc)) discPointsLatest.set(disc, new Map());
                const dMap = discPointsLatest.get(disc)!;
                dMap.set(cid, (dMap.get(cid) || 0) + pts);

                // Shooting stats (non-relay)
                if (disc !== 'relay') {
                    const isInd = isIndividualLike(disc);
                    const shotsCount = isInd ? 20 : 10;
                    const err1 = r.shooting1?.errors ?? 0;
                    const err2 = r.shooting2?.errors ?? 0;
                    const err3 = isInd ? (r.shooting3?.errors ?? 0) : 0;
                    const err4 = isInd ? (r.shooting4?.errors ?? 0) : 0;
                    const errors = err1 + err2 + err3 + err4;
                    const hits = Math.max(0, shotsCount - errors);

                    totalShots += shotsCount;
                    totalHits += hits;
                    if (errors === 0) cleanShoots += 1;

                    const sEntry = shooterAcc.get(cid) || { hits: 0, shots: 0, races: 0 };
                    sEntry.hits += hits;
                    sEntry.shots += shotsCount;
                    sEntry.races += 1;
                    shooterAcc.set(cid, sEntry);
                }
            });
        });

        // Global Yellow Bib (latest global year with completed races)
        const allYearsWithRaces = Array.from(
            new Set(
                allEvents
                    .filter(e => allRaces.some(r => r.eventId === e.id && r.totalTime !== undefined))
                    .map(e => new Date(e.date).getFullYear())
                    .filter(y => !isNaN(y))
            )
        ).sort((a, b) => b - a);
        const latestGlobalYear = allYearsWithRaces[0] || new Date().getFullYear();

        const globalSeasonPts = new Map<number, number>();
        allEvents
            .filter(e => new Date(e.date).getFullYear() === latestGlobalYear)
            .forEach(ev => {
                const evRaces = allRaces.filter(r => r.eventId === ev.id && r.totalTime !== undefined);
                if (ev.type !== 'relay') {
                    evRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
                }
                evRaces.forEach((r, idx) => {
                    const rank = (ev.type === 'relay' && r.rank) ? r.rank : idx + 1;
                    const pts = getEventPoints(ev, rank);
                    globalSeasonPts.set(r.competitorId, (globalSeasonPts.get(r.competitorId) || 0) + pts);
                });
            });

        const sortedGlobalSeason = Array.from(globalSeasonPts.entries()).sort((a, b) => b[1] - a[1]);
        const yellowBib = sortedGlobalSeason[0]
            ? { id: sortedGlobalSeason[0][0], points: sortedGlobalSeason[0][1], year: latestGlobalYear }
            : null;

        // Top 3 site podium (season & all-time)
        const toPodium = (map: Map<number, { points: number; wins: number; podiums: number; races: number }>) =>
            Array.from(map.entries())
                .map(([id, s]) => ({ id, ...s }))
                .sort((a, b) => b.points - a.points || b.wins - a.wins)
                .slice(0, 3);

        const seasonPodium = toPodium(sitePointsSeason);
        const allTimePodium = toPodium(sitePointsAll);

        // Best shooter at location (prefer >= 2 races, fallback >= 1)
        const shooterList = Array.from(shooterAcc.entries())
            .map(([id, s]) => ({ id, pct: s.shots > 0 ? (s.hits / s.shots) * 100 : 0, ...s }));
        const eligibleShooters = shooterList.filter(s => s.races >= 2);
        const bestShooter = (eligibleShooters.length > 0 ? eligibleShooters : shooterList)
            .sort((a, b) => b.pct - a.pct || b.shots - a.shots)[0] || null;

        // Most wins at location
        const topWinner = Array.from(winsByCompSite.entries())
            .map(([id, s]) => ({ id, ...s }))
            .filter(s => s.wins > 0)
            .sort((a, b) => b.wins - a.wins || b.podiums - a.podiums)[0] || null;

        // Discipline leaders on this site
        const disciplineLeaders: Record<string, { id: number; points: number } | null> = {};
        (['sprint', 'pursuit', 'individual', 'short_individual', 'relay'] as const).forEach(d => {
            const dMap = discPointsLatest.get(d);
            if (!dMap || dMap.size === 0) {
                disciplineLeaders[d] = null;
            } else {
                const top = Array.from(dMap.entries()).sort((a, b) => b[1] - a[1])[0];
                disciplineLeaders[d] = top && top[1] > 0 ? { id: top[0], points: top[1] } : null;
            }
        });

        const recentEvents = sortedLocationEvents.slice(0, 4).map(ev => ({
            ...ev,
            winnerInfo: ev.id !== undefined ? eventWinnerMap.get(ev.id) : undefined,
        }));

        return {
            locationEventsCount: locationEvents.length,
            siteRacesCount: locationRaces.length,
            siteAthletesCount: siteAthleteIds.size,
            siteYearsCount: siteYears.length,
            latestSiteYear,
            avgShootingPct: totalShots > 0 ? (totalHits / totalShots) * 100 : null,
            cleanShoots,
            yellowBib,
            seasonPodium,
            allTimePodium,
            bestShooter,
            topWinner,
            disciplineLeaders,
            discRaceCounts,
            recentEvents,
            counts: {
                sprint: locationEvents.filter(e => !e.type || e.type === 'sprint').length,
                short_sprint: locationEvents.filter(e => e.type === 'short_sprint').length,
                pursuit: locationEvents.filter(e => e.type === 'pursuit').length,
                individual: locationEvents.filter(e => e.type === 'individual').length,
                short_individual: locationEvents.filter(e => e.type === 'short_individual').length,
                relay: locationEvents.filter(e => e.type === 'relay').length,
            },
        };
    }, [allEvents, allRaces, competitors, location]);

    const activePodium = podiumScope === 'season' && (dashboardStats?.seasonPodium.length || 0) > 0
        ? dashboardStats?.seasonPodium || []
        : dashboardStats?.allTimePodium || [];

    const hottestAthlete = aiData?.analysis.highlights.hottestAthlete || null;
    const siteAiPrediction = aiData?.analysis.sitePredictions.find(s => s.location === location) || null;

    const disciplinesToShow: Array<'sprint' | 'short_sprint' | 'pursuit' | 'individual' | 'short_individual' | 'relay'> = isMeribelLocation(location)
        ? ['sprint', 'short_sprint', 'pursuit', 'short_individual', 'relay']
        : ['sprint', 'pursuit', 'individual', 'relay'];

    return (
        <div className="space-y-8 pb-8">
            {/* HERO BANNER */}
            <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-blue-950/60 to-slate-900/90 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />

                <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                            <button
                                onClick={() => navigate('/select-location')}
                                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/30 text-blue-300 text-xs font-semibold transition-all hover:scale-105"
                                title="Changer de parcours"
                            >
                                <MapPin className="w-3.5 h-3.5 text-blue-400" />
                                <span>{location}</span>
                                <span className="text-blue-400/70">· Changer</span>
                            </button>

                            {dashboardStats && dashboardStats.siteYearsCount > 0 && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-slate-300 text-xs font-medium">
                                    <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                                    Saison {dashboardStats.latestSiteYear}
                                    {dashboardStats.siteYearsCount > 1 && ` · ${dashboardStats.siteYearsCount} saisons`}
                                </span>
                            )}
                        </div>

                        <div>
                            <h1 className="text-3xl sm:text-4xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-blue-100 to-cyan-300">
                                Tableau de Bord · {location}
                            </h1>
                            <p className="text-slate-400 text-sm sm:text-base mt-1.5 max-w-2xl">
                                Pilotage des courses, chronométrage, classements en direct et analyses avancées pour le site de <span className="text-slate-200 font-medium">{location}</span>.
                            </p>
                        </div>
                    </div>

                    {/* Primary Hero CTAs */}
                    <div className="flex flex-wrap items-center gap-3">
                        <button
                            onClick={() => navigate('/events/new/sprint')}
                            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-sm shadow-lg shadow-blue-600/30 transition-all hover:scale-[1.03]"
                        >
                            <Plus className="w-4 h-4" />
                            <span>Nouvelle Course</span>
                        </button>
                        <button
                            onClick={() => navigate('/global-rankings')}
                            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-yellow-500/15 hover:bg-yellow-500/25 border border-yellow-500/40 text-yellow-300 font-bold text-sm transition-all hover:scale-[1.03]"
                        >
                            <Globe className="w-4 h-4 text-yellow-400" />
                            <span>Super Classement</span>
                        </button>
                        <button
                            onClick={() => navigate('/ai-predictions')}
                            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-violet-500/15 hover:bg-violet-500/25 border border-violet-500/40 text-violet-200 font-bold text-sm transition-all hover:scale-[1.03]"
                        >
                            <Brain className="w-4 h-4 text-violet-400" />
                            <span>Labo IA</span>
                        </button>
                    </div>
                </div>
            </section>

            {/* 4 KPI CARDS */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {/* KPI 1: Events at location */}
                <div
                    onClick={() => navigate('/events')}
                    className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-blue-500/40 cursor-pointer transition-all hover:-translate-y-0.5 group relative overflow-hidden"
                >
                    <div className="flex items-start justify-between">
                        <div>
                            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Événements · {location}
                            </div>
                            <div className="text-3xl font-black text-white mt-1.5">
                                {dashboardStats?.locationEventsCount ?? 0}
                            </div>
                            <div className="text-xs text-slate-400 mt-1">
                                {allEvents?.length ?? 0} au total tous sites
                            </div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/25 flex items-center justify-center text-blue-400 group-hover:scale-110 transition-transform">
                            <Trophy className="w-5 h-5" />
                        </div>
                    </div>
                </div>

                {/* KPI 2: Races & Athletes */}
                <div
                    onClick={() => navigate('/competitors')}
                    className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-emerald-500/40 cursor-pointer transition-all hover:-translate-y-0.5 group relative overflow-hidden"
                >
                    <div className="flex items-start justify-between">
                        <div>
                            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Départs enregistrés
                            </div>
                            <div className="text-3xl font-black text-white mt-1.5">
                                {dashboardStats?.siteRacesCount ?? 0}
                            </div>
                            <div className="text-xs text-emerald-400/90 mt-1">
                                {dashboardStats?.siteAthletesCount ?? 0} athlètes actifs / {competitors?.length ?? 0} inscrits
                            </div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform">
                            <Users className="w-5 h-5" />
                        </div>
                    </div>
                </div>

                {/* KPI 3: Shooting Accuracy */}
                <div
                    onClick={() => navigate('/hall-of-fame')}
                    className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-cyan-500/40 cursor-pointer transition-all hover:-translate-y-0.5 group relative overflow-hidden"
                >
                    <div className="flex items-start justify-between">
                        <div>
                            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                                Précision tir · {location}
                            </div>
                            <div className="text-3xl font-black text-white mt-1.5">
                                {dashboardStats?.avgShootingPct !== null && dashboardStats?.avgShootingPct !== undefined
                                    ? `${dashboardStats.avgShootingPct.toFixed(1)}%`
                                    : '—'}
                            </div>
                            <div className="text-xs text-cyan-300/90 mt-1">
                                {dashboardStats?.cleanShoots ?? 0} sans-faute réalisés
                            </div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/25 flex items-center justify-center text-cyan-400 group-hover:scale-110 transition-transform">
                            <Crosshair className="w-5 h-5" />
                        </div>
                    </div>
                </div>

                {/* KPI 4: Yellow Bib Leader */}
                <div
                    onClick={() =>
                        dashboardStats?.yellowBib
                            ? navigate(`/competitors/${dashboardStats.yellowBib.id}`)
                            : navigate('/global-rankings')
                    }
                    className="glass-panel p-5 rounded-2xl border border-yellow-500/30 bg-gradient-to-br from-yellow-500/10 to-amber-500/5 hover:border-yellow-400/60 cursor-pointer transition-all hover:-translate-y-0.5 group relative overflow-hidden"
                >
                    <div className="flex items-start justify-between">
                        <div className="min-w-0">
                            <div className="text-xs font-semibold uppercase tracking-wider text-yellow-400/90 flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-yellow-400 shadow-[0_0_8px_rgba(250,204,21,0.8)]" />
                                Dossard Jaune {dashboardStats?.yellowBib?.year || ''}
                            </div>
                            <div className="text-2xl sm:text-3xl font-black text-yellow-300 mt-1.5 truncate group-hover:text-yellow-200 transition-colors">
                                {dashboardStats?.yellowBib
                                    ? getFirstName(compMap.get(dashboardStats.yellowBib.id))
                                    : '—'}
                            </div>
                            <div className="text-xs text-yellow-200/75 mt-1">
                                {dashboardStats?.yellowBib
                                    ? `${dashboardStats.yellowBib.points} pts · N°1 Mondial`
                                    : 'Aucune course'}
                            </div>
                        </div>
                        <div className="w-11 h-11 rounded-xl bg-yellow-500/20 border border-yellow-400/30 flex items-center justify-center text-yellow-400 group-hover:scale-110 transition-transform shrink-0">
                            <Crown className="w-5 h-5" />
                        </div>
                    </div>
                </div>
            </section>

            {/* MAIN INSIGHTS: SITE PODIUM + RECENT EVENTS */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: Podium du site */}
                <div className="lg:col-span-5 glass-panel rounded-3xl p-6 border border-white/10 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-5">
                            <div>
                                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                    <Trophy className="w-5 h-5 text-yellow-400" />
                                    Podium · {location}
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Top 3 au classement général du site
                                </p>
                            </div>

                            <div className="inline-flex rounded-xl bg-slate-900/70 p-1 border border-white/10 text-xs">
                                <button
                                    type="button"
                                    onClick={() => setPodiumScope('season')}
                                    className={clsx(
                                        'px-2.5 py-1 rounded-lg font-semibold transition-all',
                                        podiumScope === 'season'
                                            ? 'bg-blue-600 text-white shadow'
                                            : 'text-slate-400 hover:text-white'
                                    )}
                                >
                                    {dashboardStats?.latestSiteYear || 'Saison'}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPodiumScope('alltime')}
                                    className={clsx(
                                        'px-2.5 py-1 rounded-lg font-semibold transition-all',
                                        podiumScope === 'alltime'
                                            ? 'bg-blue-600 text-white shadow'
                                            : 'text-slate-400 hover:text-white'
                                    )}
                                >
                                    Historique
                                </button>
                            </div>
                        </div>

                        {activePodium.length === 0 ? (
                            <div className="py-10 text-center text-slate-500 text-sm">
                                Aucune course terminée à {location} pour le moment.
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {activePodium.map((entry, idx) => {
                                    const rankStyle =
                                        idx === 0
                                            ? 'bg-gradient-to-r from-yellow-500/20 to-amber-500/5 border-yellow-500/40'
                                            : idx === 1
                                                ? 'bg-gradient-to-r from-slate-300/15 to-slate-400/5 border-slate-300/30'
                                                : 'bg-gradient-to-r from-amber-700/20 to-orange-700/5 border-amber-600/30';
                                    const badgeStyle =
                                        idx === 0
                                            ? 'bg-yellow-500 text-slate-950'
                                            : idx === 1
                                                ? 'bg-slate-300 text-slate-950'
                                                : 'bg-amber-600 text-white';

                                    return (
                                        <div
                                            key={entry.id}
                                            onClick={() => navigate(`/competitors/${entry.id}`)}
                                            className={clsx(
                                                'flex items-center justify-between p-3.5 rounded-2xl border cursor-pointer transition-all hover:scale-[1.02] group',
                                                rankStyle
                                            )}
                                        >
                                            <div className="flex items-center gap-3.5 min-w-0">
                                                <div className={clsx('w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm shrink-0', badgeStyle)}>
                                                    {idx + 1}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="font-bold text-white group-hover:text-blue-300 transition-colors truncate">
                                                        {getFirstName(compMap.get(entry.id))}
                                                    </div>
                                                    <div className="text-xs text-slate-400">
                                                        {entry.wins} vict. · {entry.podiums} pod. · {entry.races} course{entry.races > 1 ? 's' : ''}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0 pl-2">
                                                <div className="text-lg font-black text-white">
                                                    {entry.points}
                                                </div>
                                                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                                                    pts
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <button
                        onClick={() => navigate(`/global-rankings?location=${encodeURIComponent(location)}`)}
                        className="mt-5 w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-slate-200 transition-all group"
                    >
                        <span>Voir le classement général de {location}</span>
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </button>
                </div>

                {/* Right: Recent Events at location */}
                <div className="lg:col-span-7 glass-panel rounded-3xl p-6 border border-white/10 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between mb-5">
                            <div>
                                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                                    <Calendar className="w-5 h-5 text-blue-400" />
                                    Derniers Événements · {location}
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Cliquez sur une course pour ouvrir le détail et les temps intermédiaires
                                </p>
                            </div>
                            <button
                                onClick={() => navigate('/events')}
                                className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-1"
                            >
                                <span>Tout voir</span>
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>

                        {!dashboardStats || dashboardStats.recentEvents.length === 0 ? (
                            <div className="py-10 text-center text-slate-500 text-sm">
                                Aucun événement enregistré sur ce parcours.
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {dashboardStats.recentEvents.map(ev => {
                                    const disc = ev.type || 'sprint';
                                    const meta = DISCIPLINE_META[disc] || DISCIPLINE_META.sprint;
                                    const winnerName = ev.winnerInfo
                                        ? getFirstName(compMap.get(ev.winnerInfo.winnerId))
                                        : null;

                                    return (
                                        <div
                                            key={ev.id}
                                            onClick={() => navigate(`/events/${ev.id}`)}
                                            className="p-3.5 rounded-2xl bg-slate-900/50 hover:bg-white/10 border border-white/5 hover:border-white/15 cursor-pointer transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                                    <span className={clsx('text-[11px] font-bold px-2 py-0.5 rounded-full border', meta.badgeCls)}>
                                                        {meta.label}
                                                    </span>
                                                    <span className="text-xs text-slate-400">
                                                        {new Date(ev.date).toLocaleDateString('fr-FR', {
                                                            day: 'numeric',
                                                            month: 'short',
                                                            year: 'numeric',
                                                        })}
                                                    </span>
                                                    {ev.winnerInfo && (
                                                        <span className="text-xs text-slate-500">
                                                            · {ev.winnerInfo.participants} coureurs
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="font-bold text-white group-hover:text-blue-300 transition-colors truncate">
                                                    {ev.name}
                                                </div>
                                            </div>

                                            {ev.winnerInfo && winnerName ? (
                                                <div className="flex items-center gap-3 shrink-0 sm:pl-4">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            navigate(`/competitors/${ev.winnerInfo!.winnerId}`);
                                                        }}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-yellow-500/10 hover:bg-yellow-500/20 border border-yellow-500/25 text-xs font-bold text-yellow-300 transition-colors"
                                                    >
                                                        <Trophy className="w-3.5 h-3.5 text-yellow-400" />
                                                        <span>{winnerName}</span>
                                                    </button>
                                                    <span className="font-mono text-xs font-semibold text-slate-300 min-w-[60px] text-right">
                                                        {formatDuration(ev.winnerInfo.winnerTime)}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span className="text-xs font-medium text-amber-400 bg-amber-500/10 px-2.5 py-1 rounded-lg border border-amber-500/20 shrink-0">
                                                    En cours / À saisir
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* 3 SPOTLIGHT CARDS: AI FORM, BEST SHOOTER, MOST WINS */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {/* Spotlight 1: IA Forme du moment */}
                <div
                    onClick={() =>
                        hottestAthlete
                            ? navigate(`/competitors/${hottestAthlete.id}`)
                            : navigate('/ai-predictions')
                    }
                    className="glass-panel p-5 rounded-2xl border border-violet-500/25 bg-gradient-to-br from-violet-600/15 via-indigo-600/5 to-transparent hover:border-violet-400/50 cursor-pointer transition-all hover:-translate-y-0.5 group"
                >
                    <div className="flex items-center justify-between mb-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-violet-300">
                            <Flame className="w-4 h-4 text-orange-400" />
                            En forme (IA)
                        </span>
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                navigate('/ai-predictions');
                            }}
                            className="text-[11px] font-semibold text-violet-300 hover:text-white flex items-center gap-1"
                        >
                            <span>Prédictions</span>
                            <ArrowRight className="w-3 h-3" />
                        </button>
                    </div>
                    {hottestAthlete ? (
                        <div>
                            <div className="flex items-baseline justify-between gap-2">
                                <div className="text-2xl font-black text-white group-hover:text-violet-200 transition-colors">
                                    {hottestAthlete.firstName}
                                </div>
                                <div className="text-lg font-black text-violet-300">
                                    {hottestAthlete.formScore.toFixed(0)}<span className="text-xs text-slate-400">/100</span>
                                </div>
                            </div>
                            <p className="text-xs text-slate-400 mt-1.5">
                                {hottestAthlete.archetypeEmoji} {hottestAthlete.archetype}
                                {siteAiPrediction?.fastestOverall[0] && (
                                    <> · Favori {location} : <span className="text-violet-300 font-semibold">{siteAiPrediction.fastestOverall[0].firstName}</span></>
                                )}
                            </p>
                        </div>
                    ) : (
                        <div className="text-sm text-slate-500">Données IA en attente de courses multi-saisons</div>
                    )}
                </div>

                {/* Spotlight 2: Meilleur Tireur du site */}
                <div
                    onClick={() =>
                        dashboardStats?.bestShooter
                            ? navigate(`/competitors/${dashboardStats.bestShooter.id}`)
                            : navigate('/hall-of-fame')
                    }
                    className="glass-panel p-5 rounded-2xl border border-cyan-500/25 bg-gradient-to-br from-cyan-600/15 via-sky-600/5 to-transparent hover:border-cyan-400/50 cursor-pointer transition-all hover:-translate-y-0.5 group"
                >
                    <div className="flex items-center justify-between mb-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-cyan-300">
                            <Target className="w-4 h-4 text-cyan-400" />
                            Roi du Tir · {location}
                        </span>
                        <span className="text-[11px] text-slate-400">Précision</span>
                    </div>
                    {dashboardStats?.bestShooter ? (
                        <div>
                            <div className="flex items-baseline justify-between gap-2">
                                <div className="text-2xl font-black text-white group-hover:text-cyan-200 transition-colors">
                                    {getFirstName(compMap.get(dashboardStats.bestShooter.id))}
                                </div>
                                <div className="text-lg font-black text-cyan-300">
                                    {dashboardStats.bestShooter.pct.toFixed(1)}%
                                </div>
                            </div>
                            <p className="text-xs text-slate-400 mt-1.5">
                                {dashboardStats.bestShooter.hits}/{dashboardStats.bestShooter.shots} cibles blanchies sur {dashboardStats.bestShooter.races} course{dashboardStats.bestShooter.races > 1 ? 's' : ''}
                            </p>
                        </div>
                    ) : (
                        <div className="text-sm text-slate-500">Pas encore de statistiques de tir sur ce site</div>
                    )}
                </div>

                {/* Spotlight 3: Recordman de victoires du site */}
                <div
                    onClick={() =>
                        dashboardStats?.topWinner
                            ? navigate(`/competitors/${dashboardStats.topWinner.id}`)
                            : navigate('/hall-of-fame')
                    }
                    className="glass-panel p-5 rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-600/15 via-yellow-600/5 to-transparent hover:border-amber-400/50 cursor-pointer transition-all hover:-translate-y-0.5 group"
                >
                    <div className="flex items-center justify-between mb-3">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-amber-300">
                            <Award className="w-4 h-4 text-amber-400" />
                            Recordman · {location}
                        </span>
                        <span className="text-[11px] text-slate-400">Victoires</span>
                    </div>
                    {dashboardStats?.topWinner ? (
                        <div>
                            <div className="flex items-baseline justify-between gap-2">
                                <div className="text-2xl font-black text-white group-hover:text-amber-200 transition-colors">
                                    {getFirstName(compMap.get(dashboardStats.topWinner.id))}
                                </div>
                                <div className="text-lg font-black text-amber-300">
                                    {dashboardStats.topWinner.wins} <span className="text-xs font-semibold text-slate-400">vict.</span>
                                </div>
                            </div>
                            <p className="text-xs text-slate-400 mt-1.5">
                                {dashboardStats.topWinner.podiums} podium{dashboardStats.topWinner.podiums > 1 ? 's' : ''} en {dashboardStats.topWinner.races} départs à {location}
                            </p>
                        </div>
                    ) : (
                        <div className="text-sm text-slate-500">Aucune victoire enregistrée à {location}</div>
                    )}
                </div>
            </section>

            {/* UNIFIED DISCIPLINES SECTION: EVENTS + STATS + QUICK CREATE */}
            <section>
                <div className="flex items-center justify-between mb-5">
                    <div>
                        <h2 className="text-2xl font-bold text-white flex items-center gap-2.5">
                            <Zap className="w-6 h-6 text-blue-400" />
                            Disciplines · {location}
                        </h2>
                        <p className="text-sm text-slate-400 mt-0.5">
                            Accès direct aux événements, classements et création de courses par format
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
                    {disciplinesToShow.map(type => {
                        const meta = DISCIPLINE_META[type];
                        const Icon = meta.icon;
                        const evCount = dashboardStats?.counts[type] ?? 0;
                        const raceCount = dashboardStats?.discRaceCounts[type] ?? 0;
                        const leader = dashboardStats?.disciplineLeaders[type] || null;

                        return (
                            <div
                                key={type}
                                className={clsx(
                                    'glass-panel rounded-2xl p-5 border border-white/10 hover:border-white/20 transition-all relative overflow-hidden flex flex-col justify-between group bg-gradient-to-br',
                                    meta.gradient
                                )}
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-3 mb-4">
                                        <div className={clsx('w-12 h-12 rounded-2xl flex items-center justify-center border', meta.accentBg, meta.accentText, meta.accentBorder)}>
                                            <Icon className="w-6 h-6" />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => navigate(`/events/new/${type}`)}
                                            title={`Créer un événement ${meta.label}`}
                                            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition-all"
                                        >
                                            <Plus className="w-4 h-4" />
                                        </button>
                                    </div>

                                    <h3 className="text-xl font-bold text-white mb-1">{meta.label}</h3>
                                    <p className="text-xs text-slate-400 mb-4">{meta.shortDesc}</p>

                                    <div className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-slate-900/50 border border-white/5 mb-4">
                                        <div>
                                            <div className={clsx('text-xl font-black leading-none', meta.accentText)}>
                                                {evCount}
                                            </div>
                                            <div className="text-[10px] uppercase tracking-wider text-slate-500 mt-1">
                                                événement{evCount > 1 ? 's' : ''}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            {leader ? (
                                                <button
                                                    type="button"
                                                    onClick={() => navigate(`/competitors/${leader.id}`)}
                                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-300 hover:text-rose-200 transition-colors"
                                                    title="Leader de la spécialité sur ce site"
                                                >
                                                    <span className="w-2 h-2 rounded-full bg-rose-500" />
                                                    <span>{getFirstName(compMap.get(leader.id))}</span>
                                                </button>
                                            ) : (
                                                <span className="text-xs text-slate-500">—</span>
                                            )}
                                            <div className="text-[10px] text-slate-500 mt-0.5">
                                                {raceCount} départ{raceCount > 1 ? 's' : ''}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/events/${type}`)}
                                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-all"
                                    >
                                        <Timer className="w-3.5 h-3.5" />
                                        <span>Événements</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/global-rankings?location=${encodeURIComponent(location)}&type=${type}`)}
                                        className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-900/60 hover:bg-slate-900/90 border border-white/10 text-slate-200 hover:text-white text-xs font-bold transition-all"
                                    >
                                        <BarChart3 className="w-3.5 h-3.5" />
                                        <span>Classement</span>
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* EXPLORER HUB: QUICK LINKS TO EVERY PAGE */}
            <section>
                <div className="flex items-center justify-between mb-5">
                    <div>
                        <h2 className="text-2xl font-bold text-white flex items-center gap-2.5">
                            <Sparkles className="w-6 h-6 text-yellow-400" />
                            Explorer BiathlonPro
                        </h2>
                        <p className="text-sm text-slate-400 mt-0.5">
                            Accès rapide à tous les classements, archives et outils de gestion
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {/* Classement Général du lieu */}
                    <button
                        type="button"
                        onClick={() => navigate(`/global-rankings?location=${encodeURIComponent(location)}`)}
                        className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-yellow-500/40 text-left transition-all hover:-translate-y-0.5 group"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-yellow-500/15 text-yellow-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Trophy className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-yellow-400 group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-white group-hover:text-yellow-300 transition-colors">
                            Classement Général
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Tous les points cumulés à {location}
                        </p>
                    </button>

                    {/* Super Classement Général */}
                    <button
                        type="button"
                        onClick={() => navigate('/global-rankings')}
                        className="glass-panel p-5 rounded-2xl border border-yellow-500/25 hover:border-yellow-400/60 text-left transition-all hover:-translate-y-0.5 group bg-gradient-to-br from-yellow-500/10 to-transparent"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-yellow-500/20 text-yellow-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Globe className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-yellow-400 group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-yellow-300 group-hover:text-yellow-200 transition-colors">
                            Super Classement Général
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Classement mondial multi-sites & filtres par saison
                        </p>
                    </button>

                    {/* IA & Prédictions */}
                    <button
                        type="button"
                        onClick={() => navigate('/ai-predictions')}
                        className="glass-panel p-5 rounded-2xl border border-violet-500/25 hover:border-violet-400/60 text-left transition-all hover:-translate-y-0.5 group bg-gradient-to-br from-violet-600/15 to-transparent"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-violet-500/20 text-violet-300 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Brain className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-violet-300 group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-violet-200 group-hover:text-white transition-colors">
                            IA & Prédictions
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Simulations Monte Carlo, forme, progressions & duels
                        </p>
                    </button>

                    {/* Palmarès & Records */}
                    <button
                        type="button"
                        onClick={() => navigate('/hall-of-fame')}
                        className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-amber-500/40 text-left transition-all hover:-translate-y-0.5 group"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Star className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-amber-400 group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-white group-hover:text-amber-300 transition-colors">
                            Palmarès & Records
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Chronos absolus, séries, sans-faute & temps de ski
                        </p>
                    </button>

                    {/* Tableau des Globes */}
                    <button
                        type="button"
                        onClick={() => navigate('/globes')}
                        className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-cyan-500/40 text-left transition-all hover:-translate-y-0.5 group"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 text-cyan-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <TrendingUp className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-white group-hover:text-cyan-300 transition-colors">
                            Tableau des Globes
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Gros Globes de Cristal & Petits Globes par saison
                        </p>
                    </button>

                    {/* Concurrents */}
                    <button
                        type="button"
                        onClick={() => navigate('/competitors')}
                        className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-blue-500/40 text-left transition-all hover:-translate-y-0.5 group"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Users className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-white group-hover:text-blue-300 transition-colors">
                            Gérer les Concurrents
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            {competitors?.length ?? 0} athlètes · Fiches détaillées & ajout
                        </p>
                    </button>

                    {/* Changer de parcours */}
                    <button
                        type="button"
                        onClick={() => navigate('/select-location')}
                        className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-emerald-500/40 text-left transition-all hover:-translate-y-0.5 group"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <MapPin className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-white group-hover:text-emerald-300 transition-colors">
                            Changer de Parcours
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Basculer entre Feucherolles, Meribel, Le Home…
                        </p>
                    </button>

                    {/* Paramètres */}
                    <button
                        type="button"
                        onClick={() => navigate('/settings')}
                        className="glass-panel p-5 rounded-2xl border border-white/10 hover:border-slate-400/40 text-left transition-all hover:-translate-y-0.5 group"
                    >
                        <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-slate-500/20 text-slate-300 flex items-center justify-center group-hover:scale-110 transition-transform">
                                <Settings className="w-5 h-5" />
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-white group-hover:translate-x-1 transition-all" />
                        </div>
                        <h3 className="font-bold text-white group-hover:text-slate-200 transition-colors">
                            Paramètres & Sauvegarde
                        </h3>
                        <p className="text-xs text-slate-400 mt-1">
                            Export / Import JSON de la base de données
                        </p>
                    </button>
                </div>
            </section>
        </div>
    );
};
