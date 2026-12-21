import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Crown, Trophy } from 'lucide-react';
import clsx from 'clsx';

export interface PodiumEntry {
    id: number;
    rank: 1 | 2 | 3;
    firstName: string;
    bibRole?: 'yellow' | 'red' | null;
    primaryValue: string;
    secondaryValue?: string;
    extraNode?: ReactNode;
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
    if (second) ordered.push({ entry: second, stepHeight: 'sm:min-h-[156px]', orderCls: 'order-2 sm:order-1', delay: 0.08 });
    if (first) ordered.push({ entry: first, stepHeight: 'sm:min-h-[192px]', orderCls: 'order-1 sm:order-2', delay: 0 });
    if (third) ordered.push({ entry: third, stepHeight: 'sm:min-h-[132px]', orderCls: 'order-3 sm:order-3', delay: 0.16 });

    const styleByRank = {
        1: {
            ring: 'from-yellow-200 via-amber-400 to-yellow-600 shadow-[0_0_40px_rgba(250,204,21,0.22)]',
            bg: 'from-yellow-500/20 via-amber-950/55 to-slate-950/90',
            stepBg: 'from-yellow-400 via-amber-500 to-yellow-700 text-slate-950',
            avatar: 'border-yellow-300 bg-yellow-500/20 text-yellow-200 shadow-[0_0_20px_rgba(250,204,21,0.35)]',
            valColor: 'text-yellow-300',
            medal: '🥇',
        },
        2: {
            ring: 'from-white via-slate-300 to-slate-500 shadow-[0_0_26px_rgba(203,213,225,0.14)]',
            bg: 'from-slate-300/15 via-slate-900/75 to-slate-950/90',
            stepBg: 'from-slate-200 via-slate-300 to-slate-500 text-slate-950',
            avatar: 'border-slate-300 bg-slate-300/15 text-slate-100',
            valColor: 'text-slate-100',
            medal: '🥈',
        },
        3: {
            ring: 'from-orange-300 via-amber-600 to-amber-900 shadow-[0_0_24px_rgba(217,119,6,0.16)]',
            bg: 'from-orange-500/15 via-stone-900/75 to-slate-950/90',
            stepBg: 'from-orange-300 via-amber-600 to-amber-800 text-white',
            avatar: 'border-amber-500 bg-amber-600/20 text-amber-200',
            valColor: 'text-amber-300',
            medal: '🥉',
        },
    } as const;

    return (
        <section className="relative overflow-hidden rounded-3xl border border-yellow-500/20 bg-gradient-to-b from-slate-900/85 via-slate-950/85 to-slate-950/95 p-5 sm:p-6 shadow-2xl">
            <div className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-96 h-48 rounded-full bg-yellow-500/15 blur-3xl" />

            <div className="relative flex items-center justify-between gap-2 mb-5">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-yellow-500/15 border border-yellow-400/35 flex items-center justify-center text-yellow-300">
                        <Trophy className="w-4 h-4" />
                    </div>
                    <div>
                        <h3 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
                            {title}
                        </h3>
                        {subtitle && <p className="text-[11px] text-slate-400">{subtitle}</p>}
                    </div>
                </div>
                <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-yellow-500/10 border border-yellow-400/25 text-[10px] font-black uppercase tracking-wider text-yellow-300">
                    IBU Podium
                </span>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-3 items-end gap-4 pt-2">
                {ordered.map(({ entry, stepHeight, orderCls, delay }) => {
                    const st = styleByRank[entry.rank];
                    const initials = entry.firstName.slice(0, 2).toUpperCase();

                    return (
                        <motion.div
                            key={entry.id}
                            initial={{ opacity: 0, y: 26, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
                            onClick={entry.onClick}
                            className={clsx('group cursor-pointer flex flex-col items-center', orderCls)}
                        >
                            {/* Athlete Card Floating Above Step */}
                            <div
                                className={clsx(
                                    'w-full rounded-2xl p-[1.5px] bg-gradient-to-b transition-transform duration-300 group-hover:-translate-y-1.5',
                                    st.ring
                                )}
                            >
                                <div
                                    className={clsx(
                                        'rounded-[14.5px] bg-gradient-to-b p-4 flex flex-col items-center text-center justify-between gap-2.5',
                                        st.bg,
                                        stepHeight
                                    )}
                                >
                                    <div className="flex flex-col items-center">
                                        {entry.rank === 1 && (
                                            <Crown className="w-5 h-5 text-yellow-300 mb-1 drop-shadow-[0_0_8px_rgba(250,204,21,0.8)]" />
                                        )}
                                        <div
                                            className={clsx(
                                                'w-12 h-12 rounded-full border-2 flex items-center justify-center font-black font-mono text-base relative',
                                                st.avatar
                                            )}
                                        >
                                            {initials}
                                            <span className="absolute -bottom-1 -right-1 text-sm leading-none">
                                                {st.medal}
                                            </span>
                                        </div>

                                        <div className="mt-2 flex items-center justify-center gap-1.5">
                                            <span
                                                className={clsx(
                                                    'font-black text-base sm:text-lg tracking-tight truncate',
                                                    entry.bibRole === 'yellow'
                                                        ? 'text-yellow-300 drop-shadow-[0_0_8px_rgba(250,204,21,0.4)]'
                                                        : entry.bibRole === 'red'
                                                            ? 'text-rose-400'
                                                            : 'text-white'
                                                )}
                                            >
                                                {entry.firstName}
                                            </span>
                                            {entry.bibRole === 'yellow' && (
                                                <span className="w-2.5 h-2.5 rounded-full bg-yellow-400 ring-2 ring-yellow-400/30 shrink-0" title="Dossard Jaune" />
                                            )}
                                            {entry.bibRole === 'red' && (
                                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 ring-2 ring-red-500/30 shrink-0" title="Dossard Rouge" />
                                            )}
                                        </div>
                                    </div>

                                    <div className="space-y-1">
                                        <div className={clsx('font-mono font-black text-lg sm:text-xl leading-none', st.valColor)}>
                                            {entry.primaryValue}
                                        </div>
                                        {entry.secondaryValue && (
                                            <div className="text-[11px] font-mono text-slate-400">
                                                {entry.secondaryValue}
                                            </div>
                                        )}
                                    </div>

                                    {entry.extraNode && (
                                        <div className="pt-1">{entry.extraNode}</div>
                                    )}
                                </div>
                            </div>

                            {/* Metallic Podium Pedestal Base */}
                            <div
                                className={clsx(
                                    'w-[94%] rounded-b-xl bg-gradient-to-r py-1.5 text-center font-mono font-black text-xs tracking-widest shadow-lg',
                                    st.stepBg,
                                    entry.rank === 1 ? 'py-2.5 text-sm' : entry.rank === 2 ? 'py-1.5' : 'py-1'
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

