import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
    Brain,
    Sparkles,
    TrendingUp,
    TrendingDown,
    Target,
    Snowflake,
    Flame,
    MapPin,
    Zap,
    Swords,
    ShieldCheck,
    AlertTriangle,
    Trophy,
    Activity,
    Users,
    Check,
    Minus,
    Mountain,
} from 'lucide-react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import {
    getCachedAiAnalysis,
    predictRaceOutcome,
    predictDuel,
    type AthleteAiProfile,
    type TrendStatus,
} from '../utils/aiEngine';
import { getAvailableDisciplinesForLocation, isMeribelLocation } from '../utils/raceRules';
import { AiVirtualTournamentTab } from '../components/AiVirtualTournamentTab';

type AiTab = 'overview' | 'predictor' | 'sites' | 'trends' | 'duel' | 'tournament';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    short_sprint: 'Sprint Court',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    short_individual: 'Individuel Court',
};

function formatMs(ms: number | null | undefined): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '-';
    return new Date(ms).toISOString().slice(14, 21);
}

function formatDelta(val: number, suffix = '%'): string {
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(1)}${suffix}`;
}

const TrendBadge = ({ status, score }: { status: TrendStatus; score: number }) => {
    const config: Record<TrendStatus, { label: string; cls: string; icon: typeof TrendingUp }> = {
        surging: {
            label: 'Forte hausse',
            cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
            icon: TrendingUp,
        },
        rising: {
            label: 'En hausse',
            cls: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
            icon: TrendingUp,
        },
        stable: {
            label: 'Stable',
            cls: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
            icon: Minus,
        },
        declining: {
            label: 'En baisse',
            cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
            icon: TrendingDown,
        },
    };
    const c = config[status];
    const Icon = c.icon;

    return (
        <span className={clsx('inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border', c.cls)}>
            <Icon className="w-3 h-3" />
            <span>{c.label}</span>
            <span className="font-mono opacity-80">({score > 0 ? '+' : ''}{score.toFixed(0)})</span>
        </span>
    );
};

export const AiPredictions = () => {
    const navigate = useNavigate();

    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const [activeTab, setActiveTab] = useState<AiTab>('overview');
    const [rankingMode, setRankingMode] = useState<'general' | 'meribel'>('general');
    const [predLocation, setPredLocation] = useState<string>('');
    const [predType, setPredType] = useState<string>('sprint');
    const [selectedStartList, setSelectedStartList] = useState<number[] | null>(null);

    const [duelAId, setDuelAId] = useState<number | null>(null);
    const [duelBId, setDuelBId] = useState<number | null>(null);
    const [duelLocation, setDuelLocation] = useState<string>('');
    const [duelType, setDuelType] = useState<string>('sprint');

    const cachedResult = useMemo(() => {
        if (!competitors || !allEvents || !allRaces) return null;
        return getCachedAiAnalysis(competitors, allEvents, allRaces);
    }, [competitors, allEvents, allRaces]);

    const enrichedRaces = cachedResult?.enrichedRaces ?? [];
    const analysis = cachedResult?.analysis ?? null;

    // Derived effective selections
    const effectivePredLoc = predLocation || analysis?.availableLocations[0] || 'Feucherolles';
    const effectiveDuelLoc = duelLocation || analysis?.availableLocations[0] || 'Feucherolles';
    const predIsMeribel = isMeribelLocation(effectivePredLoc);
    const duelIsMeribel = isMeribelLocation(effectiveDuelLoc);
    const predAvailableTypes = getAvailableDisciplinesForLocation(effectivePredLoc);
    const duelAvailableTypes = getAvailableDisciplinesForLocation(effectiveDuelLoc);
    const effectivePredType = (predAvailableTypes as string[]).includes(predType)
        ? predType
        : predType === 'individual' && predIsMeribel
            ? 'short_individual'
            : 'sprint';
    const effectiveDuelType = (duelAvailableTypes as string[]).includes(duelType)
        ? duelType
        : duelType === 'individual' && duelIsMeribel
            ? 'short_individual'
            : 'sprint';

    const predPool = useMemo(() => {
        if (!analysis) return [];
        if (predIsMeribel) {
            return [...analysis.allProfiles].sort(
                (a, b) => (b.meribelIndex ?? -1) - (a.meribelIndex ?? -1) || b.formScore - a.formScore
            );
        }
        return analysis.inFormRanking;
    }, [analysis, predIsMeribel]);

    const duelPool = useMemo(() => {
        if (!analysis) return [];
        if (duelIsMeribel) {
            return [...analysis.allProfiles].sort(
                (a, b) => (b.meribelIndex ?? -1) - (a.meribelIndex ?? -1) || b.formScore - a.formScore
            );
        }
        return analysis.inFormRanking;
    }, [analysis, duelIsMeribel]);

    const defaultParticipants = useMemo(() => {
        if (!analysis) return [];
        if (predIsMeribel && analysis.meribelRanking.length >= 2) {
            return analysis.meribelRanking.slice(0, 8).map(p => p.id);
        }
        return analysis.inFormRanking.slice(0, 8).map(p => p.id);
    }, [analysis, predIsMeribel]);

    const activeParticipants = selectedStartList ?? defaultParticipants;

    const racePredictions = useMemo(() => {
        if (!analysis || activeParticipants.length === 0) return [];
        return predictRaceOutcome(
            predIsMeribel ? analysis.allProfiles : analysis.eligibleProfiles,
            enrichedRaces,
            effectivePredLoc,
            effectivePredType,
            activeParticipants
        );
    }, [analysis, enrichedRaces, effectivePredLoc, effectivePredType, activeParticipants, predIsMeribel]);

    const effectiveDuelA = useMemo(() => {
        if (!analysis || duelPool.length === 0) return null;
        return duelPool.find(p => p.id === duelAId) || duelPool[0];
    }, [analysis, duelPool, duelAId]);

    const effectiveDuelB = useMemo(() => {
        if (!analysis || duelPool.length < 2) return null;
        const found = duelPool.find(p => p.id === duelBId);
        if (found && found.id !== effectiveDuelA?.id) return found;
        return duelPool.find(p => p.id !== effectiveDuelA?.id) || null;
    }, [analysis, duelPool, duelBId, effectiveDuelA]);

    const duelResult = useMemo(() => {
        if (!effectiveDuelA || !effectiveDuelB) return null;
        return predictDuel(effectiveDuelA, effectiveDuelB, enrichedRaces, effectiveDuelLoc, effectiveDuelType);
    }, [effectiveDuelA, effectiveDuelB, enrichedRaces, effectiveDuelLoc, effectiveDuelType]);

    if (!analysis) {
        return (
            <div className="flex items-center justify-center min-h-[50vh]">
                <div className="text-slate-400 animate-pulse text-lg flex items-center gap-3">
                    <Brain className="w-6 h-6 text-violet-400 animate-spin" />
                    <span>Calcul des modèles prédictifs IA...</span>
                </div>
            </div>
        );
    }

    const { eligibleProfiles, inFormRanking, highlights } = analysis;

    const toggleParticipant = (id: number) => {
        const current = activeParticipants;
        if (current.includes(id)) {
            if (current.length <= 2) return; // keep at least 2 participants
            setSelectedStartList(current.filter(x => x !== id));
        } else {
            setSelectedStartList([...current, id]);
        }
    };

    const tabs: { id: AiTab; label: string; icon: typeof Brain }[] = [
        { id: 'overview', label: 'Forme & Bilan IA', icon: Flame },
        { id: 'predictor', label: 'Prédicteur de Course', icon: Sparkles },
        { id: 'sites', label: 'Plus Rapides par Site', icon: MapPin },
        { id: 'trends', label: 'Progressions & Régressions', icon: TrendingUp },
        { id: 'duel', label: 'Duel IA 1 vs 1', icon: Swords },
        { id: 'tournament', label: 'Tournoi Virtuel IA', icon: Trophy },
    ];

    return (
        <div className="w-full space-y-8 pb-20">
            {/* Hero Banner */}
            <div className="glass-panel p-6 md:p-8 rounded-3xl border border-violet-500/30 bg-gradient-to-br from-violet-600/20 via-indigo-950/60 to-slate-900/90 relative overflow-hidden">
                <div className="absolute -top-24 -right-24 w-80 h-80 bg-violet-500/20 rounded-full blur-3xl pointer-events-none" />
                <div className="absolute -bottom-24 -left-24 w-72 h-72 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start sm:items-center gap-4">
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-violet-500/30 to-cyan-500/20 border border-violet-400/40 shadow-lg shadow-violet-500/20 shrink-0">
                            <Brain className="w-9 h-9 text-violet-300" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-violet-500/25 text-violet-200 border border-violet-400/40 flex items-center gap-1">
                                    <Sparkles className="w-3 h-3" /> Moteur Prédictif & Monte Carlo
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white/10 text-slate-300 border border-white/10">
                                    Filtre qualité : actifs ({analysis.maxYear - 1}–{analysis.maxYear}) · ≥ 3 courses sur ≥ 2 saisons ({eligibleProfiles.length} athlètes)
                                </span>
                                {cachedResult && (
                                    <span
                                        title={`Dernier calcul : ${new Date(cachedResult.computedAt).toLocaleString()}`}
                                        className={clsx(
                                            'px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                                            cachedResult.fromCache
                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                : 'bg-cyan-500/20 text-cyan-200 border-cyan-400/40'
                                        )}
                                    >
                                        {cachedResult.fromCache
                                            ? '⚡ Cache IA à jour'
                                            : '🔄 Prédictions recalculées'}
                                    </span>
                                )}
                            </div>
                            <h1 className="text-3xl md:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-violet-200 via-cyan-300 to-emerald-300">
                                Biathlon AI Lab & Prédictions
                            </h1>
                            <p className="text-slate-300/80 text-sm md:text-base mt-1 max-w-2xl">
                                Analyse intelligente de tout l'historique multi-saisons : forme du moment, progressions au tir et sur les skis, prédictions par site et simulateur de courses.
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-3 gap-3 shrink-0">
                        <div className="px-4 py-3 rounded-2xl bg-slate-950/60 border border-white/10 text-center">
                            <div className="text-[11px] uppercase font-bold text-violet-300">Simulations</div>
                            <div className="text-xl md:text-2xl font-black text-white font-mono">5 000</div>
                        </div>
                        <div className="px-4 py-3 rounded-2xl bg-slate-950/60 border border-white/10 text-center">
                            <div className="text-[11px] uppercase font-bold text-cyan-300">Athlètes</div>
                            <div className="text-xl md:text-2xl font-black text-white font-mono">{eligibleProfiles.length}</div>
                        </div>
                        <div className="px-4 py-3 rounded-2xl bg-slate-950/60 border border-white/10 text-center">
                            <div className="text-[11px] uppercase font-bold text-emerald-300">Courses</div>
                            <div className="text-xl md:text-2xl font-black text-white font-mono">{enrichedRaces.length}</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Navigation Tabs with smooth sliding indicator */}
            <div className="flex flex-wrap items-center gap-2 bg-slate-900/70 p-2 rounded-2xl border border-white/10">
                {tabs.map(t => {
                    const Icon = t.icon;
                    const active = activeTab === t.id;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            onClick={() => setActiveTab(t.id)}
                            className={clsx(
                                'relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer',
                                active
                                    ? 'text-white'
                                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                            )}
                        >
                            {active && (
                                <motion.span
                                    layoutId="ai-tab-pill"
                                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                    className="absolute inset-0 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 shadow-lg shadow-violet-600/25"
                                />
                            )}
                            <Icon className="relative z-10 w-4 h-4" />
                            <span className="relative z-10">{t.label}</span>
                        </button>
                    );
                })}
            </div>

            {eligibleProfiles.length === 0 ? (
                <div className="glass-panel p-14 rounded-3xl text-center border border-white/10">
                    <Brain className="w-16 h-16 mx-auto text-slate-600 mb-4" />
                    <h3 className="text-xl font-bold text-slate-300 mb-2">Pas assez d'historique multi-saisons</h3>
                    <p className="text-slate-500">
                        L'IA nécessite des athlètes ayant disputé au moins 3 courses sur au moins 2 années différentes.
                    </p>
                </div>
            ) : (
                <>
                    {/* ==================== TAB 1: OVERVIEW & FORM ==================== */}
                    {activeTab === 'overview' && (
                        <div className="space-y-8">
                            {/* 6 AI Highlight Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                                {highlights.hottestAthlete && (
                                    <HighlightCard
                                        badge="🔥 Homme / Femme en Forme"
                                        title={highlights.hottestAthlete.firstName}
                                        metric={`${highlights.hottestAthlete.formScore}/100`}
                                        subtitle={`${highlights.hottestAthlete.archetypeEmoji} ${highlights.hottestAthlete.archetype} • ${highlights.hottestAthlete.totalRaces} courses (${highlights.hottestAthlete.distinctYears} saisons)`}
                                        detail={highlights.hottestAthlete.aiSummary}
                                        accent="amber"
                                        onClick={() => navigate(`/competitors/${highlights.hottestAthlete!.id}`)}
                                    />
                                )}
                                {highlights.biggestProgression && (
                                    <HighlightCard
                                        badge="🚀 Plus Grosse Progression"
                                        title={highlights.biggestProgression.firstName}
                                        metric={`+${highlights.biggestProgression.overallTrendScore.toFixed(1)} pts`}
                                        subtitle={`Tir ${formatDelta(highlights.biggestProgression.shootingDelta)} • Ski ${formatDelta(highlights.biggestProgression.skiDelta)}`}
                                        detail={highlights.biggestProgression.aiSummary}
                                        accent="emerald"
                                        onClick={() => navigate(`/competitors/${highlights.biggestProgression!.id}`)}
                                    />
                                )}
                                {highlights.shootingImprover && (
                                    <HighlightCard
                                        badge="🎯 Sniper en Feu (Tir)"
                                        title={highlights.shootingImprover.firstName}
                                        metric={formatDelta(highlights.shootingImprover.shootingDelta)}
                                        subtitle={`Précision récente : ${highlights.shootingImprover.recentShootingAcc.toFixed(0)}% (carrière ${highlights.shootingImprover.careerShootingAcc.toFixed(0)}%)`}
                                        detail={`Couché ${formatDelta(highlights.shootingImprover.proneDelta)} • Debout ${formatDelta(highlights.shootingImprover.standDelta)}`}
                                        accent="cyan"
                                        onClick={() => navigate(`/competitors/${highlights.shootingImprover!.id}`)}
                                    />
                                )}
                                {highlights.skiImprover && (
                                    <HighlightCard
                                        badge="⛷️ Fusée en Progression (Ski)"
                                        title={highlights.skiImprover.firstName}
                                        metric={formatDelta(highlights.skiImprover.skiDelta)}
                                        subtitle={`Indice vitesse récent : ${highlights.skiImprover.recentSkiIndex.toFixed(1)} (vs 100 réf. piste)`}
                                        detail={`Net gain de rythme sur les skis sur ses dernières sorties.`}
                                        accent="violet"
                                        onClick={() => navigate(`/competitors/${highlights.skiImprover!.id}`)}
                                    />
                                )}
                                {highlights.metronome && (
                                    <HighlightCard
                                        badge="⏱️ Le Métronome (Régularité)"
                                        title={highlights.metronome.firstName}
                                        metric={`${highlights.metronome.consistencyScore}/100`}
                                        subtitle={`${highlights.metronome.totalRaces} courses sur ${highlights.metronome.distinctYears} saisons`}
                                        detail={`Performances ultra-stables avec très peu d'écarts d'une course à l'autre.`}
                                        accent="blue"
                                        onClick={() => navigate(`/competitors/${highlights.metronome!.id}`)}
                                    />
                                )}
                                {highlights.watchAlert && (
                                    <HighlightCard
                                        badge="⚠️ Baisse de Régime Détectée"
                                        title={highlights.watchAlert.firstName}
                                        metric={`${highlights.watchAlert.overallTrendScore.toFixed(1)} pts`}
                                        subtitle={`Tir ${formatDelta(highlights.watchAlert.shootingDelta)} • Ski ${formatDelta(highlights.watchAlert.skiDelta)}`}
                                        detail={highlights.watchAlert.aiSummary}
                                        accent="rose"
                                        onClick={() => navigate(`/competitors/${highlights.watchAlert!.id}`)}
                                    />
                                )}
                            </div>

                            {/* Power Ranking: General vs Méribel Special AI Index */}
                            <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 bg-slate-900/60">
                                <div className="p-6 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                                    <div>
                                        <h2 className="text-xl md:text-2xl font-black text-white flex items-center gap-3">
                                            {rankingMode === 'general' ? (
                                                <>
                                                    <Flame className="w-6 h-6 text-amber-400" />
                                                    <span>Classement IA — Forme du Moment</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Mountain className="w-6 h-6 text-cyan-300" />
                                                    <span>Indice IA Spécial Méribel</span>
                                                </>
                                            )}
                                        </h2>
                                        <p className="text-xs text-slate-400 mt-1">
                                            {rankingMode === 'general'
                                                ? 'Score composite hors Méribel (vitesse ski, tir, classements & régularité). Pour un athlète uniquement présent à Méribel, sa forme est déduite par rapport aux adversaires rencontrés.'
                                                : 'Indice 100% exclusif aux courses de Méribel (multi-saisons, tir debout uniquement). Utilisé automatiquement par l’Équilibreur de Relais à Méribel !'}
                                        </p>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
                                        <div className="inline-flex p-1 rounded-xl bg-slate-950/70 border border-white/10">
                                            <button
                                                type="button"
                                                onClick={() => setRankingMode('general')}
                                                className={clsx(
                                                    'px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer',
                                                    rankingMode === 'general'
                                                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 shadow'
                                                        : 'text-slate-400 hover:text-white'
                                                )}
                                            >
                                                🔥 Forme Générale ({inFormRanking.length})
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setRankingMode('meribel')}
                                                className={clsx(
                                                    'px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer',
                                                    rankingMode === 'meribel'
                                                        ? 'bg-gradient-to-r from-cyan-400 to-sky-500 text-slate-950 shadow'
                                                        : 'text-slate-400 hover:text-white'
                                                )}
                                            >
                                                🏔️ Spécial Méribel ({analysis.meribelRanking.length})
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                {rankingMode === 'general' ? (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead className="bg-white/5 border-b border-white/10 text-xs uppercase text-slate-400 tracking-wider">
                                                <tr>
                                                    <th className="p-4 text-center w-14">#</th>
                                                    <th className="p-4">Athlète & Profil IA</th>
                                                    <th className="p-4 w-44">Forme Actuelle</th>
                                                    <th className="p-4 text-center">Tendance</th>
                                                    <th className="hidden md:table-cell p-4 text-center">Évol. Tir</th>
                                                    <th className="hidden md:table-cell p-4 text-center">Évol. Ski</th>
                                                    <th className="hidden lg:table-cell p-4">5 Dernières Courses</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5 text-sm">
                                                {inFormRanking.map((p, idx) => (
                                                    <tr
                                                        key={p.id}
                                                        onClick={() => navigate(`/competitors/${p.id}`)}
                                                        className="hover:bg-white/10 transition-colors cursor-pointer group"
                                                    >
                                                        <td className="p-4 text-center font-black">
                                                            <span className={clsx(
                                                                'inline-flex items-center justify-center w-8 h-8 rounded-xl text-sm',
                                                                idx === 0 ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                                                                    : idx === 1 ? 'bg-slate-300/20 text-slate-200 border border-slate-300/30'
                                                                        : idx === 2 ? 'bg-amber-700/25 text-amber-400 border border-amber-600/30'
                                                                            : 'bg-white/5 text-slate-400'
                                                            )}>
                                                                {idx + 1}
                                                            </span>
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span className="font-black text-base text-white group-hover:text-violet-300 transition-colors">
                                                                    {p.firstName}
                                                                </span>
                                                                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white/5 text-slate-300 border border-white/10">
                                                                    {p.archetypeEmoji} {p.archetype}
                                                                </span>
                                                                {p.formSource === 'meribel_fallback' && (
                                                                    <span
                                                                        title="Athlète ayant couru uniquement à Méribel : forme déduite face aux adversaires"
                                                                        className="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-400/30"
                                                                    >
                                                                        🏔️ Via Méribel
                                                                    </span>
                                                                )}
                                                                {p.isRecentlyActive && (
                                                                    <span className="w-2 h-2 rounded-full bg-emerald-400" title="Actif récemment" />
                                                                )}
                                                            </div>
                                                            <div className="text-xs text-slate-400 mt-1 line-clamp-1">
                                                                {p.aiSummary}
                                                            </div>
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex items-center justify-between text-xs mb-1">
                                                                <span className="font-black text-white font-mono text-sm">{p.formScore}</span>
                                                                <span className="text-slate-500">Carrière {p.careerPowerRating}</span>
                                                            </div>
                                                            <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                                                                <div
                                                                    className="h-full rounded-full bg-gradient-to-r from-violet-500 via-cyan-400 to-emerald-400"
                                                                    style={{ width: `${p.formScore}%` }}
                                                                />
                                                            </div>
                                                        </td>
                                                        <td className="p-4 text-center">
                                                            <TrendBadge status={p.trendStatus} score={p.overallTrendScore} />
                                                        </td>
                                                        <td className="hidden md:table-cell p-4 text-center font-mono font-bold">
                                                            <span className={clsx(
                                                                p.shootingDelta >= 3 ? 'text-emerald-400' : p.shootingDelta <= -3 ? 'text-rose-400' : 'text-slate-400'
                                                            )}>
                                                                {formatDelta(p.shootingDelta)}
                                                            </span>
                                                            <div className="text-[11px] text-slate-500 font-normal">
                                                                {p.recentShootingAcc.toFixed(0)}% récent
                                                            </div>
                                                        </td>
                                                        <td className="hidden md:table-cell p-4 text-center font-mono font-bold">
                                                            <span className={clsx(
                                                                p.skiDelta >= 2 ? 'text-cyan-400' : p.skiDelta <= -2 ? 'text-rose-400' : 'text-slate-400'
                                                            )}>
                                                                {formatDelta(p.skiDelta)}
                                                            </span>
                                                            <div className="text-[11px] text-slate-500 font-normal">
                                                                Idx {p.recentSkiIndex.toFixed(0)}
                                                            </div>
                                                        </td>
                                                        <td className="hidden lg:table-cell p-4">
                                                            <div className="flex items-center gap-1.5">
                                                                {p.recentHistory.slice(-5).map((h, i) => (
                                                                    <span
                                                                        key={i}
                                                                        title={`${h.year} • ${h.eventName} (${h.location}) : #${h.rank}/${h.participants}`}
                                                                        className={clsx(
                                                                            'px-2 py-1 rounded-lg text-[11px] font-black font-mono border',
                                                                            h.rank === 1
                                                                                ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40'
                                                                                : h.rank <= 3
                                                                                    ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                                                                                    : 'bg-white/5 text-slate-400 border-white/10'
                                                                        )}
                                                                    >
                                                                        #{h.rank}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                ) : analysis.meribelRanking.length === 0 ? (
                                    <div className="p-10 text-center text-slate-400 text-sm">
                                        Aucune course officielle enregistrée à Méribel pour le moment.
                                    </div>
                                ) : (
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead className="bg-cyan-500/10 border-b border-cyan-500/20 text-xs uppercase text-cyan-200/80 tracking-wider">
                                                <tr>
                                                    <th className="p-4 text-center w-14">#</th>
                                                    <th className="p-4">Biathlète & Bilan Méribel</th>
                                                    <th className="p-4 w-48">Indice IA Méribel</th>
                                                    <th className="p-4 text-center">Tendance</th>
                                                    <th className="hidden md:table-cell p-4 text-center">Tir Debout</th>
                                                    <th className="hidden md:table-cell p-4 text-center">Indice Ski</th>
                                                    <th className="hidden lg:table-cell p-4 text-center">Courses / Saisons</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5 text-sm">
                                                {analysis.meribelRanking.map((m, idx) => (
                                                    <tr
                                                        key={m.id}
                                                        onClick={() => navigate(`/competitors/${m.id}`)}
                                                        className="hover:bg-cyan-500/10 transition-colors cursor-pointer group"
                                                    >
                                                        <td className="p-4 text-center font-black">
                                                            <span className={clsx(
                                                                'inline-flex items-center justify-center w-8 h-8 rounded-xl text-sm',
                                                                idx === 0 ? 'bg-cyan-400/25 text-cyan-200 border border-cyan-400/50'
                                                                    : idx === 1 ? 'bg-slate-300/20 text-slate-200 border border-slate-300/30'
                                                                        : idx === 2 ? 'bg-amber-600/25 text-amber-300 border border-amber-500/40'
                                                                            : 'bg-white/5 text-slate-400'
                                                            )}>
                                                                {idx + 1}
                                                            </span>
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex items-center gap-2">
                                                                <span className="font-black text-base text-white group-hover:text-cyan-300 transition-colors">
                                                                    {m.firstName}
                                                                </span>
                                                                {m.wins > 0 && (
                                                                    <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-yellow-500/20 text-yellow-300 border border-yellow-500/35">
                                                                        🏆 {m.wins} vict.
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="text-xs text-slate-400 mt-0.5 line-clamp-1">
                                                                {m.summary}
                                                            </div>
                                                        </td>
                                                        <td className="p-4">
                                                            <div className="flex items-center justify-between text-xs mb-1">
                                                                <span className="font-black text-cyan-200 font-mono text-base">{m.meribelIndex}/100</span>
                                                                <span className="text-slate-500">Pct {m.avgPercentile.toFixed(0)}%</span>
                                                            </div>
                                                            <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                                                                <div
                                                                    className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-300 to-emerald-400"
                                                                    style={{ width: `${m.meribelIndex}%` }}
                                                                />
                                                            </div>
                                                        </td>
                                                        <td className="p-4 text-center">
                                                            <TrendBadge status={m.trendStatus} score={m.trendDelta} />
                                                        </td>
                                                        <td className="hidden md:table-cell p-4 text-center font-mono font-bold text-emerald-300">
                                                            {m.standAcc.toFixed(1)}%
                                                            <div className="text-[10px] text-slate-500 font-normal">100% Debout</div>
                                                        </td>
                                                        <td className="hidden md:table-cell p-4 text-center font-mono font-bold text-cyan-300">
                                                            {m.skiIndex.toFixed(1)}
                                                            <div className="text-[10px] text-slate-500 font-normal">Réf. 100</div>
                                                        </td>
                                                        <td className="hidden lg:table-cell p-4 text-center font-mono text-xs text-slate-300">
                                                            <span className="font-black text-white">{m.racesCount}</span> course{m.racesCount > 1 ? 's' : ''}
                                                            <div className="text-[10px] text-slate-500">
                                                                {m.distinctYears} saison{m.distinctYears > 1 ? 's' : ''} ({m.years.join(', ')})
                                                            </div>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* ==================== TAB 2: RACE PREDICTOR ==================== */}
                    {activeTab === 'predictor' && (
                        <div className="space-y-8">
                            {/* Configuration Panel */}
                            <div className="glass-panel p-6 rounded-3xl border border-white/10 bg-slate-900/60 space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {/* Location selector */}
                                    <div className="space-y-2.5">
                                        <div className="text-xs font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                                            <MapPin className="w-4 h-4" />
                                            1. Choisir le Site de la Course
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {analysis.availableLocations.map(loc => (
                                                <button
                                                    key={loc}
                                                    type="button"
                                                    onClick={() => setPredLocation(loc)}
                                                    className={clsx(
                                                        'px-4 py-2 rounded-xl text-sm font-bold transition-all',
                                                        effectivePredLoc === loc
                                                            ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/25'
                                                            : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                                                    )}
                                                >
                                                    {loc}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Discipline selector */}
                                    <div className="space-y-2.5">
                                        <div className="text-xs font-bold uppercase tracking-wider text-purple-400 flex items-center gap-2">
                                            <Zap className="w-4 h-4" />
                                            2. Choisir le Format d'Épreuve
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {predAvailableTypes.map(t => (
                                                <button
                                                    key={t}
                                                    type="button"
                                                    onClick={() => setPredType(t)}
                                                    className={clsx(
                                                        'px-4 py-2 rounded-xl text-sm font-bold transition-all',
                                                        effectivePredType === t
                                                            ? 'bg-purple-500 text-white shadow-lg shadow-purple-500/25'
                                                            : 'bg-white/5 text-slate-300 hover:bg-white/10 border border-white/10'
                                                    )}
                                                >
                                                    {DISCIPLINE_LABELS[t]}
                                                </button>
                                            ))}
                                        </div>
                                        {predIsMeribel && (
                                            <div className="text-[11px] text-cyan-300/90 font-semibold flex items-center gap-1.5">
                                                <Mountain className="w-3.5 h-3.5 shrink-0" />
                                                <span>
                                                    Modèle 100% exclusif Méribel (multi-saisons ·{' '}
                                                    {effectivePredType === 'short_individual'
                                                        ? 'Individuel Court C-D-C-D · +15s/faute · Petit tour'
                                                        : effectivePredType === 'short_sprint'
                                                            ? 'Sprint Court C-D · Tours de pénalité · Petit tour'
                                                            : 'Grand tour · Tir debout uniquement'}
                                                    )
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Interactive Start List */}
                                <div className="pt-5 border-t border-white/10 space-y-3">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <div className="text-xs font-bold uppercase tracking-wider text-violet-300 flex items-center gap-2">
                                            <Users className="w-4 h-4" />
                                            3. Athlètes au Départ ({activeParticipants.length} sélectionnés)
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedStartList(predPool.slice(0, 6).map(p => p.id))}
                                                className="px-3 py-1 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                                            >
                                                {predIsMeribel ? 'Top 6 Méribel' : 'Top 6 en forme'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const activeIds = predPool.filter(p => p.isRecentlyActive).map(p => p.id);
                                                    setSelectedStartList(activeIds.length >= 2 ? activeIds : defaultParticipants);
                                                }}
                                                className="px-3 py-1 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                                            >
                                                Actifs récents
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setSelectedStartList(predPool.map(p => p.id))}
                                                className="px-3 py-1 rounded-lg text-xs font-bold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10"
                                            >
                                                Tous ({predPool.length})
                                            </button>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {predPool.map(p => {
                                            const checked = activeParticipants.includes(p.id);
                                            return (
                                                <button
                                                    key={p.id}
                                                    type="button"
                                                    onClick={() => toggleParticipant(p.id)}
                                                    className={clsx(
                                                        'px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 border',
                                                        checked
                                                            ? 'bg-violet-500/25 text-white border-violet-400/50'
                                                            : 'bg-white/5 text-slate-500 border-white/5 hover:text-slate-300'
                                                    )}
                                                >
                                                    {checked && <Check className="w-3.5 h-3.5 text-violet-300" />}
                                                    <span>{p.firstName}</span>
                                                    {predIsMeribel && p.meribelIndex !== null && (
                                                        <span className="text-[10px] font-mono text-cyan-300/80">M{p.meribelIndex}</span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* Predicted Podium Top 3 */}
                            {racePredictions.length > 0 && (
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
                                    {[1, 0, 2].map(pos => {
                                        const item = racePredictions[pos];
                                        if (!item) return null;
                                        const isFirst = pos === 0;
                                        const isSecond = pos === 1;

                                        return (
                                            <div
                                                key={item.competitorId}
                                                onClick={() => navigate(`/competitors/${item.competitorId}`)}
                                                className={clsx(
                                                    'glass-panel p-6 rounded-3xl border cursor-pointer hover:scale-[1.02] transition-all group',
                                                    isFirst
                                                        ? 'order-1 md:order-2 border-yellow-500/50 border-t-4 border-t-yellow-400 bg-gradient-to-b from-yellow-500/20 via-slate-900/90 to-slate-950 shadow-2xl shadow-yellow-500/10 md:-translate-y-2'
                                                        : isSecond
                                                            ? 'order-2 md:order-1 border-slate-300/30 border-t-4 border-t-slate-300 bg-gradient-to-b from-slate-300/10 via-slate-900/80 to-slate-950'
                                                            : 'order-3 border-amber-700/35 border-t-4 border-t-amber-600 bg-gradient-to-b from-amber-700/10 via-slate-900/80 to-slate-950'
                                                )}
                                            >
                                                <div className="flex items-center justify-between mb-3">
                                                    <span className={clsx(
                                                        'px-3 py-1 rounded-full text-xs font-black uppercase',
                                                        isFirst ? 'bg-yellow-500 text-slate-950' : isSecond ? 'bg-slate-300 text-slate-950' : 'bg-amber-700 text-white'
                                                    )}>
                                                        #{pos + 1} Prédit
                                                    </span>
                                                    <span className="text-xs font-bold text-slate-400">{item.verdict}</span>
                                                </div>

                                                <div className="text-center my-4">
                                                    <h3 className="text-2xl md:text-3xl font-black text-white group-hover:text-violet-300 transition-colors">
                                                        {item.firstName}
                                                    </h3>
                                                    <div className={clsx(
                                                        'text-4xl font-black font-mono mt-2',
                                                        isFirst ? 'text-yellow-400' : isSecond ? 'text-slate-200' : 'text-amber-500'
                                                    )}>
                                                        {item.winProb}%
                                                    </div>
                                                    <div className="text-xs text-slate-400 uppercase font-semibold">Probabilité de victoire</div>
                                                </div>

                                                <div className="grid grid-cols-3 gap-2 pt-4 border-t border-white/10 text-center text-xs">
                                                    <div>
                                                        <div className="text-slate-500">Podium</div>
                                                        <div className="font-black text-emerald-400 text-sm">{item.podiumProb}%</div>
                                                    </div>
                                                    <div>
                                                        <div className="text-slate-500">Chrono</div>
                                                        <div className="font-mono font-bold text-cyan-300 text-sm">{formatMs(item.predictedTotalMs)}</div>
                                                    </div>
                                                    <div>
                                                        <div className="text-slate-500">Fautes</div>
                                                        <div className="font-mono font-bold text-white text-sm">{item.predictedErrors}/{item.totalShots}</div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Full Simulation Table */}
                            <div className="glass-panel rounded-3xl overflow-hidden border border-white/10 bg-slate-900/60">
                                <div className="p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <h2 className="text-xl font-black text-white flex items-center gap-2.5">
                                        <Sparkles className="w-5 h-5 text-violet-400" />
                                        Simulation Complète — {DISCIPLINE_LABELS[predType]} à {effectivePredLoc}
                                    </h2>
                                    <span className="text-xs text-slate-400">
                                        5 000 simulations Monte Carlo (multi-saisons plafonné, normalisation piste, affinité site, endurance, H2H &amp; tir Beta-Binomial)
                                    </span>
                                </div>
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-sm">
                                        <thead className="bg-white/5 border-b border-white/10 text-xs uppercase text-slate-400">
                                            <tr>
                                                <th className="p-4 text-center w-12">#</th>
                                                <th className="p-4">Athlète</th>
                                                <th className="p-4 w-48">Prob. Victoire</th>
                                                <th className="p-4 text-center">Prob. Podium</th>
                                                <th className="p-4 text-right">Chrono Prédit</th>
                                                <th className="hidden md:table-cell p-4 text-right">Temps Ski</th>
                                                <th className="p-4 text-center">Fautes Préd.</th>
                                                <th className="hidden sm:table-cell p-4 text-center">Confiance</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {racePredictions.map((rp, idx) => (
                                                <tr
                                                    key={rp.competitorId}
                                                    onClick={() => navigate(`/competitors/${rp.competitorId}`)}
                                                    className="hover:bg-white/10 transition-colors cursor-pointer group"
                                                >
                                                    <td className="p-4 text-center font-black text-slate-400">{idx + 1}</td>
                                                    <td className="p-4">
                                                        <div className="font-bold text-base text-white group-hover:text-violet-300 transition-colors">
                                                            {rp.firstName}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500">
                                                            {rp.verdict} • {rp.siteRacesCount} course{rp.siteRacesCount > 1 ? 's' : ''} ici • Tir C{rp.predictedProneAcc.toFixed(0)}%/D{rp.predictedStandAcc.toFixed(0)}% • SF {rp.cleanShootProb.toFixed(0)}%
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="flex items-center justify-between text-xs mb-1">
                                                            <span className="font-black text-yellow-400 font-mono">{rp.winProb}%</span>
                                                        </div>
                                                        <div className="w-full h-2 rounded-full bg-white/5 overflow-hidden">
                                                            <div
                                                                className="h-full rounded-full bg-gradient-to-r from-yellow-400 to-amber-500"
                                                                style={{ width: `${Math.max(2, rp.winProb)}%` }}
                                                            />
                                                        </div>
                                                    </td>
                                                    <td className="p-4 text-center font-mono font-bold text-emerald-400">
                                                        {rp.podiumProb}%
                                                    </td>
                                                    <td className="p-4 text-right font-mono font-black text-cyan-300">
                                                        {formatMs(rp.predictedTotalMs)}
                                                    </td>
                                                    <td className="hidden md:table-cell p-4 text-right font-mono text-slate-300">
                                                        {formatMs(rp.predictedSkiMs)}
                                                    </td>
                                                    <td className="p-4 text-center font-mono text-slate-200">
                                                        {rp.predictedErrors} <span className="text-slate-500 text-xs">/ {rp.totalShots}</span>
                                                    </td>
                                                    <td className="hidden sm:table-cell p-4 text-center">
                                                        <span className={clsx(
                                                            'px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
                                                            rp.confidence === 'Élevée'
                                                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                                                : rp.confidence === 'Moyenne'
                                                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                                                    : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
                                                        )}>
                                                            {rp.confidence}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ==================== TAB 3: FASTEST BY SITE ==================== */}
                    {activeTab === 'sites' && (
                        <div className="space-y-8">
                            {analysis.sitePredictions.map(site => (
                                <div key={site.location} className="glass-panel p-6 md:p-8 rounded-3xl border border-white/10 bg-slate-900/50 space-y-6">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                                        <div className="flex items-center gap-3">
                                            <div className="p-3 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-400">
                                                <MapPin className="w-6 h-6" />
                                            </div>
                                            <div>
                                                <h2 className="text-2xl font-black text-white">{site.location}</h2>
                                                <p className="text-xs text-slate-400">
                                                    {site.eventsCount} événement{site.eventsCount > 1 ? 's' : ''} enregistré{site.eventsCount > 1 ? 's' : ''} • Format principal : {DISCIPLINE_LABELS[site.dominantType] || site.dominantType}
                                                </p>
                                            </div>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setPredLocation(site.location);
                                                setPredType(site.dominantType);
                                                setActiveTab('predictor');
                                            }}
                                            className="px-4 py-2 rounded-xl text-xs font-bold bg-violet-500/20 hover:bg-violet-500/30 text-violet-200 border border-violet-400/30 transition-all self-start sm:self-auto"
                                        >
                                            Simuler une course ici →
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                                        {/* Fastest Skiers */}
                                        <div className="p-5 rounded-2xl bg-cyan-500/5 border border-cyan-500/20 space-y-3">
                                            <h3 className="font-bold text-cyan-300 flex items-center gap-2 text-sm uppercase tracking-wider">
                                                <Snowflake className="w-4 h-4" />
                                                Plus Rapides sur les Skis (Tour prédit)
                                            </h3>
                                            <div className="space-y-2">
                                                {site.fastestSkiers.slice(0, 5).map((s, idx) => (
                                                    <div
                                                        key={s.competitorId}
                                                        onClick={() => navigate(`/competitors/${s.competitorId}`)}
                                                        className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="font-black text-xs text-slate-400 w-4">{idx + 1}</span>
                                                            <div>
                                                                <div className="font-bold text-white text-sm">{s.firstName}</div>
                                                                <div className="text-[10px] text-slate-500">
                                                                    {s.siteRaces > 0 ? `${s.siteRaces} courses ici` : 'Extrapolé'} • Ski {formatDelta(s.skiDelta)}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="text-right">
                                                            <div className="font-mono font-black text-cyan-300 text-sm">{formatMs(s.predictedLapMs)}</div>
                                                            {s.bestRecordedLapMs && (
                                                                <div className="text-[10px] text-slate-500 font-mono">Rec. {formatMs(s.bestRecordedLapMs)}</div>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Fastest Overall */}
                                        <div className="p-5 rounded-2xl bg-amber-500/5 border border-amber-500/20 space-y-3">
                                            <h3 className="font-bold text-amber-300 flex items-center gap-2 text-sm uppercase tracking-wider">
                                                <Trophy className="w-4 h-4" />
                                                Favoris Chrono Global ({DISCIPLINE_LABELS[site.dominantType] || site.dominantType})
                                            </h3>
                                            <div className="space-y-2">
                                                {site.fastestOverall.slice(0, 5).map((s, idx) => (
                                                    <div
                                                        key={s.competitorId}
                                                        onClick={() => navigate(`/competitors/${s.competitorId}`)}
                                                        className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="font-black text-xs text-slate-400 w-4">{idx + 1}</span>
                                                            <div>
                                                                <div className="font-bold text-white text-sm">{s.firstName}</div>
                                                                <div className="text-[10px] text-slate-500">
                                                                    Victoire : {s.winProb}% • Tir {s.shootingAcc.toFixed(0)}%
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="font-mono font-black text-amber-300 text-sm">
                                                            {formatMs(s.predictedTotalMs)}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>

                                        {/* Best Shooters on Site */}
                                        <div className="p-5 rounded-2xl bg-emerald-500/5 border border-emerald-500/20 space-y-3">
                                            <h3 className="font-bold text-emerald-300 flex items-center gap-2 text-sm uppercase tracking-wider">
                                                <Target className="w-4 h-4" />
                                                Meilleurs Tireurs Attendus
                                            </h3>
                                            <div className="space-y-2">
                                                {site.bestShootersOnSite.slice(0, 5).map((s, idx) => (
                                                    <div
                                                        key={s.competitorId}
                                                        onClick={() => navigate(`/competitors/${s.competitorId}`)}
                                                        className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                                                    >
                                                        <div className="flex items-center gap-2.5">
                                                            <span className="font-black text-xs text-slate-400 w-4">{idx + 1}</span>
                                                            <div>
                                                                <div className="font-bold text-white text-sm">{s.firstName}</div>
                                                                <div className="text-[10px] text-slate-500">
                                                                    Tendance tir {formatDelta(s.shootingDelta)}
                                                                </div>
                                                            </div>
                                                        </div>
                                                        <div className="font-mono font-black text-emerald-400 text-sm">
                                                            {s.predictedAcc.toFixed(1)}%
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* ==================== TAB 4: PROGRESSIONS & REGRESSIONS ==================== */}
                    {activeTab === 'trends' && (
                        <div className="space-y-8">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {/* Top Shooting Progressions */}
                                <div className="glass-panel p-6 rounded-3xl border border-emerald-500/25 bg-emerald-500/5 space-y-4">
                                    <h2 className="text-xl font-black text-emerald-300 flex items-center gap-2.5">
                                        <Target className="w-5 h-5" />
                                        Grosses Progressions au Tir
                                    </h2>
                                    <p className="text-xs text-slate-400">Comparaison précision récente vs début de carrière (athlètes multi-saisons).</p>
                                    <div className="space-y-2.5">
                                        {analysis.topProgressionsShooting.slice(0, 6).map((p, idx) => (
                                            <div
                                                key={p.id}
                                                onClick={() => navigate(`/competitors/${p.id}`)}
                                                className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900/60 hover:bg-white/10 border border-white/5 cursor-pointer transition-all"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <span className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-300 font-black text-xs flex items-center justify-center">
                                                        {idx + 1}
                                                    </span>
                                                    <div>
                                                        <div className="font-bold text-white">{p.firstName}</div>
                                                        <div className="text-xs text-slate-400">
                                                            {p.careerShootingAcc.toFixed(0)}% → <strong className="text-emerald-300">{p.recentShootingAcc.toFixed(0)}%</strong> • Couché {formatDelta(p.proneDelta)} / Debout {formatDelta(p.standDelta)}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="font-mono font-black text-lg text-emerald-400">
                                                    {formatDelta(p.shootingDelta)}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Top Ski Progressions */}
                                <div className="glass-panel p-6 rounded-3xl border border-cyan-500/25 bg-cyan-500/5 space-y-4">
                                    <h2 className="text-xl font-black text-cyan-300 flex items-center gap-2.5">
                                        <Snowflake className="w-5 h-5" />
                                        Grosses Progressions en Ski / Course
                                    </h2>
                                    <p className="text-xs text-slate-400">Évolution de la vitesse au tour normalisée par rapport à la difficulté des sites.</p>
                                    <div className="space-y-2.5">
                                        {analysis.topProgressionsSki.slice(0, 6).map((p, idx) => (
                                            <div
                                                key={p.id}
                                                onClick={() => navigate(`/competitors/${p.id}`)}
                                                className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900/60 hover:bg-white/10 border border-white/5 cursor-pointer transition-all"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <span className="w-7 h-7 rounded-lg bg-cyan-500/20 text-cyan-300 font-black text-xs flex items-center justify-center">
                                                        {idx + 1}
                                                    </span>
                                                    <div>
                                                        <div className="font-bold text-white">{p.firstName}</div>
                                                        <div className="text-xs text-slate-400">
                                                            Indice ski : {p.careerSkiIndex.toFixed(1)} → <strong className="text-cyan-300">{p.recentSkiIndex.toFixed(1)}</strong> ({p.totalRaces} courses)
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="font-mono font-black text-lg text-cyan-400">
                                                    {formatDelta(p.skiDelta)}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Regressions / Alerts */}
                                <div className="glass-panel p-6 rounded-3xl border border-rose-500/25 bg-rose-500/5 space-y-4">
                                    <h2 className="text-xl font-black text-rose-300 flex items-center gap-2.5">
                                        <AlertTriangle className="w-5 h-5" />
                                        En Régression / Points à Travailler
                                    </h2>
                                    <p className="text-xs text-slate-400">Athlètes en baisse sur leurs courses récentes par rapport à leur historique.</p>
                                    <div className="space-y-2.5">
                                        {analysis.regressions.slice(0, 6).map((p, idx) => (
                                            <div
                                                key={p.id}
                                                onClick={() => navigate(`/competitors/${p.id}`)}
                                                className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900/60 hover:bg-white/10 border border-white/5 cursor-pointer transition-all"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <span className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-300 font-black text-xs flex items-center justify-center">
                                                        {idx + 1}
                                                    </span>
                                                    <div>
                                                        <div className="font-bold text-white">{p.firstName}</div>
                                                        <div className="text-xs text-slate-400">
                                                            Tir {formatDelta(p.shootingDelta)} • Ski {formatDelta(p.skiDelta)} • Dernière saison : {p.lastYear}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="font-mono font-black text-base text-rose-400">
                                                    {p.overallTrendScore > 0 ? '+' : ''}{p.overallTrendScore.toFixed(1)}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Most Consistent */}
                                <div className="glass-panel p-6 rounded-3xl border border-blue-500/25 bg-blue-500/5 space-y-4">
                                    <h2 className="text-xl font-black text-blue-300 flex items-center gap-2.5">
                                        <ShieldCheck className="w-5 h-5" />
                                        Les Plus Réguliers (Métronomes)
                                    </h2>
                                    <p className="text-xs text-slate-400">Athlètes avec la plus faible dispersion de performances au fil des saisons (≥ 4 courses).</p>
                                    <div className="space-y-2.5">
                                        {analysis.mostConsistent.slice(0, 6).map((p, idx) => (
                                            <div
                                                key={p.id}
                                                onClick={() => navigate(`/competitors/${p.id}`)}
                                                className="flex items-center justify-between p-3.5 rounded-2xl bg-slate-900/60 hover:bg-white/10 border border-white/5 cursor-pointer transition-all"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <span className="w-7 h-7 rounded-lg bg-blue-500/20 text-blue-300 font-black text-xs flex items-center justify-center">
                                                        {idx + 1}
                                                    </span>
                                                    <div>
                                                        <div className="font-bold text-white">{p.firstName}</div>
                                                        <div className="text-xs text-slate-400">
                                                            {p.totalRaces} courses sur {p.distinctYears} saisons • Forme {p.formScore}/100
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="font-mono font-black text-lg text-blue-400">
                                                    {p.consistencyScore}/100
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* ==================== TAB 5: DUEL 1 VS 1 ==================== */}
                    {activeTab === 'duel' && effectiveDuelA && effectiveDuelB && duelResult && (
                        <div className="space-y-8">
                            {/* Duel Selectors */}
                            <div className="glass-panel p-6 rounded-3xl border border-white/10 bg-slate-900/60 grid grid-cols-1 md:grid-cols-4 gap-4">
                                <div>
                                    <label className="block text-xs font-bold uppercase text-cyan-400 mb-1.5">Athlète A</label>
                                    <select
                                        value={effectiveDuelA.id}
                                        onChange={e => setDuelAId(Number(e.target.value))}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/10 text-white font-bold focus:outline-none focus:border-cyan-400"
                                    >
                                        {duelPool.map(p => (
                                            <option key={p.id} value={p.id}>{p.firstName}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase text-amber-400 mb-1.5">Athlète B</label>
                                    <select
                                        value={effectiveDuelB.id}
                                        onChange={e => setDuelBId(Number(e.target.value))}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/10 text-white font-bold focus:outline-none focus:border-amber-400"
                                    >
                                        {duelPool.filter(p => p.id !== effectiveDuelA.id).map(p => (
                                            <option key={p.id} value={p.id}>{p.firstName}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase text-slate-400 mb-1.5">Lieu</label>
                                    <select
                                        value={effectiveDuelLoc}
                                        onChange={e => setDuelLocation(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/10 text-white font-bold focus:outline-none focus:border-violet-400"
                                    >
                                        {analysis.availableLocations.map(loc => (
                                            <option key={loc} value={loc}>{loc}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold uppercase text-slate-400 mb-1.5">Format</label>
                                    <select
                                        value={effectiveDuelType}
                                        onChange={e => setDuelType(e.target.value)}
                                        className="w-full px-3.5 py-2.5 rounded-xl bg-slate-800 border border-white/10 text-white font-bold focus:outline-none focus:border-violet-400"
                                    >
                                        {duelAvailableTypes.map(t => (
                                            <option key={t} value={t}>{DISCIPLINE_LABELS[t]}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {/* Duel Result Banner */}
                            <div className="glass-panel p-6 md:p-8 rounded-3xl border border-violet-500/30 bg-gradient-to-br from-cyan-500/10 via-slate-900/90 to-amber-500/10 space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-3 items-center gap-6 text-center">
                                    <div
                                        onClick={() => navigate(`/competitors/${duelResult.a.id}`)}
                                        className="cursor-pointer group"
                                    >
                                        <div className="text-3xl md:text-4xl font-black text-cyan-300 group-hover:text-white transition-colors">
                                            {duelResult.a.firstName}
                                        </div>
                                        <div className="text-xs text-slate-400 mt-1">{duelResult.a.archetypeEmoji} {duelResult.a.archetype}</div>
                                        <div className="text-5xl font-black font-mono text-white mt-3">{duelResult.aWinProb}%</div>
                                        <div className="text-xs text-cyan-300 font-mono mt-1">
                                            {formatMs(duelResult.aPredictedTotalMs)} • {duelResult.aPredictedErrors} fautes
                                        </div>
                                    </div>

                                    <div className="flex flex-col items-center justify-center">
                                        <div className="w-16 h-16 rounded-full bg-white/10 border border-white/20 flex items-center justify-center">
                                            <Swords className="w-8 h-8 text-violet-300" />
                                        </div>
                                        <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mt-2">
                                            {DISCIPLINE_LABELS[duelResult.type]} • {duelResult.location}
                                        </div>
                                    </div>

                                    <div
                                        onClick={() => navigate(`/competitors/${duelResult.b.id}`)}
                                        className="cursor-pointer group"
                                    >
                                        <div className="text-3xl md:text-4xl font-black text-amber-300 group-hover:text-white transition-colors">
                                            {duelResult.b.firstName}
                                        </div>
                                        <div className="text-xs text-slate-400 mt-1">{duelResult.b.archetypeEmoji} {duelResult.b.archetype}</div>
                                        <div className="text-5xl font-black font-mono text-white mt-3">{duelResult.bWinProb}%</div>
                                        <div className="text-xs text-amber-300 font-mono mt-1">
                                            {formatMs(duelResult.bPredictedTotalMs)} • {duelResult.bPredictedErrors} fautes
                                        </div>
                                    </div>
                                </div>

                                {/* Probability Tug-of-War Bar */}
                                <div className="w-full h-4 rounded-full bg-slate-800 overflow-hidden flex">
                                    <div
                                        className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
                                        style={{ width: `${duelResult.aWinProb}%` }}
                                    />
                                    <div
                                        className="h-full bg-gradient-to-r from-amber-500 to-yellow-400 transition-all duration-500"
                                        style={{ width: `${duelResult.bWinProb}%` }}
                                    />
                                </div>

                                {/* Head-to-Head Comparison Metrics */}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                                    <DuelMetricBox
                                        label="Avantage Ski"
                                        winnerName={duelResult.skiAdvantage.winnerId === duelResult.a.id ? duelResult.a.firstName : duelResult.b.firstName}
                                        value={`-${duelResult.skiAdvantage.diffSec}s estimées`}
                                        isA={duelResult.skiAdvantage.winnerId === duelResult.a.id}
                                    />
                                    <DuelMetricBox
                                        label="Avantage Tir sur ce Site"
                                        winnerName={duelResult.shootAdvantage.winnerId === duelResult.a.id ? duelResult.a.firstName : duelResult.b.firstName}
                                        value={`+${duelResult.shootAdvantage.diffPct}% précision`}
                                        isA={duelResult.shootAdvantage.winnerId === duelResult.a.id}
                                    />
                                    <DuelMetricBox
                                        label={duelResult.h2hRecord.total > 0 ? 'Face-à-Face Direct (H2H)' : 'Avantage Forme IA'}
                                        winnerName={
                                            duelResult.h2hRecord.total > 0
                                                ? (duelResult.h2hRecord.aWins >= duelResult.h2hRecord.bWins ? duelResult.a.firstName : duelResult.b.firstName)
                                                : (duelResult.formAdvantage.winnerId === duelResult.a.id ? duelResult.a.firstName : duelResult.b.firstName)
                                        }
                                        value={
                                            duelResult.h2hRecord.total > 0
                                                ? `${duelResult.h2hRecord.aWins} – ${duelResult.h2hRecord.bWins} (${duelResult.h2hRecord.total} duels)`
                                                : `+${duelResult.formAdvantage.diffPts} pts forme`
                                        }
                                        isA={
                                            duelResult.h2hRecord.total > 0
                                                ? duelResult.h2hRecord.aWins >= duelResult.h2hRecord.bWins
                                                : duelResult.formAdvantage.winnerId === duelResult.a.id
                                        }
                                    />
                                </div>

                                {/* AI X-Factor */}
                                <div className="p-4 rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-start gap-3">
                                    <Activity className="w-5 h-5 text-violet-300 shrink-0 mt-0.5" />
                                    <div>
                                        <div className="text-xs font-black uppercase tracking-wider text-violet-300">Analyse & Facteur X IA</div>
                                        <p className="text-sm text-slate-200 mt-0.5">{duelResult.xFactor}</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </>
            )}

            {/* ==================== TAB 6: VIRTUAL AI TOURNAMENT ==================== */}
            {activeTab === 'tournament' && (
                <AiVirtualTournamentTab
                    profiles={analysis.allProfiles}
                    enrichedRaces={enrichedRaces}
                    availableLocations={analysis.availableLocations}
                />
            )}
        </div>
    );
};

const HighlightCard = ({
    badge,
    title,
    metric,
    subtitle,
    detail,
    accent,
    onClick,
}: {
    badge: string;
    title: string;
    metric: string;
    subtitle: string;
    detail: string;
    accent: 'amber' | 'emerald' | 'cyan' | 'violet' | 'blue' | 'rose';
    onClick: () => void;
}) => {
    const styles: Record<string, { border: string; metricText: string; badgeBg: string }> = {
        amber: { border: 'border-amber-500/35 from-amber-500/15', metricText: 'text-amber-300', badgeBg: 'bg-amber-500/20 text-amber-200' },
        emerald: { border: 'border-emerald-500/35 from-emerald-500/15', metricText: 'text-emerald-300', badgeBg: 'bg-emerald-500/20 text-emerald-200' },
        cyan: { border: 'border-cyan-500/35 from-cyan-500/15', metricText: 'text-cyan-300', badgeBg: 'bg-cyan-500/20 text-cyan-200' },
        violet: { border: 'border-violet-500/35 from-violet-500/15', metricText: 'text-violet-300', badgeBg: 'bg-violet-500/20 text-violet-200' },
        blue: { border: 'border-blue-500/35 from-blue-500/15', metricText: 'text-blue-300', badgeBg: 'bg-blue-500/20 text-blue-200' },
        rose: { border: 'border-rose-500/35 from-rose-500/15', metricText: 'text-rose-300', badgeBg: 'bg-rose-500/20 text-rose-200' },
    };
    const s = styles[accent];

    return (
        <div
            onClick={onClick}
            className={clsx(
                'p-5 rounded-3xl border bg-gradient-to-br via-slate-900/80 to-slate-950/90 hover:scale-[1.02] transition-all cursor-pointer group flex flex-col justify-between',
                s.border
            )}
        >
            <div>
                <span className={clsx('inline-block px-2.5 py-1 rounded-full text-[11px] font-black uppercase tracking-wider', s.badgeBg)}>
                    {badge}
                </span>
                <div className="flex items-baseline justify-between gap-2 mt-3">
                    <h3 className="text-2xl font-black text-white group-hover:text-violet-200 transition-colors">{title}</h3>
                    <span className={clsx('font-mono font-black text-xl', s.metricText)}>{metric}</span>
                </div>
                <div className="text-xs text-slate-300 font-medium mt-1">{subtitle}</div>
            </div>
            <p className="text-xs text-slate-400 mt-3 pt-3 border-t border-white/10 line-clamp-2">
                {detail}
            </p>
        </div>
    );
};

const DuelMetricBox = ({
    label,
    winnerName,
    value,
    isA,
}: {
    label: string;
    winnerName: string;
    value: string;
    isA: boolean;
}) => (
    <div className={clsx(
        'p-4 rounded-2xl border text-center',
        isA ? 'bg-cyan-500/10 border-cyan-500/30' : 'bg-amber-500/10 border-amber-500/30'
    )}>
        <div className="text-[11px] uppercase font-bold text-slate-400">{label}</div>
        <div className={clsx('text-lg font-black mt-1', isA ? 'text-cyan-300' : 'text-amber-300')}>
            {winnerName}
        </div>
        <div className="text-xs font-mono text-slate-300 mt-0.5">{value}</div>
    </div>
);

// Suppress unused type import warning if any
export type _AiProfileRef = AthleteAiProfile;

