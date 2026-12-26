import { useMemo, useState, type ReactNode } from 'react';
import clsx from 'clsx';
import {
    Snowflake,
    Target,
    Timer,
    Zap,
    TrendingUp,
    Activity,
    Gauge,
    Award,
    ChevronDown,
    ChevronUp,
    Crosshair,
    Flame,
} from 'lucide-react';
import type { BiathlonEvent, Competitor, Race, ShootingScore } from '../db/db';
import { getShootingPosture, isIndividualLike } from '../utils/raceRules';
import type { EventRecordBadges, RecordTag } from '../utils/eventRecords';

interface EventSessionStatsProps {
    event: BiathlonEvent;
    races: Race[];
    competitors: Competitor[];
    recordBadges?: EventRecordBadges | null;
    renderBibName: (competitorId: number | undefined, fallbackName?: string, extraClass?: string) => ReactNode;
    onSelectCompetitor: (competitorId: number) => void;
}

const RecordMiniPills = ({ tags }: { tags?: RecordTag[] }) => {
    if (!tags || tags.length === 0) return null;
    return (
        <span className="inline-flex flex-wrap items-center gap-1 ml-1">
            {tags.map((t, i) => (
                <span
                    key={`${t.kind}-${i}`}
                    title={t.title}
                    className={clsx(
                        'px-1.5 py-[1px] rounded text-[9px] font-black uppercase tracking-tight border leading-tight',
                        t.kind === 'site'
                            ? 'bg-yellow-500/20 border-yellow-400/50 text-yellow-300'
                            : t.kind === 'year'
                                ? 'bg-cyan-500/15 border-cyan-400/45 text-cyan-300'
                                : 'bg-fuchsia-500/15 border-fuchsia-400/45 text-fuchsia-300'
                    )}
                >
                    {t.shortLabel}
                </span>
            ))}
        </span>
    );
};

function getDuration(end: number | undefined, start: number): number | null {
    if (end === undefined) return null;
    const isEndTs = end > 1e12;
    const isStartTs = start > 1e12;
    const diff = isEndTs === isStartTs ? end - start : end;
    return diff > 0 ? diff : null;
}

function getStageDuration(start: number | undefined, end: number | undefined): number | null {
    if (start === undefined || end === undefined) return null;
    if ((end > 1e12) !== (start > 1e12)) return null;
    const dur = end - start;
    if (dur >= 4000 && dur <= 120000) return dur;
    return null;
}

function formatMs(ms: number | null | undefined): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '-';
    return new Date(ms).toISOString().slice(14, 21);
}

function formatShootMs(ms: number | null | undefined): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '-';
    if (ms < 60000) {
        return `${(ms / 1000).toFixed(1)}s`;
    }
    const mins = Math.floor(ms / 60000);
    const secs = ((ms % 60000) / 1000).toFixed(1).padStart(4, '0');
    return `${mins}m${secs}s`;
}

function formatGap(gapMs: number): string {
    if (gapMs <= 50) return 'Leader';
    return `+${(gapMs / 1000).toFixed(1)}s`;
}

const MEDAL_BADGE = [
    'bg-yellow-500/20 text-yellow-300 border-yellow-400/50',
    'bg-slate-300/20 text-slate-200 border-slate-300/40',
    'bg-amber-700/25 text-amber-300 border-amber-600/45',
];

