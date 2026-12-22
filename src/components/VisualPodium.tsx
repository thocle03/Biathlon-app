import { motion } from 'framer-motion';
import { Crown, Trophy } from 'lucide-react';
import clsx from 'clsx';

export interface PodiumEntry {
    id: number;
    rank: 1 | 2 | 3;
    firstName: string;
    avatarUrl?: string;
    bibRole?: 'yellow' | 'violet' | 'red' | null;
    bibRoles?: ('yellow' | 'violet' | 'red')[];
    primaryValue: string;
    secondaryValue?: string;
    onClick: () => void;
}

export const VisualPodium = ({
    title,
    subtitle,
    entries,
}: {
    title: string;
    subtitle?: string;
    entries: PodiumEntry[];
}) => {
    if (entries.length < 2) return null;

    const first = entries.find(e => e.rank === 1);
    const second = entries.find(e => e.rank === 2);
    const third = entries.find(e => e.rank === 3);

    // Classic Olympic stage order on desktop: [2nd, 1st, 3rd]
    const ordered: { entry: PodiumEntry; stepHeight: string; orderCls: string; delay: number }[] = [];
    if (second) ordered.push({ entry: second, stepHeight: 'sm:min-h-[138px]', orderCls: 'order-2 sm:order-1', delay: 0.08 });
    if (first) ordered.push({ entry: first, stepHeight: 'sm:min-h-[172px]', orderCls: 'order-1 sm:order-2', delay: 0 });
    if (third) ordered.push({ entry: third, stepHeight: 'sm:min-h-[118px]', orderCls: 'order-3 sm:order-3', delay: 0.16 });

    const styleByRank = {
        1: {
            border: 'border-yellow-400/50 border-t-4 border-t-yellow-400 shadow-[0_12px_36px_rgba(250,204,21,0.18)]',
            bg: 'bg-slate-950 bg-[radial-gradient(ellipse_at_top,rgba(250,204,21,0.16),transparent_68%)]',
            stepBg: 'from-yellow-300 via-amber-400 to-yellow-600 text-slate-950',
            valColor: 'text-yellow-300',
            medal: '🥇',
            label: '1er',
        },
        2: {
            border: 'border-slate-300/35 border-t-4 border-t-slate-300 shadow-[0_10px_28px_rgba(148,163,184,0.12)]',
            bg: 'bg-slate-950 bg-[radial-gradient(ellipse_at_top,rgba(226,232,240,0.12),transparent_68%)]',
            stepBg: 'from-slate-200 via-slate-300 to-slate-400 text-slate-950',
            valColor: 'text-slate-100',
            medal: '🥈',
            label: '2e',
        },
        3: {
            border: 'border-amber-600/45 border-t-4 border-t-amber-500 shadow-[0_10px_28px_rgba(217,119,6,0.12)]',
            bg: 'bg-slate-950 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.13),transparent_68%)]',
            stepBg: 'from-orange-400 via-amber-600 to-amber-800 text-white',
            valColor: 'text-amber-300',
            medal: '🥉',
            label: '3e',
        },
    } as const;

    return (
        <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-slate-900/75 p-5 sm:p-6 shadow-2xl">
            <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-80 h-36 rounded-full bg-yellow-500/10 blur-3xl" />

            <div className="relative flex items-center gap-2.5 mb-5">
                <div className="w-8 h-8 rounded-xl bg-yellow-500/15 border border-yellow-400/35 flex items-center justify-center text-yellow-300 shrink-0">
                    <Trophy className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                    <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-white truncate">
                        {title}
                    </h3>
                    {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
                </div>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-3 items-end gap-4 pt-1">
                {ordered.map(({ entry, stepHeight, orderCls, delay }) => {
                    const st = styleByRank[entry.rank];

                    return (
                        <motion.div
                            key={entry.id}
                            initial={{ opacity: 0, y: 22, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.4, delay, ease: [0.22, 1, 0.36, 1] }}
                            onClick={entry.onClick}
                            className={clsx('group cursor-pointer flex flex-col items-center', orderCls)}
                        >
                            {/* Crisp Solid Dark Card (High Contrast) */}
                            <div
                                className={clsx(
                                    'w-full rounded-t-2xl rounded-b-lg border px-4 py-5 flex flex-col items-center text-center justify-center gap-2.5 transition-transform duration-300 group-hover:-translate-y-1.5',
                                    st.border,
                                    st.bg,
                                    stepHeight
                                )}
                            >
                                {/* Optional Athlete Photo (only rendered if photo exists) */}
                                {entry.avatarUrl ? (
                                    <div className="relative">
                                        {entry.rank === 1 && (
                                            <Crown className="w-5 h-5 text-yellow-400 mx-auto mb-1 drop-shadow-[0_0_8px_rgba(250,204,21,0.75)]" />
                                        )}
                                        <img
                                            src={entry.avatarUrl}
                                            alt={entry.firstName}
                                            className="w-14 h-14 rounded-full object-cover border-2 border-white/30 shadow-lg"
                                        />
                                        <span className="absolute -bottom-1 -right-1 text-base leading-none">{st.medal}</span>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-center gap-1.5">
                                        {entry.rank === 1 && (
                                            <Crown className="w-5 h-5 text-yellow-400 drop-shadow-[0_0_8px_rgba(250,204,21,0.75)]" />
                                        )}
                                        <span className="text-2xl leading-none">{st.medal}</span>
                                    </div>
                                )}

                                {/* Athlete Name + Bib Dot(s) */}
                                <div className="flex items-center justify-center gap-1.5 max-w-full">
                                    <span
                                        className={clsx(
                                            'font-black tracking-tight truncate',
                                            entry.rank === 1 ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl',
                                            entry.bibRole === 'yellow'
                                                ? 'text-yellow-400 drop-shadow-[0_0_10px_rgba(250,204,21,0.35)]'
                                                : entry.bibRole === 'violet'
                                                    ? 'text-violet-400 drop-shadow-[0_0_10px_rgba(167,139,250,0.35)]'
                                                    : entry.bibRole === 'red'
                                                        ? 'text-rose-400 drop-shadow-[0_0_10px_rgba(248,113,113,0.35)]'
                                                        : 'text-white'
                                        )}
                                    >
                                        {entry.firstName}
                                    </span>
                                    {(() => {
                                        const dots = entry.bibRoles && entry.bibRoles.length > 0
                                            ? entry.bibRoles
                                            : entry.bibRole
                                                ? [entry.bibRole]
                                                : [];
                                        if (dots.length === 0) return null;
                                        return (
                                            <span className="inline-flex items-center gap-1 shrink-0">
                                                {dots.map(b => (
                                                    <span
                                                        key={b}
                                                        className={clsx(
                                                            'w-2.5 h-2.5 rounded-full ring-2 shrink-0',
                                                            b === 'yellow'
                                                                ? 'bg-yellow-400 ring-yellow-400/30'
                                                                : b === 'violet'
                                                                    ? 'bg-violet-400 ring-violet-400/30'
                                                                    : 'bg-red-500 ring-red-500/30'
                                                        )}
                                                        title={
                                                            b === 'yellow'
                                                                ? 'Dossard Jaune'
                                                                : b === 'violet'
                                                                    ? 'Dossard Violet (Leader du Lieu)'
                                                                    : 'Dossard Rouge (Leader Discipline)'
                                                        }
                                                    />
                                                ))}
                                            </span>
                                        );
                                    })()}
                                </div>

                                {/* Chrono & Gap */}
                                <div className="space-y-0.5">
                                    <div
                                        className={clsx(
                                            'font-mono font-black leading-none',
                                            entry.rank === 1 ? 'text-2xl sm:text-3xl' : 'text-xl sm:text-2xl',
                                            st.valColor
                                        )}
                                    >
                                        {entry.primaryValue}
                                    </div>
                                    {entry.secondaryValue && (
                                        <div className="text-xs font-mono text-slate-400">
                                            {entry.secondaryValue}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Metallic Podium Pedestal Step */}
                            <div
                                className={clsx(
                                    'w-[94%] rounded-b-xl bg-gradient-to-r text-center font-mono font-black tracking-widest shadow-lg',
                                    st.stepBg,
                                    entry.rank === 1 ? 'py-2.5 text-sm' : entry.rank === 2 ? 'py-1.5 text-xs' : 'py-1 text-xs'
                                )}
                            >
                                #{entry.rank}
                            </div>
                        </motion.div>
                    );
                })}
            </div>
        </section>
    );
};
