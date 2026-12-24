import { useEffect, useRef, useState } from 'react';
import { Volume2, Square, Play, Timer } from 'lucide-react';
import clsx from 'clsx';
import { playShootingGoBeep, playShootingReadyBeep } from '../utils/sound';

export interface StartBeeperPlayer {
    competitorId: number;
    name: string;
    delaySec: number; // Relative delay in seconds (0 = starts immediately on Bip 2)
}

interface ShootingStartBeeperProps {
    players: StartBeeperPlayer[];
    compact?: boolean;
    title?: string;
}

/**
 * Rapid 2-Beep Start Horn for Shooting Duels / Triels:
 * - Bip 1 (PRÊT !) : short sharp horn immediately
 * - Bip 2 (PARTEZ !) : 1.3s later, noticeably longer & higher horn
 * - If any shooter has a relative handicap delay (e.g. +3s), displays their
 *   live countdown and triggers a dedicated GO beep right when they are released!
 */
export const ShootingStartBeeper = ({
    players,
    compact = false,
    title = 'Départ Rapide (2 Bips)',
}: ShootingStartBeeperProps) => {
    const [phase, setPhase] = useState<'idle' | 'ready' | 'go'>('idle');
    const [elapsedMs, setElapsedMs] = useState<number>(0);
    const timersRef = useRef<number[]>([]);
    const rafRef = useRef<number | null>(null);
    const goStartAtRef = useRef<number>(0);

    const clearAll = () => {
        timersRef.current.forEach(id => window.clearTimeout(id));
        timersRef.current = [];
        if (rafRef.current !== null) {
            window.cancelAnimationFrame(rafRef.current);
            rafRef.current = null;
        }
    };

    useEffect(() => {
        return () => clearAll();
    }, []);

    // Reset if match players change
    const playersKey = players.map(p => `${p.competitorId}:${p.delaySec}`).join('|');
    useEffect(() => {
        clearAll();
        setPhase('idle');
        setElapsedMs(0);
    }, [playersKey]);

    const handleStop = () => {
        clearAll();
        setPhase('idle');
        setElapsedMs(0);
    };

    const handleLaunch = () => {
        clearAll();
        setPhase('ready');
        setElapsedMs(0);

        // BIP 1 : PRÊT ! (immediate, short)
        playShootingReadyBeep();

        // BIP 2 : PARTEZ ! (1.3s later, longer & slightly higher tone)
        const goTimer = window.setTimeout(() => {
            playShootingGoBeep();
            setPhase('go');
            goStartAtRef.current = performance.now();

            const tick = () => {
                setElapsedMs(performance.now() - goStartAtRef.current);
                rafRef.current = window.requestAnimationFrame(tick);
            };
            rafRef.current = window.requestAnimationFrame(tick);

            // Schedule secondary GO beeps for handicapped shooters (unique positive delays)
            const uniqueDelays = Array.from(
                new Set(players.map(p => p.delaySec).filter(d => d > 0))
            ).sort((a, b) => a - b);

            uniqueDelays.forEach(delaySec => {
                const hTimer = window.setTimeout(() => {
                    playShootingGoBeep();
                }, delaySec * 1000);
                timersRef.current.push(hTimer);
            });
        }, 1300);

        timersRef.current.push(goTimer);
    };

    const hasHandicaps = players.some(p => p.delaySec > 0);
    const elapsedSec = elapsedMs / 1000;

    return (
        <div
            className={clsx(
                'rounded-2xl border transition-all',
                phase === 'ready'
                    ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.3)]'
                    : phase === 'go'
                        ? 'bg-emerald-500/15 border-emerald-400/70 shadow-[0_0_28px_rgba(52,211,153,0.28)]'
                        : 'bg-slate-950/75 border-white/15',
                compact ? 'p-3.5 space-y-2.5' : 'p-5 space-y-3.5'
            )}
        >
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                    <div
                        className={clsx(
                            'rounded-xl flex items-center justify-center border shrink-0',
                            compact ? 'w-9 h-9' : 'w-11 h-11',
                            phase === 'ready'
                                ? 'bg-amber-400 text-slate-950 border-amber-200 animate-pulse'
                                : phase === 'go'
                                    ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-400/35'
                        )}
                    >
                        <Volume2 className={compact ? 'w-4 h-4' : 'w-5 h-5'} />
                    </div>
                    <div>
                        <div className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                            {title}
                        </div>
                        <div className={clsx('font-black leading-tight', compact ? 'text-sm' : 'text-lg')}>
                            {phase === 'idle' && (
                                <span className="text-white">
                                    Bip 1 <span className="text-amber-300">PRÊT</span> → Bip 2{' '}
                                    <span className="text-emerald-300">PARTEZ</span>
                                </span>
                            )}
                            {phase === 'ready' && (
                                <span className="text-amber-300 tracking-wider animate-pulse">
                                    🔔 PRÊT ! (Attention au départ...)
                                </span>
                            )}
                            {phase === 'go' && (
                                <span className="text-emerald-300 tracking-wider inline-flex items-center gap-2">
                                    <span>🔥 PARTEZ !</span>
                                    <span className="font-mono text-white text-sm px-2 py-0.5 rounded-lg bg-black/50 border border-white/15 inline-flex items-center gap-1">
                                        <Timer className="w-3.5 h-3.5 text-emerald-300" />
                                        {elapsedSec.toFixed(1)}s
                                    </span>
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {phase !== 'idle' && (
                        <button
                            type="button"
                            onClick={handleStop}
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                            <Square className="w-3.5 h-3.5 fill-current" /> Stop
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleLaunch}
                        className={clsx(
                            'rounded-xl font-black inline-flex items-center gap-2 shadow-lg transition-all active:scale-95 cursor-pointer',
                            compact ? 'px-4 py-2 text-xs' : 'px-6 py-3 text-sm',
                            phase === 'idle'
                                ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-slate-950'
                                : 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
                        )}
                    >
                        <Play className="w-4 h-4 fill-current" />
                        <span>{phase === 'idle' ? 'Lancer le départ (2 Bips)' : 'Relancer'}</span>
                    </button>
                </div>
            </div>

            {/* Handicap Staggered Release Bar (only shown if handicaps differ in this match) */}
            {hasHandicaps && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                    {players.map(p => {
                        const remaining = Math.max(0, p.delaySec - elapsedSec);
                        const isReleased = phase === 'go' && remaining <= 0.02;
                        const isWaiting = phase === 'go' && remaining > 0.02;
                        return (
                            <div
                                key={p.competitorId}
                                className={clsx(
                                    'px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-xs transition-all',
                                    isReleased
                                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                                        : isWaiting
                                            ? 'bg-amber-500/20 border-amber-400/60 text-amber-200 animate-pulse'
                                            : 'bg-black/40 border-white/10 text-slate-300'
                                )}
                            >
                                <span className="font-black truncate">{p.name}</span>
                                <span className="font-mono font-black shrink-0">
                                    {phase === 'go'
                                        ? isReleased
                                            ? 'GO !'
                                            : `-${remaining.toFixed(1)}s`
                                        : p.delaySec > 0
                                            ? `+${p.delaySec}s`
                                            : '0s (GO)'}
                                </span>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

