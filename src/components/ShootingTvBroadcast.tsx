import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import {
    Crown,
    Crosshair,
    Minimize2,
    Play,
    Pause,
    ChevronLeft,
    ChevronRight,
    Trophy,
    Swords,
    BarChart3,
    Radio,
    Megaphone,
    Zap,
    Clock,
    Sparkles,
} from 'lucide-react';
import type { ShootingContest, ShootingMatch, ShootingStage } from '../db/db';
import {
    SHOOTING_FORMAT_META,
    SHOOTING_WEAPON_META,
    computePoolStandings,
    getMatchRelativeHandicaps,
    getPrestigeMeta,
    type ContestCompetitorEloDelta,
    type ContestStandingRow,
} from '../utils/shootingStats';
import { ShootingStartBeeper } from './ShootingStartBeeper';

type TvScene = 'announce' | 'standings' | 'bracket' | 'stats';

const KO_STAGES: ShootingStage[] = ['round_of_16', 'quarter', 'semi', 'third_place', 'final'];

interface ShootingTvBroadcastProps {
    contest: ShootingContest;
    matches: ShootingMatch[];
    standings: ContestStandingRow[];
    eloDeltas?: Map<number, ContestCompetitorEloDelta>;
    matchEloDeltas?: Map<number, Record<number, number>>;
    getName: (cid: number) => string;
    readOnly?: boolean;
    onOpenMatch?: (m: ShootingMatch) => void;
    onClose: () => void;
}

