import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import { Trophy, Globe, Award, Crown, ArrowLeft, Sparkles, MapPin, Zap, Shirt } from 'lucide-react';
import { motion } from 'framer-motion';
import clsx from 'clsx';
import { computeAllGlobes } from '../utils/globes';
import { getFirstName } from '../utils/formatName';
import { DistinctiveBibsTab } from '../components/DistinctiveBibsTab';

export const CrystalGlobes = () => {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const initialTab = searchParams.get('tab') === 'bibs' ? 'bibs' : 'globes';
    const [activeTab, setActiveTab] = useState<'globes' | 'bibs'>(initialTab);
    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');

    useEffect(() => {
        const param = searchParams.get('tab');
        if (param === 'bibs') setActiveTab('bibs');
        else if (param === 'globes') setActiveTab('globes');
    }, [searchParams]);

    const handleTabChange = (tab: 'globes' | 'bibs') => {
        setActiveTab(tab);
        setSearchParams(tab === 'bibs' ? { tab: 'bibs' } : {}, { replace: true });
    };

    if (!competitors || !allEvents || !allRaces) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <div className="text-slate-400 animate-pulse text-lg">Chargement du palmarès des globes...</div>
            </div>
        );
    }

    const { pastYears, globesByYear, competitorStats } = computeAllGlobes(competitors, allEvents, allRaces);

    // Filtered years
    const displayYears = selectedYear === 'all' ? pastYears : pastYears.filter(y => y === selectedYear);

    // Competitors who have won at least 1 globe or 1 victory
    const rankedCompetitors = competitorStats.filter(c => c.totalGlobes > 0 || c.totalWins > 0);

    return (
        <div className="space-y-10 pb-20 max-w-6xl mx-auto">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 pb-6 border-b border-white/10">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => navigate(-1)}
                        className="p-2.5 hover:bg-white/10 rounded-xl transition-all border border-white/5 shadow-md group shrink-0"
                        title="Retour"
                    >
                        <ArrowLeft className="w-5 h-5 text-slate-400 group-hover:text-white" />
                    </button>
                    <div>
                        <div className="flex items-center gap-2.5">
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-500/30">
                                Archives Officielles
                            </span>
                            <span className="text-xs text-slate-400 font-medium">
                                {activeTab === 'globes' ? 'Saisons closes' : 'Toutes saisons (en cours incluse)'}
                            </span>
                        </div>
                        <h1 className="text-3xl md:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-600 flex items-center gap-3 mt-1.5">
                            <Trophy className="w-8 h-8 text-yellow-500 inline-block drop-shadow-[0_0_15px_rgba(234,179,8,0.4)]" />
                            {activeTab === 'globes' ? 'Tableau des Globes' : 'Dossards Distinctifs'}
                        </h1>
                        <p className="text-slate-400 mt-1 text-sm md:text-base">
                            {activeTab === 'globes' ? (
                                <>
                                    Le palmarès officiel des <strong className="text-amber-400">Gros Globes</strong> (N°1 mondial) et des <strong className="text-cyan-400">Petits Globes</strong> (lieux et disciplines).
                                </>
                            ) : (
                                <>
                                    Historique des <strong className="text-yellow-300">Dossards Jaunes</strong> (Général), <strong className="text-violet-300">Violets</strong> (Lieux) et <strong className="text-rose-300">Rouges</strong> (Disciplines) portés en course.
                                </>
                            )}
                        </p>
                    </div>
                </div>

                {/* Page Switcher Tabs (Globes vs Dossards Distinctifs) */}
                <div className="flex items-center gap-1.5 bg-slate-900/85 p-1.5 rounded-2xl border border-white/10 self-start lg:self-auto shrink-0">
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
                                    'relative px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors flex items-center gap-2 whitespace-nowrap',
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

            {activeTab === 'bibs' ? (
                <DistinctiveBibsTab
                    competitors={competitors}
                    allEvents={allEvents}
                    allRaces={allRaces}
                />
            ) : (
                <>
                {/* Year filter buttons for Globes */}
                <div className="flex items-center justify-end">
                    <div className="flex items-center gap-2 bg-slate-900/80 p-1.5 rounded-2xl border border-white/10 overflow-x-auto max-w-full">
                        <button
                            onClick={() => setSelectedYear('all')}
                            className={clsx(
                                "px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
                                selectedYear === 'all'
                                    ? "bg-gradient-to-r from-amber-500 to-yellow-600 text-white shadow-lg shadow-amber-500/20"
                                    : "text-slate-400 hover:text-white hover:bg-white/5"
                            )}
                        >
                            Toutes ({pastYears.length})
                        </button>
                        {pastYears.map(year => (
                            <button
                                key={year}
                                onClick={() => setSelectedYear(year)}
                                className={clsx(
                                    "px-4 py-2 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
                                    selectedYear === year
                                        ? "bg-gradient-to-r from-amber-500 to-yellow-600 text-white shadow-lg shadow-amber-500/20"
                                        : "text-slate-400 hover:text-white hover:bg-white/5"
                                )}
                            >
                                {year}
                            </button>
                        ))}
                    </div>
                </div>

            {/* Top 3 All-Time Podium */}
            {rankedCompetitors.length > 0 && selectedYear === 'all' && (
                <div className="space-y-6">
                    <div className="flex items-center gap-3">
                        <Crown className="w-6 h-6 text-yellow-500" />
                        <h2 className="text-2xl font-black text-white">Panthéon des Champions</h2>
                        <span className="text-xs text-slate-500 font-semibold uppercase tracking-wider">Tous temps confondus</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {rankedCompetitors.slice(0, 3).map((comp, idx) => {
                            const isFirst = idx === 0;
                            const isSecond = idx === 1;

                            return (
                                <div
                                    key={comp.competitorId}
                                    onClick={() => navigate(`/competitors/${comp.competitorId}?tab=palmares`)}
                                    className={clsx(
                                        "p-6 rounded-3xl border relative overflow-hidden transition-all duration-300 hover:scale-[1.02] cursor-pointer group flex flex-col justify-between",
                                        isFirst
                                            ? "bg-gradient-to-b from-yellow-500/20 via-slate-900/90 to-slate-950 border-yellow-500/50 shadow-2xl shadow-yellow-500/10 md:-translate-y-2"
                                            : isSecond
                                                ? "bg-gradient-to-b from-slate-300/15 via-slate-900/90 to-slate-950 border-slate-300/30"
                                                : "bg-gradient-to-b from-amber-700/15 via-slate-900/90 to-slate-950 border-amber-700/30"
                                    )}
                                >
                                    <div className="flex items-start justify-between">
                                        <div className={clsx(
                                            "w-12 h-12 rounded-2xl flex items-center justify-center font-black text-xl shadow-lg",
                                            isFirst ? "bg-yellow-500 text-slate-950" : isSecond ? "bg-slate-300 text-slate-950" : "bg-amber-700 text-white"
                                        )}>
                                            #{idx + 1}
                                        </div>
                                        <div className="text-right">
                                            <span className="text-xs uppercase font-bold text-slate-400 tracking-wider">Total</span>
                                            <div className="text-2xl font-black text-white flex items-center gap-1 justify-end">
                                                <span>{comp.totalGlobes}</span>
                                                <Sparkles className="w-5 h-5 text-amber-400 inline" />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="my-6">
                                        <h3 className="text-2xl font-black text-white group-hover:text-yellow-400 transition-colors">
                                            {getFirstName(comp.competitorName)}
                                        </h3>
                                        <div className="text-xs text-slate-400 mt-1 flex items-center gap-2">
                                            <span>{comp.totalWins} victoires</span>
                                            <span>•</span>
                                            <span>{comp.totalPodiums} podiums</span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 pt-4 border-t border-white/10 text-center">
                                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20">
                                            <div className="text-xl font-black text-amber-400">{comp.grosGlobesCount}</div>
                                            <div className="text-[11px] font-bold text-amber-200/80 uppercase">Gros Globes</div>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-500/20">
                                            <div className="text-xl font-black text-cyan-400">{comp.petitsGlobesCount}</div>
                                            <div className="text-[11px] font-bold text-cyan-200/80 uppercase">Petits Globes</div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Complete Champions Table */}
            <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 bg-slate-900/50">
                <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-xl font-black text-white flex items-center gap-3">
                            <Award className="w-6 h-6 text-amber-400" />
                            Classement Général des Athlètes par Globes
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">
                            Trié en priorité par nombre de Gros Globes, puis Petits Globes et Victoires. Cliquez sur un athlète pour ouvrir son palmarès.
                        </p>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-white/5 text-slate-400 text-xs uppercase font-bold tracking-wider">
                            <tr>
                                <th className="p-4 w-12 text-center">#</th>
                                <th className="p-4">Athlète</th>
                                <th className="p-4 text-center">
                                    <span className="flex items-center justify-center gap-1.5 text-amber-400">
                                        <Trophy className="w-4 h-4" /> Gros Globes
                                    </span>
                                </th>
                                <th className="p-4 text-center">
                                    <span className="flex items-center justify-center gap-1.5 text-cyan-400">
                                        <Globe className="w-4 h-4" /> Petits Globes
                                    </span>
                                </th>
                                <th className="p-4 text-center text-white">Total Globes</th>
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
                                        onClick={() => navigate(`/competitors/${c.competitorId}?tab=palmares`)}
                                        className="hover:bg-white/10 transition-colors cursor-pointer group"
                                    >
                                        <td className="p-4 font-black text-center text-slate-500 group-hover:text-white">
                                            {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                                        </td>
                                        <td className="p-4">
                                            <div className="font-bold text-white group-hover:text-yellow-400 transition-colors uppercase tracking-wide">
                                                {getFirstName(c.competitorName)}
                                            </div>
                                            <div className="text-xs text-slate-500 font-medium">
                                                {c.totalRaces} courses au compteur
                                            </div>
                                        </td>
                                        <td className="p-4 text-center">
                                            <span className={clsx(
                                                "inline-flex items-center justify-center min-w-[2.2rem] px-2 py-1 rounded-lg font-black text-sm",
                                                c.grosGlobesCount > 0
                                                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono shadow-sm"
                                                    : "text-slate-600"
                                            )}>
                                                {c.grosGlobesCount}
                                            </span>
                                        </td>
                                        <td className="p-4 text-center">
                                            <span className={clsx(
                                                "inline-flex items-center justify-center min-w-[2.2rem] px-2 py-1 rounded-lg font-black text-sm",
                                                c.petitsGlobesCount > 0
                                                    ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-mono shadow-sm"
                                                    : "text-slate-600"
                                            )}>
                                                {c.petitsGlobesCount}
                                            </span>
                                        </td>
                                        <td className="p-4 text-center font-black text-base text-white">
                                            {c.totalGlobes}
                                        </td>
                                        <td className="p-4 text-center font-bold text-slate-300">
                                            {c.totalWins}
                                        </td>
                                        <td className="p-4 text-center font-bold text-slate-400">
                                            {c.totalPodiums}
                                        </td>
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
                                                {wonYears.length === 0 && (
                                                    <span className="text-xs text-slate-600 italic">-</span>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                );
                            })}
                            {rankedCompetitors.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="p-8 text-center text-slate-500 italic">
                                        Aucun globe attribué pour le moment dans les saisons passées.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Season-by-Season Detailed History */}
            <div className="space-y-10">
                <div className="flex items-center gap-3">
                    <Sparkles className="w-6 h-6 text-yellow-500" />
                    <div>
                        <h2 className="text-2xl font-black text-white">Historique Année par Année</h2>
                        <p className="text-xs text-slate-400">Tous les globes décernés à la fin de chaque saison terminée.</p>
                    </div>
                </div>

                {displayYears.map(year => {
                    const yearGlobes = globesByYear[year] || [];
                    const grosGlobes = yearGlobes.filter(g => g.type === 'gros');
                    const petitsGlobesLieu = yearGlobes.filter(g => g.category === 'location');
                    const petitsGlobesDiscipline = yearGlobes.filter(g => g.category === 'discipline');

                    return (
                        <div
                            key={year}
                            className="glass-panel p-6 md:p-8 rounded-3xl border border-white/10 bg-slate-900/40 space-y-6"
                        >
                            {/* Year Title */}
                            <div className="flex items-center justify-between pb-4 border-b border-white/10">
                                <div className="flex items-center gap-4">
                                    <span className="text-4xl md:text-5xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-yellow-200">
                                        Saison {year}
                                    </span>
                                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-slate-300 border border-white/10">
                                        {yearGlobes.length} globe{yearGlobes.length > 1 ? 's' : ''} décerné{yearGlobes.length > 1 ? 's' : ''}
                                    </span>
                                </div>
                            </div>

                            {/* 1. Gros Globe(s) */}
                            {grosGlobes.length > 0 && (
                                <div className="space-y-3">
                                    <div className="text-xs font-bold uppercase tracking-widest text-amber-400 flex items-center gap-2">
                                        <Trophy className="w-4 h-4" />
                                        Le Trophée Suprême — Gros Globe de Cristal
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {grosGlobes.flatMap(g =>
                                            g.winners.map(winner => (
                                                <div
                                                    key={`${g.id}-${winner.id}`}
                                                    onClick={() => navigate(`/competitors/${winner.id}?tab=palmares`)}
                                                    className="p-6 rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/20 via-yellow-500/10 to-transparent relative overflow-hidden group shadow-xl shadow-amber-500/5 cursor-pointer hover:scale-[1.01] transition-all"
                                                >
                                                    <div className="flex items-start justify-between gap-4">
                                                        <div>
                                                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black bg-amber-500 text-slate-950 uppercase tracking-wider mb-2">
                                                                🏆 Gros Globe {g.year}
                                                            </div>
                                                            <h3 className="text-2xl font-black text-white group-hover:text-amber-300 transition-colors">
                                                                {getFirstName(winner.name)}
                                                            </h3>
                                                            <p className="text-xs text-amber-200/80 mt-1">
                                                                {g.subtitle}
                                                            </p>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="text-3xl font-black text-amber-400 font-mono">
                                                                {g.points} <span className="text-sm font-bold text-amber-300/80">pts</span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    {g.isTie && (
                                                        <div className="mt-4 pt-3 border-t border-amber-500/30 flex items-center gap-2 text-xs font-bold text-amber-300">
                                                            <span>🤝</span>
                                                            <span>Égalité parfaite de points au sommet : Globe partagé !</span>
                                                        </div>
                                                    )}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* 2. Petits Globes par Lieu */}
                            {petitsGlobesLieu.length > 0 && (
                                <div className="space-y-3">
                                    <div className="text-xs font-bold uppercase tracking-widest text-cyan-400 flex items-center gap-2">
                                        <MapPin className="w-4 h-4" />
                                        Petits Globes des Lieux (Toutes disciplines du lieu)
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {petitsGlobesLieu.flatMap(g =>
                                            g.winners.map(winner => (
                                                <div
                                                    key={`${g.id}-${winner.id}`}
                                                    onClick={() => navigate(`/competitors/${winner.id}?tab=palmares`)}
                                                    className="p-5 rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-cyan-500/10 via-slate-900/60 to-transparent hover:border-cyan-400/50 transition-all group cursor-pointer"
                                                >
                                                    <div className="flex items-start justify-between">
                                                        <div>
                                                            <span className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 mb-2">
                                                                Globe Lieu
                                                            </span>
                                                            <div className="text-lg font-black text-white group-hover:text-cyan-300 transition-colors">
                                                                {getFirstName(winner.name)}
                                                            </div>
                                                            <div className="text-xs text-slate-400 mt-0.5 font-medium">
                                                                {g.location} ({g.year})
                                                            </div>
                                                        </div>
                                                        <div className="text-right font-mono font-black text-cyan-400 text-lg">
                                                            {g.points} <span className="text-xs font-normal text-cyan-300/70">pts</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* 3. Petits Globes par Discipline */}
                            {petitsGlobesDiscipline.length > 0 && (
                                <div className="space-y-3">
                                    <div className="text-xs font-bold uppercase tracking-widest text-purple-400 flex items-center gap-2">
                                        <Zap className="w-4 h-4" />
                                        Petits Globes de Spécialité (Par Lieu & Discipline)
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {petitsGlobesDiscipline.flatMap(g =>
                                            g.winners.map(winner => (
                                                <div
                                                    key={`${g.id}-${winner.id}`}
                                                    onClick={() => navigate(`/competitors/${winner.id}?tab=palmares`)}
                                                    className="p-5 rounded-2xl border border-purple-500/30 bg-gradient-to-br from-purple-500/10 via-slate-900/60 to-transparent hover:border-purple-400/50 transition-all group cursor-pointer"
                                                >
                                                    <div className="flex items-start justify-between">
                                                        <div>
                                                            <span className="inline-block px-2.5 py-0.5 rounded-md text-[11px] font-black uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/30 mb-2">
                                                                {g.discipline}
                                                            </span>
                                                            <div className="text-lg font-black text-white group-hover:text-purple-300 transition-colors">
                                                                {getFirstName(winner.name)}
                                                            </div>
                                                            <div className="text-xs text-slate-400 mt-0.5 font-medium">
                                                                {g.location}
                                                            </div>
                                                        </div>
                                                        <div className="text-right font-mono font-black text-purple-400 text-lg">
                                                            {g.points} <span className="text-xs font-normal text-purple-300/70">pts</span>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
                </>
            )}
        </div>
    );
};
