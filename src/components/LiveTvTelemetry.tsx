import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import clsx from 'clsx';
import { Tv, Trophy, Zap, Timer } from 'lucide-react';
import { db, type Race, type SplitTimes } from '../db/db';
import { isIndividualLike, isShortIndividual, isStandingOnlyEvent } from '../utils/raceRules';

const LIVE_TV_STORAGE_KEY = 'biathlon_live_tv_hud_v1';

/**
 * Strictly optional UI preference (defaults to FALSE = OFF so existing timers stay 100% untouched).
 */
export function useLiveTvHudOption() {
    const [enabled, setEnabled] = useState<boolean>(() => {
        try {
            return localStorage.getItem(LIVE_TV_STORAGE_KEY) === 'true';
        } catch {
            return false;
        }
    });

    const toggle = () => {
        setEnabled(prev => {
            const next = !prev;
            try {
                localStorage.setItem(LIVE_TV_STORAGE_KEY, String(next));
            } catch {
                // ignore
            }
            return next;
        });
    };

    return { tvHudEnabled: enabled, toggleTvHud: toggle };
}

export const LiveTvToggleButton = ({
    enabled,
    onToggle,
}: {
    enabled: boolean;
    onToggle: () => void;
}) => (
    <button
        type="button"
        onClick={onToggle}
        title={
            enabled
                ? 'Mode Régie TV activé (lecture seule) — cliquer pour revenir au mode classique'
                : 'Activer le Mode Régie TV optionnel (écarts Record/PB, projection & barre de progression)'
        }
        className={clsx(
            'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer',
            enabled
                ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 shadow-lg shadow-cyan-500/15'
                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
        )}
    >
        <Tv className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Régie TV</span>
        <span
            className={clsx(
                'px-1.5 py-0.5 rounded text-[9px] font-black uppercase',
                enabled ? 'bg-cyan-400 text-slate-950' : 'bg-white/10 text-slate-500'
            )}
        >
            {enabled ? 'ON' : 'OFF'}
        </span>
    </button>
);

type SplitKey = 'lap1' | 'shoot1' | 'lap2' | 'shoot2' | 'lap3' | 'shoot3' | 'lap4' | 'shoot4' | 'finish';

const SPRINT_STEPS: { key: SplitKey; short: string; label: string }[] = [
    { key: 'lap1', short: 'T1', label: 'Tour 1' },
    { key: 'shoot1', short: 'C', label: 'Tir Couché' },
    { key: 'lap2', short: 'T2', label: 'Tour 2' },
    { key: 'shoot2', short: 'D', label: 'Tir Debout' },
    { key: 'finish', short: 'ARR', label: 'Arrivée' },
];

const INDIV_STEPS: { key: SplitKey; short: string; label: string }[] = [
    { key: 'lap1', short: 'T1', label: 'Tour 1' },
    { key: 'shoot1', short: 'C1', label: 'Couché 1' },
    { key: 'lap2', short: 'T2', label: 'Tour 2' },
    { key: 'shoot2', short: 'C2', label: 'Couché 2' },
    { key: 'lap3', short: 'T3', label: 'Tour 3' },
    { key: 'shoot3', short: 'D1', label: 'Debout 1' },
    { key: 'lap4', short: 'T4', label: 'Tour 4' },
    { key: 'shoot4', short: 'D2', label: 'Debout 2' },
    { key: 'finish', short: 'ARR', label: 'Arrivée' },
];

function getRelativeSplit(splits: SplitTimes | undefined, key: SplitKey, totalTime?: number): number | null {
    if (!splits) return null;
    const raw = splits[key];
    if (raw === undefined) {
        if (key === 'finish' && totalTime && totalTime > 0) return totalTime;
        return null;
    }
    const start = splits.start || 0;
    const isRawTs = raw > 1e12;
    const isStartTs = start > 1e12;
    const rel = isRawTs === isStartTs ? raw - start : raw;
    return rel > 0 && rel < 3600000 ? rel : null;
}