export const ShootingTvBroadcast = ({
    contest,
    matches,
    standings,
    eloDeltas,
    matchEloDeltas,
    getName,
    readOnly = false,
    onOpenMatch,
    onClose,
}: ShootingTvBroadcastProps) => {
    const [scene, setScene] = useState<TvScene>('announce');
    const [autoRotate, setAutoRotate] = useState(false);
    const [selectedPendingIdx, setSelectedPendingIdx] = useState(0);

    const wMeta = SHOOTING_WEAPON_META[contest.weapon];
    const fMeta = SHOOTING_FORMAT_META[contest.format];
    const pMeta = getPrestigeMeta(contest.prestige);

    const pendingMatches = useMemo(
        () => matches.filter(m => m.status === 'pending' && m.participants.length >= 2),
        [matches]
    );
    const finishedMatches = useMemo(
        () => matches.filter(m => m.status === 'finished'),
        [matches]
    );
    const poolMatches = useMemo(() => matches.filter(m => m.stage === 'pool'), [matches]);
    const koMatches = useMemo(() => matches.filter(m => KO_STAGES.includes(m.stage)), [matches]);

    const availableScenes: { id: TvScene; label: string; icon: typeof Radio }[] = useMemo(() => {
        const list: { id: TvScene; label: string; icon: typeof Radio }[] = [
            { id: 'announce', label: 'Annonce Match', icon: Megaphone },
            { id: 'standings', label: poolMatches.length > 0 ? 'Poules & Classement' : 'Classement Live', icon: Trophy },
        ];
        if (koMatches.length > 0) {
            list.push({ id: 'bracket', label: 'Tableau Final', icon: Swords });
        }
        list.push({ id: 'stats', label: 'Stats & Résultats', icon: BarChart3 });
        return list;
    }, [poolMatches.length, koMatches.length]);

    // Auto-rotation carousel for hands-free TV display
    useEffect(() => {
        if (!autoRotate) return;
        const ids = availableScenes.map(s => s.id);
        const timer = window.setInterval(() => {
            setScene(prev => {
                const idx = ids.indexOf(prev);
                return ids[(idx + 1) % ids.length];
            });
        }, 12000);
        return () => window.clearInterval(timer);
    }, [autoRotate, availableScenes]);

    // Keep selected pending match index valid
    const safeIdx = pendingMatches.length > 0 ? Math.min(selectedPendingIdx, pendingMatches.length - 1) : 0;
    const featuredMatch = pendingMatches[safeIdx] || null;
    const upcomingQueue = pendingMatches.filter((_, idx) => idx !== safeIdx).slice(0, 4);

    // Quick lookup of each athlete's live tournament stats
    const liveStatsById = useMemo(() => {
        const map = new Map<number, ContestStandingRow>();
        standings.forEach(s => map.set(s.competitorId, s));
        return map;
    }, [standings]);

    // Tournament-wide TV KPIs (Pure Elo + Win Ratio)
    const tvKpis = useMemo(() => {
        const deltaList = eloDeltas ? Array.from(eloDeltas.values()) : [];
        const bestGainer = [...deltaList].filter(d => d.delta > 0).sort((a, b) => b.delta - a.delta)[0] || null;
        const eloLeader = [...deltaList].sort((a, b) => b.eloAfter - a.eloAfter)[0] || null;
        const bestRatio = [...standings]
            .filter(s => s.played >= 1)
            .sort((a, b) => b.wins / b.played - a.wins / a.played || b.wins - a.wins)[0] || null;
        return { bestGainer, eloLeader, bestRatio };
    }, [eloDeltas, standings]);

    // Voice Announcer (Web Speech API fr-FR)
    const handleVoiceAnnounce = () => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || !featuredMatch) return;
        try {
            window.speechSynthesis.cancel();
            const names = featuredMatch.participants.map(p => getName(p.competitorId));
            const matchType = names.length === 3 ? 'Triel' : 'Duel';
            const label = featuredMatch.label || featuredMatch.groupName || '';
            const relH = getMatchRelativeHandicaps(
                contest,
                featuredMatch.participants.map(p => p.competitorId)
            );
            const handicapNotes = featuredMatch.participants
                .filter(p => (relH[p.competitorId] || 0) > 0)
                .map(p => `${getName(p.competitorId)} part avec ${relH[p.competitorId]} secondes de retard`)
                .join(', ');
            const text = `Attention sur le pas de tir ! ${label ? `${label}. ` : ''}${matchType} entre ${names.join(' contre ')}.${handicapNotes ? ` Handicap : ${handicapNotes}.` : ''} Préparez vos ${contest.weapon === 'pistol' ? 'pistolets' : 'carabines'} !`;
            const utter = new SpeechSynthesisUtterance(text);
            utter.lang = 'fr-FR';
            utter.rate = 1.03;
            window.speechSynthesis.speak(utter);
        } catch {
            // Ignore speech synthesis errors
        }
    };

    const bracketColumns = useMemo(() => {
        const cols: { stage: ShootingStage; title: string; list: ShootingMatch[] }[] = [
            { stage: 'round_of_16', title: 'Huitièmes', list: koMatches.filter(m => m.stage === 'round_of_16') },
            { stage: 'quarter', title: 'Quarts de Finale', list: koMatches.filter(m => m.stage === 'quarter') },
            { stage: 'semi', title: 'Demi-Finales', list: koMatches.filter(m => m.stage === 'semi') },
            {
                stage: 'final',
                title: 'Finales',
                list: [
                    ...koMatches.filter(m => m.stage === 'final'),
                    ...koMatches.filter(m => m.stage === 'third_place'),
                ],
            },
        ];
        return cols.filter(c => c.list.length > 0);
    }, [koMatches]);

    // Build scrolling news ticker items
    const tickerItems = useMemo(() => {
        const items: string[] = [];
        if (featuredMatch) {
            const vs = featuredMatch.participants.map(p => getName(p.competitorId)).join(' vs ');
            items.push(`🎯 À SUIVRE : ${featuredMatch.label || 'Prochain Match'} — ${vs}`);
        }
        if (standings[0]) {
            const ed = eloDeltas?.get(standings[0].competitorId);
            const eloStr = ed ? ` · Elo ${ed.eloAfter} (${ed.delta >= 0 ? `+${ed.delta}` : ed.delta})` : '';
            items.push(
                `👑 LEADER ACTUEL : ${getName(standings[0].competitorId)} (${standings[0].wins}V/${standings[0].played}${eloStr})`
            );
        }
        if (tvKpis.bestGainer) {
            items.push(
                `📈 PLUS GROSSE HAUSSE ELO : ${getName(tvKpis.bestGainer.competitorId)} (+${tvKpis.bestGainer.delta} Elo → ${tvKpis.bestGainer.eloAfter})`
            );
        }
        if (tvKpis.bestRatio) {
            const pct = Math.round((tvKpis.bestRatio.wins / tvKpis.bestRatio.played) * 100);
            items.push(`🔥 MEILLEUR RATIO : ${getName(tvKpis.bestRatio.competitorId)} (${tvKpis.bestRatio.wins}V/${tvKpis.bestRatio.played} · ${pct}%)`);
        }
        const recent = [...finishedMatches].slice(-3).reverse();
        recent.forEach(m => {
            if (m.participants.length >= 2 && m.winnerId) {
                const others = m.participants
                    .filter(p => p.competitorId !== m.winnerId)
                    .map(p => getName(p.competitorId))
                    .join(' & ');
                const mDelta = m.id !== undefined ? matchEloDeltas?.get(m.id)?.[m.winnerId] : undefined;
                const dTxt = mDelta !== undefined ? ` (+${mDelta} Elo)` : '';
                items.push(`✅ RÉSULTAT (${m.label || 'Match'}) : ${getName(m.winnerId)} bat ${others}${dTxt}`);
            }
        });
        if (items.length === 0) {
            items.push(`🎯 ${contest.name} — ${contest.participantIds.length} tireurs en lice · ${contest.shotsPerMatch} tirs/duel`);
        }
        return items;
    }, [featuredMatch, standings, tvKpis, finishedMatches, contest, getName, eloDeltas, matchEloDeltas]);

    return (
        <div className="fixed inset-0 z-[190] bg-gradient-to-b from-slate-950 via-[#070b18] to-black text-white flex flex-col overflow-hidden">
            {/* Ambient Broadcast Stage Spotlights */}
            <div className="pointer-events-none absolute -top-28 left-1/4 w-[32rem] h-56 rounded-full bg-amber-500/12 blur-3xl" />
            <div className="pointer-events-none absolute -top-28 right-1/4 w-[32rem] h-56 rounded-full bg-cyan-500/12 blur-3xl" />

            {/* TOP BROADCAST HEADER BAR */}
            <header className="relative z-20 px-5 sm:px-8 py-3.5 bg-black/80 border-b border-amber-400/25 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-600/25 border border-rose-500/60 text-rose-300 text-[10px] font-black uppercase tracking-widest shrink-0">
                        <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                        <span>LIVE TV</span>
                    </div>
                    <div className="min-w-0">
                        <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight truncate flex items-center gap-2">
                            <span>{contest.name}</span>
                            <span className={clsx('hidden md:inline-flex px-2 py-0.5 rounded-full text-[10px] font-black border', wMeta.badgeClass)}>
                                {wMeta.emoji} {wMeta.label}
                            </span>
                            <span className={clsx('hidden lg:inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border', pMeta.colorClass)}>
                                {pMeta.stars}
                            </span>
                        </h1>
                        <div className="text-[11px] text-slate-400 flex items-center gap-3">
                            <span>{fMeta.short}</span>
                            <span>•</span>
                            <span className="font-mono text-amber-300 font-bold">
                                {finishedMatches.length}/{matches.length} matchs joués
                            </span>
                            {contest.knockoutWinsRequired && contest.knockoutWinsRequired > 1 && (
                                <>
                                    <span>•</span>
                                    <span className="text-rose-300 font-bold">
                                        KO : {contest.knockoutWinsRequired} manches gagn.
                                    </span>
                                </>
                            )}
                            {contest.handicapsEnabled && (
                                <>
                                    <span>•</span>
                                    <span className="text-cyan-300 font-bold">⚖️ Handicaps actifs</span>
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* Scene Switcher + Auto-Rotate + Exit */}
                <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-white/10">
                        {availableScenes.map(sc => {
                            const Icon = sc.icon;
                            const active = scene === sc.id;
                            return (
                                <button
                                    key={sc.id}
                                    type="button"
                                    onClick={() => {
                                        setAutoRotate(false);
                                        setScene(sc.id);
                                    }}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-lg text-xs font-black inline-flex items-center gap-1.5 transition-all cursor-pointer',
                                        active
                                            ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-md'
                                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                                    )}
                                >
                                    <Icon className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">{sc.label}</span>
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() => setAutoRotate(v => !v)}
                        className={clsx(
                            'px-3 py-2 rounded-xl text-xs font-black border inline-flex items-center gap-1.5 cursor-pointer',
                            autoRotate
                                ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50'
                                : 'bg-white/5 text-slate-300 border-white/10 hover:text-white'
                        )}
                        title="Alterner automatiquement les écrans TV toutes les 12 secondes"
                    >
                        {autoRotate ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        <span className="hidden md:inline">{autoRotate ? 'Auto ON' : 'Auto TV'}</span>
                    </button>

                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                        <Minimize2 className="w-4 h-4" />
                        <span>Quitter TV</span>
                    </button>
                </div>
            </header>

            {/* MAIN TV STAGE */}
            <main className="relative z-10 flex-1 overflow-y-auto px-5 sm:px-10 py-6 sm:py-8">
                {/* ===============================================================
                 * SCENE 1 : ANNONCE DU PROCHAIN MATCH (JUMBOTRON FACE-OFF)
                 * =============================================================*/}
                {scene === 'announce' && (
                    <div className="max-w-6xl mx-auto space-y-6">
                        {featuredMatch ? (
                            (() => {
                                const relH = getMatchRelativeHandicaps(
                                    contest,
                                    featuredMatch.participants.map(p => p.competitorId)
                                );
                                const winsReq =
                                    KO_STAGES.includes(featuredMatch.stage)
                                        ? featuredMatch.bestOfWinsRequired ?? contest.knockoutWinsRequired ?? 1
                                        : 1;
                                const curLegNum = (featuredMatch.legs?.length || 0) + 1;

                                return (
                                    <>
                                        {/* Top Match Banner & Selector */}
                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-black uppercase tracking-widest">
                                                <Sparkles className="w-4 h-4" />
                                                <span>
                                                    À SUIVRE SUR LE PAS DE TIR • {featuredMatch.label || featuredMatch.groupName || `Match #${featuredMatch.roundNumber}`}
                                                    {winsReq > 1 ? ` • Manche ${curLegNum} (${winsReq} gagn.)` : ''}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={handleVoiceAnnounce}
                                                    className="px-3.5 py-2 rounded-xl bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                                                >
                                                    <Megaphone className="w-4 h-4" /> Annonce Vocale
                                                </button>
                                                {pendingMatches.length > 1 && (
                                                    <div className="flex items-center gap-1 bg-slate-900 border border-white/10 rounded-xl p-1">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setSelectedPendingIdx(i => (i - 1 + pendingMatches.length) % pendingMatches.length)
                                                            }
                                                            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                                                        >
                                                            <ChevronLeft className="w-4 h-4" />
                                                        </button>
                                                        <span className="px-2 font-mono text-xs font-bold text-slate-300">
                                                            {safeIdx + 1}/{pendingMatches.length}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedPendingIdx(i => (i + 1) % pendingMatches.length)}
                                                            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                                                        >
                                                            <ChevronRight className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                )}
                                                {!readOnly && onOpenMatch && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onOpenMatch(featuredMatch)}
                                                        className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black cursor-pointer"
                                                    >
                                                        Saisir le score →
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Giant Face-Off Match Cards */}
                                        <div className="relative rounded-3xl border border-amber-400/35 bg-gradient-to-br from-slate-900/95 via-slate-950 to-amber-950/30 p-6 sm:p-10 shadow-2xl">
                                            <div
                                                className={clsx(
                                                    'grid gap-6 items-center',
                                                    featuredMatch.participants.length === 2
                                                        ? 'grid-cols-1 md:grid-cols-[1fr_auto_1fr]'
                                                        : 'grid-cols-1 md:grid-cols-3'
                                                )}
                                            >
                                                {featuredMatch.participants.map((p, idx) => {
                                                    const st = liveStatsById.get(p.competitorId);
                                                    const delay = relH[p.competitorId] || 0;
                                                    const legsWon = p.legsWon || 0;

                                                    return (
                                                        <div key={p.competitorId} className="contents">
                                                            <div
                                                                className={clsx(
                                                                    'rounded-3xl p-6 sm:p-8 border text-center space-y-3 relative overflow-hidden',
                                                                    idx === 0
                                                                        ? 'bg-gradient-to-b from-cyan-500/15 to-slate-950/80 border-cyan-400/40'
                                                                        : idx === 1
                                                                            ? 'bg-gradient-to-b from-amber-500/15 to-slate-950/80 border-amber-400/40'
                                                                            : 'bg-gradient-to-b from-rose-500/15 to-slate-950/80 border-rose-400/40'
                                                                )}
                                                            >
                                                                <div className="text-[11px] font-black uppercase tracking-widest text-slate-400">
                                                                    Pas de tir #{idx + 1}
                                                                </div>
                                                                <div className="text-3xl sm:text-5xl font-black text-white tracking-tight">
                                                                    {getName(p.competitorId)}
                                                                </div>

                                                                {/* Best-of Series Pips */}
                                                                {winsReq > 1 && (
                                                                    <div className="flex items-center justify-center gap-2 pt-1">
                                                                        {Array.from({ length: winsReq }).map((_, pipIdx) => (
                                                                            <span
                                                                                key={pipIdx}
                                                                                className={clsx(
                                                                                    'w-4 h-4 rounded-full border-2',
                                                                                    pipIdx < legsWon
                                                                                        ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_10px_#34d399]'
                                                                                        : 'bg-slate-900 border-slate-600'
                                                                                )}
                                                                            />
                                                                        ))}
                                                                        <span className="font-mono font-black text-lg text-emerald-300 ml-1">
                                                                            {legsWon}
                                                                        </span>
                                                                    </div>
                                                                )}

                                                                {/* Live Stats & Elo */}
                                                                <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-mono">
                                                                    {st ? (
                                                                        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
                                                                            {st.wins}V - {st.losses}D
                                                                        </span>
                                                                    ) : (
                                                                        <span className="px-2.5 py-1 rounded-lg bg-white/5 text-slate-400">
                                                                            Entrée en lice
                                                                        </span>
                                                                    )}
                                                                    {(() => {
                                                                        const ed = eloDeltas?.get(p.competitorId);
                                                                        if (!ed) return null;
                                                                        return (
                                                                            <span
                                                                                className={clsx(
                                                                                    'px-2.5 py-1 rounded-lg border font-black',
                                                                                    ed.delta >= 0
                                                                                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                                                                                        : 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                                                                                )}
                                                                            >
                                                                                Elo {ed.eloAfter} ({ed.delta >= 0 ? `+${ed.delta}` : ed.delta})
                                                                            </span>
                                                                        );
                                                                    })()}
                                                                    {p.weaponNumber && (
                                                                        <span className="px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 font-black">
                                                                            {contest.weapon === 'pistol' ? '🔫' : '🎯'} #{p.weaponNumber}
                                                                        </span>
                                                                    )}
                                                                </div>

                                                                {/* Handicap Start Badge */}
                                                                {contest.handicapsEnabled && (
                                                                    <div className="pt-1">
                                                                        <span
                                                                            className={clsx(
                                                                                'inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-black border',
                                                                                delay > 0
                                                                                    ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                                                                                    : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
                                                                            )}
                                                                        >
                                                                            <Clock className="w-3.5 h-3.5" />
                                                                            {delay > 0 ? `Handicap : +${delay}s de retard` : 'Départ immédiat (0s)'}
                                                                        </span>
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {featuredMatch.participants.length === 2 && idx === 0 && (
                                                                <div className="flex flex-col items-center justify-center">
                                                                    <div className="w-16 h-16 rounded-full bg-gradient-to-br from-amber-400 to-rose-500 text-slate-950 font-black text-2xl flex items-center justify-center shadow-[0_0_32px_rgba(251,191,36,0.45)]">
                                                                        VS
                                                                    </div>
                                                                    <span className="text-[11px] font-mono font-bold text-slate-400 mt-2">
                                                                        {contest.shotsPerMatch} tirs
                                                                    </span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Integrated Rapid 2-Beep Start Horn right on TV! */}
                                        {!readOnly && (
                                            <ShootingStartBeeper
                                                title="Starter Officiel — Départ Rapide (2 Bips)"
                                                players={featuredMatch.participants.map(p => ({
                                                    competitorId: p.competitorId,
                                                    name: getName(p.competitorId),
                                                    delaySec: relH[p.competitorId] || 0,
                                                }))}
                                            />
                                        )}

                                        {/* Upcoming Queue */}
                                        {upcomingQueue.length > 0 && (
                                            <div className="space-y-2.5">
                                                <div className="text-xs font-black uppercase tracking-widest text-slate-400">
                                                    En préparation — Matchs suivants
                                                </div>
                                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                                                    {upcomingQueue.map(qm => {
                                                        const qIdx = pendingMatches.findIndex(x => x.id === qm.id);
                                                        return (
                                                            <button
                                                                key={qm.id}
                                                                type="button"
                                                                onClick={() => qIdx >= 0 && setSelectedPendingIdx(qIdx)}
                                                                className="p-3.5 rounded-2xl bg-slate-900/80 hover:bg-slate-800/90 border border-white/10 hover:border-amber-400/40 text-left transition-all cursor-pointer"
                                                            >
                                                                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 truncate">
                                                                    {qm.label || qm.groupName || `Match #${qm.roundNumber}`}
                                                                </div>
                                                                <div className="text-sm font-black text-white mt-1 truncate">
                                                                    {qm.participants.map(p => getName(p.competitorId)).join(' vs ')}
                                                                </div>
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </>
                                );
                            })()
                        ) : (
                            /* Tournament Completed Champion Spotlight! */
                            <div className="rounded-3xl border border-yellow-400/45 bg-gradient-to-br from-amber-500/20 via-slate-900 to-slate-950 p-10 text-center space-y-5 shadow-2xl">
                                <Crown className="w-16 h-16 text-yellow-400 mx-auto drop-shadow-[0_0_24px_rgba(250,204,21,0.6)]" />
                                <div className="text-xs font-black uppercase tracking-[0.3em] text-amber-300">
                                    Tous les matchs sont terminés !
                                </div>
                                {standings[0] && (
                                    <>
                                        <h2 className="text-4xl sm:text-6xl font-black text-white">
                                            🏆 {getName(standings[0].competitorId)}
                                        </h2>
                                        <p className="text-lg text-amber-200 font-bold">
                                            Vainqueur • {standings[0].wins}V / {standings[0].played} matchs
                                            {(() => {
                                                const ed = eloDeltas?.get(standings[0].competitorId);
                                                return ed
                                                    ? ` • Elo ${ed.eloAfter} (${ed.delta >= 0 ? `+${ed.delta}` : ed.delta})`
                                                    : '';
                                            })()}
                                        </p>
                                    </>
                                )}
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl mx-auto pt-4">
                                    {standings.slice(0, 3).map((s, idx) => (
                                        <div
                                            key={s.competitorId}
                                            className="p-4 rounded-2xl bg-black/50 border border-white/15"
                                        >
                                            <div className="text-3xl">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</div>
                                            <div className="text-xl font-black text-white mt-1">{getName(s.competitorId)}</div>
                                            <div className="text-xs text-slate-400 mt-0.5">{s.stageReached}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ===============================================================
                 * SCENE 2 : CLASSEMENT & POULES LIVE GRAND FORMAT
                 * =============================================================*/}
                {scene === 'standings' && (
                    <div className="max-w-7xl mx-auto space-y-6">
                        {poolMatches.length > 0 && contest.poolAssignments && Object.keys(contest.poolAssignments).length > 0 && (
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {Object.entries(contest.poolAssignments).map(([gName, ids]) => {
                                    const gMatches = poolMatches.filter(m => m.groupName === gName);
                                    const rows = computePoolStandings(ids, gMatches);
                                    return (
                                        <div key={gName} className="rounded-3xl bg-slate-900/90 border border-amber-400/30 p-6 space-y-4">
                                            <div className="flex items-center justify-between">
                                                <h2 className="text-2xl font-black text-amber-300">{gName}</h2>
                                                <span className="text-xs font-mono text-slate-400">
                                                    {gMatches.filter(m => m.status === 'finished').length}/{gMatches.length} joués
                                                </span>
                                            </div>
                                            <table className="w-full text-left text-base">
                                                <thead className="text-xs uppercase text-slate-400 border-b border-white/10">
                                                    <tr>
                                                        <th className="py-2">#</th>
                                                        <th className="py-2">Tireur</th>
                                                        <th className="py-2 text-center">V-D</th>
                                                        <th className="py-2 text-right">Ratio</th>
                                                        <th className="py-2 text-right">Elo (±)</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-white/5">
                                                    {rows.map((r, idx) => {
                                                        const ratio = r.played > 0 ? Math.round((r.wins / r.played) * 100) : 0;
                                                        const ed = eloDeltas?.get(r.competitorId);
                                                        return (
                                                            <tr key={r.competitorId} className={clsx(idx < 2 && 'bg-emerald-500/10')}>
                                                                <td className="py-2.5 pl-2 font-mono font-black text-slate-400">{idx + 1}</td>
                                                                <td className="py-2.5 font-black text-white">{getName(r.competitorId)}</td>
                                                                <td className="py-2.5 text-center font-mono">
                                                                    <span className="text-emerald-400 font-bold">{r.wins}</span>-
                                                                    <span className="text-rose-400">{r.losses}</span>
                                                                </td>
                                                                <td className="py-2.5 text-right font-mono font-bold text-slate-200">
                                                                    {r.played > 0 ? `${ratio}%` : '—'}
                                                                </td>
                                                                <td className="py-2.5 pr-2 text-right font-mono">
                                                                    {ed ? (
                                                                        <span className={clsx('font-black', ed.delta >= 0 ? 'text-emerald-300' : 'text-rose-300')}>
                                                                            {ed.eloAfter}{' '}
                                                                            <span className="text-xs">({ed.delta >= 0 ? `+${ed.delta}` : ed.delta})</span>
                                                                        </span>
                                                                    ) : (
                                                                        <span className="text-slate-500">—</span>
                                                                    )}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {standings.length > 0 && (
                            <div className="rounded-3xl bg-slate-900/90 border border-white/15 p-6">
                                <h2 className="text-xl font-black text-white mb-4 flex items-center gap-2">
                                    <Trophy className="w-5 h-5 text-yellow-400" /> Classement Général du Concours
                                </h2>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {standings.slice(0, 10).map((s, idx) => (
                                        <div
                                            key={`${s.competitorId}-${idx}`}
                                            className={clsx(
                                                'px-4 py-3 rounded-2xl border flex items-center justify-between gap-3',
                                                idx === 0
                                                    ? 'bg-yellow-500/15 border-yellow-400/50'
                                                    : idx === 1
                                                        ? 'bg-slate-400/15 border-slate-300/40'
                                                        : idx === 2
                                                            ? 'bg-amber-700/20 border-amber-500/40'
                                                            : 'bg-white/[0.03] border-white/10'
                                            )}
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="text-xl font-mono font-black w-8 text-center">
                                                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${s.rank}`}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="text-lg font-black text-white truncate">{getName(s.competitorId)}</div>
                                                    <div className="text-xs text-slate-400">{s.stageReached} • {s.wins}V-{s.losses}D</div>
                                                </div>
                                            </div>
                                            <div className="text-right font-mono shrink-0">
                                                {(() => {
                                                    const ed = eloDeltas?.get(s.competitorId);
                                                    if (!ed) return <span className="text-xs text-slate-500">—</span>;
                                                    return (
                                                        <>
                                                            <div className="text-base font-black text-amber-300">Elo {ed.eloAfter}</div>
                                                            <div className={clsx('text-xs font-black', ed.delta >= 0 ? 'text-emerald-400' : 'text-rose-400')}>
                                                                {ed.delta >= 0 ? `+${ed.delta}` : ed.delta} Elo
                                                            </div>
                                                        </>
                                                    );
                                                })()}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* ===============================================================
                 * SCENE 3 : TABLEAU FINAL GRAND FORMAT
                 * =============================================================*/}
                {scene === 'bracket' && (
                    <div className="max-w-[1600px] mx-auto overflow-x-auto pb-4">
                        <div
                            className="grid gap-6 min-w-[780px]"
                            style={{ gridTemplateColumns: `repeat(${bracketColumns.length}, minmax(260px, 1fr))` }}
                        >
                            {bracketColumns.map(col => (
                                <div key={col.stage} className="space-y-4">
                                    <div className="px-4 py-2.5 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-center text-sm font-black uppercase tracking-widest text-amber-300">
                                        {col.title}
                                    </div>
                                    <div className="space-y-4 flex flex-col justify-around h-full">
                                        {col.list.map(m => {
                                            const isDone = m.status === 'finished';
                                            const winsReq = m.bestOfWinsRequired ?? contest.knockoutWinsRequired ?? 1;
                                            return (
                                                <div
                                                    key={m.id}
                                                    onClick={() => !readOnly && onOpenMatch && onOpenMatch(m)}
                                                    className={clsx(
                                                        'rounded-2xl border p-4 space-y-2.5 transition-all',
                                                        !readOnly && onOpenMatch && 'cursor-pointer hover:border-amber-400',
                                                        m.stage === 'final'
                                                            ? 'bg-gradient-to-br from-amber-500/20 via-slate-900 to-slate-950 border-amber-400/60 shadow-lg shadow-amber-500/10'
                                                            : isDone
                                                                ? 'bg-slate-900/90 border-emerald-500/35'
                                                                : 'bg-slate-900/75 border-white/15'
                                                    )}
                                                >
                                                    <div className="flex items-center justify-between text-[11px] font-black uppercase text-slate-400">
                                                        <span>{m.label}</span>
                                                        {winsReq > 1 && <span className="text-rose-300">BO{winsReq * 2 - 1}</span>}
                                                    </div>
                                                    {m.participants.length === 0 ? (
                                                        <div className="text-xs text-slate-500 italic py-2">En attente des qualifiés...</div>
                                                    ) : (
                                                        <div className="space-y-1.5">
                                                            {m.participants.map(p => {
                                                                const isW = isDone && (p.rank === 1 || m.winnerId === p.competitorId);
                                                                const mDelta = m.id !== undefined ? matchEloDeltas?.get(m.id)?.[p.competitorId] : undefined;
                                                                return (
                                                                    <div
                                                                        key={p.competitorId}
                                                                        className={clsx(
                                                                            'px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2 text-base border',
                                                                            isW
                                                                                ? 'bg-emerald-500/20 border-emerald-400/50 text-white font-black'
                                                                                : 'bg-white/5 border-white/5 text-slate-300 font-bold'
                                                                        )}
                                                                    >
                                                                        <span className="truncate flex items-center gap-1.5">
                                                                            <span>{getName(p.competitorId)}</span>
                                                                            {p.weaponNumber && (
                                                                                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-cyan-200">
                                                                                    #{p.weaponNumber}
                                                                                </span>
                                                                            )}
                                                                        </span>
                                                                        <div className="flex items-center gap-2 shrink-0">
                                                                            {mDelta !== undefined && (
                                                                                <span
                                                                                    className={clsx(
                                                                                        'font-mono text-xs font-black',
                                                                                        mDelta >= 0 ? 'text-emerald-300' : 'text-rose-400'
                                                                                    )}
                                                                                >
                                                                                    {mDelta >= 0 ? `+${mDelta}` : mDelta}
                                                                                </span>
                                                                            )}
                                                                            {winsReq > 1 && (
                                                                                <span className="font-mono font-black text-lg text-amber-300">
                                                                                    {p.legsWon || 0}
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                );
                                                            })}
                                                            {!isDone && m.participants.length === 1 && (
                                                                <div className="px-3.5 py-2 rounded-xl border border-dashed border-white/10 text-xs text-slate-500 italic">
                                                                    ⏳ Vainqueur tour précédent...
                                                                </div>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ===============================================================
                 * SCENE 4 : STATS LIVE & DERNIERS RÉSULTATS
                 * =============================================================*/}
                {scene === 'stats' && (
                    <div className="max-w-6xl mx-auto space-y-6">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div className="p-5 rounded-3xl bg-amber-500/15 border border-amber-400/35 text-center">
                                <div className="text-xs font-black uppercase text-amber-300">Progression</div>
                                <div className="text-4xl font-black font-mono text-white mt-1">
                                    {finishedMatches.length}/{matches.length}
                                </div>
                                <div className="text-xs text-slate-400 mt-0.5">Matchs terminés</div>
                            </div>
                            <div className="p-5 rounded-3xl bg-emerald-500/15 border border-emerald-400/35 text-center">
                                <div className="text-xs font-black uppercase text-emerald-300">Plus Grosse Hausse Elo</div>
                                <div className="text-2xl font-black text-white mt-2 truncate">
                                    {tvKpis.bestGainer ? getName(tvKpis.bestGainer.competitorId) : '—'}
                                </div>
                                <div className="text-sm font-mono font-black text-emerald-300">
                                    {tvKpis.bestGainer ? `+${tvKpis.bestGainer.delta} Elo (→ ${tvKpis.bestGainer.eloAfter})` : 'En attente'}
                                </div>
                            </div>
                            <div className="p-5 rounded-3xl bg-cyan-500/15 border border-cyan-400/35 text-center">
                                <div className="text-xs font-black uppercase text-cyan-300">Meilleur Ratio</div>
                                <div className="text-2xl font-black text-white mt-2 truncate">
                                    {tvKpis.bestRatio ? getName(tvKpis.bestRatio.competitorId) : '—'}
                                </div>
                                <div className="text-sm font-mono font-black text-cyan-300">
                                    {tvKpis.bestRatio
                                        ? `${Math.round((tvKpis.bestRatio.wins / tvKpis.bestRatio.played) * 100)}% (${tvKpis.bestRatio.wins}V/${tvKpis.bestRatio.played})`
                                        : 'En attente'}
                                </div>
                            </div>
                            <div className="p-5 rounded-3xl bg-rose-500/15 border border-rose-400/35 text-center">
                                <div className="text-xs font-black uppercase text-rose-300">Leader Elo</div>
                                <div className="text-2xl font-black text-white mt-2 truncate">
                                    {tvKpis.eloLeader ? getName(tvKpis.eloLeader.competitorId) : '—'}
                                </div>
                                <div className="text-sm font-mono font-black text-rose-300">
                                    {tvKpis.eloLeader ? `Elo ${tvKpis.eloLeader.eloAfter}` : 'En attente'}
                                </div>
                            </div>
                        </div>

                        <div className="rounded-3xl bg-slate-900/85 border border-white/10 p-6 space-y-4">
                            <h3 className="text-lg font-black text-white flex items-center gap-2">
                                <Zap className="w-5 h-5 text-amber-400" /> Derniers Résultats Tombés
                            </h3>
                            {finishedMatches.length === 0 ? (
                                <p className="text-slate-400 text-sm italic">Aucun match terminé pour l&apos;instant.</p>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {[...finishedMatches].slice(-6).reverse().map(m => (
                                        <div key={m.id} className="p-4 rounded-2xl bg-black/45 border border-white/10 space-y-2">
                                            <div className="text-[11px] font-black uppercase text-amber-300">
                                                {m.label || m.groupName || `Match #${m.roundNumber}`}
                                            </div>
                                            <div className="space-y-1">
                                                {m.participants.map(p => {
                                                    const isW = p.rank === 1 || m.winnerId === p.competitorId;
                                                    const mDelta = m.id !== undefined ? matchEloDeltas?.get(m.id)?.[p.competitorId] : undefined;
                                                    return (
                                                        <div
                                                            key={p.competitorId}
                                                            className={clsx(
                                                                'flex items-center justify-between text-sm px-2.5 py-1.5 rounded-lg',
                                                                isW ? 'bg-emerald-500/20 text-white font-black' : 'text-slate-400'
                                                            )}
                                                        >
                                                            <span className="flex items-center gap-1.5">
                                                                <span>{isW ? '🏆 ' : ''}{getName(p.competitorId)}</span>
                                                                {p.weaponNumber && (
                                                                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/10 text-cyan-200">
                                                                        #{p.weaponNumber}
                                                                    </span>
                                                                )}
                                                            </span>
                                                            <span className="font-mono text-xs flex items-center gap-2">
                                                                {p.legsWon !== undefined && (m.bestOfWinsRequired ?? 1) > 1 && (
                                                                    <span className="text-amber-300 font-black">{p.legsWon}m</span>
                                                                )}
                                                                {mDelta !== undefined ? (
                                                                    <span className={clsx('font-black', mDelta >= 0 ? 'text-emerald-300' : 'text-rose-400')}>
                                                                        {mDelta >= 0 ? `+${mDelta}` : mDelta} Elo
                                                                    </span>
                                                                ) : (
                                                                    isW && <span>Gagnant</span>
                                                                )}
                                                            </span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>

            {/* BOTTOM LIVE BROADCAST NEWS TICKER */}
            <footer className="relative z-20 bg-black/90 border-t border-amber-400/30 px-4 py-2.5 flex items-center gap-4 overflow-hidden">
                <span className="px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-widest shrink-0 flex items-center gap-1">
                    <Crosshair className="w-3 h-3" /> FLASH TIR
                </span>
                <div className="flex items-center gap-8 overflow-x-auto no-scrollbar whitespace-nowrap text-xs font-bold text-slate-200">
                    {tickerItems.map((txt, idx) => (
                        <span key={idx} className="inline-flex items-center gap-2">
                            <span>{txt}</span>
                            {idx < tickerItems.length - 1 && <span className="text-amber-400/50">•</span>}
                        </span>
                    ))}
                </div>
            </footer>
        </div>
    );
};

