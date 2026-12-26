import { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router-dom';
import {
    Plus,
    Search,
    Crown,
    Globe,
    MapPin,
    Users,
    LayoutGrid,
    List,
    Flame,
    ArrowUpDown
} from 'lucide-react';
import clsx from 'clsx';
import { db } from '../db/db';
import { Modal } from '../components/ui/Modal';
import { CompetitorForm } from '../components/competitors/CompetitorForm';
import { useLocation } from '../context/LocationContext';
import { getFirstName } from '../utils/formatName';
import { isIndividualLike } from '../utils/raceRules';
import { computeAllGlobes } from '../utils/globes';
import { computeBibCarries } from '../utils/bibs';
import { getCachedAiAnalysis } from '../utils/aiEngine';

type SortKey = 'races' | 'wins' | 'podiums' | 'accuracy' | 'globes' | 'form' | 'name';

export const Competitors = () => {
    const navigate = useNavigate();
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [scope, setScope] = useState<'site' | 'all'>('site');
    const [sortBy, setSortBy] = useState<SortKey>('races');
    const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
    const { location } = useLocation();

    const allCompetitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const globesResult = useMemo(() => {
        if (!allCompetitors || !allEvents || !allRaces) return null;
        return computeAllGlobes(allCompetitors, allEvents, allRaces);
    }, [allCompetitors, allEvents, allRaces]);

    const bibTotals = useMemo(() => {
        if (!allEvents || !allRaces) return null;
        return computeBibCarries(allEvents, allRaces).totalsByCompetitor;
    }, [allEvents, allRaces]);

    const aiProfilesMap = useMemo(() => {
        const m = new Map<number, { formScore: number; archetype: string; archetypeEmoji: string }>();
        if (!allCompetitors || !allEvents || !allRaces || allRaces.length === 0) return m;
        const cached = getCachedAiAnalysis(allCompetitors, allEvents, allRaces);
        cached.analysis.allProfiles.forEach(p => {
            m.set(p.id, { formScore: p.formScore, archetype: p.archetype, archetypeEmoji: p.archetypeEmoji });
        });
        return m;
    }, [allCompetitors, allEvents, allRaces]);

    const enrichedCompetitors = useMemo(() => {
        if (!allCompetitors || !allEvents || !allRaces) return [];

        const scopedEvents = scope === 'site'
            ? allEvents.filter(e => (e.location || 'Feucherolles') === location)
            : allEvents;
        const scopedEventMap = new Map(scopedEvents.map(e => [e.id!, e]));

        // Pre-group completed races by eventId
        const racesByEvent = new Map<number, typeof allRaces>();
        allRaces.forEach(r => {
            if (r.totalTime !== undefined && scopedEventMap.has(r.eventId)) {
                const list = racesByEvent.get(r.eventId) || [];
                list.push(r);
                racesByEvent.set(r.eventId, list);
            }
        });

        // Sort each event's races once
        const rankLookup = new Map<number, number>();
        racesByEvent.forEach((evRaces, evId) => {
            const ev = scopedEventMap.get(evId);
            if (!ev) return;
            if (ev.type !== 'relay') {
                evRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
            }
            evRaces.forEach((r, idx) => {
                if (r.id !== undefined) {
                    rankLookup.set(r.id, ev.type === 'relay' && r.rank ? r.rank : idx + 1);
                }
            });
        });

        const q = searchQuery.trim().toLowerCase();

        return allCompetitors
            .filter(c => !q || c.name.toLowerCase().includes(q))
            .map(c => {
                const cid = c.id!;
                const cRaces = allRaces.filter(
                    r => r.competitorId === cid && r.totalTime !== undefined && scopedEventMap.has(r.eventId)
                );

                let wins = 0;
                let podiums = 0;
                let bestPos = Infinity;
                let hits = 0;
                let shots = 0;

                cRaces.forEach(r => {
                    const ev = scopedEventMap.get(r.eventId)!;
                    const rank = r.id !== undefined ? (rankLookup.get(r.id) || 0) : 0;
                    if (rank === 1) wins += 1;
                    if (rank > 0 && rank <= 3) podiums += 1;
                    if (rank > 0 && rank < bestPos) bestPos = rank;

                    if (ev.type !== 'relay') {
                        const isInd = isIndividualLike(ev.type);
                        const sCount = isInd ? 20 : 10;
                        const err =
                            (r.shooting1?.errors || 0) +
                            (r.shooting2?.errors || 0) +
                            (isInd ? (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0) : 0);
                        shots += sCount;
                        hits += Math.max(0, sCount - err);
                    }
                });

                const gStats = globesResult?.getCompetitorStats(cid);
                const bStats = bibTotals?.get(cid);
                const ai = aiProfilesMap.get(cid);

                return {
                    id: cid,
                    name: c.name,
                    firstName: getFirstName(c.name),
                    totalRaces: cRaces.length,
                    wins,
                    podiums,
                    bestPosition: bestPos === Infinity ? undefined : bestPos,
                    accuracy: shots > 0 ? (hits / shots) * 100 : null,
                    grosGlobes: gStats?.grosGlobesCount || 0,
                    petitsGlobes: gStats?.petitsGlobesCount || 0,
                    totalGlobes: gStats?.totalGlobes || 0,
                    yellowBibs: bStats?.yellowBibRaces || 0,
                    violetBibs: bStats?.violetBibRaces || 0,
                    redBibs: bStats?.totalRedBibRaces || 0,
                    formScore: ai?.formScore ?? null,
                    archetype: ai?.archetype,
                    archetypeEmoji: ai?.archetypeEmoji,
                };
            })
            .sort((a, b) => {
                switch (sortBy) {
                    case 'wins':
                        return b.wins - a.wins || b.podiums - a.podiums || b.totalRaces - a.totalRaces;
                    case 'podiums':
                        return b.podiums - a.podiums || b.wins - a.wins || b.totalRaces - a.totalRaces;
                    case 'accuracy':
                        return (b.accuracy ?? -1) - (a.accuracy ?? -1) || b.totalRaces - a.totalRaces;
                    case 'globes':
                        return b.grosGlobes - a.grosGlobes || b.petitsGlobes - a.petitsGlobes || b.wins - a.wins;
                    case 'form':
                        return (b.formScore ?? -1) - (a.formScore ?? -1) || b.wins - a.wins;
                    case 'name':
                        return a.firstName.localeCompare(b.firstName);
                    case 'races':
                    default:
                        return b.totalRaces - a.totalRaces || b.wins - a.wins || a.firstName.localeCompare(b.firstName);
                }
            });
    }, [allCompetitors, allEvents, allRaces, scope, location, searchQuery, sortBy, globesResult, bibTotals, aiProfilesMap]);

    const activeCount = enrichedCompetitors.filter(c => c.totalRaces > 0).length;

    return (
        <div className="space-y-8 pb-8">
            {/* HERO HEADER */}
            <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/95 via-blue-950/50 to-slate-900/90 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-blue-500/20 blur-3xl" />

                <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div>
                        <div className="flex flex-wrap items-center gap-2 mb-2.5">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-xs font-bold">
                                <Users className="w-3.5 h-3.5" />
                                {allCompetitors?.length ?? 0} athlètes inscrits
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-slate-300 text-xs font-medium">
                                <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                                {activeCount} actif{activeCount > 1 ? 's' : ''} {scope === 'site' ? `à ${location}` : 'tous sites'}
                            </span>
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-black tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-blue-100 to-cyan-300">
                            Les Concurrents
                        </h1>
                        <p className="text-slate-400 text-sm sm:text-base mt-1">
                            Explorez les profils, palmarès, globes et niveaux de forme de tous les biathlètes
                        </p>
                    </div>

                    <button
                        onClick={() => setIsAddModalOpen(true)}
                        className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold shadow-lg shadow-blue-600/30 transition-all hover:scale-[1.03] shrink-0"
                    >
                        <Plus className="w-5 h-5" />
                        <span>Ajouter un concurrent</span>
                    </button>
                </div>
            </section>

            {/* CONTROLS BAR */}
            <section className="glass-panel p-4 rounded-2xl border border-white/10 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                {/* Search */}
                <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                        type="text"
                        placeholder="Rechercher un athlète..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-900/70 border border-white/10 rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Scope Toggle */}
                    <div className="flex bg-slate-900/80 p-1 rounded-xl border border-white/10 text-xs">
                        <button
                            onClick={() => setScope('site')}
                            className={clsx(
                                'px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1',
                                scope === 'site' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                            )}
                        >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>{location}</span>
                        </button>
                        <button
                            onClick={() => setScope('all')}
                            className={clsx(
                                'px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1',
                                scope === 'all' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                            )}
                        >
                            <Globe className="w-3.5 h-3.5" />
                            <span>Tous sites</span>
                        </button>
                    </div>

                    {/* Sort Selector */}
                    <div className="flex items-center gap-1.5 bg-slate-900/80 px-3 py-1.5 rounded-xl border border-white/10 text-xs">
                        <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as SortKey)}
                            className="bg-transparent text-slate-200 font-bold focus:outline-none cursor-pointer"
                        >
                            <option value="races" className="bg-slate-900">Tri : Courses</option>
                            <option value="wins" className="bg-slate-900">Tri : Victoires</option>
                            <option value="podiums" className="bg-slate-900">Tri : Podiums</option>
                            <option value="globes" className="bg-slate-900">Tri : Globes</option>
                            <option value="accuracy" className="bg-slate-900">Tri : Précision Tir</option>
                            <option value="form" className="bg-slate-900">Tri : Forme IA</option>
                            <option value="name" className="bg-slate-900">Tri : A → Z</option>
                        </select>
                    </div>

                    {/* View Toggle */}
                    <div className="flex bg-slate-900/80 p-1 rounded-xl border border-white/10">
                        <button
                            onClick={() => setViewMode('cards')}
                            title="Vue Cartes"
                            className={clsx(
                                'p-1.5 rounded-lg transition-all',
                                viewMode === 'cards' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                            )}
                        >
                            <LayoutGrid className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => setViewMode('table')}
                            title="Vue Tableau"
                            className={clsx(
                                'p-1.5 rounded-lg transition-all',
                                viewMode === 'table' ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                            )}
                        >
                            <List className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </section>

            {/* CONTENT: CARDS OR TABLE */}
            {enrichedCompetitors.length === 0 ? (
                <div className="glass-panel p-12 rounded-3xl text-center text-slate-500">
                    Aucun concurrent ne correspond à votre recherche.
                </div>
            ) : viewMode === 'cards' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {enrichedCompetitors.map(c => {
                        const initials = c.firstName.slice(0, 2).toUpperCase();
                        const hasGros = c.grosGlobes > 0;

                        return (
                            <div
                                key={c.id}
                                onClick={() => navigate(`/competitors/${c.id}`)}
                                className={clsx(
                                    'group p-5 rounded-3xl border cursor-pointer transition-all hover:-translate-y-1 relative overflow-hidden flex flex-col justify-between gap-4',
                                    hasGros
                                        ? 'border-amber-500/35 bg-gradient-to-br from-amber-500/10 via-slate-900/85 to-slate-950/90 hover:border-amber-400/60 shadow-lg shadow-amber-500/5'
                                        : 'border-white/10 bg-slate-900/60 hover:bg-slate-900/90 hover:border-blue-500/40'
                                )}
                            >
                                {/* Top Identity Row */}
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3.5 min-w-0">
                                        <div className={clsx(
                                            'w-12 h-12 rounded-2xl flex items-center justify-center font-black text-base shrink-0 border shadow',
                                            hasGros
                                                ? 'bg-gradient-to-br from-amber-400 to-yellow-600 text-slate-950 border-amber-300/60'
                                                : 'bg-gradient-to-br from-blue-500/30 to-cyan-500/20 text-blue-200 border-blue-400/30 group-hover:from-blue-500 group-hover:to-cyan-500 group-hover:text-white transition-all'
                                        )}>
                                            {initials}
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-lg font-black text-white group-hover:text-blue-300 transition-colors truncate">
                                                {c.firstName}
                                            </h3>
                                            <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                                {c.archetype && (
                                                    <span className="text-[11px] text-slate-400 truncate">
                                                        {c.archetypeEmoji} {c.archetype}
                                                    </span>
                                                )}
                                                {!c.archetype && (
                                                    <span className="text-[11px] text-slate-500">
                                                        {c.bestPosition ? `Meilleur rang : #${c.bestPosition}` : 'Nouveau biathlète'}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {c.formScore !== null && (
                                        <span
                                            title="Note de forme IA"
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300 font-mono font-black text-xs shrink-0"
                                        >
                                            <Flame className="w-3.5 h-3.5 text-orange-400" />
                                            {Math.round(c.formScore)}
                                        </span>
                                    )}
                                </div>

                                {/* Globes & Bibs Badges */}
                                {(c.grosGlobes > 0 || c.petitsGlobes > 0 || c.yellowBibs > 0 || c.violetBibs > 0 || c.redBibs > 0) && (
                                    <div className="flex flex-wrap gap-1.5">
                                        {c.grosGlobes > 0 && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[11px] font-black">
                                                <Crown className="w-3 h-3" /> {c.grosGlobes} Gros
                                            </span>
                                        )}
                                        {c.petitsGlobes > 0 && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-[11px] font-bold">
                                                <Globe className="w-3 h-3" /> {c.petitsGlobes} Petit{c.petitsGlobes > 1 ? 's' : ''}
                                            </span>
                                        )}
                                        {c.yellowBibs > 0 && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-yellow-500/15 border border-yellow-500/30 text-yellow-300 text-[11px] font-mono font-bold">
                                                🟡 {c.yellowBibs}
                                            </span>
                                        )}
                                        {c.violetBibs > 0 && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 text-[11px] font-mono font-bold">
                                                🟣 {c.violetBibs}
                                            </span>
                                        )}
                                        {c.redBibs > 0 && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[11px] font-mono font-bold">
                                                🔴 {c.redBibs}
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* 4 Mini Stats */}
                                <div className="grid grid-cols-4 gap-2 pt-3 border-t border-white/10 text-center">
                                    <div className="p-2 rounded-xl bg-black/25">
                                        <div className="text-base font-black font-mono text-white">{c.totalRaces}</div>
                                        <div className="text-[10px] text-slate-500 uppercase font-bold">Courses</div>
                                    </div>
                                    <div className="p-2 rounded-xl bg-black/25">
                                        <div className="text-base font-black font-mono text-amber-300">{c.wins}</div>
                                        <div className="text-[10px] text-slate-500 uppercase font-bold">Vict.</div>
                                    </div>
                                    <div className="p-2 rounded-xl bg-black/25">
                                        <div className="text-base font-black font-mono text-blue-300">{c.podiums}</div>
                                        <div className="text-[10px] text-slate-500 uppercase font-bold">Pod.</div>
                                    </div>
                                    <div className="p-2 rounded-xl bg-black/25">
                                        <div className="text-base font-black font-mono text-emerald-300">
                                            {c.accuracy !== null ? `${Math.round(c.accuracy)}%` : '—'}
                                        </div>
                                        <div className="text-[10px] text-slate-500 uppercase font-bold">Tir</div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            ) : (
                <div className="glass-panel rounded-3xl border border-white/10 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead className="bg-white/[0.04] text-slate-400 text-xs uppercase tracking-wider font-bold">
                                <tr>
                                    <th className="p-4">Athlète</th>
                                    <th className="p-4 text-center">Courses</th>
                                    <th className="p-4 text-center">Victoires</th>
                                    <th className="p-4 text-center">Podiums</th>
                                    <th className="p-4 text-center">Tir</th>
                                    <th className="p-4 text-center">Globes</th>
                                    <th className="p-4 text-center">Dossards</th>
                                    <th className="p-4 text-right">Forme IA</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {enrichedCompetitors.map(c => (
                                    <tr
                                        key={c.id}
                                        onClick={() => navigate(`/competitors/${c.id}`)}
                                        className="hover:bg-white/[0.07] transition-colors cursor-pointer group"
                                    >
                                        <td className="p-4">
                                            <div className="font-bold text-white group-hover:text-blue-300 transition-colors flex items-center gap-2">
                                                <span>{c.firstName}</span>
                                                {c.archetypeEmoji && <span className="text-sm">{c.archetypeEmoji}</span>}
                                            </div>
                                        </td>
                                        <td className="p-4 text-center font-mono font-bold text-slate-200">{c.totalRaces}</td>
                                        <td className="p-4 text-center font-mono font-bold text-amber-300">{c.wins}</td>
                                        <td className="p-4 text-center font-mono font-bold text-blue-300">{c.podiums}</td>
                                        <td className="p-4 text-center font-mono font-bold text-emerald-300">
                                            {c.accuracy !== null ? `${c.accuracy.toFixed(1)}%` : '—'}
                                        </td>
                                        <td className="p-4 text-center font-mono text-xs">
                                            {c.totalGlobes > 0 ? (
                                                <span className="inline-flex items-center gap-1.5">
                                                    {c.grosGlobes > 0 && <span className="text-amber-300 font-black">🏆 {c.grosGlobes}</span>}
                                                    {c.petitsGlobes > 0 && <span className="text-cyan-300 font-bold">🌍 {c.petitsGlobes}</span>}
                                                </span>
                                            ) : (
                                                <span className="text-slate-600">—</span>
                                            )}
                                        </td>
                                        <td className="p-4 text-center font-mono text-xs">
                                            {c.yellowBibs > 0 || c.violetBibs > 0 || c.redBibs > 0 ? (
                                                <span className="inline-flex items-center gap-1.5">
                                                    {c.yellowBibs > 0 && <span className="text-yellow-300 font-bold">🟡 {c.yellowBibs}</span>}
                                                    {c.violetBibs > 0 && <span className="text-violet-300 font-bold">🟣 {c.violetBibs}</span>}
                                                    {c.redBibs > 0 && <span className="text-rose-300 font-bold">🔴 {c.redBibs}</span>}
                                                </span>
                                            ) : (
                                                <span className="text-slate-600">—</span>
                                            )}
                                        </td>
                                        <td className="p-4 text-right font-mono font-black text-violet-300">
                                            {c.formScore !== null ? `${Math.round(c.formScore)}/100` : '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            <Modal
                isOpen={isAddModalOpen}
                onClose={() => setIsAddModalOpen(false)}
                title="Nouveau Concurrent"
            >
                <CompetitorForm
                    onSuccess={() => setIsAddModalOpen(false)}
                    onCancel={() => setIsAddModalOpen(false)}
                />
            </Modal>
        </div>
    );
};
