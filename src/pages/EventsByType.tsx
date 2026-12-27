import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type RaceMode } from '../db/db';
import {
    Calendar,
    Trophy,
    Plus,
    ArrowRight,
    MapPin,
    Search,
    Target,
    Users,
    Zap,
    Timer,
    BarChart3,
    Award,
    ArrowUpDown,
    Crosshair
} from 'lucide-react';
import clsx from 'clsx';
import { useLocation } from '../context/LocationContext';
import { getFirstName } from '../utils/formatName';
import { isIndividualLike } from '../utils/raceRules';

interface EventsByTypeProps {
    type: RaceMode;
    title: string;
    description: string;
}

const MODE_THEME: Record<RaceMode, {
    icon: typeof Zap;
    label: string;
    heroGlow: string;
    heroGradient: string;
    pillCls: string;
    accentText: string;
    borderHover: string;
    btnGradient: string;
}> = {
    sprint: {
        icon: Zap,
        label: 'Sprint',
        heroGlow: 'bg-blue-500/20',
        heroGradient: 'from-slate-900/95 via-blue-950/55 to-slate-900/90',
        pillCls: 'bg-blue-500/20 text-blue-300 border-blue-400/35',
        accentText: 'text-blue-400',
        borderHover: 'hover:border-blue-500/50',
        btnGradient: 'from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 shadow-blue-600/30',
    },
    short_sprint: {
        icon: Zap,
        label: 'Sprint Court',
        heroGlow: 'bg-sky-500/20',
        heroGradient: 'from-slate-900/95 via-sky-950/55 to-slate-900/90',
        pillCls: 'bg-sky-500/20 text-sky-300 border-sky-400/35',
        accentText: 'text-sky-400',
        borderHover: 'hover:border-sky-500/50',
        btnGradient: 'from-sky-500 to-cyan-500 hover:from-sky-400 hover:to-cyan-400 shadow-sky-500/30',
    },
    pursuit: {
        icon: Timer,
        label: 'Poursuite',
        heroGlow: 'bg-purple-500/20',
        heroGradient: 'from-slate-900/95 via-purple-950/55 to-slate-900/90',
        pillCls: 'bg-purple-500/20 text-purple-300 border-purple-400/35',
        accentText: 'text-purple-400',
        borderHover: 'hover:border-purple-500/50',
        btnGradient: 'from-purple-600 to-fuchsia-500 hover:from-purple-500 hover:to-fuchsia-400 shadow-purple-600/30',
    },
    individual: {
        icon: Target,
        label: 'Individuel',
        heroGlow: 'bg-amber-500/20',
        heroGradient: 'from-slate-900/95 via-amber-950/45 to-slate-900/90',
        pillCls: 'bg-amber-500/20 text-amber-300 border-amber-400/35',
        accentText: 'text-amber-400',
        borderHover: 'hover:border-amber-500/50',
        btnGradient: 'from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 shadow-amber-500/30',
    },
    short_individual: {
        icon: Crosshair,
        label: 'Individuel Court',
        heroGlow: 'bg-cyan-500/20',
        heroGradient: 'from-slate-900/95 via-cyan-950/55 to-slate-900/90',
        pillCls: 'bg-cyan-500/20 text-cyan-300 border-cyan-400/35',
        accentText: 'text-cyan-400',
        borderHover: 'hover:border-cyan-500/50',
        btnGradient: 'from-cyan-500 to-sky-500 hover:from-cyan-400 hover:to-sky-400 shadow-cyan-500/30',
    },
    relay: {
        icon: Users,
        label: 'Relais',
        heroGlow: 'bg-emerald-500/20',
        heroGradient: 'from-slate-900/95 via-emerald-950/50 to-slate-900/90',
        pillCls: 'bg-emerald-500/20 text-emerald-300 border-emerald-400/35',
        accentText: 'text-emerald-400',
        borderHover: 'hover:border-emerald-500/50',
        btnGradient: 'from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 shadow-emerald-600/30',
    },
};

const formatClock = (ms?: number | null) => {
    if (!ms || ms <= 0 || !isFinite(ms)) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0
        ? `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`
        : `${secs}.${tenths}s`;
};

