import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    Plus,
    Calendar,
    Trophy,
    MapPin,
    Search,
    Users,
    Target,
    ArrowRight,
    ArrowUpDown,
    BarChart3
} from 'lucide-react';
import clsx from 'clsx';
import { db } from '../db/db';
import { useLocation } from '../context/LocationContext';
import { getFirstName } from '../utils/formatName';
import { isIndividualLike } from '../utils/raceRules';

const DISC_META: Record<string, { label: string; badge: string }> = {
    sprint: { label: 'Sprint', badge: 'bg-blue-500/20 text-blue-300 border-blue-500/35' },
    short_sprint: { label: 'Sprint Court', badge: 'bg-sky-500/20 text-sky-300 border-sky-500/35' },
    pursuit: { label: 'Poursuite', badge: 'bg-purple-500/20 text-purple-300 border-purple-500/35' },
    individual: { label: 'Individuel', badge: 'bg-amber-500/20 text-amber-300 border-amber-500/35' },
    short_individual: { label: 'Individuel Court', badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35' },
    relay: { label: 'Relais', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35' },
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

export const Events = () => {
    const navigate = useNavigate();
    const { location } = useLocation();

    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
    const [selectedType, setSelectedType] = useState<string>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<'date_desc' | 'date_asc' | 'level'>('date_desc');

    const events = useLiveQuery(() => db.events.where('location').equals(location).toArray(), [location]);
    const allRaces = useLiveQuery(() => db.races.toArray());
    const competitors = useLiveQuery(() => db.competitors.toArray());

    const compMap = useMemo(() => {
        const m = new Map<number, string>();
        competitors?.forEach(c => {
            if (c.id !== undefined) m.set(c.id, c.name);
        });
        return m;
    }, [competitors]);

    const availableYears = useMemo(
        () => Array.from(new Set((events || []).map(e => new Date(e.date).getFullYear()).filter(y => !isNaN(y)))).sort((a, b) => b - a),
        [events]
    );

    const availableTypes = useMemo(
        () => Array.from(new Set((events || []).map(e => e.type || 'sprint'))),
        [events]
    );

    const enrichedEvents = useMemo(() => {
        if (!events || !allRaces) return [];
        const q = searchQuery.trim().toLowerCase();

        return events
            .filter(ev => selectedYear === 'all' || new Date(ev.date).getFullYear() === selectedYear)
            .filter(ev => selectedType === 'all' || (ev.type || 'sprint') === selectedType)
            .map(ev => {
                const disc = ev.type || 'sprint';
                const isRelay = disc === 'relay';
                const isInd = isIndividualLike(disc);
                const totalShots = isInd ? 20 : 10;

                const evRaces = allRaces.filter(r => r.eventId === ev.id);
                const finished = evRaces.filter(r => r.totalTime !== undefined && r.totalTime > 0);
                const sorted = [...finished].sort((a, b) =>
                    isRelay ? (a.rank || 99) - (b.rank || 99) : (a.totalTime || 0) - (b.totalTime || 0)
                );
                const winnerTime = sorted[0]?.totalTime || 0;

                const podium = sorted.slice(0, 3).map((r, idx) => {
                    const errs = isRelay
                        ? 0
                        : (r.shooting1?.errors || 0) +
                          (r.shooting2?.errors || 0) +
                          (isInd ? (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0) : 0);
                    return {
                        competitorId: r.competitorId,
                        firstName: getFirstName(compMap.get(r.competitorId) || `#${r.competitorId}`),
                        time: r.totalTime || 0,
                        gapSec: idx === 0 ? 0 : ((r.totalTime || 0) - winnerTime) / 1000,
                        errors: errs,
                        hits: Math.max(0, totalShots - errs),
                    };
                });

                let bestShooter: { firstName: string; hits: number; shots: number } | null = null;
                if (!isRelay) {
                    sorted.forEach(r => {
                        const errs =
                            (r.shooting1?.errors || 0) +
                            (r.shooting2?.errors || 0) +
                            (isInd ? (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0) : 0);
                        const hits = Math.max(0, totalShots - errs);
                        if (!bestShooter || hits > bestShooter.hits) {
                            bestShooter = {
                                firstName: getFirstName(compMap.get(r.competitorId) || `#${r.competitorId}`),
                                hits,
                                shots: totalShots,
                            };
                        }
                    });
                }

                return {
                    event: ev,
                    disc,
                    participants: evRaces.length,
                    finishedCount: finished.length,
                    podium,
                    bestShooter: bestShooter as { firstName: string; hits: number; shots: number } | null,
                };
            })
            .filter(item => {
                if (!q) return true;
                return (
                    item.event.name.toLowerCase().includes(q) ||
                    item.podium.some(p => p.firstName.toLowerCase().includes(q))
                );
            })
            .sort((a, b) => {
                if (sortBy === 'date_asc') return new Date(a.event.date).getTime() - new Date(b.event.date).getTime();
                if (sortBy === 'level') return (b.event.level || 0) - (a.event.level || 0) || new Date(b.event.date).getTime() - new Date(a.event.date).getTime();
                return new Date(b.event.date).getTime() - new Date(a.event.date).getTime();
            });
    }, [events, allRaces, selectedYear, selectedType, searchQuery, sortBy, compMap]);

    return (
        <div className="space-y-8 pb-8">
            {/* HERO HEADER */}
            <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/95 via-blue-950/50 to-slate-900/90 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-blue-500/20 blur-3xl" />

                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate('/select-location')}
                                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 text-xs font-bold transition-all"
                            >
                                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                                <span>{location}</span>
                            </button>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/35 text-blue-300 text-xs font-black">
                                <Calendar className="w-3.5 h-3.5" />
                                {events?.length ?? 0} événement{(events?.length ?? 0) > 1 ? 's' : ''}
                            </span>
                        </div>
                        <div>
                            <h1 className="text-3xl sm:text-4xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-blue-100 to-cyan-300">
                                Tous les Événements · {location}
                            </h1>
                            <p className="text-slate-400 text-sm sm:text-base mt-1">
                                Historique complet des compétitions, podiums et chronos toutes disciplines confondues
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <button
                            onClick={() => navigate(`/global-rankings?location=${encodeURIComponent(location)}`)}
                            className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 hover:text-white font-bold text-sm transition-all"
                        >
                            <BarChart3 className="w-4 h-4" />
                            <span>Classement Général</span>
                        </button>
                        <button
                            onClick={() => navigate('/events/new/sprint')}
                            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold text-sm shadow-lg shadow-blue-600/30 transition-all hover:scale-[1.03]"
                        >
                            <Plus className="w-5 h-5" />
                            <span>Nouvel Événement</span>
                        </button>
                    </div>
                </div>
            </section>

            {/* CONTROLS BAR */}
            <section className="glass-panel p-4 rounded-2xl border border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Rechercher un événement ou un vainqueur..."
                        value={searchQuery}
                        onChange={e => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-900/70 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {availableTypes.length > 1 && (
                        <div className="flex flex-wrap gap-1 bg-slate-900/80 p-1 rounded-xl border border-white/10 text-xs">
                            <button
                                onClick={() => setSelectedType('all')}
                                className={clsx('px-2.5 py-1.5 rounded-lg font-bold', selectedType === 'all' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white')}
                            >
                                Tous
                            </button>
                            {availableTypes.map(t => (
                                <button
                                    key={t}
                                    onClick={() => setSelectedType(t)}
                                    className={clsx('px-2.5 py-1.5 rounded-lg font-bold', selectedType === t ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white')}
                                >
                                    {DISC_META[t]?.label || t}
                                </button>
                            ))}
                        </div>
                    )}

                    {availableYears.length > 1 && (
                        <div className="flex flex-wrap gap-1 bg-slate-900/80 p-1 rounded-xl border border-white/10 text-xs">
                            <button
                                onClick={() => setSelectedYear('all')}
                                className={clsx('px-2.5 py-1.5 rounded-lg font-bold', selectedYear === 'all' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white')}
                            >
                                Années
                            </button>
                            {availableYears.map(yr => (
                                <button
                                    key={yr}
                                    onClick={() => setSelectedYear(yr)}
                                    className={clsx('px-2.5 py-1.5 rounded-lg font-bold', selectedYear === yr ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white')}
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
                            <option value="level" className="bg-slate-900">Niveau</option>
                        </select>
                    </div>
                </div>
            </section>

            {/* CARDS GRID */}
            {enrichedEvents.length === 0 ? (
                <div className="glass-panel p-12 rounded-3xl text-center border border-white/10">
                    <Trophy className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <p className="text-lg font-bold text-slate-300">Aucun événement à afficher</p>
                    <p className="text-sm text-slate-500 mt-1">Créez une compétition ou ajustez vos filtres</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {enrichedEvents.map(({ event, disc, participants, finishedCount, podium, bestShooter }) => {
                        const meta = DISC_META[disc] || DISC_META.sprint;
                        return (
                            <div
                                key={event.id}
                                onClick={() => navigate(`/events/${event.id}`)}
                                className="p-6 rounded-3xl border border-white/10 bg-slate-900/65 hover:border-blue-500/45 transition-all cursor-pointer group hover:-translate-y-1 flex flex-col justify-between gap-5 shadow-xl"
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-3">
                                        <span className={clsx('px-2.5 py-0.5 rounded-full text-[11px] font-black border', meta.badge)}>
                                            {meta.label}
                                        </span>
                                        <span className="text-xs text-slate-400 font-semibold">
                                            {new Date(event.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                                            {' · '}Niv. {event.level}
                                        </span>
                                    </div>

                                    <h3 className="text-xl font-black text-white group-hover:text-cyan-300 transition-colors leading-snug">
                                        {event.name}
                                    </h3>

                                    {podium.length > 0 ? (
                                        <div className="mt-4 space-y-2">
                                            {podium.map((p, idx) => (
                                                <div
                                                    key={`${event.id}-${p.competitorId}-${idx}`}
                                                    className={clsx(
                                                        'flex items-center justify-between px-3 py-2 rounded-xl border text-xs',
                                                        idx === 0 ? 'bg-yellow-500/10 border-yellow-500/30' : 'bg-black/25 border-white/5'
                                                    )}
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span>{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</span>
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
                                                        {disc !== 'relay' && (
                                                            <span className={clsx('text-[10px] font-mono', p.errors === 0 ? 'text-emerald-300 font-bold' : 'text-slate-500')}>
                                                                {p.errors} f.
                                                            </span>
                                                        )}
                                                    </div>
                                                    <span className={clsx('font-mono font-bold shrink-0 pl-2', idx === 0 ? 'text-yellow-300' : 'text-slate-400')}>
                                                        {idx === 0 ? formatClock(p.time) : `+${p.gapSec.toFixed(1)}s`}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    ) : (
                                        <div className="mt-4 p-4 rounded-2xl bg-black/25 border border-dashed border-white/10 text-center text-xs text-slate-500 italic">
                                            Aucun temps enregistré
                                        </div>
                                    )}
                                </div>

                                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-xs text-slate-400">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="inline-flex items-center gap-1 shrink-0">
                                            <Users className="w-3.5 h-3.5 text-slate-500" />
                                            <strong className="text-white">{finishedCount}</strong>/{participants}
                                        </span>
                                        {bestShooter && (
                                            <span className="inline-flex items-center gap-1 text-emerald-300/90 truncate">
                                                <Target className="w-3.5 h-3.5 shrink-0" />
                                                {bestShooter.firstName} ({bestShooter.hits}/{bestShooter.shots})
                                            </span>
                                        )}
                                    </div>
                                    <ArrowRight className="w-4 h-4 text-blue-400 shrink-0 group-hover:translate-x-1 transition-transform" />
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