function formatClock(ms: number): string {
    if (!isFinite(ms) || ms <= 0) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function formatDelta(diffMs: number): string {
    const sign = diffMs > 0 ? '+' : '-';
    return `${sign}${(Math.abs(diffMs) / 1000).toFixed(1)}s`;
}

/**
 * 100% READ-ONLY Live TV Broadcast Telemetry Bar.
 * Never mutates DB or timer state. Only renders when `enabled === true`.
 */
export const LiveTvTelemetry = ({
    enabled,
    race,
    mode,
    hasPenaltyLoops = false,
    compact = false,
}: {
    enabled: boolean;
    race: Race;
    mode: 'sprint' | 'short_sprint' | 'pursuit' | 'individual' | 'short_individual';
    hasPenaltyLoops?: boolean;
    compact?: boolean;
}) => {
    const currentEvent = useLiveQuery(
        () => (enabled ? db.events.get(race.eventId) : undefined),
        [enabled, race.eventId]
    );
    const allEvents = useLiveQuery(() => (enabled ? db.events.toArray() : []), [enabled]);
    const allRaces = useLiveQuery(() => (enabled ? db.races.toArray() : []), [enabled]);

    const isInd = isIndividualLike(mode);
    const isShortInd = isShortIndividual(mode);
    const standOnly = isStandingOnlyEvent(currentEvent);
    const steps = isInd
        ? (isShortInd
            ? INDIV_STEPS.map(st =>
                st.key === 'shoot1' ? { ...st, short: 'C1', label: 'Couché 1' }
                : st.key === 'shoot2' ? { ...st, short: 'D1', label: 'Debout 1' }
                : st.key === 'shoot3' ? { ...st, short: 'C2', label: 'Couché 2' }
                : st.key === 'shoot4' ? { ...st, short: 'D2', label: 'Debout 2' }
                : st
            )
            : standOnly
                ? INDIV_STEPS.map(st =>
                    st.key === 'shoot1' ? { ...st, short: 'D1', label: 'Debout 1' }
                    : st.key === 'shoot2' ? { ...st, short: 'D2', label: 'Debout 2' }
                    : st.key === 'shoot3' ? { ...st, short: 'D3', label: 'Debout 3' }
                    : st.key === 'shoot4' ? { ...st, short: 'D4', label: 'Debout 4' }
                    : st
                )
                : INDIV_STEPS)
        : (standOnly
            ? SPRINT_STEPS.map(st =>
                st.key === 'shoot1' ? { ...st, short: 'D1', label: 'Debout 1' }
                : st.key === 'shoot2' ? { ...st, short: 'D2', label: 'Debout 2' }
                : st
            )
            : SPRINT_STEPS);

    const telemetry = useMemo(() => {
        if (!enabled || !currentEvent || !allEvents || !allRaces) return null;

        const location = currentEvent.location || 'Feucherolles';
        const matchingEventIds = new Set(
            allEvents
                .filter(
                    e =>
                        e.id !== undefined &&
                        e.id !== currentEvent.id &&
                        (e.location || 'Feucherolles') === location &&
                        (e.type || 'sprint') === mode
                )
                .map(e => e.id!)
        );

        const historicalRaces = allRaces.filter(
            r => matchingEventIds.has(r.eventId) && r.totalTime && r.totalTime > 0
        );

        // Site Record race (fastest historical totalTime with splits)
        const siteRecordRace =
            [...historicalRaces]
                .filter(r => r.splits && r.splits.lap1 !== undefined)
                .sort((a, b) => (a.totalTime || Infinity) - (b.totalTime || Infinity))[0] ||
            [...historicalRaces].sort((a, b) => (a.totalTime || Infinity) - (b.totalTime || Infinity))[0] ||
            null;

        // Competitor Personal Best race on this site + discipline
        const pbRace =
            [...historicalRaces]
                .filter(r => r.competitorId === race.competitorId && r.splits && r.splits.lap1 !== undefined)
                .sort((a, b) => (a.totalTime || Infinity) - (b.totalTime || Infinity))[0] ||
            [...historicalRaces]
                .filter(r => r.competitorId === race.competitorId)
                .sort((a, b) => (a.totalTime || Infinity) - (b.totalTime || Infinity))[0] ||
            null;

        // Find latest recorded split for current live race
        let latestKey: SplitKey | null = null;
        let latestElapsed: number | null = null;
        for (let i = steps.length - 1; i >= 0; i--) {
            const k = steps[i].key;
            const rel = getRelativeSplit(race.splits, k, race.totalTime);
            if (rel !== null) {
                latestKey = k;
                latestElapsed = rel;
                break;
            }
        }

        // Standard Individual time penalty (non-loop mode)
        const penaltyAddedMs =
            isInd && !hasPenaltyLoops ? (race.penaltyCount || 0) * 15000 : 0;

        let deltaSiteMs: number | null = null;
        let deltaPbMs: number | null = null;
        let projectedFinishMs: number | null = null;

        if (latestKey && latestElapsed !== null) {
            const liveValWithPen = latestKey === 'finish' ? latestElapsed + penaltyAddedMs : latestElapsed;

            if (siteRecordRace) {
                const refAtSplit = getRelativeSplit(siteRecordRace.splits, latestKey, siteRecordRace.totalTime);
                if (refAtSplit !== null) {
                    const refCompare =
                        latestKey === 'finish' && siteRecordRace.totalTime ? siteRecordRace.totalTime : refAtSplit;
                    deltaSiteMs = liveValWithPen - refCompare;
                }
            }

            if (pbRace) {
                const pbAtSplit = getRelativeSplit(pbRace.splits, latestKey, pbRace.totalTime);
                if (pbAtSplit !== null) {
                    const pbCompare = latestKey === 'finish' && pbRace.totalTime ? pbRace.totalTime : pbAtSplit;
                    deltaPbMs = liveValWithPen - pbCompare;
                }
            }

            // Projected final finish time (only while in progress, after at least Tour 1)
            if (latestKey !== 'finish') {
                const refRace = pbRace || siteRecordRace;
                if (refRace && refRace.totalTime) {
                    const refAtSplit = getRelativeSplit(refRace.splits, latestKey, refRace.totalTime);
                    const refRawFinish = getRelativeSplit(refRace.splits, 'finish', refRace.totalTime) || refRace.totalTime;
                    if (refAtSplit && refRawFinish > refAtSplit) {
                        const paceRatio = Math.max(0.75, Math.min(1.45, latestElapsed / refAtSplit));
                        const remainingRef = refRawFinish - refAtSplit;
                        const projectedRaw = latestElapsed + remainingRef * paceRatio;
                        projectedFinishMs = Math.round(projectedRaw + penaltyAddedMs);
                    }
                }
            }
        }

        return {
            location,
            latestKey,
            siteRecordTotalMs: siteRecordRace?.totalTime ?? null,
            pbTotalMs: pbRace?.totalTime ?? null,
            deltaSiteMs,
            deltaPbMs,
            projectedFinishMs,
        };
    }, [enabled, currentEvent, allEvents, allRaces, race.splits, race.totalTime, race.competitorId, race.penaltyCount, mode, hasPenaltyLoops, steps]);

    if (!enabled) return null;

    // Determine current active step index for the visual progress rail
    const hasStarted = Boolean(race.splits?.start);
    let activeStepIdx = -1;
    if (hasStarted) {
        activeStepIdx = steps.findIndex(st => race.splits?.[st.key] === undefined);
    }

    if (compact) {
        // Compact inline bar for Pursuit table rows
        return (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                <div className="inline-flex items-center gap-0.5">
                    {steps.map((st, idx) => {
                        const done = race.splits?.[st.key] !== undefined;
                        const current = hasStarted && idx === activeStepIdx;
                        return (
                            <span
                                key={st.key}
                                className={clsx(
                                    'px-1.5 py-0.5 rounded font-black border',
                                    done
                                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                        : current
                                            ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 animate-pulse'
                                            : 'bg-white/5 border-white/10 text-slate-600'
                                )}
                            >
                                {st.short}
                            </span>
                        );
                    })}
                </div>
                {telemetry?.deltaSiteMs !== null && telemetry?.deltaSiteMs !== undefined && (
                    <span
                        className={clsx(
                            'px-1.5 py-0.5 rounded font-black border',
                            telemetry.deltaSiteMs <= 0
                                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                : 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                        )}
                    >
                        REC {formatDelta(telemetry.deltaSiteMs)}
                    </span>
                )}
                {telemetry?.projectedFinishMs && (
                    <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 font-bold">
                        Proj. {formatClock(telemetry.projectedFinishMs)}
                    </span>
                )}
            </div>
        );
    }

    return (
        <div className="rounded-2xl border border-cyan-500/30 bg-slate-950/75 p-3.5 space-y-3">
            {/* Course Progress Bar */}
            <div className="flex items-center gap-1">
                {steps.map((st, idx) => {
                    const done = race.splits?.[st.key] !== undefined;
                    const current = hasStarted && idx === activeStepIdx;
                    return (
                        <div key={st.key} className="flex-1 flex flex-col items-center gap-1">
                            <div
                                className={clsx(
                                    'h-2 w-full rounded-full transition-all',
                                    done
                                        ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]'
                                        : current
                                            ? 'bg-cyan-400 animate-pulse shadow-[0_0_10px_rgba(34,211,238,0.8)]'
                                            : 'bg-slate-800'
                                )}
                            />
                            <span
                                className={clsx(
                                    'text-[9px] font-mono font-black tracking-tight',
                                    done ? 'text-emerald-300' : current ? 'text-cyan-300' : 'text-slate-600'
                                )}
                            >
                                {st.short}
                            </span>
                        </div>
                    );
                })}
            </div>

            {/* Live Deltas & Projected Finish Strip */}
            <div className="grid grid-cols-3 gap-2 text-center">
                {/* vs Site Record */}
                <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-[9px] font-black uppercase tracking-wider text-amber-300 flex items-center justify-center gap-1">
                        <Trophy className="w-3 h-3" />
                        <span>Record Site</span>
                    </div>
                    {telemetry?.deltaSiteMs !== null && telemetry?.deltaSiteMs !== undefined ? (
                        <div
                            className={clsx(
                                'text-sm sm:text-base font-black font-mono mt-0.5',
                                telemetry.deltaSiteMs <= 0 ? 'text-emerald-400' : 'text-rose-400'
                            )}
                        >
                            {formatDelta(telemetry.deltaSiteMs)}
                        </div>
                    ) : (
                        <div className="text-xs font-mono text-slate-400 mt-0.5">
                            {telemetry?.siteRecordTotalMs ? formatClock(telemetry.siteRecordTotalMs) : '—'}
                        </div>
                    )}
                </div>

                {/* vs Personal Best */}
                <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10">
                    <div className="text-[9px] font-black uppercase tracking-wider text-violet-300 flex items-center justify-center gap-1">
                        <Zap className="w-3 h-3" />
                        <span>Record Perso</span>
                    </div>
                    {telemetry?.deltaPbMs !== null && telemetry?.deltaPbMs !== undefined ? (
                        <div
                            className={clsx(
                                'text-sm sm:text-base font-black font-mono mt-0.5',
                                telemetry.deltaPbMs <= 0 ? 'text-emerald-400' : 'text-rose-400'
                            )}
                        >
                            {formatDelta(telemetry.deltaPbMs)}
                        </div>
                    ) : (
                        <div className="text-xs font-mono text-slate-400 mt-0.5">
                            {telemetry?.pbTotalMs ? formatClock(telemetry.pbTotalMs) : '—'}
                        </div>
                    )}
                </div>

                {/* Live Projected Final Time */}
                <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-400/25">
                    <div className="text-[9px] font-black uppercase tracking-wider text-cyan-300 flex items-center justify-center gap-1">
                        <Timer className="w-3 h-3" />
                        <span>Projection</span>
                    </div>
                    <div className="text-sm sm:text-base font-black font-mono text-white mt-0.5">
                        {telemetry?.projectedFinishMs
                            ? formatClock(telemetry.projectedFinishMs)
                            : race.splits?.finish && race.totalTime
                                ? formatClock(race.totalTime)
                                : '—'}
                    </div>
                </div>
            </div>
        </div>
    );
};