export const EventSessionStats = ({
    event,
    races,
    competitors,
    recordBadges,
    renderBibName,
    onSelectCompetitor,
}: EventSessionStatsProps) => {
    const [showFullSki, setShowFullSki] = useState(false);

    const stats = useMemo(() => {
        if (!event || event.type === 'relay') return null;

        const isIndividual = isIndividualLike(event.type);
        const expectedLaps = isIndividual ? 5 : 3;
        const totalShotsPerAthlete = isIndividual ? 20 : 10;
        const compMap = new Map(competitors.map(c => [c.id!, c]));

        const completed = races
            .filter(r => r.totalTime && r.totalTime > 0)
            .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

        if (completed.length === 0) return null;

        interface LapEntry {
            competitorId: number;
            raceId: number;
            name: string;
            time: number;
            finalRank: number;
        }

        interface SkiEntry {
            competitorId: number;
            raceId: number;
            name: string;
            skiTime: number;
            finalRank: number;
            errors: number;
            hits: number;
            totalShots: number;
        }

        interface ShootSpeedEntry {
            competitorId: number;
            raceId: number;
            name: string;
            time: number;
            stageTag?: string;
            finalRank: number;
        }

        interface CombinedRangeEntry {
            competitorId: number;
            raceId: number;
            name: string;
            totalRangeTime: number;
            hits: number;
            totalShots: number;
            finalRank: number;
        }

        interface ConsistencyEntry {
            competitorId: number;
            raceId: number;
            name: string;
            spreadMs: number;
            minLap: number;
            maxLap: number;
            finalRank: number;
        }

        const lapsByNumber = new Map<number, LapEntry[]>();
        for (let i = 1; i <= expectedLaps; i++) lapsByNumber.set(i, []);

        const skiList: SkiEntry[] = [];
        const proneBestByAthlete = new Map<number, ShootSpeedEntry>();
        const standBestByAthlete = new Map<number, ShootSpeedEntry>();
        const combinedRangeList: CombinedRangeEntry[] = [];
        const consistencyList: ConsistencyEntry[] = [];

        let totalProneHits = 0;
        let totalProneShots = 0;
        let totalStandHits = 0;
        let totalStandShots = 0;
        let totalCleanStages = 0;
        let totalStagesCount = 0;
        const perfectAthletes: { competitorId: number; name: string; raceId: number }[] = [];

        let overallBestLap: { lapNum: number; time: number; raceId: number } | null = null;

        // Per-target session breakdown (only populated if targets[0..4] exist on this event)
        const targetTotals = [0, 0, 0, 0, 0];
        const targetHits = [0, 0, 0, 0, 0];
        let hasBulletData = false;

        const recordTargets = (sc?: ShootingScore) => {
            if (!sc?.targets || sc.targets.length !== 5) return;
            hasBulletData = true;
            for (let i = 0; i < 5; i++) {
                targetTotals[i]++;
                if (sc.targets[i]) targetHits[i]++;
            }
        };

        completed.forEach((race, idx) => {
            const finalRank = idx + 1;
            const compName = compMap.get(race.competitorId)?.name || 'Inconnu';
            const s = race.splits || {};
            const startVal = s.start || 0;
            const finishVal = s.finish || race.totalTime || 0;
            const totalDuration = getDuration(finishVal, startVal) || race.totalTime || 0;

            // --- Extract all laps ---
            const laps: { num: number; time: number }[] = [];
            const l1 = getDuration(s.lap1, startVal);
            if (l1 && l1 > 2000 && l1 < 600000) laps.push({ num: 1, time: l1 });

            if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) {
                const d = s.lap2 - s.shoot1;
                if (d > 2000 && d < 600000) laps.push({ num: 2, time: d });
            }

            if (isIndividual) {
                if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) {
                    const d = s.lap3 - s.shoot2;
                    if (d > 2000 && d < 600000) laps.push({ num: 3, time: d });
                }
                if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) {
                    const d = s.lap4 - s.shoot3;
                    if (d > 2000 && d < 600000) laps.push({ num: 4, time: d });
                }
            }

            const lastShoot = isIndividual ? s.shoot4 : s.shoot2;
            const lastLapNum = expectedLaps;
            if (lastShoot !== undefined) {
                let lastLapTime: number | null = null;
                if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) {
                    lastLapTime = s.finish - lastShoot;
                } else if (lastShoot < 1e12 && totalDuration > lastShoot) {
                    lastLapTime = totalDuration - lastShoot;
                } else if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime) {
                    const absFinish = startVal + race.totalTime;
                    if (absFinish > lastShoot) lastLapTime = absFinish - lastShoot;
                }
                if (lastLapTime && lastLapTime > 2000 && lastLapTime < 600000) {
                    laps.push({ num: lastLapNum, time: lastLapTime });
                }
            }

            for (const l of laps) {
                lapsByNumber.get(l.num)?.push({
                    competitorId: race.competitorId,
                    raceId: race.id!,
                    name: compName,
                    time: l.time,
                    finalRank,
                });
                if (!overallBestLap || l.time < overallBestLap.time) {
                    overallBestLap = { lapNum: l.num, time: l.time, raceId: race.id! };
                }
            }

            // --- Shooting scores & stage durations ---
            const stageDefs: {
                posture: 'prone' | 'stand';
                score?: ShootingScore;
                start?: number;
                end?: number;
                tag?: string;
            }[] = isIndividual
                ? [
                    { posture: getShootingPosture(event, 1), score: race.shooting1, start: s.lap1, end: s.shoot1, tag: 'T1' },
                    { posture: getShootingPosture(event, 2), score: race.shooting2, start: s.lap2, end: s.shoot2, tag: 'T2' },
                    { posture: getShootingPosture(event, 3), score: race.shooting3, start: s.lap3, end: s.shoot3, tag: 'T3' },
                    { posture: getShootingPosture(event, 4), score: race.shooting4, start: s.lap4, end: s.shoot4, tag: 'T4' },
                ]
                : [
                    { posture: getShootingPosture(event, 1), score: race.shooting1, start: s.lap1, end: s.shoot1, tag: 'T1' },
                    { posture: getShootingPosture(event, 2), score: race.shooting2, start: s.lap2, end: s.shoot2, tag: 'T2' },
                ];

            let raceErrors = 0;
            let validRangeSum = 0;
            let validRangeStages = 0;

            for (const st of stageDefs) {
                const errs = st.score?.errors ?? 0;
                const hits = Math.max(0, 5 - errs);
                raceErrors += errs;
                totalStagesCount++;
                if (errs === 0) totalCleanStages++;

                if (st.posture === 'prone') {
                    totalProneShots += 5;
                    totalProneHits += hits;
                } else {
                    totalStandShots += 5;
                    totalStandHits += hits;
                }

                recordTargets(st.score);

                const dur = getStageDuration(st.start, st.end);
                if (dur !== null) {
                    validRangeSum += dur;
                    validRangeStages++;

                    // Strictly 5/5 (errors === 0) for fastest Prone / Standing shooting speed
                    if (errs === 0) {
                        const map = st.posture === 'prone' ? proneBestByAthlete : standBestByAthlete;
                        const prev = map.get(race.competitorId);
                        if (!prev || dur < prev.time) {
                            map.set(race.competitorId, {
                                competitorId: race.competitorId,
                                raceId: race.id!,
                                name: compName,
                                time: dur,
                                stageTag: st.tag,
                                finalRank,
                            });
                        }
                    }
                }
            }

            const raceHits = Math.max(0, totalShotsPerAthlete - raceErrors);
            if (raceErrors === 0) {
                perfectAthletes.push({ competitorId: race.competitorId, name: compName, raceId: race.id! });
            }

            if (validRangeStages === stageDefs.length) {
                combinedRangeList.push({
                    competitorId: race.competitorId,
                    raceId: race.id!,
                    name: compName,
                    totalRangeTime: validRangeSum,
                    hits: raceHits,
                    totalShots: totalShotsPerAthlete,
                    finalRank,
                });
            }

            if (laps.length === expectedLaps) {
                const skiTime = laps.reduce((acc, l) => acc + l.time, 0);
                skiList.push({
                    competitorId: race.competitorId,
                    raceId: race.id!,
                    name: compName,
                    skiTime,
                    finalRank,
                    errors: raceErrors,
                    hits: raceHits,
                    totalShots: totalShotsPerAthlete,
                });

                const times = laps.map(l => l.time);
                const minLap = Math.min(...times);
                const maxLap = Math.max(...times);
                consistencyList.push({
                    competitorId: race.competitorId,
                    raceId: race.id!,
                    name: compName,
                    spreadMs: maxLap - minLap,
                    minLap,
                    maxLap,
                    finalRank,
                });
            }
        });

        skiList.sort((a, b) => a.skiTime - b.skiTime);
        const proneSpeedTop3 = Array.from(proneBestByAthlete.values())
            .sort((a, b) => a.time - b.time)
            .slice(0, 3);
        const standSpeedTop3 = Array.from(standBestByAthlete.values())
            .sort((a, b) => a.time - b.time)
            .slice(0, 3);

        combinedRangeList.sort((a, b) => a.totalRangeTime - b.totalRangeTime);
        consistencyList.sort((a, b) => a.spreadMs - b.spreadMs);

        // Compute "Sauvé par le Tir" (best positive delta: skiRank - finalRank)
        // and "Pénalisé au Tir" (worst negative delta: finalRank - skiRank)
        let savedByShooting: {
            competitorId: number;
            name: string;
            skiRank: number;
            finalRank: number;
            delta: number;
            hits: number;
            totalShots: number;
        } | null = null;
        let hurtByShooting: {
            competitorId: number;
            name: string;
            skiRank: number;
            finalRank: number;
            delta: number;
            errors: number;
        } | null = null;

        skiList.forEach((entry, idx) => {
            const skiRank = idx + 1;
            const gain = skiRank - entry.finalRank;
            if (gain > 0 && (!savedByShooting || gain > savedByShooting.delta)) {
                savedByShooting = {
                    competitorId: entry.competitorId,
                    name: entry.name,
                    skiRank,
                    finalRank: entry.finalRank,
                    delta: gain,
                    hits: entry.hits,
                    totalShots: entry.totalShots,
                };
            }
            const loss = entry.finalRank - skiRank;
            if (loss > 0 && (!hurtByShooting || loss > hurtByShooting.delta)) {
                hurtByShooting = {
                    competitorId: entry.competitorId,
                    name: entry.name,
                    skiRank,
                    finalRank: entry.finalRank,
                    delta: loss,
                    errors: entry.errors,
                };
            }
        });

        const lapTitles = isIndividual
            ? [
                { num: 1, label: 'Tour 1', sub: 'Départ → Tir 1' },
                { num: 2, label: 'Tour 2', sub: 'Tir 1 → Tir 2' },
                { num: 3, label: 'Tour 3', sub: 'Tir 2 → Tir 3' },
                { num: 4, label: 'Tour 4', sub: 'Tir 3 → Tir 4' },
                { num: 5, label: 'Tour 5', sub: 'Dernier Tour' },
            ]
            : [
                { num: 1, label: 'Tour 1', sub: 'Départ → Couché' },
                { num: 2, label: 'Tour 2', sub: 'Couché → Debout' },
                { num: 3, label: 'Tour 3', sub: 'Dernier Tour' },
            ];

        const lapRankings = lapTitles.map(meta => {
            const entries = (lapsByNumber.get(meta.num) || []).sort((a, b) => a.time - b.time);
            const avgMs = entries.length > 0
                ? entries.reduce((sum, e) => sum + e.time, 0) / entries.length
                : null;
            return {
                ...meta,
                top3: entries.slice(0, 3),
                totalCount: entries.length,
                avgMs,
            };
        });

        const totalShotsAll = totalProneShots + totalStandShots;
        const totalHitsAll = totalProneHits + totalStandHits;
        const avgRaceTime = completed.reduce((s, r) => s + (r.totalTime || 0), 0) / completed.length;
        const avgSkiTime = skiList.length > 0
            ? skiList.reduce((s, x) => s + x.skiTime, 0) / skiList.length
            : null;
        const podiumSpreadMs = completed.length >= 3
            ? (completed[2].totalTime || 0) - (completed[0].totalTime || 0)
            : null;
        const fieldSpreadMs = completed.length >= 2
            ? (completed[completed.length - 1].totalTime || 0) - (completed[0].totalTime || 0)
            : null;

        return {
            isIndividual,
            totalParticipants: completed.length,
            totalShotsPerAthlete,
            skiList,
            proneSpeedTop3,
            standSpeedTop3,
            lapRankings,
            overallBestLap: overallBestLap as { lapNum: number; time: number; raceId: number } | null,
            fastestCombinedRange: combinedRangeList[0] || null,
            mostConsistent: consistencyList[0] || null,
            savedByShooting: savedByShooting as {
                competitorId: number;
                name: string;
                skiRank: number;
                finalRank: number;
                delta: number;
                hits: number;
                totalShots: number;
            } | null,
            hurtByShooting: hurtByShooting as {
                competitorId: number;
                name: string;
                skiRank: number;
                finalRank: number;
                delta: number;
                errors: number;
            } | null,
            shooting: {
                totalHits: totalHitsAll,
                totalShots: totalShotsAll,
                globalPct: totalShotsAll > 0 ? (totalHitsAll / totalShotsAll) * 100 : 0,
                proneHits: totalProneHits,
                proneShots: totalProneShots,
                pronePct: totalProneShots > 0 ? (totalProneHits / totalProneShots) * 100 : 0,
                standHits: totalStandHits,
                standShots: totalStandShots,
                standPct: totalStandShots > 0 ? (totalStandHits / totalStandShots) * 100 : 0,
                cleanStages: totalCleanStages,
                totalStages: totalStagesCount,
                perfectAthletes,
            },
            density: {
                avgRaceTime,
                avgSkiTime,
                podiumSpreadMs,
                fieldSpreadMs,
            },
            bullets: hasBulletData
                ? targetTotals.map((tot, i) => ({
                    index: i + 1,
                    hits: targetHits[i],
                    total: tot,
                    pct: tot > 0 ? (targetHits[i] / tot) * 100 : 0,
                }))
                : null,
        };
    }, [event, races, competitors]);

    if (!stats) return null;

    const displayedSki = showFullSki ? stats.skiList : stats.skiList.slice(0, 3);
    const hasAnyLapData = stats.lapRankings.some(l => l.top3.length > 0);

    return (
        <section className="space-y-6 pt-2">
            {/* Section Title Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-[11px] font-black uppercase tracking-wider mb-1.5">
                        <Activity className="w-3.5 h-3.5" />
                        <span>Décryptage de la Session</span>
                    </div>
                    <h2 className="text-2xl font-black text-white">
                        Podiums Techniques &amp; Temps Intermédiaires
                    </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 font-bold">
                        🎯 {stats.shooting.globalPct.toFixed(1)}% de réussite globale
                    </span>
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-bold">
                        {stats.shooting.cleanStages} tir{stats.shooting.cleanStages > 1 ? 's' : ''} à 5/5
                    </span>
                </div>
            </div>

            {/* ROW 1: TOP 3 SKI TIME + TOP 3 PRONE 5/5 SPEED + TOP 3 STANDING 5/5 SPEED */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* 1. Top 3 Temps de Ski (Hors Tir) */}
                <div className="glass-panel rounded-3xl p-5 border border-purple-500/25 bg-gradient-to-br from-purple-950/30 via-slate-900/70 to-slate-900/80 flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between gap-2 mb-4">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-400/35 flex items-center justify-center text-purple-300">
                                    <Zap className="w-4 h-4" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-black uppercase tracking-wider text-white">
                                        Top 3 Temps de Ski
                                    </h3>
                                    <p className="text-[11px] text-purple-300/80 font-medium">
                                        Temps cumulé sur la piste (hors tir)
                                    </p>
                                </div>
                            </div>
                        </div>

                        {stats.skiList.length > 0 ? (
                            <div className="space-y-2.5">
                                {displayedSki.map((item, idx) => {
                                    const gap = item.skiTime - stats.skiList[0].skiTime;
                                    const rankDelta = idx + 1 - item.finalRank; // negative = finished worse than ski rank
                                    return (
                                        <div
                                            key={item.raceId}
                                            onClick={() => onSelectCompetitor(item.competitorId)}
                                            className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] cursor-pointer transition-all"
                                        >
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <span className={clsx(
                                                    'w-7 h-7 rounded-xl border flex items-center justify-center font-black font-mono text-xs shrink-0',
                                                    MEDAL_BADGE[idx] || 'bg-white/5 text-slate-400 border-white/10'
                                                )}>
                                                    {idx + 1}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="text-sm truncate flex flex-wrap items-center gap-y-0.5">
                                                        {renderBibName(item.competitorId, item.name)}
                                                        <RecordMiniPills tags={recordBadges?.skiByRaceId.get(item.raceId)} />
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5">
                                                        <span>#{item.finalRank} final</span>
                                                        <span>·</span>
                                                        <span className={item.errors === 0 ? 'text-emerald-400' : 'text-slate-400'}>
                                                            {item.hits}/{item.totalShots}
                                                        </span>
                                                        {rankDelta !== 0 && (
                                                            <span className={clsx(
                                                                'font-bold',
                                                                rankDelta > 0 ? 'text-emerald-400' : 'text-rose-400'
                                                            )}>
                                                                ({rankDelta > 0 ? `+${rankDelta}` : rankDelta})
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-right font-mono shrink-0">
                                                <div className={clsx(
                                                    'text-sm font-black',
                                                    idx === 0 ? 'text-purple-300' : 'text-white'
                                                )}>
                                                    {formatMs(item.skiTime)}
                                                </div>
                                                <div className="text-[10px] text-slate-500">
                                                    {idx === 0 ? 'Meilleur ski' : formatGap(gap)}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="py-8 text-center text-xs text-slate-500 italic">
                                Temps intermédiaires de ski non renseignés sur cette course
                            </div>
                        )}
                    </div>

                    {stats.skiList.length > 3 && (
                        <button
                            type="button"
                            onClick={() => setShowFullSki(v => !v)}
                            className="mt-3 w-full py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 border border-purple-400/25 text-[11px] font-bold text-purple-200 flex items-center justify-center gap-1 transition-colors cursor-pointer"
                        >
                            {showFullSki ? (
                                <>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>Réduire au Top 3</span>
                                </>
                            ) : (
                                <>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                    <span>Voir tout le classement ski ({stats.skiList.length})</span>
                                </>
                            )}
                        </button>
                    )}
                </div>

                {/* 2. Top 3 Vitesse Tir Couché (5/5 uniquement) */}
                <div className="glass-panel rounded-3xl p-5 border border-emerald-500/25 bg-gradient-to-br from-emerald-950/30 via-slate-900/70 to-slate-900/80">
                    <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
                                <Target className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                                    Vitesse Tir Couché
                                </h3>
                                <p className="text-[11px] text-emerald-300/80 font-medium">
                                    Top 3 sur les tirs parfaits (5/5 uniquement)
                                </p>
                            </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-black text-emerald-300 shrink-0">
                            5/5
                        </span>
                    </div>

                    {stats.proneSpeedTop3.length > 0 ? (
                        <div className="space-y-2.5">
                            {stats.proneSpeedTop3.map((item, idx) => {
                                const gap = item.time - stats.proneSpeedTop3[0].time;
                                return (
                                    <div
                                        key={`${item.raceId}-${item.stageTag || 'p'}`}
                                        onClick={() => onSelectCompetitor(item.competitorId)}
                                        className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] cursor-pointer transition-all"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className={clsx(
                                                'w-7 h-7 rounded-xl border flex items-center justify-center font-black font-mono text-xs shrink-0',
                                                MEDAL_BADGE[idx]
                                            )}>
                                                {idx + 1}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="text-sm truncate flex items-center gap-1.5">
                                                    {renderBibName(item.competitorId, item.name)}
                                                    {item.stageTag && (
                                                        <span className="px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-mono font-bold">
                                                            {item.stageTag}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[10px] text-slate-400 font-mono">
                                                    5/5 Couché · #{item.finalRank} final
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right font-mono shrink-0">
                                            <div className={clsx(
                                                'text-sm font-black',
                                                idx === 0 ? 'text-emerald-300' : 'text-white'
                                            )}>
                                                {formatShootMs(item.time)}
                                            </div>
                                            <div className="text-[10px] text-slate-500">
                                                {idx === 0 ? 'Flash 5/5' : formatGap(gap)}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="py-8 text-center text-xs text-slate-500 italic">
                            Aucun 5/5 chronométré au tir couché sur cette session
                        </div>
                    )}
                </div>

                {/* 3. Top 3 Vitesse Tir Debout (5/5 uniquement) */}
                <div className="glass-panel rounded-3xl p-5 border border-amber-500/25 bg-gradient-to-br from-amber-950/30 via-slate-900/70 to-slate-900/80">
                    <div className="flex items-center justify-between gap-2 mb-4">
                        <div className="flex items-center gap-2.5">
                            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/35 flex items-center justify-center text-amber-300">
                                <Crosshair className="w-4 h-4" />
                            </div>
                            <div>
                                <h3 className="text-sm font-black uppercase tracking-wider text-white">
                                    Vitesse Tir Debout
                                </h3>
                                <p className="text-[11px] text-amber-300/80 font-medium">
                                    Top 3 sur les tirs parfaits (5/5 uniquement)
                                </p>
                            </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-lg bg-amber-500/15 border border-amber-400/30 text-[10px] font-black text-amber-300 shrink-0">
                            5/5
                        </span>
                    </div>

                    {stats.standSpeedTop3.length > 0 ? (
                        <div className="space-y-2.5">
                            {stats.standSpeedTop3.map((item, idx) => {
                                const gap = item.time - stats.standSpeedTop3[0].time;
                                return (
                                    <div
                                        key={`${item.raceId}-${item.stageTag || 's'}`}
                                        onClick={() => onSelectCompetitor(item.competitorId)}
                                        className="flex items-center justify-between gap-2 p-2.5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.07] cursor-pointer transition-all"
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span className={clsx(
                                                'w-7 h-7 rounded-xl border flex items-center justify-center font-black font-mono text-xs shrink-0',
                                                MEDAL_BADGE[idx]
                                            )}>
                                                {idx + 1}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="text-sm truncate flex items-center gap-1.5">
                                                    {renderBibName(item.competitorId, item.name)}
                                                    {item.stageTag && (
                                                        <span className="px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 text-[10px] font-mono font-bold">
                                                            {item.stageTag}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[10px] text-slate-400 font-mono">
                                                    5/5 Debout · #{item.finalRank} final
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right font-mono shrink-0">
                                            <div className={clsx(
                                                'text-sm font-black',
                                                idx === 0 ? 'text-amber-300' : 'text-white'
                                            )}>
                                                {formatShootMs(item.time)}
                                            </div>
                                            <div className="text-[10px] text-slate-500">
                                                {idx === 0 ? 'Flash 5/5' : formatGap(gap)}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="py-8 text-center text-xs text-slate-500 italic">
                            Aucun 5/5 chronométré au tir debout sur cette session
                        </div>
                    )}
                </div>
            </div>

            {/* ROW 2: TOP 3 PAR TOUR */}
            {hasAnyLapData && (
                <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-cyan-500/20 bg-slate-900/60 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                            <Snowflake className="w-5 h-5 text-cyan-400" />
                            <div>
                                <h3 className="text-base font-black text-white">
                                    Top 3 par Tour
                                </h3>
                                <p className="text-xs text-slate-400">
                                    Meilleurs chronos sur chaque boucle de la course
                                </p>
                            </div>
                        </div>
                        {stats.overallBestLap && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-xs font-bold text-cyan-200 font-mono">
                                <Snowflake className="w-3.5 h-3.5 text-cyan-300" />
                                <span>Record session : {formatMs(stats.overallBestLap.time)} (Tour {stats.overallBestLap.lapNum})</span>
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {stats.lapRankings.map(lap => (
                            <div
                                key={lap.num}
                                className="rounded-2xl p-4 bg-slate-950/65 border border-white/10 space-y-3"
                            >
                                <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2.5">
                                    <div>
                                        <div className="text-sm font-black text-white flex items-center gap-1.5">
                                            <span className="px-2 py-0.5 rounded-lg bg-cyan-500/15 text-cyan-300 text-xs font-mono">
                                                T{lap.num}
                                            </span>
                                            <span>{lap.label}</span>
                                        </div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">{lap.sub}</div>
                                    </div>
                                    {lap.avgMs && (
                                        <div className="text-right">
                                            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                                                Moy.
                                            </div>
                                            <div className="text-xs font-mono font-bold text-slate-300">
                                                {formatMs(lap.avgMs)}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {lap.top3.length > 0 ? (
                                    <div className="space-y-2">
                                        {lap.top3.map((entry, idx) => {
                                            const gap = entry.time - lap.top3[0].time;
                                            const isSessionBest =
                                                stats.overallBestLap &&
                                                stats.overallBestLap.lapNum === lap.num &&
                                                stats.overallBestLap.raceId === entry.raceId;
                                            return (
                                                <div
                                                    key={entry.raceId}
                                                    onClick={() => onSelectCompetitor(entry.competitorId)}
                                                    className={clsx(
                                                        'flex items-center justify-between gap-2 p-2 rounded-xl border cursor-pointer transition-all',
                                                        isSessionBest
                                                            ? 'bg-cyan-500/10 border-cyan-400/35 hover:bg-cyan-500/15'
                                                            : 'bg-white/[0.03] border-white/[0.06] hover:bg-white/[0.08]'
                                                    )}
                                                >
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <span className={clsx(
                                                            'w-6 h-6 rounded-lg border flex items-center justify-center font-black font-mono text-[11px] shrink-0',
                                                            MEDAL_BADGE[idx]
                                                        )}>
                                                            {idx + 1}
                                                        </span>
                                                        <div className="text-xs sm:text-sm truncate flex flex-wrap items-center gap-1">
                                                            {renderBibName(entry.competitorId, entry.name)}
                                                            {isSessionBest && (
                                                                <span title="Tour le plus rapide de la session">
                                                                    <Snowflake className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                                                </span>
                                                            )}
                                                            <RecordMiniPills tags={recordBadges?.lapByKey.get(`${entry.raceId}:${lap.num}`)} />
                                                        </div>
                                                    </div>
                                                    <div className="text-right font-mono shrink-0">
                                                        <div className={clsx(
                                                            'text-xs sm:text-sm font-black',
                                                            isSessionBest ? 'text-cyan-300' : idx === 0 ? 'text-white' : 'text-slate-200'
                                                        )}>
                                                            {formatMs(entry.time)}
                                                        </div>
                                                        <div className="text-[10px] text-slate-500">
                                                            {idx === 0 ? (isSessionBest ? 'Record' : '1er') : formatGap(gap)}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="py-4 text-center text-xs text-slate-500 italic">
                                        Non chronométré
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* ROW 3: COLLECTIVE SHOOTING BAR + EXTRA SESSION INSIGHTS */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Collective Shooting Breakdown */}
                <div className="lg:col-span-5 glass-panel rounded-3xl p-5 border border-white/10 bg-slate-900/60 space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Award className="w-4 h-4 text-emerald-400" />
                            <h3 className="text-sm font-black uppercase tracking-wider text-white">
                                Bilan Tir de la Session
                            </h3>
                        </div>
                        <span className="font-mono text-xs font-bold text-slate-400">
                            {stats.shooting.totalHits}/{stats.shooting.totalShots} cibles
                        </span>
                    </div>

                    <div className="space-y-3">
                        {/* Prone Bar */}
                        <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-emerald-300">Tir Couché</span>
                                <span className="font-mono font-black text-white">
                                    {stats.shooting.pronePct.toFixed(1)}%
                                    <span className="text-slate-500 font-normal ml-1.5">
                                        ({stats.shooting.proneHits}/{stats.shooting.proneShots})
                                    </span>
                                </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-300"
                                    style={{ width: `${Math.min(100, stats.shooting.pronePct)}%` }}
                                />
                            </div>
                        </div>

                        {/* Standing Bar */}
                        <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-bold text-amber-300">Tir Debout</span>
                                <span className="font-mono font-black text-white">
                                    {stats.shooting.standPct.toFixed(1)}%
                                    <span className="text-slate-500 font-normal ml-1.5">
                                        ({stats.shooting.standHits}/{stats.shooting.standShots})
                                    </span>
                                </span>
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden">
                                <div
                                    className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300"
                                    style={{ width: `${Math.min(100, stats.shooting.standPct)}%` }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Perfect Shooters List */}
                    <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-slate-400 font-semibold">
                            Sans-faute ({stats.totalShotsPerAthlete}/{stats.totalShotsPerAthlete}) :
                        </span>
                        {stats.shooting.perfectAthletes.length > 0 ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                                {stats.shooting.perfectAthletes.map(pa => (
                                    <button
                                        key={pa.raceId}
                                        type="button"
                                        onClick={() => onSelectCompetitor(pa.competitorId)}
                                        className="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-400/35 hover:bg-emerald-500/25 transition-colors cursor-pointer"
                                    >
                                        {renderBibName(pa.competitorId, pa.name, 'text-xs')}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <span className="text-slate-500 italic">Aucun</span>
                        )}
                    </div>

                    {/* Optional Target-by-Target Session Strip (races >= 17/12/2026) */}
                    {stats.bullets && (
                        <div className="pt-2 border-t border-white/10 space-y-2">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                Précision par Cible (1 à 5) sur cette course
                            </div>
                            <div className="grid grid-cols-5 gap-1.5">
                                {stats.bullets.map(b => (
                                    <div
                                        key={b.index}
                                        className="rounded-xl bg-slate-950/70 border border-white/10 p-2 text-center"
                                    >
                                        <div className="text-[10px] font-mono text-slate-400">C{b.index}</div>
                                        <div className={clsx(
                                            'text-xs font-black font-mono mt-0.5',
                                            b.pct >= 80 ? 'text-emerald-400' : b.pct >= 60 ? 'text-amber-300' : 'text-rose-400'
                                        )}>
                                            {b.pct.toFixed(0)}%
                                        </div>
                                        <div className="text-[9px] text-slate-500 font-mono">
                                            {b.hits}/{b.total}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* 4 Extra Insight Cards */}
                <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Rapidité Globale Pas de Tir */}
                    <div
                        onClick={() => stats.fastestCombinedRange && onSelectCompetitor(stats.fastestCombinedRange.competitorId)}
                        className={clsx(
                            'glass-panel rounded-2xl p-4 border border-orange-500/25 bg-orange-500/[0.04] flex flex-col justify-between transition-colors',
                            stats.fastestCombinedRange && 'cursor-pointer hover:bg-orange-500/[0.09]'
                        )}
                    >
                        <div className="flex items-center gap-2 text-orange-300 text-[11px] font-black uppercase tracking-wider">
                            <Flame className="w-4 h-4" />
                            <span>Pas de Tir le Plus Rapide</span>
                        </div>
                        {stats.fastestCombinedRange ? (
                            <div className="mt-2.5 space-y-1">
                                <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-xl font-black font-mono text-white">
                                        {formatShootMs(stats.fastestCombinedRange.totalRangeTime)}
                                    </span>
                                    <span className="text-xs font-mono font-bold text-orange-300">
                                        {stats.fastestCombinedRange.hits}/{stats.fastestCombinedRange.totalShots}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    {renderBibName(stats.fastestCombinedRange.competitorId, stats.fastestCombinedRange.name)}
                                    <span className="text-slate-400 text-[11px]">Cumul tous tirs</span>
                                </div>
                            </div>
                        ) : (
                            <div className="text-xs text-slate-500 italic mt-3">Données indisponibles</div>
                        )}
                    </div>

                    {/* Métronome / Régularité en Piste */}
                    <div
                        onClick={() => stats.mostConsistent && onSelectCompetitor(stats.mostConsistent.competitorId)}
                        className={clsx(
                            'glass-panel rounded-2xl p-4 border border-sky-500/25 bg-sky-500/[0.04] flex flex-col justify-between transition-colors',
                            stats.mostConsistent && 'cursor-pointer hover:bg-sky-500/[0.09]'
                        )}
                    >
                        <div className="flex items-center gap-2 text-sky-300 text-[11px] font-black uppercase tracking-wider">
                            <Gauge className="w-4 h-4" />
                            <span>Métronome (Régularité Tours)</span>
                        </div>
                        {stats.mostConsistent ? (
                            <div className="mt-2.5 space-y-1">
                                <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-xl font-black font-mono text-white">
                                        ±{(stats.mostConsistent.spreadMs / 1000).toFixed(1)}s
                                    </span>
                                    <span className="text-[11px] font-mono text-sky-300">
                                        {formatMs(stats.mostConsistent.minLap)} – {formatMs(stats.mostConsistent.maxLap)}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    {renderBibName(stats.mostConsistent.competitorId, stats.mostConsistent.name)}
                                    <span className="text-slate-400 text-[11px]">Écart min/max</span>
                                </div>
                            </div>
                        ) : (
                            <div className="text-xs text-slate-500 italic mt-3">Données indisponibles</div>
                        )}
                    </div>

                    {/* Sauvé par le Tir (Ski Rank vs Final Rank) */}
                    <div
                        onClick={() => stats.savedByShooting && onSelectCompetitor(stats.savedByShooting.competitorId)}
                        className={clsx(
                            'glass-panel rounded-2xl p-4 border border-emerald-500/25 bg-emerald-500/[0.04] flex flex-col justify-between transition-colors',
                            stats.savedByShooting && 'cursor-pointer hover:bg-emerald-500/[0.09]'
                        )}
                    >
                        <div className="flex items-center gap-2 text-emerald-300 text-[11px] font-black uppercase tracking-wider">
                            <TrendingUp className="w-4 h-4" />
                            <span>Meilleur Gain grâce au Tir</span>
                        </div>
                        {stats.savedByShooting ? (
                            <div className="mt-2.5 space-y-1">
                                <div className="flex items-baseline justify-between gap-2">
                                    <span className="text-xl font-black font-mono text-emerald-300">
                                        +{stats.savedByShooting.delta} place{stats.savedByShooting.delta > 1 ? 's' : ''}
                                    </span>
                                    <span className="text-xs font-mono text-slate-300">
                                        #{stats.savedByShooting.skiRank} ski → #{stats.savedByShooting.finalRank}
                                    </span>
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    {renderBibName(stats.savedByShooting.competitorId, stats.savedByShooting.name)}
                                    <span className="text-emerald-300/90 font-mono text-[11px]">
                                        {stats.savedByShooting.hits}/{stats.savedByShooting.totalShots}
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <div className="text-xs text-slate-500 italic mt-3">
                                Classement fidèle aux temps de ski
                            </div>
                        )}
                    </div>

                    {/* Densité & Chronos Moyens de la Session */}
                    <div className="glass-panel rounded-2xl p-4 border border-indigo-500/25 bg-indigo-500/[0.04] flex flex-col justify-between">
                        <div className="flex items-center gap-2 text-indigo-300 text-[11px] font-black uppercase tracking-wider">
                            <Timer className="w-4 h-4" />
                            <span>Rythme &amp; Densité du Peloton</span>
                        </div>
                        <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs font-mono">
                            <div className="rounded-xl bg-black/25 px-2.5 py-1.5 border border-white/5">
                                <div className="text-[10px] text-slate-400 font-sans">Moy. Course</div>
                                <div className="font-black text-white">{formatMs(stats.density.avgRaceTime)}</div>
                            </div>
                            <div className="rounded-xl bg-black/25 px-2.5 py-1.5 border border-white/5">
                                <div className="text-[10px] text-slate-400 font-sans">Moy. Ski</div>
                                <div className="font-black text-purple-300">{formatMs(stats.density.avgSkiTime)}</div>
                            </div>
                            <div className="rounded-xl bg-black/25 px-2.5 py-1.5 border border-white/5">
                                <div className="text-[10px] text-slate-400 font-sans">Écart Podium</div>
                                <div className="font-black text-amber-300">
                                    {stats.density.podiumSpreadMs !== null ? `+${(stats.density.podiumSpreadMs / 1000).toFixed(1)}s` : '-'}
                                </div>
                            </div>
                            <div className="rounded-xl bg-black/25 px-2.5 py-1.5 border border-white/5">
                                <div className="text-[10px] text-slate-400 font-sans">1er → Dernier</div>
                                <div className="font-black text-slate-200">
                                    {stats.density.fieldSpreadMs !== null ? `+${(stats.density.fieldSpreadMs / 1000).toFixed(1)}s` : '-'}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
};

