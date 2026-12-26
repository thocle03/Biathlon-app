import clsx from 'clsx';
import type { Race, ShootingScore } from '../db/db';

function getTargetArray(score?: ShootingScore): boolean[] {
    if (score?.targets && score.targets.length === 5) {
        return score.targets;
    }
    const errs = Math.max(0, Math.min(5, score?.errors || 0));
    const hits = 5 - errs;
    return Array.from({ length: 5 }, (_, i) => i < hits);
}

const MiniRackRow = ({
    label,
    score,
    compact,
}: {
    label: string;
    score?: ShootingScore;
    compact?: boolean;
}) => {
    const targets = getTargetArray(score);
    const hits = targets.filter(Boolean).length;
    const isExact = Boolean(score?.targets && score.targets.length === 5);

    return (
        <div
            title={`${label} : ${hits}/5${isExact ? ' (cibles exactes 1–5)' : ''}`}
            className={clsx(
                'inline-flex items-center gap-1 rounded-md bg-slate-950/90 border border-white/10',
                compact ? 'px-1.5 py-0.5' : 'px-2 py-1'
            )}
        >
            <span className={clsx('font-mono font-black text-slate-400', compact ? 'text-[8px] w-2.5' : 'text-[9px] w-3')}>
                {label}
            </span>
            <div className="flex items-center gap-[3px]">
                {targets.map((hit, idx) => (
                    <span
                        key={idx}
                        className={clsx(
                            'rounded-full transition-transform',
                            compact ? 'w-2 h-2' : 'w-2.5 h-2.5',
                            hit
                                ? 'bg-white shadow-[0_0_5px_rgba(255,255,255,0.75)] ring-1 ring-emerald-300/60'
                                : 'bg-rose-600/95 ring-1 ring-rose-300/60 shadow-[0_0_4px_rgba(244,63,94,0.65)]'
                        )}
                    />
                ))}
            </div>
        </div>
    );
};

export const ShootingTargetsMini = ({
    race,
    isIndividual,
    standingOnly = false,
    shortIndividual = false,
    compact = false,
    showTotal = true,
}: {
    race: Race;
    isIndividual: boolean;
    standingOnly?: boolean;
    shortIndividual?: boolean;
    compact?: boolean;
    showTotal?: boolean;
}) => {
    const stages = isIndividual
        ? shortIndividual
            ? [
                { label: 'C1', score: race.shooting1 },
                { label: 'D1', score: race.shooting2 },
                { label: 'C2', score: race.shooting3 },
                { label: 'D2', score: race.shooting4 },
            ]
            : [
                { label: standingOnly ? 'D1' : 'C', score: race.shooting1 },
                { label: standingOnly ? 'D2' : 'C', score: race.shooting2 },
                { label: standingOnly ? 'D3' : 'D', score: race.shooting3 },
                { label: standingOnly ? 'D4' : 'D', score: race.shooting4 },
            ]
        : [
            { label: standingOnly ? 'D1' : 'C', score: race.shooting1 },
            { label: standingOnly ? 'D2' : 'D', score: race.shooting2 },
        ];

    const totalShots = stages.length * 5;
    const totalErrors = stages.reduce((acc, s) => acc + (s.score?.errors || 0), 0);
    const totalHits = Math.max(0, totalShots - totalErrors);

    return (
        <div className="inline-flex flex-col items-center gap-1">
            {showTotal && (
                <div
                    className={clsx(
                        'font-mono font-black leading-none',
                        compact ? 'text-[11px]' : 'text-xs',
                        totalErrors === 0 ? 'text-emerald-400' : totalErrors <= 2 ? 'text-cyan-300' : 'text-rose-400'
                    )}
                >
                    {totalHits}/{totalShots}
                </div>
            )}
            <div className={clsx('grid gap-1', isIndividual ? 'grid-cols-2' : 'grid-cols-1')}>
                {stages.map((st, idx) => (
                    <MiniRackRow key={idx} label={st.label} score={st.score} compact={compact} />
                ))}
            </div>
        </div>
    );
};

