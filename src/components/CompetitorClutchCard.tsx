import { useMemo } from 'react';
import { Snowflake, Flame, Target, Shield, Zap, Trophy } from 'lucide-react';
import clsx from 'clsx';
import type { BiathlonEvent, Race } from '../db/db';
import { isIndividualLike } from '../utils/raceRules';

interface CompetitorClutchCardProps {
    compId: number;
    allEvents: BiathlonEvent[];
    allRaces: Race[];
}

export const CompetitorClutchCard = ({ compId, allEvents, allRaces }: CompetitorClutchCardProps) => {
    const clutch = useMemo(() => {
        const eventMap = new Map<number, BiathlonEvent>();
        allEvents.forEach(e => {
            if (e.id !== undefined && e.type !== 'relay') eventMap.set(e.id, e);
        });

        // Group completed races by event to know ranks & margins
        const racesByEvent = new Map<number, Race[]>();
        allRaces.forEach(r => {
            if (eventMap.has(r.eventId) && r.totalTime && r.totalTime > 0) {
                const list = racesByEvent.get(r.eventId) || [];
                list.push(r);
                racesByEvent.set(r.eventId, list);
            }
        });

        let totalRaces = 0;

        // 1. Final decisive shooting vs earlier shootings
        let finalHits = 0, finalShots = 0, finalClean5 = 0, finalClean5Podium = 0;
        let earlierHits = 0, earlierShots = 0;

        // 2. High-stakes events (Level >= 3 OR Pursuit) vs standard events
        let highHits = 0, highShots = 0, highRaces = 0, highPodiums = 0;
        let stdHits = 0, stdShots = 0, stdRaces = 0, stdPodiums = 0;

        // 3. Close finishes (<= 5s gap to winner or next rival)
        let closeWins = 0;
        let closeTop3 = 0;
        let closeLosses = 0;

        racesByEvent.forEach((evRaces, evId) => {
            const ev = eventMap.get(evId)!;
            const sorted = [...evRaces].sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
            const myIdx = sorted.findIndex(r => r.competitorId === compId);
            if (myIdx === -1) return;

            const myRace = sorted[myIdx];
            const rank = myIdx + 1;
            totalRaces += 1;

            const isInd = isIndividualLike(ev.type);
            const stages = isInd
                ? [myRace.shooting1, myRace.shooting2, myRace.shooting3, myRace.shooting4].filter(Boolean)
                : [myRace.shooting1, myRace.shooting2].filter(Boolean);

            let raceHits = 0;
            let raceShots = 0;
            stages.forEach((st, idx) => {
                if (!st) return;
                const h = Math.max(0, 5 - (st.errors || 0));
                raceHits += h;
                raceShots += 5;
                if (idx === stages.length - 1) {
                    finalHits += h;
                    finalShots += 5;
                    if ((st.errors || 0) === 0) {
                        finalClean5 += 1;
                        if (rank <= 3) finalClean5Podium += 1;
                    }
                } else {
                    earlierHits += h;
                    earlierShots += 5;
                }
            });

            const isHighStakes = (ev.level ?? 0) >= 3 || ev.type === 'pursuit';
            if (isHighStakes) {
                highRaces += 1;
                highHits += raceHits;
                highShots += raceShots;
                if (rank <= 3) highPodiums += 1;
            } else {
                stdRaces += 1;
                stdHits += raceHits;
                stdShots += raceShots;
                if (rank <= 3) stdPodiums += 1;
            }

            if (sorted.length >= 2 && myRace.totalTime) {
                if (rank === 1 && sorted[1]?.totalTime) {
                    const margin = (sorted[1].totalTime - myRace.totalTime) / 1000;
                    if (margin <= 5.0) {
                        closeWins += 1;
                        closeTop3 += 1;
                    }
                } else if (myIdx > 0 && sorted[myIdx - 1]?.totalTime) {
                    const behindPrev = (myRace.totalTime - sorted[myIdx - 1].totalTime!) / 1000;
                    if (behindPrev <= 5.0) {
                        closeLosses += 1;
                    }
                    if (rank <= 3 && sorted[myIdx + 1]?.totalTime) {
                        const aheadNext = (sorted[myIdx + 1].totalTime! - myRace.totalTime) / 1000;
                        if (aheadNext <= 5.0) closeTop3 += 1;
                    }
                }
            }
        });

        if (totalRaces < 2 || finalShots < 10) return null;

        const finalPct = finalShots > 0 ? (finalHits / finalShots) * 100 : 0;
        const earlierPct = earlierShots > 0 ? (earlierHits / earlierShots) * 100 : 0;
        const finalDelta = finalPct - earlierPct;

        const highPct = highShots > 0 ? (highHits / highShots) * 100 : null;
        const stdPct = stdShots > 0 ? (stdHits / stdShots) * 100 : null;
        const highDelta = highPct !== null && stdPct !== null ? highPct - stdPct : 0;

        // Composite Clutch Score (0–100)
        // Base from final shooting accuracy (0..50) + delta under final shoot (-15..+15) + big-race delta (-10..+12) + clutch 5/5 & tight wins bonus (0..22)
        const baseFinal = finalPct * 0.55;
        const deltaBoost = Math.max(-12, Math.min(18, (finalDelta + 10) * 0.75)); // Note: stand is usually ~10% harder than prone
        const stakesBoost = Math.max(-10, Math.min(12, highDelta * 0.6));
        const clutchBonus = Math.min(20, finalClean5Podium * 4 + closeWins * 5 + Math.min(4, closeTop3) * 1.5);

        const score = Math.round(Math.max(15, Math.min(99, baseFinal + deltaBoost + stakesBoost + clutchBonus)));

        let archetype = { label: 'Solide sous Pression', emoji: '⚖️', color: 'text-cyan-300', badge: 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200' };
        if (score >= 80) {
            archetype = { label: 'Sang-Froid Glacé', emoji: '❄️', color: 'text-sky-300', badge: 'bg-sky-500/20 border-sky-400/50 text-sky-200' };
        } else if (score >= 66) {
            archetype = { label: 'Patron du Dernier Tir', emoji: '🎯', color: 'text-emerald-300', badge: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200' };
        } else if (score < 48) {
            archetype = { label: 'Sous Haute Tension', emoji: '🌡️', color: 'text-rose-300', badge: 'bg-rose-500/20 border-rose-400/40 text-rose-200' };
        }

        return {
            score,
            archetype,
            totalRaces,
            finalPct,
            earlierPct,
            finalDelta,
            finalHits,
            finalShots,
            finalClean5,
            finalClean5Podium,
            highPct,
            stdPct,
            highRaces,
            stdRaces,
            highPodiumRate: highRaces > 0 ? (highPodiums / highRaces) * 100 : null,
            stdPodiumRate: stdRaces > 0 ? (stdPodiums / stdRaces) * 100 : null,
            closeWins,
            closeTop3,
            closeLosses,
        };
    }, [compId, allEvents, allRaces]);

    if (!clutch) return null;

    return (
        <section className="p-6 rounded-3xl border border-sky-500/25 bg-gradient-to-br from-sky-950/35 via-slate-900/75 to-slate-950/90 backdrop-blur-md space-y-5 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
                <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-sky-500/15 border border-sky-400/35 flex items-center justify-center text-sky-300 shrink-0">
                        <Snowflake className="w-6 h-6" />
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-xl font-black text-white">Indice « Clutch / Pression »</h2>
                            <span className={clsx('px-2.5 py-0.5 rounded-full text-[11px] font-black border', clutch.archetype.badge)}>
                                {clutch.archetype.emoji} {clutch.archetype.label}
                            </span>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Comportement lors du dernier tir décisif, des grands rendez-vous (Niv. 3-5 / Poursuites) et des finishes serrés.
                        </p>
                    </div>
                </div>

                {/* Big Clutch Gauge Score */}
                <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-black/35 border border-white/10 self-start sm:self-auto shrink-0">
                    <div className="text-right">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Score Clutch</div>
                        <div className={clsx('text-3xl font-black font-mono leading-none', clutch.archetype.color)}>
                            {clutch.score}<span className="text-xs text-slate-500 font-bold">/100</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. Decisive Final Shoot */}
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                            <Target className="w-3.5 h-3.5" /> Dernier Tir Décisif
                        </span>
                        <span className={clsx(
                            'text-[11px] font-mono font-black px-2 py-0.5 rounded-md',
                            clutch.finalDelta >= -5 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                        )}>
                            {clutch.finalDelta >= 0 ? '+' : ''}{clutch.finalDelta.toFixed(1)}% vs avant
                        </span>
                    </div>
                    <div className="flex items-baseline justify-between">
                        <span className="text-3xl font-black font-mono text-white">{clutch.finalPct.toFixed(1)}%</span>
                        <span className="text-xs text-slate-400 font-mono">{clutch.finalHits}/{clutch.finalShots} cibles</span>
                    </div>
                    <div className="space-y-1.5">
                        <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                                className="h-full rounded-full bg-gradient-to-r from-sky-400 to-cyan-300"
                                style={{ width: `${Math.min(100, clutch.finalPct)}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>Tirs précédents : <strong className="text-slate-200 font-mono">{clutch.earlierPct.toFixed(1)}%</strong></span>
                            <span className="text-emerald-300 font-bold">{clutch.finalClean5}× 5/5 final</span>
                        </div>
                    </div>
                </div>

                {/* 2. Big Races vs Standard */}
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                            <Flame className="w-3.5 h-3.5" /> Grands Rendez-Vous
                        </span>
                        <span className="text-[10px] font-bold text-slate-400">Niv. 3-5 / Poursuite</span>
                    </div>
                    {clutch.highPct !== null ? (
                        <>
                            <div className="flex items-baseline justify-between">
                                <span className="text-3xl font-black font-mono text-amber-300">{clutch.highPct.toFixed(1)}%</span>
                                <span className="text-xs text-slate-400">{clutch.highRaces} course{clutch.highRaces > 1 ? 's' : ''}</span>
                            </div>
                            <div className="space-y-1 text-[11px] text-slate-400">
                                <div className="flex items-center justify-between">
                                    <span>Tir courses classiques :</span>
                                    <span className="font-mono font-bold text-slate-200">
                                        {clutch.stdPct !== null ? `${clutch.stdPct.toFixed(1)}%` : '—'}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between">
                                    <span>Taux de podium (Enjeu) :</span>
                                    <span className="font-mono font-bold text-amber-300">
                                        {clutch.highPodiumRate !== null ? `${clutch.highPodiumRate.toFixed(0)}%` : '—'}
                                    </span>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="text-xs text-slate-500 italic py-4">
                            Aucune course de Niveau 3+ ou Poursuite disputée pour l'instant.
                        </div>
                    )}
                </div>

                {/* 3. Tight Finishes & Clutch Podiums */}
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                            <Zap className="w-3.5 h-3.5" /> Moments Décisifs
                        </span>
                        <Shield className="w-3.5 h-3.5 text-emerald-400/70" />
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center pt-1">
                        <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                            <div className="text-xl font-black font-mono text-yellow-300">{clutch.closeWins}</div>
                            <div className="text-[10px] text-slate-400 leading-tight mt-0.5">Vict. &lt;5s</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                            <div className="text-xl font-black font-mono text-emerald-300">{clutch.finalClean5Podium}</div>
                            <div className="text-[10px] text-slate-400 leading-tight mt-0.5">5/5 + Pod.</div>
                        </div>
                        <div className="p-2.5 rounded-xl bg-black/30 border border-white/5">
                            <div className="text-xl font-black font-mono text-rose-300">{clutch.closeLosses}</div>
                            <div className="text-[10px] text-slate-400 leading-tight mt-0.5">Battu &lt;5s</div>
                        </div>
                    </div>
                    <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                        <Trophy className="w-3 h-3 text-amber-400 shrink-0" />
                        <span>
                            {clutch.finalClean5Podium > 0
                                ? `${clutch.finalClean5Podium} podium${clutch.finalClean5Podium > 1 ? 's' : ''} scellé${clutch.finalClean5Podium > 1 ? 's' : ''} par un 5/5 sur le dernier tir`
                                : 'En quête d’un premier podium scellé par un 5/5 final'}
                        </span>
                    </div>
                </div>
            </div>
        </section>
    );
};

