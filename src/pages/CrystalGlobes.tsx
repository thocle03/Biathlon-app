import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
    Trophy,
    Globe,
    Award,
    Crown,
    ArrowLeft,
    Sparkles,
    MapPin,
    Zap,
    Shirt,
    X,
    Calendar,
    ChevronRight,
    Flame,
    BarChart3,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import clsx from 'clsx';
import { computeAllGlobes, type GlobeAward, type GrosGlobePodiumAward } from '../utils/globes';
import { getFirstName } from '../utils/formatName';
import { DistinctiveBibsTab } from '../components/DistinctiveBibsTab';
import { CrystalGlobeSvg, GrosGlobePodiumTrophySvg, type CrystalGlobeVariant } from '../components/TrophyArtworks';
import { goBack } from '../utils/navigation';

function getGlobeVariant(g: GlobeAward): CrystalGlobeVariant {
    if (g.type === 'gros') return 'gros';
    if (g.category === 'location') return 'location';
    if (g.category === 'discipline') return 'discipline';
    return 'cyan';
}

export const CrystalGlobes = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const initialTab = searchParams.get('tab') === 'bibs' ? 'bibs' : 'globes';
    const [activeTab, setActiveTab] = useState<'globes' | 'bibs'>(initialTab);
    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
    const [inspectedGlobe, setInspectedGlobe] = useState<GlobeAward | null>(null);
    const [inspectedGrosPodium, setInspectedGrosPodium] = useState<GrosGlobePodiumAward | null>(null);

    useEffect(() => {
        const param = searchParams.get('tab');
        if (param === 'bibs') setActiveTab('bibs');
        else if (param === 'globes') setActiveTab('globes');
    }, [searchParams]);

    const handleTabChange = (tab: 'globes' | 'bibs') => {
        setActiveTab(tab);
        setSearchParams(tab === 'bibs' ? { tab: 'bibs' } : {}, { replace: true });
    };

    const globesResult = useMemo(() => {
        if (!competitors || !allEvents || !allRaces) return null;
        return computeAllGlobes(competitors, allEvents, allRaces);
    }, [competitors, allEvents, allRaces]);

    if (!competitors || !allEvents || !allRaces || !globesResult) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <div className="text-slate-400 animate-pulse text-lg">Ouverture de la Salle des Globes...</div>
            </div>
        );
    }

    const { pastYears, allGlobes, globesByYear, grosGlobePodiumsByYear, competitorStats } = globesResult;
    const displayYears = selectedYear === 'all' ? pastYears : pastYears.filter(y => y === selectedYear);
    const rankedCompetitors = competitorStats.filter(c => c.totalGlobes > 0 || c.totalWins > 0);
    const globeWinners = competitorStats.filter(c => c.totalGlobes > 0);
    const totalGlobesAwarded = allGlobes.length;
    const totalGrosGlobes = allGlobes.filter(g => g.type === 'gros').length;
    const totalPetitsGlobes = allGlobes.filter(g => g.type === 'petit').length;
    const maxTotalGlobes = Math.max(1, ...globeWinners.map(c => c.totalGlobes));

    return (
        <div className="space-y-10 pb-20 max-w-6xl mx-auto">
            {/* Museum Hero Header */}
            <div className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-slate-950 via-amber-950/25 to-slate-900 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-amber-500/15 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-violet-500/10 blur-3xl" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start sm:items-center gap-4">
                        <button
                            type="button"
                            onClick={() => goBack(navigate, '/')}
                            className="p-2.5 hover:bg-white/10 rounded-xl transition-all border border-white/10 shadow-md group shrink-0 cursor-pointer"
                            title="Retour"
                        >
                            <ArrowLeft className="w-5 h-5 text-slate-400 group-hover:text-white" />
                        </button>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/40 inline-flex items-center gap-1">
                                    <Sparkles className="w-3 h-3" />
                                    Salle des Trophées Officielle
                                </span>
                                <span className="text-xs text-slate-400 font-medium">
                                    {activeTab === 'globes'
                                        ? `${pastYears.length} saisons closes · ${totalGlobesAwarded} globes décernés`
                                        : 'Toutes saisons (en cours incluse)'}
                                </span>
                            </div>
                            <h1 className="text-3xl md:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500 mt-1.5">
                                {activeTab === 'globes' ? 'Vitrine des Globes de Cristal' : 'Dossards Distinctifs'}
                            </h1>
                            <p className="text-slate-400 mt-1 text-sm md:text-base max-w-2xl">
                                {activeTab === 'globes' ? (
                                    <>
                                        Clique sur n&apos;importe quel <strong className="text-amber-300">Gros Globe</strong> ou{' '}
                                        <strong className="text-violet-300">Petit Globe</strong> pour revivre la conquête complète de la saison.
                                    </>
                                ) : (
                                    <>
                                        Historique des <strong className="text-yellow-300">Dossards Jaunes</strong> (Général),{' '}
                                        <strong className="text-violet-300">Violets</strong> (Lieux) et{' '}
                                        <strong className="text-rose-300">Rouges</strong> (Disciplines) portés en course.
                                    </>
                                )}
                            </p>
                        </div>
                    </div>

                    {/* Page Switcher Tabs (Globes vs Dossards Distinctifs) */}
                    <div className="flex items-center gap-1.5 bg-slate-950/85 p-1.5 rounded-2xl border border-white/10 self-start lg:self-auto shrink-0">
                        {[
                            { id: 'globes' as const, label: 'Globes de Cristal', icon: Trophy },
                            { id: 'bibs' as const, label: 'Dossards Distinctifs', icon: Shirt },
                        ].map(tab => {
                            const Icon = tab.icon;
                            const isActive = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => handleTabChange(tab.id)}
                                    className={clsx(
                                        'relative px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer',
                                        isActive ? 'text-white' : 'text-slate-400 hover:text-white'
                                    )}
                                >
                                    {isActive && (
                                        <motion.div
                                            layoutId="crystalGlobesTabPill"
                                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                            className={clsx(
                                                'absolute inset-0 rounded-xl shadow-lg',
                                                tab.id === 'globes'
                                                    ? 'bg-gradient-to-r from-amber-500 to-yellow-600 shadow-amber-500/20'
                                                    : 'bg-gradient-to-r from-yellow-500 via-violet-500 to-rose-500 shadow-violet-500/20'
                                            )}
                                        />
                                    )}
                                    <Icon className="w-4 h-4 relative z-10" />
                                    <span className="relative z-10">{tab.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Quick Museum KPI Strip */}
                {activeTab === 'globes' && (
                    <div className="relative z-10 grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-white/10">
                        <div className="px-4 py-3 rounded-2xl bg-amber-500/10 border border-amber-400/25">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300/80">Gros Globes</div>
                            <div className="text-2xl font-black text-amber-300 font-mono mt-0.5">{totalGrosGlobes}</div>
                        </div>
                        <div className="px-4 py-3 rounded-2xl bg-violet-500/10 border border-violet-400/25">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-violet-300/80">Petits Globes</div>
                            <div className="text-2xl font-black text-violet-300 font-mono mt-0.5">{totalPetitsGlobes}</div>
                        </div>
                        <div className="px-4 py-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/25">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-cyan-300/80">Champions Titrés</div>
                            <div className="text-2xl font-black text-cyan-300 font-mono mt-0.5">{globeWinners.length}</div>
                        </div>
                        <div className="px-4 py-3 rounded-2xl bg-white/5 border border-white/10">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Recordman</div>
                            <div className="text-xl font-black text-white mt-0.5 truncate">
                                {globeWinners[0] ? `${getFirstName(globeWinners[0].competitorName)} (${globeWinners[0].totalGlobes})` : '—'}
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {activeTab === 'bibs' ? (
                <DistinctiveBibsTab
                    competitors={competitors}
                    allEvents={allEvents}
                    allRaces={allRaces}
                />
            ) : (
                <>
                    {/* Year Filter Pill Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-amber-400" />
                            <span>Filtrer la vitrine par saison</span>
                        </div>
                        <div className="flex items-center gap-2 bg-slate-900/80 p-1.5 rounded-2xl border border-white/10 overflow-x-auto max-w-full">
                            <button
                                type="button"
                                onClick={() => setSelectedYear('all')}
                                className={clsx(
                                    'px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap cursor-pointer',
                                    selectedYear === 'all'
                                        ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                                )}
                            >
                                Toutes ({pastYears.length})
                            </button>
                            {pastYears.map(year => (
                                <button
                                    key={year}
                                    type="button"
                                    onClick={() => setSelectedYear(year)}
                                    className={clsx(
                                        'px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap cursor-pointer',
                                        selectedYear === year
                                            ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black shadow-lg shadow-amber-500/20'
                                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                                    )}
                                >
                                    {year}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Top 3 Museum Showcase Pedestals + Animated Career Domination Gauges */}
                    {rankedCompetitors.length > 0 && selectedYear === 'all' && (
                        <div className="space-y-6">
                            <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <Crown className="w-6 h-6 text-yellow-400" />
                                    <h2 className="text-2xl font-black text-white">Panthéon des Champions</h2>
                                    <span className="hidden sm:inline text-xs text-slate-500 font-semibold uppercase tracking-wider">
                                        Galerie All-Time
                                    </span>
                                </div>
                            </div>

                            {/* Illuminated 3-Pedestal Hall */}
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
                                {[1, 0, 2].map(orderIdx => {
                                    const comp = rankedCompetitors[orderIdx];
                                    if (!comp) return null;
                                    const isFirst = orderIdx === 0;
                                    const isSecond = orderIdx === 1;

                                    return (
                                        <motion.div
                                            key={comp.competitorId}
                                            initial={{ opacity: 0, y: 18 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ delay: orderIdx * 0.08 }}
                                            onClick={() => navigate(`/competitors/${comp.competitorId}?tab=trophies`)}
                                            className={clsx(
                                                'p-6 rounded-3xl border relative overflow-hidden transition-all duration-300 hover:-translate-y-1.5 cursor-pointer group flex flex-col justify-between',
                                                isFirst
                                                    ? 'order-1 md:order-2 bg-gradient-to-b from-amber-500/20 via-slate-900/95 to-slate-950 border-amber-400/55 shadow-2xl shadow-amber-500/15 md:-translate-y-2'
                                                    : isSecond
                                                        ? 'order-2 md:order-1 bg-gradient-to-b from-slate-300/15 via-slate-900/90 to-slate-950 border-slate-300/35'
                                                        : 'order-3 bg-gradient-to-b from-amber-700/20 via-slate-900/90 to-slate-950 border-amber-600/35'
                                            )}
                                        >
                                            {/* Museum Spotlight Cone */}
                                            <div
                                                className={clsx(
                                                    'pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-56 h-40 rounded-full blur-2xl',
                                                    isFirst ? 'bg-amber-400/20' : isSecond ? 'bg-cyan-400/12' : 'bg-amber-600/15'
                                                )}
                                            />

                                            <div className="relative flex items-start justify-between">
                                                <div
                                                    className={clsx(
                                                        'w-11 h-11 rounded-2xl flex items-center justify-center font-black text-lg shadow-lg',
                                                        isFirst
                                                            ? 'bg-gradient-to-br from-yellow-300 to-amber-500 text-slate-950'
                                                            : isSecond
                                                                ? 'bg-gradient-to-br from-slate-100 to-slate-400 text-slate-950'
                                                                : 'bg-gradient-to-br from-amber-600 to-orange-800 text-white'
                                                    )}
                                                >
                                                    #{orderIdx + 1}
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Globes</span>
                                                    <div className="text-2xl font-black text-white font-mono">
                                                        {comp.totalGlobes}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Glowing Crystal Globe Centerpiece */}
                                            <div className="relative my-3 flex flex-col items-center">
                                                <div className="transition-transform duration-500 group-hover:scale-110 drop-shadow-[0_0_24px_rgba(250,204,21,0.35)]">
                                                    {(() => {
                                                        const firstLoc = comp.wonGlobes.find(g => g.category === 'location');
                                                        const firstDisc = comp.wonGlobes.find(g => g.category === 'discipline');
                                                        const topVariant = comp.grosGlobesCount > 0 ? 'gros' : firstLoc ? 'location' : 'discipline';
                                                        return (
                                                            <CrystalGlobeSvg
                                                                variant={topVariant}
                                                                year={comp.grosGlobesCount > 0 ? `×${comp.grosGlobesCount}` : `×${comp.petitsGlobesCount}`}
                                                                location={topVariant === 'location' ? firstLoc?.location : topVariant === 'discipline' ? firstDisc?.location : undefined}
                                                                discipline={topVariant === 'discipline' ? firstDisc?.discipline : undefined}
                                                                size={isFirst ? 108 : 88}
                                                            />
                                                        );
                                                    })()}
                                                </div>
                                                <h3 className="text-2xl font-black text-white group-hover:text-amber-300 transition-colors mt-2">
                                                    {getFirstName(comp.competitorName)}
                                                </h3>
                                                <div className="text-xs text-slate-400 mt-0.5 flex items-center gap-2">
                                                    <span>{comp.totalWins} victoires</span>
                                                    <span>•</span>
                                                    <span>{comp.totalPodiums} podiums</span>
                                                </div>
                                            </div>

                                            <div className="relative grid grid-cols-2 gap-2.5 pt-4 border-t border-white/10 text-center">
                                                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25">
                                                    <div className="text-lg font-black text-amber-300 font-mono">{comp.grosGlobesCount}</div>
                                                    <div className="text-[10px] font-bold text-amber-200/80 uppercase">Gros Globes</div>
                                                </div>
                                                <div className="p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/25">
                                                    <div className="text-lg font-black text-violet-300 font-mono">{comp.petitsGlobesCount}</div>
                                                    <div className="text-[10px] font-bold text-violet-200/80 uppercase">Petits Globes</div>
                                                </div>
                                            </div>
                                        </motion.div>
                                    );
                                })}
                            </div>

                            {/* Animated Career Domination Gauges */}
                            {globeWinners.length > 0 && (
                                <div className="glass-panel p-6 rounded-3xl border border-white/10 bg-slate-900/60 space-y-5">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2.5">
                                            <BarChart3 className="w-5 h-5 text-amber-400" />
                                            <div>
                                                <h3 className="text-lg font-black text-white">Jauge de Domination en Carrière</h3>
                                                <p className="text-xs text-slate-400">
                                                    Part des {totalGlobesAwarded} Globes de Cristal raflés (Gros Globes en or · Petits Globes en cristal violet)
                                                </p>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 text-[11px] font-bold">
                                            <span className="inline-flex items-center gap-1.5 text-amber-300">
                                                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-yellow-300 to-amber-500" /> Gros Globes
                                            </span>
                                            <span className="inline-flex items-center gap-1.5 text-violet-300">
                                                <span className="w-2.5 h-2.5 rounded-full bg-gradient-to-r from-violet-400 to-cyan-400" /> Petits Globes
                                            </span>
                                        </div>
                                    </div>

                                    <div className="space-y-3.5">
                                        {globeWinners.map((c, idx) => {
                                            const grosWidth = (c.grosGlobesCount / maxTotalGlobes) * 100;
                                            const petitWidth = (c.petitsGlobesCount / maxTotalGlobes) * 100;
                                            const sharePct = totalGlobesAwarded > 0 ? Math.round((c.totalGlobes / totalGlobesAwarded) * 100) : 0;

                                            return (
                                                <div
                                                    key={c.competitorId}
                                                    onClick={() => navigate(`/competitors/${c.competitorId}?tab=trophies`)}
                                                    className="group cursor-pointer p-3 rounded-2xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 transition-all"
                                                >
                                                    <div className="flex items-center justify-between text-sm mb-2">
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="font-mono font-black text-xs text-slate-500 w-5">#{idx + 1}</span>
                                                            <span className="font-black text-white group-hover:text-amber-300 transition-colors">
                                                                {getFirstName(c.competitorName)}
                                                            </span>
                                                            <span className="text-[11px] font-mono text-slate-400">
                                                                {c.grosGlobesCount > 0 && <strong className="text-amber-300">{c.grosGlobesCount} Gros</strong>}
                                                                {c.grosGlobesCount > 0 && c.petitsGlobesCount > 0 && ' · '}
                                                                {c.petitsGlobesCount > 0 && <strong className="text-violet-300">{c.petitsGlobesCount} Petits</strong>}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center gap-2 font-mono text-xs">
                                                            <span className="text-slate-400">{sharePct}% du total</span>
                                                            <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 text-amber-300 font-black">
                                                                {c.totalGlobes}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="h-3.5 w-full rounded-full bg-slate-950/90 border border-white/5 overflow-hidden flex">
                                                        {c.grosGlobesCount > 0 && (
                                                            <motion.div
                                                                initial={{ width: 0 }}
                                                                animate={{ width: `${grosWidth}%` }}
                                                                transition={{ duration: 0.7, delay: idx * 0.08 }}
                                                                className="h-full bg-gradient-to-r from-yellow-300 via-amber-400 to-amber-500"
                                                            />
                                                        )}
                                                        {c.petitsGlobesCount > 0 && (
                                                            <motion.div
                                                                initial={{ width: 0 }}
                                                                animate={{ width: `${petitWidth}%` }}
                                                                transition={{ duration: 0.7, delay: idx * 0.08 + 0.12 }}
                                                                className="h-full bg-gradient-to-r from-violet-500 via-fuchsia-500 to-cyan-400"
                                                            />
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Interactive Season-by-Season Illuminated Trophy Shelves */}
                    <div className="space-y-8">
                        <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3">
                                <Sparkles className="w-6 h-6 text-amber-400" />
                                <div>
                                    <h2 className="text-2xl font-black text-white">Frise des Saisons &amp; Étagères de Cristal</h2>
                                    <p className="text-xs text-slate-400">
                                        Clique sur un globe pour ouvrir la fiche complète de la conquête (écart sur le 2e, podium final &amp; étape décisive).
                                    </p>
                                </div>
                            </div>
                        </div>

                        {displayYears.length === 0 ? (
                            <div className="glass-panel p-12 rounded-3xl text-center border border-white/10">
                                <Globe className="w-16 h-16 mx-auto text-slate-600 mb-4 opacity-50" />
                                <h3 className="text-xl font-bold text-slate-300 mb-2">Aucune saison passée archivée</h3>
                                <p className="text-slate-500">Les globes sont décernés automatiquement dès qu&apos;une année civile est terminée.</p>
                            </div>
                        ) : (
                            <div className="space-y-8">
                                {displayYears.map(year => {
                                    const yearGlobes = globesByYear[year] || [];
                                    const yearGrosPodiums = grosGlobePodiumsByYear[year] || [];
                                    const gros = yearGlobes.find(g => g.type === 'gros');
                                    const locGlobes = yearGlobes.filter(g => g.category === 'location');
                                    const discGlobes = yearGlobes.filter(g => g.category === 'discipline');

                                    return (
                                        <div
                                            key={year}
                                            className="relative overflow-hidden rounded-3xl border border-amber-500/20 bg-gradient-to-b from-slate-900/90 via-slate-950/90 to-slate-950 p-6 md:p-8 shadow-2xl space-y-6"
                                        >
                                            {/* Ambient top rail light */}
                                            <div className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />

                                            {/* Year Header */}
                                            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
                                                <div className="flex items-center gap-3.5">
                                                    <span className="px-4 py-1.5 rounded-2xl bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 font-black text-xl tracking-tight shadow-lg shadow-amber-500/20">
                                                        SAISON {year}
                                                    </span>
                                                    <span className="text-xs sm:text-sm font-semibold text-slate-400">
                                                        {yearGlobes.length} globe{yearGlobes.length > 1 ? 's' : ''} en vitrine
                                                    </span>
                                                </div>
                                                {gros && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setInspectedGlobe(gros)}
                                                        className="text-xs font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                                                    >
                                                        <span>Détail du Gros Globe</span>
                                                        <ChevronRight className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>

                                            {/* Gros Globe Centerpiece Showcase */}
                                            {gros && (
                                                <button
                                                    type="button"
                                                    onClick={() => setInspectedGlobe(gros)}
                                                    className="w-full text-left p-5 sm:p-6 rounded-2xl bg-gradient-to-r from-amber-500/20 via-yellow-500/10 to-slate-900/60 border border-amber-400/45 hover:border-amber-300 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden group transition-all hover:shadow-xl hover:shadow-amber-500/15 cursor-pointer"
                                                >
                                                    <div className="pointer-events-none absolute -right-12 -top-12 w-56 h-56 rounded-full bg-amber-400/10 blur-3xl" />

                                                    <div className="flex items-center gap-5 relative z-10">
                                                        <div className="shrink-0 transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3 drop-shadow-[0_0_24px_rgba(250,204,21,0.45)]">
                                                            <CrystalGlobeSvg variant="gros" year={year} size={96} />
                                                        </div>
                                                        <div>
                                                            <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-widest text-amber-300 mb-1">
                                                                <Crown className="w-3.5 h-3.5" />
                                                                <span>Gros Globe de Cristal · N°1 Mondial</span>
                                                            </div>
                                                            <div className="text-2xl sm:text-3xl font-black text-white group-hover:text-amber-200 transition-colors">
                                                                {gros.winners.map(w => getFirstName(w.name)).join(' & ')}
                                                            </div>
                                                            <div className="flex flex-wrap items-center gap-2 mt-2 text-xs font-mono">
                                                                <span className="px-2.5 py-0.5 rounded-lg bg-amber-500/20 text-amber-200 font-bold border border-amber-400/30">
                                                                    {gros.points} pts
                                                                </span>
                                                                {gros.runnerUpGap !== null && gros.runnerUpGap !== undefined && (
                                                                    <span className="px-2.5 py-0.5 rounded-lg bg-white/10 text-slate-200 font-bold">
                                                                        {gros.runnerUpGap === 0 ? 'Égalité parfaite !' : `+${gros.runnerUpGap} pts sur le 2e`}
                                                                    </span>
                                                                )}
                                                                {gros.winnerWins !== undefined && (
                                                                    <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-300 font-bold">
                                                                        {gros.winnerWins} victoire{gros.winnerWins > 1 ? 's' : ''}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="relative z-10 flex items-center gap-2 self-end md:self-center text-xs font-black text-amber-300 bg-slate-950/60 px-3.5 py-2 rounded-xl border border-amber-400/30 group-hover:bg-amber-400 group-hover:text-slate-950 transition-all">
                                                        <span>Voir la conquête</span>
                                                        <ChevronRight className="w-4 h-4" />
                                                    </div>
                                                </button>
                                            )}

                                            {/* Gros Globe Podium Trophies (#2 Argent & #3 Bronze) */}
                                            {yearGrosPodiums.length > 0 && (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                                    {yearGrosPodiums.map(pod => {
                                                        const isSilver = pod.rank === 2;
                                                        return (
                                                            <button
                                                                key={pod.id}
                                                                type="button"
                                                                onClick={() => setInspectedGrosPodium(pod)}
                                                                className={clsx(
                                                                    'p-4 rounded-2xl border text-left flex items-center gap-4 transition-all hover:-translate-y-1 group relative overflow-hidden cursor-pointer',
                                                                    isSilver
                                                                        ? 'bg-gradient-to-br from-slate-200/15 via-slate-900/85 to-slate-950 border-slate-300/35 hover:border-slate-200/70'
                                                                        : 'bg-gradient-to-br from-amber-700/20 via-slate-900/85 to-slate-950 border-amber-600/40 hover:border-amber-400/75'
                                                                )}
                                                            >
                                                                <div className="shrink-0 transition-transform duration-300 group-hover:scale-110 drop-shadow-[0_0_16px_rgba(255,255,255,0.18)]">
                                                                    <GrosGlobePodiumTrophySvg rank={pod.rank} year={pod.year} size={62} />
                                                                </div>
                                                                <div className="min-w-0 flex-1">
                                                                    <div
                                                                        className={clsx(
                                                                            'text-[11px] font-black uppercase tracking-wider truncate',
                                                                            isSilver ? 'text-slate-200' : 'text-amber-400'
                                                                        )}
                                                                    >
                                                                        {isSilver ? '🥈 2e du Gros Globe · Vice-Champion' : '🥉 3e du Gros Globe · Podium Mondial'}
                                                                    </div>
                                                                    <div className="text-lg font-black text-white group-hover:text-amber-200 transition-colors truncate mt-0.5">
                                                                        {getFirstName(pod.competitorName)}
                                                                    </div>
                                                                    <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono text-slate-400">
                                                                        <span className="text-slate-100 font-bold">{pod.points} pts</span>
                                                                        {pod.gapToWinner > 0 && (
                                                                            <span className="text-rose-300">(-{pod.gapToWinner} pts)</span>
                                                                        )}
                                                                        {pod.podiums > 0 && (
                                                                            <span>· {pod.podiums} pod.</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white shrink-0 transition-transform group-hover:translate-x-0.5" />
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {/* Small Globes Illuminated Glass Shelves */}
                                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                                {/* Location Globes Shelf (Violet Crystal) */}
                                                {locGlobes.length > 0 && (
                                                    <div className="space-y-3">
                                                        <h4 className="text-xs font-black uppercase tracking-wider text-violet-300 flex items-center gap-2">
                                                            <MapPin className="w-4 h-4" />
                                                            Petits Globes par Lieu ({locGlobes.length})
                                                        </h4>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            {locGlobes.map(g => (
                                                                <GlobeShelfCard
                                                                    key={g.id}
                                                                    globe={g}
                                                                    onInspect={() => setInspectedGlobe(g)}
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                {/* Discipline Globes Shelf (Ruby-Red Crystal) */}
                                                {discGlobes.length > 0 && (
                                                    <div className="space-y-3">
                                                        <h4 className="text-xs font-black uppercase tracking-wider text-rose-300 flex items-center gap-2">
                                                            <Zap className="w-4 h-4" />
                                                            Petits Globes par Discipline ({discGlobes.length})
                                                        </h4>
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            {discGlobes.map(g => (
                                                                <GlobeShelfCard
                                                                    key={g.id}
                                                                    globe={g}
                                                                    onInspect={() => setInspectedGlobe(g)}
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Complete Champions Table */}
                    <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 bg-slate-900/50">
                        <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                                <h2 className="text-xl font-black text-white flex items-center gap-3">
                                    <Award className="w-6 h-6 text-amber-400" />
                                    Classement Complet des Athlètes par Globes
                                </h2>
                                <p className="text-xs text-slate-400 mt-1">
                                    Clique sur un athlète pour ouvrir directement sa Vitrine à Trophées personnelle.
                                </p>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left">
                                <thead className="bg-white/5 text-slate-400 text-xs uppercase font-bold tracking-wider">
                                    <tr>
                                        <th className="p-4 w-12 text-center">#</th>
                                        <th className="p-4">Athlète</th>
                                        <th className="p-4 text-center text-amber-400">Gros Globes</th>
                                        <th className="p-4 text-center text-violet-300">Petits Globes</th>
                                        <th className="p-4 text-center text-white">Total</th>
                                        <th className="p-4 text-center text-slate-300">Victoires</th>
                                        <th className="p-4 text-center text-slate-300">Podiums</th>
                                        <th className="p-4 text-left">Années des Sacres</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5 text-sm">
                                    {rankedCompetitors.map((c, idx) => {
                                        const wonYears = Array.from(new Set(c.wonGlobes.map(g => g.year))).sort((a, b) => b - a);
                                        return (
                                            <tr
                                                key={c.competitorId}
                                                onClick={() => navigate(`/competitors/${c.competitorId}?tab=trophies`)}
                                                className="hover:bg-white/10 transition-colors cursor-pointer group"
                                            >
                                                <td className="p-4 font-black text-center text-slate-500 group-hover:text-white">
                                                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                                                </td>
                                                <td className="p-4">
                                                    <div className="font-bold text-white group-hover:text-yellow-400 transition-colors uppercase tracking-wide">
                                                        {getFirstName(c.competitorName)}
                                                    </div>
                                                    <div className="text-xs text-slate-500 font-medium">{c.totalRaces} courses</div>
                                                </td>
                                                <td className="p-4 text-center">
                                                    <span
                                                        className={clsx(
                                                            'inline-flex items-center justify-center min-w-[2.2rem] px-2 py-1 rounded-lg font-black text-sm',
                                                            c.grosGlobesCount > 0
                                                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono'
                                                                : 'text-slate-600'
                                                        )}
                                                    >
                                                        {c.grosGlobesCount}
                                                    </span>
                                                </td>
                                                <td className="p-4 text-center">
                                                    <span
                                                        className={clsx(
                                                            'inline-flex items-center justify-center min-w-[2.2rem] px-2 py-1 rounded-lg font-black text-sm',
                                                            c.petitsGlobesCount > 0
                                                                ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40 font-mono'
                                                                : 'text-slate-600'
                                                        )}
                                                    >
                                                        {c.petitsGlobesCount}
                                                    </span>
                                                </td>
                                                <td className="p-4 text-center font-black text-base text-white font-mono">
                                                    {c.totalGlobes}
                                                </td>
                                                <td className="p-4 text-center font-bold text-slate-300 font-mono">{c.totalWins}</td>
                                                <td className="p-4 text-center font-bold text-slate-400 font-mono">{c.totalPodiums}</td>
                                                <td className="p-4">
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {wonYears.map(yr => (
                                                            <span
                                                                key={yr}
                                                                className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white/10 text-slate-300 border border-white/10"
                                                            >
                                                                {yr}
                                                            </span>
                                                        ))}
                                                        {wonYears.length === 0 && <span className="text-xs text-slate-600 italic">-</span>}
                                                    </div>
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

            {/* Interactive Conquest Detail Modal */}
            <AnimatePresence>
                {inspectedGlobe && (
                    <GlobeConquestModal
                        globe={inspectedGlobe}
                        onClose={() => setInspectedGlobe(null)}
                        onNavigateAthlete={(id) => {
                            setInspectedGlobe(null);
                            navigate(`/competitors/${id}?tab=trophies`);
                        }}
                        onNavigateEvent={(eventId) => {
                            setInspectedGlobe(null);
                            navigate(`/events/${eventId}`);
                        }}
                    />
                )}
            </AnimatePresence>

            {/* Interactive Gros Globe Podium (#2 / #3) Modal */}
            <AnimatePresence>
                {inspectedGrosPodium && (
                    <GrosGlobePodiumModal
                        award={inspectedGrosPodium}
                        onClose={() => setInspectedGrosPodium(null)}
                        onNavigateAthlete={(id) => {
                            setInspectedGrosPodium(null);
                            navigate(`/competitors/${id}?tab=trophies`);
                        }}
                        onNavigateEvent={(eventId) => {
                            setInspectedGrosPodium(null);
                            navigate(`/events/${eventId}`);
                        }}
                    />
                )}
            </AnimatePresence>
        </div>
    );
};

const GlobeShelfCard = ({ globe, onInspect }: { globe: GlobeAward; onInspect: () => void }) => {
    const variant = getGlobeVariant(globe);
    const isLoc = globe.category === 'location';
    const discLabel =
        globe.discipline === 'sprint'
            ? 'Sprint'
            : globe.discipline === 'pursuit'
                ? 'Poursuite'
                : globe.discipline === 'individual'
                    ? 'Individuel'
                    : globe.discipline === 'relay'
                        ? 'Relais'
                        : globe.discipline;

    return (
        <button
            type="button"
            onClick={onInspect}
            className={clsx(
                'p-4 rounded-2xl border text-left flex items-center gap-3.5 transition-all hover:-translate-y-1 group relative overflow-hidden cursor-pointer',
                isLoc
                    ? 'bg-gradient-to-br from-violet-500/15 via-slate-900/80 to-slate-950 border-violet-400/30 hover:border-violet-300/70'
                    : 'bg-gradient-to-br from-rose-500/15 via-slate-900/80 to-slate-950 border-rose-400/30 hover:border-rose-300/70'
            )}
        >
            <div className="shrink-0 transition-transform duration-300 group-hover:scale-110">
                <CrystalGlobeSvg variant={variant} year={globe.year} location={globe.location} discipline={globe.discipline} size={66} />
            </div>
            <div className="min-w-0 flex-1">
                <div className={clsx('text-[11px] font-black uppercase tracking-wider truncate', isLoc ? 'text-violet-300' : 'text-rose-300')}>
                    {isLoc ? globe.location : `${discLabel} · ${globe.location}`}
                </div>
                <div className="text-base font-black text-white group-hover:text-amber-300 transition-colors truncate mt-0.5">
                    {globe.winners.map(w => getFirstName(w.name)).join(' & ')}
                </div>
                <div className="flex items-center gap-2 mt-1 text-[11px] font-mono text-slate-400">
                    <span className="text-slate-200 font-bold">{globe.points} pts</span>
                    {globe.runnerUpGap !== null && globe.runnerUpGap !== undefined && globe.runnerUpGap > 0 && (
                        <span>(+{globe.runnerUpGap})</span>
                    )}
                </div>
            </div>
            <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-white shrink-0 transition-transform group-hover:translate-x-0.5" />
        </button>
    );
};

export const GlobeConquestModal = ({
    globe,
    onClose,
    onNavigateAthlete,
    onNavigateEvent,
}: {
    globe: GlobeAward;
    onClose: () => void;
    onNavigateAthlete: (id: number) => void;
    onNavigateEvent: (eventId: number) => void;
}) => {
    const variant = getGlobeVariant(globe);
    const isBig = globe.type === 'gros';

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
                onClick={e => e.stopPropagation()}
                className={clsx(
                    'w-full max-w-xl rounded-3xl border bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 p-6 sm:p-7 shadow-2xl relative overflow-hidden space-y-6',
                    isBig
                        ? 'border-amber-400/50 shadow-amber-500/20'
                        : globe.category === 'location'
                            ? 'border-violet-400/50 shadow-violet-500/20'
                            : 'border-rose-400/50 shadow-rose-500/20'
                )}
            >
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    aria-label="Fermer"
                >
                    <X className="w-5 h-5" />
                </button>

                {/* Header with Hero Crystal Globe */}
                <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
                    <div className="shrink-0 drop-shadow-[0_0_28px_rgba(250,204,21,0.45)]">
                        <CrystalGlobeSvg variant={variant} year={globe.year} location={globe.location} discipline={globe.discipline} size={116} />
                    </div>
                    <div className="text-center sm:text-left">
                        <span
                            className={clsx(
                                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider border mb-2',
                                isBig
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                                    : globe.category === 'location'
                                        ? 'bg-violet-500/20 text-violet-300 border-violet-400/40'
                                        : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                            )}
                        >
                            {isBig ? '👑 Gros Globe de Cristal' : globe.category === 'location' ? '🟣 Petit Globe de Lieu' : '🔴 Petit Globe de Discipline'}
                        </span>
                        <h3 className="text-2xl font-black text-white">{globe.title}</h3>
                        {globe.subtitle && <p className="text-xs text-slate-400 mt-0.5">{globe.subtitle}</p>}
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
                            {globe.winners.map(w => (
                                <button
                                    key={w.id}
                                    type="button"
                                    onClick={() => onNavigateAthlete(w.id)}
                                    className="px-3 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                                >
                                    <Crown className="w-3.5 h-3.5" />
                                    <span>{getFirstName(w.name)}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Conquest Key Metrics */}
                <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Points</div>
                        <div className="text-xl font-black text-amber-300 font-mono mt-0.5">{globe.points}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Écart sur #2</div>
                        <div className="text-xl font-black text-emerald-300 font-mono mt-0.5">
                            {globe.runnerUpGap === null || globe.runnerUpGap === undefined
                                ? '—'
                                : globe.runnerUpGap === 0
                                    ? 'Ex-æquo'
                                    : `+${globe.runnerUpGap}`}
                        </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Victoires</div>
                        <div className="text-xl font-black text-cyan-300 font-mono mt-0.5">
                            {globe.winnerWins ?? '—'}
                            {globe.eventsCount ? <span className="text-xs text-slate-500">/{globe.eventsCount}</span> : null}
                        </div>
                    </div>
                </div>

                {/* Final Top 3 Standings for this Globe */}
                {globe.standingsTop3 && globe.standingsTop3.length > 0 && (
                    <div className="space-y-2">
                        <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                            Podium Final de la Course au Globe
                        </div>
                        <div className="space-y-1.5">
                            {globe.standingsTop3.map((row, idx) => {
                                const displayRank = row.rank ?? idx + 1;
                                const gap = displayRank === 1 ? 0 : globe.standingsTop3![0].points - row.points;
                                return (
                                    <button
                                        key={row.id}
                                        type="button"
                                        onClick={() => onNavigateAthlete(row.id)}
                                        className={clsx(
                                            'w-full flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer',
                                            displayRank === 1
                                                ? 'bg-amber-500/15 border-amber-400/35 hover:bg-amber-500/20'
                                                : 'bg-white/[0.03] border-white/5 hover:bg-white/10'
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <span className="text-base">{displayRank === 1 ? '🥇' : displayRank === 2 ? '🥈' : '🥉'}</span>
                                            <div className="text-left">
                                                <div className="font-black text-white text-sm">{getFirstName(row.name)}</div>
                                                <div className="text-[11px] text-slate-400">
                                                    {row.wins} vict. · {row.podiums} pod.
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right font-mono">
                                            <div className="font-black text-white text-sm">{row.points} pts</div>
                                            {gap > 0 && (
                                                <div className="text-[10px] text-rose-300">-{gap} pts</div>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Decisive Race Highlight */}
                {globe.decisiveEvent && (
                    <button
                        type="button"
                        onClick={() => onNavigateEvent(globe.decisiveEvent!.id)}
                        className="w-full p-4 rounded-2xl bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group"
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
                                <Flame className="w-5 h-5 text-cyan-300" />
                            </div>
                            <div>
                                <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                                    Étape Clé de la Conquête
                                </div>
                                <div className="font-bold text-white text-sm group-hover:text-cyan-200">
                                    {globe.decisiveEvent.name}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    {globe.decisiveEvent.location} · {globe.decisiveEvent.date} · #{globe.decisiveEvent.winnerRank} (+{globe.decisiveEvent.winnerPoints} pts)
                                </div>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-cyan-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                )}
            </motion.div>
        </motion.div>
    );
};

export const GrosGlobePodiumModal = ({
    award,
    onClose,
    onNavigateAthlete,
    onNavigateEvent,
}: {
    award: GrosGlobePodiumAward;
    onClose: () => void;
    onNavigateAthlete: (id: number) => void;
    onNavigateEvent: (eventId: number) => void;
}) => {
    const isSilver = award.rank === 2;

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.94, y: 12 }}
                onClick={e => e.stopPropagation()}
                className={clsx(
                    'w-full max-w-xl rounded-3xl border bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 p-6 sm:p-7 shadow-2xl relative overflow-hidden space-y-6',
                    isSilver
                        ? 'border-slate-300/50 shadow-slate-300/15'
                        : 'border-amber-500/50 shadow-amber-600/20'
                )}
            >
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-colors cursor-pointer"
                    aria-label="Fermer"
                >
                    <X className="w-5 h-5" />
                </button>

                {/* Header with Hero 3D Podium Trophy */}
                <div className="flex flex-col sm:flex-row items-center gap-5 pt-1">
                    <div
                        className={clsx(
                            'shrink-0',
                            isSilver
                                ? 'drop-shadow-[0_0_28px_rgba(226,232,240,0.42)]'
                                : 'drop-shadow-[0_0_28px_rgba(245,158,11,0.42)]'
                        )}
                    >
                        <GrosGlobePodiumTrophySvg rank={award.rank} year={award.year} size={118} />
                    </div>
                    <div className="text-center sm:text-left">
                        <span
                            className={clsx(
                                'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider border mb-2',
                                isSilver
                                    ? 'bg-slate-200/15 text-slate-100 border-slate-300/45'
                                    : 'bg-amber-600/20 text-amber-300 border-amber-500/45'
                            )}
                        >
                            {isSilver ? '🥈 Vice-Champion Mondial · 2e Place' : '🥉 Podium Mondial · 3e Place'}
                        </span>
                        <h3 className="text-2xl font-black text-white">
                            Podium du Gros Globe {award.year}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Classement Général Mondial {award.year} · {award.totalParticipants} athlètes classés
                        </p>
                        <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 mt-3">
                            <button
                                type="button"
                                onClick={() => onNavigateAthlete(award.competitorId)}
                                className={clsx(
                                    'px-3.5 py-1 rounded-xl font-black text-sm inline-flex items-center gap-1.5 transition-colors cursor-pointer',
                                    isSilver
                                        ? 'bg-slate-200 hover:bg-white text-slate-950'
                                        : 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950'
                                )}
                            >
                                <Award className="w-3.5 h-3.5" />
                                <span>{getFirstName(award.competitorName)}</span>
                            </button>
                            {award.isTie && (
                                <span className="px-2.5 py-1 rounded-xl bg-white/10 text-slate-200 text-xs font-bold">
                                    Ex-æquo #{award.rank}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Key Season Metrics */}
                <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Points</div>
                        <div className={clsx('text-xl font-black font-mono mt-0.5', isSilver ? 'text-slate-100' : 'text-amber-300')}>
                            {award.points}
                        </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Écart sur #1</div>
                        <div className="text-xl font-black text-rose-300 font-mono mt-0.5">
                            {award.gapToWinner > 0 ? `-${award.gapToWinner}` : '0'}
                        </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-slate-400">Podiums / Vict.</div>
                        <div className="text-xl font-black text-cyan-300 font-mono mt-0.5">
                            {award.podiums}
                            <span className="text-xs text-slate-400"> ({award.wins}v)</span>
                        </div>
                    </div>
                </div>

                {/* Full Final Podium of the Gros Globe */}
                {award.standingsTop3 && award.standingsTop3.length > 0 && (
                    <div className="space-y-2">
                        <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                            Podium Final du Gros Globe {award.year}
                        </div>
                        <div className="space-y-1.5">
                            {award.standingsTop3.map((row, idx) => {
                                const displayRank = row.rank ?? idx + 1;
                                const gap = displayRank === 1 ? 0 : award.winnerPoints - row.points;
                                const isTarget = row.id === award.competitorId;
                                return (
                                    <button
                                        key={row.id}
                                        type="button"
                                        onClick={() => onNavigateAthlete(row.id)}
                                        className={clsx(
                                            'w-full flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer',
                                            isTarget
                                                ? isSilver
                                                    ? 'bg-slate-200/15 border-slate-300/45 hover:bg-slate-200/20'
                                                    : 'bg-amber-600/20 border-amber-500/45 hover:bg-amber-600/25'
                                                : displayRank === 1
                                                    ? 'bg-amber-500/10 border-amber-400/25 hover:bg-amber-500/15'
                                                    : 'bg-white/[0.03] border-white/5 hover:bg-white/10'
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <span className="text-base">{displayRank === 1 ? '🥇' : displayRank === 2 ? '🥈' : '🥉'}</span>
                                            <div className="text-left">
                                                <div className="font-black text-white text-sm flex items-center gap-2">
                                                    <span>{getFirstName(row.name)}</span>
                                                    {isTarget && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/15 text-slate-200 uppercase">
                                                            Trophée
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-slate-400">
                                                    {row.wins} vict. · {row.podiums} pod.
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right font-mono">
                                            <div className="font-black text-white text-sm">{row.points} pts</div>
                                            {gap > 0 && (
                                                <div className="text-[10px] text-rose-300">-{gap} pts</div>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Best Race of this Athlete in that Season */}
                {award.bestEvent && (
                    <button
                        type="button"
                        onClick={() => onNavigateEvent(award.bestEvent!.id)}
                        className="w-full p-4 rounded-2xl bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-between gap-3 text-left transition-all cursor-pointer group"
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
                                <Flame className="w-5 h-5 text-cyan-300" />
                            </div>
                            <div>
                                <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
                                    Meilleure Étape de la Saison {award.year}
                                </div>
                                <div className="font-bold text-white text-sm group-hover:text-cyan-200">
                                    {award.bestEvent.name}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                    {award.bestEvent.location} · {award.bestEvent.date} · #{award.bestEvent.winnerRank} (+{award.bestEvent.winnerPoints} pts)
                                </div>
                            </div>
                        </div>
                        <ChevronRight className="w-4 h-4 text-cyan-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                )}
            </motion.div>
        </motion.div>
    );
};