const getLevelBadge = (level: number) => {
    if (level === 10) return { label: 'Or', cls: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40' };
    if (level === 11) return { label: 'Argent', cls: 'bg-slate-300/20 text-slate-200 border-slate-300/40' };
    if (level === 12) return { label: 'Bronze', cls: 'bg-amber-700/25 text-amber-300 border-amber-600/40' };
    if (level >= 4) return { label: `Niv. ${level} ★`, cls: 'bg-amber-500/20 text-amber-300 border-amber-400/40' };
    if (level >= 2) return { label: `Niv. ${level}`, cls: 'bg-purple-500/20 text-purple-300 border-purple-400/35' };
    return { label: `Niv. ${level}`, cls: 'bg-white/10 text-slate-300 border-white/15' };
};

export const EventsByType = ({ type, title, description }: EventsByTypeProps) => {
    const navigate = useNavigate();
    const { location } = useLocation();

    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'level'>('date_desc');

    const allEventsAtLoc = useLiveQuery(() => db.events.where('location').equals(location).toArray(), [location]);
    const allRaces = useLiveQuery(() => db.races.toArray());
    const competitors = useLiveQuery(() => db.competitors.toArray());

    const theme = MODE_THEME[type] || MODE_THEME.sprint;
    const TypeIcon = theme.icon;

    const compMap = useMemo(() => {
        const m = new Map<number, string>();
        competitors?.forEach(c => {
            if (c.id !== undefined) m.set(c.id, c.name);
        });
        return m;
    }, [competitors]);

    const typeEvents = useMemo(() => {
        if (!allEventsAtLoc) return [];
        return allEventsAtLoc.filter(e => e.type === type || (!e.type && type === 'sprint'));
    }, [allEventsAtLoc, type]);

    const availableYears = useMemo(
        () => Array.from(new Set(typeEvents.map(e => new Date(e.date).getFullYear()).filter(y => !isNaN(y)))).sort((a, b) => b - a),
        [typeEvents]
    );

    const enrichedEvents = useMemo(() => {
        if (!allRaces) return [];

        const q = searchQuery.trim().toLowerCase();

        return typeEvents
            .filter(ev => selectedYear === 'all' || new Date(ev.date).getFullYear() === selectedYear)
            .map(ev => {
                const evRaces = allRaces.filter(r => r.eventId === ev.id);
                const finished = evRaces.filter(r => r.totalTime !== undefined && r.totalTime > 0);
                const isRelay = type === 'relay';
                const isIndividual = isIndividualLike(type);
                const totalShots = isIndividual ? 20 : 10;

                const sorted = [...finished].sort((a, b) =>
                    isRelay
                        ? (a.rank || 99) - (b.rank || 99)
                        : (a.totalTime || 0) - (b.totalTime || 0)
                );

                const winnerTime = sorted[0]?.totalTime || 0;
                const secondGapSec =
                    !isRelay && sorted.length >= 2 && sorted[0].totalTime && sorted[1].totalTime
                        ? (sorted[1].totalTime - sorted[0].totalTime) / 1000
                        : null;

                const podium = sorted.slice(0, 3).map((r, idx) => {
                    const errs = isRelay
                        ? 0
                        : (r.shooting1?.errors || 0) +
                          (r.shooting2?.errors || 0) +
                          (isIndividual ? (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0) : 0);
                    return {
                        competitorId: r.competitorId,
                        firstName: getFirstName(compMap.get(r.competitorId) || `#${r.competitorId}`),
                        rank: isRelay && r.rank ? r.rank : idx + 1,
                        time: r.totalTime || 0,
                        gapSec: idx === 0 ? 0 : ((r.totalTime || 0) - winnerTime) / 1000,
                        errors: errs,
                        hits: Math.max(0, totalShots - errs),
                    };
                });

                // Best shooter in this event
                let bestShooter: { id: number; firstName: string; hits: number; shots: number } | null = null;
                let eventHits = 0;
                let eventShots = 0;
                let cleanCount = 0;

                if (!isRelay) {
                    sorted.forEach(r => {
                        const errs =
                            (r.shooting1?.errors || 0) +
                            (r.shooting2?.errors || 0) +
                            (isIndividual ? (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0) : 0);
                        const hits = Math.max(0, totalShots - errs);
                        eventHits += hits;
                        eventShots += totalShots;
                        if (errs === 0) cleanCount += 1;
                        if (!bestShooter || hits > bestShooter.hits) {
                            bestShooter = {
                                id: r.competitorId,
                                firstName: getFirstName(compMap.get(r.competitorId) || `#${r.competitorId}`),
                                hits,
                                shots: totalShots,
                            };
                        }
                    });
                }

                return {
                    event: ev,
                    participants: evRaces.length,
                    finishedCount: finished.length,
                    podium,
                    winnerTime,
                    secondGapSec,
                    bestShooter: bestShooter as { id: number; firstName: string; hits: number; shots: number } | null,
                    eventHits,
                    eventShots,
                    cleanCount,
                };
            })
            .filter(item => {
                if (!q) return true;
                const inName = item.event.name.toLowerCase().includes(q);
                const inPodium = item.podium.some(p => p.firstName.toLowerCase().includes(q));
                return inName || inPodium;
            })
            .sort((a, b) => {
                if (sortBy === 'date_asc') return new Date(a.event.date).getTime() - new Date(b.event.date).getTime();
                if (sortBy === 'level') return (b.event.level || 0) - (a.event.level || 0) || new Date(b.event.date).getTime() - new Date(a.event.date).getTime();
                return new Date(b.event.date).getTime() - new Date(a.event.date).getTime();
            });
    }, [typeEvents, allRaces, selectedYear, searchQuery, sortBy, type, compMap]);

    // Top KPI summary for filtered events
    const summaryKpis = useMemo(() => {
        let totalStarts = 0;
        let totalHits = 0;
        let totalShots = 0;
        let cleanShoots = 0;
        let fastestWin: { time: number; firstName: string; id: number; eventName: string } | null = null;
        const winCounts = new Map<number, { id: number; firstName: string; wins: number }>();

        enrichedEvents.forEach(item => {
            totalStarts += item.finishedCount;
            totalHits += item.eventHits;
            totalShots += item.eventShots;
            cleanShoots += item.cleanCount;

            const w = item.podium[0];
            if (w) {
                const cur = winCounts.get(w.competitorId) || { id: w.competitorId, firstName: w.firstName, wins: 0 };
                cur.wins += 1;
                winCounts.set(w.competitorId, cur);

                if (type !== 'relay' && w.time > 0 && (!fastestWin || w.time < fastestWin.time)) {
                    fastestWin = {
                        time: w.time,
                        firstName: w.firstName,
                        id: w.competitorId,
                        eventName: item.event.name,
                    };
                }
            }
        });

        const topWinner = Array.from(winCounts.values()).sort((a, b) => b.wins - a.wins)[0] || null;

        return {
            totalStarts,
            avgShootPct: totalShots > 0 ? (totalHits / totalShots) * 100 : null,
            cleanShoots,
            fastestWin: fastestWin as { time: number; firstName: string; id: number; eventName: string } | null,
            topWinner,
        };
    }, [enrichedEvents, type]);

    if (!allEventsAtLoc || !allRaces) return <div className="p-8 text-slate-400">Chargement...</div>;

    return (
        <div className="space-y-8 pb-8">
            {/* HERO BANNER */}
            <section className={clsx('relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br p-6 sm:p-8 shadow-2xl', theme.heroGradient)}>
                <div className={clsx('pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full blur-3xl', theme.heroGlow)} />

                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/select-location')}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold transition-all"
                                title="Changer de lieu"
                            >
                                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                                <span>{location}</span>
                            </button>
                            <span className={clsx('inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-black', theme.pillCls)}>
                                <TypeIcon className="w-3.5 h-3.5" />
                                {typeEvents.length} événement{typeEvents.length > 1 ? 's' : ''}
                            </span>
                            {summaryKpis.totalStarts > 0 && (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300 text-xs font-medium">
                                    {summaryKpis.totalStarts} départs
                                </span>
                            )}
                        </div>

                        <div>
                            <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                                {title}
                            </h1>
                            <p className="text-slate-400 text-sm sm:text-base mt-1">{description}</p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <button
                            onClick={() => navigate(`/global-rankings?location=${encodeURIComponent(location)}&type=${type}`)}
                            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 hover:text-white font-bold text-sm transition-all"
                        >
                            <BarChart3 className="w-4 h-4" />
                            <span>Classement</span>
                        </button>
                        <button
                            onClick={() => navigate(`/events/new/${type}`)}
                            className={clsx(
                                'inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r text-white font-bold text-sm shadow-lg transition-all hover:scale-[1.03]',
                                theme.btnGradient
                            )}
                        >
                            <Plus className="w-5 h-5" />
                            <span>Nouvel Événement</span>
                        </button>
                    </div>
                </div>
            </section>

            {/* 3 KPI SUMMARY STRIP */}
            {enrichedEvents.length > 0 && type !== 'relay' && (
                <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div
                        onClick={() => summaryKpis.fastestWin && navigate(`/competitors/${summaryKpis.fastestWin.id}`)}
                        className="p-5 rounded-3xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/15 via-slate-900/80 to-slate-900/60 cursor-pointer hover:border-cyan-400/50 transition-all"
                    >
                        <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-cyan-400 mb-2">
                            <span>Record {theme.label} · {location}</span>
                            <Timer className="w-4 h-4" />
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-3xl font-black font-mono text-white">
                                {formatClock(summaryKpis.fastestWin?.time)}
                            </span>
                            <span className="text-sm font-bold text-cyan-300 truncate">
                                {summaryKpis.fastestWin?.firstName || '—'}
                            </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 truncate">
                            {summaryKpis.fastestWin?.eventName || 'Aucun chrono'}
                        </div>
                    </div>

                    <div className="p-5 rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/15 via-slate-900/80 to-slate-900/60">
                        <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-emerald-400 mb-2">
                            <span>Précision Moyenne</span>
                            <Crosshair className="w-4 h-4" />
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-3xl font-black font-mono text-white">
                                {summaryKpis.avgShootPct !== null ? `${summaryKpis.avgShootPct.toFixed(1)}%` : '—'}
                            </span>
                            <span className="text-xs font-bold text-emerald-300">
                                {summaryKpis.cleanShoots} sans-faute
                            </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                            Sur {enrichedEvents.length} compétition{enrichedEvents.length > 1 ? 's' : ''} filtrée{enrichedEvents.length > 1 ? 's' : ''}
                        </div>
                    </div>

                    <div
                        onClick={() => summaryKpis.topWinner && navigate(`/competitors/${summaryKpis.topWinner.id}`)}
                        className="p-5 rounded-3xl border border-amber-500/30 bg-gradient-to-br from-amber-500/15 via-slate-900/80 to-slate-900/60 cursor-pointer hover:border-amber-400/50 transition-all"
                    >
                        <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-amber-400 mb-2">
                            <span>Multi-Vainqueur</span>
                            <Award className="w-4 h-4" />
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-2xl sm:text-3xl font-black text-white truncate">
                                {summaryKpis.topWinner?.firstName || '—'}
                            </span>
                            {summaryKpis.topWinner && (
                                <span className="text-lg font-black font-mono text-amber-300 shrink-0">
                                    {summaryKpis.topWinner.wins} vict.
                                </span>
                            )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                            Leader des victoires en {theme.label.toLowerCase()} à {location}
                        </div>
                    </div>
                </section>
            )}

            {/* FILTER & SEARCH BAR */}
            {typeEvents.length > 0 && (
                <section className="glass-panel p-4 rounded-2xl border border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Rechercher un événement ou un athlète sur le podium..."
                            value={searchQuery}
                            onChange={e => setSearchQuery(e.target.value)}
                            className="w-full pl-10 pr-4 py-2.5 bg-slate-900/70 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {availableYears.length > 1 && (
                            <div className="flex flex-wrap gap-1 bg-slate-900/80 p-1 rounded-xl border border-white/10 text-xs">
                                <button
                                    onClick={() => setSelectedYear('all')}
                                    className={clsx(
                                        'px-2.5 py-1.5 rounded-lg font-bold transition-all',
                                        selectedYear === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                                    )}
                                >
                                    Toutes
                                </button>
                                {availableYears.map(yr => (
                                    <button
                                        key={yr}
                                        onClick={() => setSelectedYear(yr)}
                                        className={clsx(
                                            'px-2.5 py-1.5 rounded-lg font-bold transition-all',
                                            selectedYear === yr ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
                                        )}
                                    >
                                        {yr}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="flex items-center gap-1.5 bg-slate-900/80 px-3 py-1.5 rounded-xl border border-white/10 text-xs">
                            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                            <select
                                value={sortBy}
                                onChange={e => setSortBy(e.target.value as any)}
                                className="bg-transparent text-slate-200 font-bold focus:outline-none cursor-pointer"
                            >
                                <option value="date_desc" className="bg-slate-900">Plus récents</option>
                                <option value="date_asc" className="bg-slate-900">Plus anciens</option>
                                <option value="level" className="bg-slate-900">Niveau (Points)</option>
                            </select>
                        </div>
                    </div>
                </section>
            )}

            {/* EVENTS GRID */}
            {enrichedEvents.length === 0 ? (
                <div className="glass-panel p-12 rounded-3xl text-center border border-white/10">
                    <Trophy className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <h3 className="text-xl font-bold text-slate-300 mb-2">
                        Aucun événement {theme.label.toLowerCase()} trouvé
                    </h3>
                    <p className="text-slate-500 text-sm mb-6">
                        {typeEvents.length === 0
                            ? `Créez votre premier événement ${theme.label.toLowerCase()} sur ${location}`
                            : 'Essayez de modifier vos filtres ou votre recherche'}
                    </p>
                    {typeEvents.length === 0 && (
                        <button
                            onClick={() => navigate(`/events/new/${type}`)}
                            className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold transition-all"
                        >
                            Créer un événement
                        </button>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {enrichedEvents.map(({ event, participants, finishedCount, podium, secondGapSec, bestShooter }) => {
                        const lvl = getLevelBadge(event.level);
                        const isComplete = participants > 0 && finishedCount >= participants;

                        return (
                            <div
                                key={event.id}
                                onClick={() => navigate(`/events/${event.id}`)}
                                className={clsx(
                                    'p-6 rounded-3xl border border-white/10 bg-slate-900/65 backdrop-blur-md transition-all cursor-pointer group hover:-translate-y-1 flex flex-col justify-between gap-5 shadow-xl',
                                    theme.borderHover
                                )}
                            >
                                {/* Top Meta + Title */}
                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400">
                                            <Calendar className="w-3.5 h-3.5 text-slate-500" />
                                            {new Date(event.date).toLocaleDateString('fr-FR', {
                                                day: 'numeric',
                                                month: 'short',
                                                year: 'numeric',
                                            })}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <span className={clsx('px-2.5 py-0.5 rounded-full text-[11px] font-black border', lvl.cls)}>
                                                {lvl.label}
                                            </span>
                                            {!isComplete && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                                                    En cours
                                                </span>
                                            )}
                                        </div>
                                    </div>

                                    <h3 className="text-xl font-black text-white group-hover:text-cyan-300 transition-colors leading-snug">
                                        {event.name}
                                    </h3>

                                    {/* Podium Preview */}
                                    {podium.length > 0 ? (
                                        <div className="mt-4 space-y-2">
                                            {podium.map((p, idx) => (
                                                <div
                                                    key={`${event.id}-${p.competitorId}-${idx}`}
                                                    className={clsx(
                                                        'flex items-center justify-between px-3 py-2 rounded-xl border text-xs',
                                                        idx === 0
                                                            ? 'bg-yellow-500/10 border-yellow-500/30'
                                                            : 'bg-black/25 border-white/5'
                                                    )}
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className="text-sm leading-none">
                                                            {idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                navigate(`/competitors/${p.competitorId}`);
                                                            }}
                                                            className="font-bold text-white hover:text-cyan-300 transition-colors truncate"
                                                        >
                                                            {p.firstName}
                                                        </button>
                                                        {type !== 'relay' && (
                                                            <span className={clsx(
                                                                'text-[10px] font-mono font-bold px-1.5 py-0.5 rounded',
                                                                p.errors === 0 ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400'
                                                            )}>
                                                                {p.errors === 0 ? '0 f.' : `${p.errors} f.`}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className={clsx(
                                                        'font-mono font-bold shrink-0 pl-2',
                                                        idx === 0 ? 'text-yellow-300' : 'text-slate-400'
                                                    )}>
                                                        {idx === 0 ? formatClock(p.time) : `+${p.gapSec.toFixed(1)}s`}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="mt-4 p-4 rounded-2xl bg-black/25 border border-dashed border-white/10 text-center text-xs text-slate-500 italic">
                                            Aucun temps enregistré pour l'instant
                                        </div>
                                    )}
                                </div>

                                {/* Footer Strip */}
                                <div className="pt-3 border-t border-white/10 space-y-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                                        <span className="inline-flex items-center gap-1">
                                            <Users className="w-3.5 h-3.5 text-slate-500" />
                                            <strong className="text-white">{finishedCount}</strong>/{participants}
                                        </span>
                                        {bestShooter && (
                                            <span className="inline-flex items-center gap-1 text-emerald-300/90 font-medium truncate">
                                                <Target className="w-3.5 h-3.5 shrink-0" />
                                                <span>{bestShooter.firstName} ({bestShooter.hits}/{bestShooter.shots})</span>
                                            </span>
                                        )}
                                        {secondGapSec !== null && secondGapSec <= 3 && (
                                            <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/35 text-[10px] font-black">
                                                🔥 +{secondGapSec.toFixed(1)}s
                                            </span>
                                        )}
                                    </div>

                                    <div className={clsx('flex items-center justify-end gap-1.5 text-xs font-black group-hover:gap-2.5 transition-all', theme.accentText)}>
                                        <span>Ouvrir l'événement</span>
                                        <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
