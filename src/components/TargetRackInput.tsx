import clsx from 'clsx';
import type { ShootingScore } from '../db/db';

export function defaultTargets(): boolean[] {
    return [true, true, true, true, true];
}

export function targetsFromShootingScore(score?: ShootingScore): boolean[] {
    if (score?.targets && score.targets.length === 5) {
        return score.targets.map(Boolean);
    }
    const errors = Math.max(0, Math.min(5, score?.errors || 0));
    const hits = 5 - errors;
    // Fallback for legacy scores without target positions: first `hits` cleared, last `errors` missed
    return [0, 1, 2, 3, 4].map(i => i < hits);
}

export function countErrorsFromTargets(targets: boolean[]): number {
    return targets.filter(t => !t).length;
}

export function buildShootingScore(targets: boolean[]): ShootingScore {
    const clean = [0, 1, 2, 3, 4].map(i => targets[i] ?? true);
    return {
        errors: countErrorsFromTargets(clean),
        targets: clean,
    };
}

interface TargetRackInputProps {
    label?: string;
    targets: boolean[];
    onChange: (nextTargets: boolean[]) => void;
    accent?: 'emerald' | 'blue';
    compact?: boolean;
}

/**
 * Interactive 5-target biathlon rack:
 * - Defaults to 5/5 cleared (white/emerald glowing targets, 0 errors).
 * - Click any target #1..#5 to toggle it RED (miss/fault) or back to cleared!
 */
export const TargetRackInput = ({
    label,
    targets,
    onChange,
    accent = 'emerald',
    compact = false,
}: TargetRackInputProps) => {
    const safeTargets = [0, 1, 2, 3, 4].map(i => targets[i] ?? true);
    const errors = countErrorsFromTargets(safeTargets);
    const hits = 5 - errors;

    const toggleTarget = (index: number) => {
        const next = [...safeTargets];
        next[index] = !next[index];
        onChange(next);
    };

    if (compact) {
        return (
            <div className="flex items-center gap-1.5">
                {safeTargets.map((isHit, idx) => (
                    <button
                        key={idx}
                        type="button"
                        onClick={() => toggleTarget(idx)}
                        title={`Cible ${idx + 1} : ${isHit ? 'Blanchie (cliquer pour faute)' : 'Ratée / Rouge (cliquer pour annuler)'}`}
                        className={clsx(
                            'w-7 h-7 rounded-full border-2 flex items-center justify-center text-[11px] font-black transition-all active:scale-90 cursor-pointer',
                            isHit
                                ? accent === 'emerald'
                                    ? 'bg-white border-emerald-400 text-slate-900 shadow-[0_0_8px_rgba(52,211,153,0.45)]'
                                    : 'bg-white border-blue-400 text-slate-900 shadow-[0_0_8px_rgba(96,165,250,0.45)]'
                                : 'bg-red-600 border-red-300 text-white shadow-[0_0_10px_rgba(239,68,68,0.75)] scale-105'
                        )}
                    >
                        {idx + 1}
                    </button>
                ))}
                <span
                    className={clsx(
                        'ml-1 text-xs font-mono font-black min-w-[26px]',
                        errors === 0 ? 'text-emerald-400' : 'text-red-400'
                    )}
                >
                    {hits}/5
                </span>
            </div>
        );
    }

    return (
        <div className="bg-white/5 p-4 rounded-2xl border border-white/10 space-y-3">
            {label && (
                <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-300">{label}</span>
                    <div className="flex items-center gap-2">
                        <span
                            className={clsx(
                                'font-mono font-black text-sm px-2.5 py-0.5 rounded-full border',
                                errors === 0
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                                    : 'bg-red-500/15 text-red-300 border-red-500/40'
                            )}
                        >
                            {hits}/5 {errors > 0 ? `· ${errors} faute${errors > 1 ? 's' : ''}` : '· Sans-faute'}
                        </span>
                        {errors > 0 && (
                            <button
                                type="button"
                                onClick={() => onChange(defaultTargets())}
                                className="text-[11px] font-bold text-slate-400 hover:text-white px-2 py-0.5 rounded-lg bg-white/5 hover:bg-white/10 cursor-pointer"
                                title="Remettre les 5 cibles à 0 faute"
                            >
                                5/5
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* 5 Clickable Biathlon Targets */}
            <div className="flex items-center justify-between gap-2 sm:gap-3 px-1">
                {safeTargets.map((isHit, idx) => (
                    <button
                        key={idx}
                        type="button"
                        onClick={() => toggleTarget(idx)}
                        title={`Balle ${idx + 1} : ${isHit ? 'Touchée (cliquer pour passer en rouge / faute)' : 'Ratée / Faute (cliquer pour blanchir)'}`}
                        className={clsx(
                            'flex-1 aspect-square max-w-[60px] rounded-full border-[3px] flex flex-col items-center justify-center transition-all active:scale-90 cursor-pointer relative',
                            isHit
                                ? accent === 'emerald'
                                    ? 'bg-slate-100 border-emerald-400 text-slate-900 shadow-[0_0_16px_rgba(52,211,153,0.4)] hover:border-emerald-300'
                                    : 'bg-slate-100 border-blue-400 text-slate-900 shadow-[0_0_16px_rgba(96,165,250,0.4)] hover:border-blue-300'
                                : 'bg-gradient-to-br from-red-500 to-rose-700 border-red-300 text-white shadow-[0_0_18px_rgba(239,68,68,0.75)] scale-105'
                        )}
                    >
                        <span className="text-base sm:text-lg font-black leading-none">{idx + 1}</span>
                        <span
                            className={clsx(
                                'text-[9px] font-black uppercase tracking-tight leading-none mt-0.5',
                                isHit ? 'text-emerald-700' : 'text-red-100'
                            )}
                        >
                            {isHit ? 'OK' : 'RATÉ'}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
};
