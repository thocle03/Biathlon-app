import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { Crown, Medal, Sparkles, Trophy, Zap } from 'lucide-react';
import type { GlobeAward } from '../utils/globes';
import type { CompetitorBibSummary } from '../utils/bibs';
import {
    CrystalGlobeSvg,
    LocationVictoryTrophySvg,
    PodiumMedalSvg,
    SpecialTrophySvg,
    type CrystalGlobeVariant,
} from './TrophyArtworks';

const DISC_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

function formatClock(ms?: number | null): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}.${tenths}` : `${secs}.${tenths}s`;
}

function getGlobeVariant(g: GlobeAward): CrystalGlobeVariant {
    if (g.type === 'gros') return 'gros';
    if (g.category === 'location') return 'location';
    if (g.category === 'discipline') return 'discipline';
    return 'cyan';
}

/**
 * Ensures every single row physically sits ON its own glass shelf on every viewport width
 * (never wraps trophies into mid-air!).
 */
function useShelfCapacity(desktopCount: number, tabletCount: number, mobileCount = 2): number {
    const compute = () => {
        if (typeof window === 'undefined') return desktopCount;
        const w = window.innerWidth;
        if (w < 640) return mobileCount;
        if (w < 1024) return tabletCount;
        return desktopCount;
    };
    const [cap, setCap] = useState<number>(compute);

    useEffect(() => {
        const onResize = () => setCap(compute());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [desktopCount, tabletCount, mobileCount]);

    return cap;
}

function chunkIntoShelves<T>(items: T[], perShelf: number): T[][] {
    if (items.length === 0) return [];
    const safePer = Math.max(1, perShelf);
    const rows: T[][] = [];
    for (let i = 0; i < items.length; i += safePer) {
        rows.push(items.slice(i, i + safePer));
    }
    return rows;
}

/* ============================================================================
 * REUSABLE 3D MUSEUM GLASS CABINET FRAME + SHELF TIER
 * ==========================================================================*/
const MuseumCabinetShell = ({
    headerIcon,
    title,
    count,
    subtitle,
    legend,
    accentBorder = 'border-amber-500/25',
    children,
}: {
    headerIcon: React.ReactNode;
    title: string;
    count: number;
    subtitle: string;
    legend?: React.ReactNode;
    accentBorder?: string;
    children: React.ReactNode;
}) => (
    <section
        className={clsx(
            'relative rounded-[28px] p-[6px] bg-gradient-to-b from-stone-700/80 via-stone-900 to-black shadow-[0_30px_70px_rgba(0,0,0,0.85)] border',
            accentBorder
        )}
    >
        <div
            className="relative overflow-hidden rounded-[22px] border border-white/10 shadow-[inset_0_0_60px_rgba(0,0,0,0.92)]"
            style={{
                background:
                    'radial-gradient(ellipse at 50% 0%, rgba(45,42,58,0.65) 0%, rgba(10,12,20,0.97) 55%, rgba(4,6,12,1) 100%)',
            }}
        >
            {/* Fluted architectural museum back-wall paneling */}
            <div
                className="pointer-events-none absolute inset-0 opacity-[0.14]"
                style={{
                    backgroundImage:
                        'repeating-linear-gradient(90deg, rgba(255,255,255,0.09) 0px, rgba(255,255,255,0.09) 1px, transparent 1px, transparent 34px)',
                }}
            />
            {/* Recessed 3D Side Walls */}
            <div className="pointer-events-none absolute inset-y-0 left-0 w-8 sm:w-14 bg-gradient-to-r from-black/80 via-black/35 to-transparent border-r border-white/[0.04]" />
            <div className="pointer-events-none absolute inset-y-0 right-0 w-8 sm:w-14 bg-gradient-to-l from-black/80 via-black/35 to-transparent border-l border-white/[0.04]" />

            {/* Top Cornice Header */}
            <div className="relative z-20 px-5 sm:px-6 py-4 bg-gradient-to-b from-black/90 via-stone-950/90 to-transparent border-b border-amber-400/20 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    {headerIcon}
                    <div>
                        <h3 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center gap-2">
                            <span>{title}</span>
                            <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/30">
                                {count}
                            </span>
                        </h3>
                        <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                            <span>{subtitle}</span>
                        </p>
                    </div>
                </div>
                {legend}
            </div>

            {/* Shelves Stack */}
            <div className="relative z-10 divide-y divide-white/[0.06]">{children}</div>

            {/* Subtle Front Display Glass Door Reflection Sheen */}
            <div
                className="pointer-events-none absolute inset-0 z-30 opacity-[0.11]"
                style={{
                    background:
                        'linear-gradient(118deg, transparent 0%, transparent 28%, rgba(255,255,255,0.55) 33%, rgba(255,255,255,0.06) 37%, transparent 45%, transparent 72%, rgba(255,255,255,0.28) 76%, transparent 80%)',
                }}
            />
        </div>
    </section>
);

const IlluminatedGlassShelf = ({
    spotCount,
    tone = 'crystal',
    children,
}: {
    spotCount: number;
    tone?: 'gold' | 'crystal';
    children: React.ReactNode;
}) => (
    <div className="relative pt-3 pb-5 px-3 sm:px-6">
        {/* Recessed Ceiling LED Spotlights */}
        <div className="flex items-center justify-around px-6 sm:px-10 mb-0.5 relative z-10">
            {Array.from({ length: Math.min(6, Math.max(2, spotCount)) }).map((_, idx) => (
                <div key={idx} className="flex flex-col items-center">
                    <div className="w-7 h-2 rounded-b-full bg-slate-900 border-x border-b border-white/15 flex items-center justify-center shadow-md">
                        <div
                            className={clsx(
                                'w-4 h-1 rounded-full',
                                tone === 'gold'
                                    ? 'bg-amber-200 shadow-[0_0_14px_4px_rgba(253,224,71,0.75)]'
                                    : 'bg-cyan-100 shadow-[0_0_14px_4px_rgba(224,242,254,0.7)]'
                            )}
                        />
                    </div>
                </div>
            ))}
        </div>

        {/* Single Horizontal Row of Trophies Resting Directly on This Shelf */}
        <div className="relative z-10 flex flex-nowrap items-end justify-center gap-2 sm:gap-5 pb-1">
            {children}
        </div>

        {/* Thick 3D Perspective Beveled Glass Shelf */}
        <div className="relative -mt-12 pt-10 pointer-events-none select-none">
            <div className="mx-2 h-6 rounded-t-sm bg-gradient-to-b from-white/[0.07] via-cyan-100/[0.11] to-white/[0.18] border-t border-x border-white/20 transform-gpu [clip-path:polygon(3%_0%,97%_0%,100%_100%,0%_100%)]" />
            <div
                className={clsx(
                    'h-3 w-full rounded-b-md border-t border-b relative overflow-hidden shadow-[0_14px_28px_rgba(0,0,0,0.85)]',
                    tone === 'gold'
                        ? 'bg-gradient-to-r from-slate-800/80 via-amber-100/35 to-slate-800/80 border-t-amber-200/65 border-b-amber-500/30'
                        : 'bg-gradient-to-r from-slate-800/80 via-cyan-100/35 to-slate-800/80 border-t-white/60 border-b-cyan-300/25'
                )}
            >
                <div className="absolute inset-y-0 left-1/4 right-1/4 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
            </div>
            <div className="flex justify-between px-4 -mt-0.5">
                <div className="w-6 h-2.5 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
                <div className="w-6 h-2.5 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
            </div>
            <div
                className={clsx(
                    'mx-auto w-3/4 h-5 -mt-1 blur-xl opacity-35',
                    tone === 'gold' ? 'bg-amber-400/40' : 'bg-cyan-300/30'
                )}
            />
        </div>
    </div>
);

/* ============================================================================
 * 1. 3D CRYSTAL GLOBE ITEM (All Gros & Petits Globes Unified on Shelves!)
 * ==========================================================================*/
const ShowcaseGlobe3D = ({
    globe,
    onInspect,
}: {
    globe: GlobeAward;
    onInspect: (g: GlobeAward) => void;
}) => {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });
    const variant = getGlobeVariant(globe);
    const isBig = globe.type === 'gros';
    const size = isBig ? 120 : 94;

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setTilt({ rx: (0.5 - y) * 16, ry: (x - 0.5) * 24, hovering: true });
    };

    const accentPip = isBig
        ? 'bg-amber-400 shadow-[0_0_8px_rgba(250,204,21,0.9)]'
        : variant === 'location'
            ? 'bg-violet-400 shadow-[0_0_8px_rgba(168,85,247,0.9)]'
            : 'bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.9)]';

    const spotlightColor = isBig
        ? 'rgba(253, 224, 71, 0.22)'
        : variant === 'location'
            ? 'rgba(216, 180, 254, 0.16)'
            : 'rgba(253, 164, 175, 0.16)';

    const topLabel = isBig
        ? 'GROS GLOBE'
        : globe.category === 'location'
            ? (globe.location || 'LIEU').toUpperCase()
            : (DISC_LABELS[globe.discipline || ''] || globe.discipline || 'DISC.').toUpperCase();

    const subLabel = isBig
        ? `Mondial · ${globe.year}`
        : globe.category === 'discipline'
            ? `${globe.location} · ${globe.year}`
            : `Général · ${globe.year}`;

    return (
        <button
            type="button"
            onClick={() => onInspect(globe)}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, hovering: false })}
            style={{ perspective: '900px' }}
            className="relative group flex flex-col items-center justify-end pt-6 pb-1 px-1.5 sm:px-2.5 focus:outline-none cursor-pointer select-none flex-1 max-w-[175px]"
        >
            {/* Overhead Volumetric Spotlight Cone */}
            <div
                className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 w-32 h-44 transition-opacity duration-500"
                style={{
                    background: `linear-gradient(180deg, ${spotlightColor} 0%, rgba(255,255,255,0.03) 65%, transparent 100%)`,
                    clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                    opacity: tilt.hovering ? 1 : 0.6,
                    filter: 'blur(6px)',
                }}
            />

            {/* 3D Interactive Crystal Globe */}
            <div
                className="relative z-10 transition-transform duration-200 ease-out will-change-transform"
                style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hovering ? -10 : 0}px) scale(${tilt.hovering ? 1.07 : 1})`,
                    transformStyle: 'preserve-3d',
                    filter: tilt.hovering
                        ? isBig
                            ? 'drop-shadow(0 18px 24px rgba(0,0,0,0.75)) drop-shadow(0 0 22px rgba(250,204,21,0.35))'
                            : 'drop-shadow(0 16px 22px rgba(0,0,0,0.78)) drop-shadow(0 0 16px rgba(255,255,255,0.22))'
                        : 'drop-shadow(0 12px 14px rgba(0,0,0,0.72))',
                }}
            >
                <CrystalGlobeSvg variant={variant} year={globe.year} location={globe.location} discipline={globe.discipline} size={size} />
            </div>

            {/* Cast Shadow */}
            <div
                className="pointer-events-none relative z-0 -mt-2.5 h-3 rounded-full transition-all duration-300"
                style={{
                    width: isBig ? '84px' : '66px',
                    background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.38) 55%, transparent 78%)',
                    transform: `scale(${tilt.hovering ? 0.84 : 1})`,
                    opacity: tilt.hovering ? 0.65 : 0.95,
                }}
            />

            {/* Mirror Reflection on Glass */}
            <div
                className="pointer-events-none relative z-0 -mt-1.5 overflow-hidden select-none"
                style={{
                    height: isBig ? '22px' : '17px',
                    opacity: tilt.hovering ? 0.14 : 0.24,
                    maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    filter: 'blur(1.5px)',
                }}
            >
                <div style={{ transform: 'scaleY(-1) translateY(72%)' }}>
                    <CrystalGlobeSvg variant={variant} year={globe.year} location={globe.location} discipline={globe.discipline} size={size} />
                </div>
            </div>

            {/* Museum Plaque */}
            <div
                className={clsx(
                    'relative z-20 -mt-2 px-2 py-1.5 rounded-lg border backdrop-blur-md text-center transition-all duration-300 shadow-lg w-full max-w-[132px]',
                    isBig
                        ? 'bg-gradient-to-b from-stone-900/95 to-black/95 border-amber-400/55 group-hover:border-amber-300'
                        : 'bg-gradient-to-b from-slate-900/95 to-black/95 border-white/15 group-hover:border-white/40'
                )}
            >
                <div className="flex items-center justify-center gap-1.5">
                    <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', accentPip)} />
                    <span className={clsx('text-[9px] font-black tracking-wider truncate', isBig ? 'text-amber-300' : 'text-slate-100')}>
                        {topLabel}
                    </span>
                </div>
                <div className="text-[8.5px] font-mono text-slate-400 group-hover:text-slate-200 truncate mt-0.5">
                    {subLabel}
                </div>
            </div>
        </button>
    );
};

/* ============================================================================
 * VITRINE 1 : GLOBES DE CRISTAL (Gros + Petits réunis sur étagères multiples!)
 * ==========================================================================*/
export const CrystalGlobeShowcaseCabinet = ({
    globes,
    onInspectGlobe,
}: {
    globes: GlobeAward[];
    onInspectGlobe: (g: GlobeAward) => void;
}) => {
    const perShelf = useShelfCapacity(5, 3, 2);
    const shelves = chunkIntoShelves(globes, perShelf);

    return (
        <MuseumCabinetShell
            headerIcon={
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-300/25 to-amber-600/15 border border-amber-400/40 flex items-center justify-center shadow-lg shadow-amber-500/10">
                    <Crown className="w-5 h-5 text-amber-300" />
                </div>
            }
            title="Vitrine Prestige — Globes de Cristal"
            count={globes.length}
            subtitle="Survole un globe pour le faire pivoter en 3D · Clique pour ouvrir le détail de la conquête"
            legend={
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-300 bg-black/50 px-3 py-1.5 rounded-xl border border-white/10">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#facc15]" />
                        Gros Globe
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-violet-400 shadow-[0_0_6px_#a855f7]" />
                        Cristal · Lieu
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-rose-400 shadow-[0_0_6px_#f43f5e]" />
                        Cristal · Discipline
                    </span>
                </div>
            }
        >
            {shelves.map((row, sIdx) => (
                <IlluminatedGlassShelf
                    key={sIdx}
                    spotCount={row.length}
                    tone={row.some(g => g.type === 'gros') ? 'gold' : 'crystal'}
                >
                    {row.map(g => (
                        <ShowcaseGlobe3D key={g.id} globe={g} onInspect={onInspectGlobe} />
                    ))}
                </IlluminatedGlassShelf>
            ))}
        </MuseumCabinetShell>
    );
};

/* ============================================================================
 * 2. 3D VICTORY CUP ITEM + UNIFIED MULTI-SHELF VITRINE (All Locations Together!)
 * ==========================================================================*/
export interface ShowcaseVictoryCup {
    raceId: number;
    eventId: number;
    eventName: string;
    date: Date;
    year: number;
    location: string;
    discipline: string;
    totalTime: number;
    marginMs: number | null;
    errors: number;
    totalShots: number;
    participants: number;
}

const ShowcaseVictoryCup3D = ({
    victory,
    onInspect,
}: {
    victory: ShowcaseVictoryCup;
    onInspect: (v: ShowcaseVictoryCup) => void;
}) => {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });
    const locLow = (victory.location || '').toLowerCase();
    const isMountain = locLow.includes('meribel') || locLow.includes('méribel');
    const isCoast = locLow.includes('home');

    const spotlightColor = isMountain
        ? 'rgba(56, 189, 248, 0.22)'
        : isCoast
            ? 'rgba(45, 212, 191, 0.22)'
            : 'rgba(250, 204, 21, 0.20)';

    const accentPip = isMountain
        ? 'bg-sky-400 shadow-[0_0_7px_#38bdf8]'
        : isCoast
            ? 'bg-teal-400 shadow-[0_0_7px_#2dd4bf]'
            : 'bg-amber-400 shadow-[0_0_7px_#facc15]';

    const borderHover = isMountain
        ? 'border-sky-400/30 group-hover:border-sky-300'
        : isCoast
            ? 'border-teal-400/30 group-hover:border-teal-300'
            : 'border-amber-400/30 group-hover:border-amber-300';

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setTilt({ rx: (0.5 - y) * 16, ry: (x - 0.5) * 24, hovering: true });
    };

    const cupSize = victory.discipline === 'individual' ? 104 : 96;

    return (
        <button
            type="button"
            onClick={() => onInspect(victory)}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, hovering: false })}
            style={{ perspective: '900px' }}
            className="relative group flex flex-col items-center justify-end pt-6 pb-1 px-1 sm:px-2 focus:outline-none cursor-pointer select-none flex-1 max-w-[152px]"
        >
            {/* Overhead Volumetric Spotlight */}
            <div
                className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 w-28 h-40 transition-opacity duration-500"
                style={{
                    background: `linear-gradient(180deg, ${spotlightColor} 0%, rgba(255,255,255,0.02) 65%, transparent 100%)`,
                    clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                    opacity: tilt.hovering ? 1 : 0.55,
                    filter: 'blur(6px)',
                }}
            />

            {/* 3D Tiltable Sculpted Cup */}
            <div
                className="relative z-10 transition-transform duration-200 ease-out will-change-transform"
                style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hovering ? -10 : 0}px) scale(${tilt.hovering ? 1.09 : 1})`,
                    transformStyle: 'preserve-3d',
                    filter: tilt.hovering
                        ? 'drop-shadow(0 16px 20px rgba(0,0,0,0.8)) drop-shadow(0 0 18px rgba(250,204,21,0.28))'
                        : 'drop-shadow(0 11px 13px rgba(0,0,0,0.75))',
                }}
            >
                <LocationVictoryTrophySvg
                    location={victory.location}
                    discipline={victory.discipline}
                    size={cupSize}
                />
            </div>

            {/* Cast Shadow */}
            <div
                className="pointer-events-none relative z-0 -mt-2 h-2.5 rounded-full transition-all duration-300"
                style={{
                    width: '62px',
                    background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.38) 55%, transparent 78%)',
                    transform: `scale(${tilt.hovering ? 0.84 : 1})`,
                    opacity: tilt.hovering ? 0.6 : 0.95,
                }}
            />

            {/* Mirror Reflection on Glass */}
            <div
                className="pointer-events-none relative z-0 -mt-1 overflow-hidden select-none"
                style={{
                    height: '16px',
                    opacity: tilt.hovering ? 0.14 : 0.24,
                    maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    filter: 'blur(1.4px)',
                }}
            >
                <div style={{ transform: 'scaleY(-1) translateY(72%)' }}>
                    <LocationVictoryTrophySvg
                        location={victory.location}
                        discipline={victory.discipline}
                        size={cupSize}
                    />
                </div>
            </div>

            {/* Museum Plaque */}
            <div
                className={clsx(
                    'relative z-20 -mt-1.5 px-2 py-1.5 rounded-lg border backdrop-blur-md text-center transition-all duration-300 shadow-lg w-full max-w-[126px] bg-gradient-to-b from-slate-900/95 to-black/95',
                    borderHover
                )}
            >
                <div className="flex items-center justify-center gap-1.5">
                    <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', accentPip)} />
                    <span className="text-[9px] font-black tracking-wider text-white truncate">
                        {victory.location.toUpperCase()} {victory.year}
                    </span>
                </div>
                <div className="text-[8.5px] font-mono text-slate-400 group-hover:text-slate-200 truncate mt-0.5">
                    {DISC_LABELS[victory.discipline] || victory.discipline} · {formatClock(victory.totalTime)}
                </div>
            </div>
        </button>
    );
};

export const VictoryTrophiesShowcaseCabinet = ({
    victories,
    onInspectVictory,
}: {
    victories: ShowcaseVictoryCup[];
    onInspectVictory: (v: ShowcaseVictoryCup) => void;
}) => {
    const perShelf = useShelfCapacity(6, 4, 2);
    const shelves = chunkIntoShelves(victories, perShelf);

    return (
        <MuseumCabinetShell
            headerIcon={
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-300/25 to-orange-500/15 border border-yellow-400/40 flex items-center justify-center shadow-lg shadow-yellow-500/10">
                    <Trophy className="w-5 h-5 text-yellow-300" />
                </div>
            }
            title="Vitrine des Victoires — Coupes Sculptées"
            count={victories.length}
            subtitle="Toutes les victoires réunies : pics alpins de Méribel, vagues du Home et lauriers royaux de Feucherolles"
            accentBorder="border-yellow-500/25"
            legend={
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-300 bg-black/50 px-3 py-1.5 rounded-xl border border-white/10">
                    <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#facc15]" />
                        Feucherolles
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
                        Méribel
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-teal-400 shadow-[0_0_6px_#2dd4bf]" />
                        Le Home
                    </span>
                </div>
            }
        >
            {shelves.map((row, sIdx) => (
                <IlluminatedGlassShelf key={sIdx} spotCount={row.length} tone="gold">
                    {row.map(v => (
                        <ShowcaseVictoryCup3D key={v.raceId} victory={v} onInspect={onInspectVictory} />
                    ))}
                </IlluminatedGlassShelf>
            ))}
        </MuseumCabinetShell>
    );
};

/* ============================================================================
 * 3. VITRINE DES MÉDAILLES — Brushed Brass Hanging Rails + 3D Swinging Medals
 * ==========================================================================*/
export interface ShowcaseMedalItem {
    raceId: number;
    eventId: number;
    eventName: string;
    date: Date;
    year: number;
    location: string;
    discipline: string;
    rank: 1 | 2 | 3;
    totalTime: number;
    errors: number;
    totalShots: number;
}

const ShowcaseMedal3D = ({
    medal,
    onOpenEvent,
}: {
    medal: ShowcaseMedalItem;
    onOpenEvent: (eventId: number) => void;
}) => {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setTilt({ rx: (0.5 - y) * 18, ry: (x - 0.5) * 28, hovering: true });
    };

    const aura =
        medal.rank === 1
            ? 'rgba(250, 204, 21, 0.32)'
            : medal.rank === 2
                ? 'rgba(226, 232, 240, 0.28)'
                : 'rgba(217, 119, 6, 0.30)';

    const shortLoc =
        medal.location.length > 9 ? `${medal.location.slice(0, 8)}.` : medal.location;

    return (
        <button
            type="button"
            onClick={() => onOpenEvent(medal.eventId)}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, hovering: false })}
            title={`${medal.eventName} (${medal.location} · ${medal.date.toLocaleDateString('fr-FR')}) — #${medal.rank} en ${formatClock(medal.totalTime)}`}
            style={{ perspective: '800px' }}
            className="relative group flex flex-col items-center pt-1 pb-2 px-1 focus:outline-none cursor-pointer select-none flex-1 max-w-[116px]"
        >
            {/* Hanging Brass Hook Clipped to the Rail */}
            <div className="w-4 h-2.5 rounded-t-md bg-gradient-to-b from-amber-200 via-amber-400 to-amber-700 border border-amber-100/40 shadow-md -mt-2.5 z-20" />

            {/* 3D Swinging Medal */}
            <div
                className="relative z-10 -mt-1 transition-transform duration-200 ease-out will-change-transform origin-top"
                style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.hovering ? 1.12 : 1})`,
                    transformStyle: 'preserve-3d',
                    filter: tilt.hovering
                        ? `drop-shadow(0 14px 16px rgba(0,0,0,0.85)) drop-shadow(0 0 14px ${aura})`
                        : 'drop-shadow(0 10px 10px rgba(0,0,0,0.75))',
                }}
            >
                <PodiumMedalSvg rank={medal.rank} location={medal.location} size={58} />
            </div>

            {/* Subtle Mini Museum Tag Below Medal */}
            <div className="mt-1.5 px-1.5 py-1 rounded-md bg-black/70 border border-white/10 group-hover:border-white/30 text-center w-full max-w-[96px] transition-colors">
                <div className="text-[8.5px] font-black uppercase tracking-wider text-slate-100 truncate">
                    {shortLoc} {medal.year}
                </div>
                <div className="text-[8px] font-mono text-slate-400 group-hover:text-slate-200 truncate">
                    {formatClock(medal.totalTime)}
                </div>
            </div>
        </button>
    );
};

export const MedalsShowcaseCabinet = ({
    medals,
    allMedalsCount,
    goldCount,
    silverCount,
    bronzeCount,
    medalFilter,
    onChangeFilter,
    onOpenEvent,
}: {
    medals: ShowcaseMedalItem[];
    allMedalsCount: number;
    goldCount: number;
    silverCount: number;
    bronzeCount: number;
    medalFilter: 'all' | 1 | 2 | 3;
    onChangeFilter: (f: 'all' | 1 | 2 | 3) => void;
    onOpenEvent: (eventId: number) => void;
}) => {
    const perRail = useShelfCapacity(8, 5, 3);
    const rails = chunkIntoShelves(medals, perRail);

    return (
        <MuseumCabinetShell
            headerIcon={
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-yellow-300/25 via-slate-300/15 to-amber-700/25 border border-yellow-300/40 flex items-center justify-center shadow-lg">
                    <Medal className="w-5 h-5 text-yellow-300" />
                </div>
            }
            title="Vitrine des Médailles — Podiums"
            count={medals.length}
            subtitle="Suspendues sur rails de musée · Rubans aux couleurs du site · Clique pour ouvrir la course"
            accentBorder="border-slate-300/25"
            legend={
                <div className="flex items-center gap-1 bg-black/60 p-1 rounded-xl border border-white/10 text-[11px]">
                    {([
                        { id: 'all', label: `Toutes (${allMedalsCount})` },
                        { id: 1, label: `🥇 ${goldCount}` },
                        { id: 2, label: `🥈 ${silverCount}` },
                        { id: 3, label: `🥉 ${bronzeCount}` },
                    ] as const).map(f => (
                        <button
                            key={String(f.id)}
                            type="button"
                            onClick={() => onChangeFilter(f.id)}
                            className={clsx(
                                'px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer',
                                medalFilter === f.id
                                    ? 'bg-amber-400 text-slate-950 font-black'
                                    : 'text-slate-400 hover:text-white'
                            )}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            }
        >
            {rails.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 italic">
                    Aucune médaille dans ce filtre.
                </div>
            ) : (
                rails.map((row, rIdx) => (
                    <div key={rIdx} className="relative pt-4 pb-5 px-4 sm:px-8">
                        {/* Overhead Miniature Gallery LEDs */}
                        <div className="flex items-center justify-around px-8 mb-3 relative z-10">
                            {Array.from({ length: Math.min(6, Math.max(3, row.length)) }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="w-4 h-1 rounded-full bg-amber-100/90 shadow-[0_0_12px_3px_rgba(254,243,199,0.55)]"
                                />
                            ))}
                        </div>

                        {/* Brushed Brass Horizontal Hanging Rod */}
                        <div className="relative z-10">
                            <div className="flex items-center">
                                <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-amber-200 to-amber-800 border border-amber-100/40 shadow-md shrink-0" />
                                <div className="h-2 flex-1 bg-gradient-to-b from-amber-200/80 via-amber-500/70 to-stone-900 border-y border-amber-100/30 shadow-[0_6px_14px_rgba(0,0,0,0.85)]" />
                                <div className="w-3.5 h-3.5 rounded-full bg-gradient-to-br from-amber-200 to-amber-800 border border-amber-100/40 shadow-md shrink-0" />
                            </div>

                            {/* Hanging Medals Row */}
                            <div className="flex flex-nowrap items-start justify-center gap-1 sm:gap-3 pt-1">
                                {row.map(m => (
                                    <ShowcaseMedal3D key={m.raceId} medal={m} onOpenEvent={onOpenEvent} />
                                ))}
                            </div>
                        </div>
                    </div>
                ))
            )}
        </MuseumCabinetShell>
    );
};

/* ============================================================================
 * 4. VITRINE DES DISTINCTIONS — Mur de Dossards Encadrés + Étagères Verre 3D
 *    (Chronos Records Absolus Actifs & Plaques Cible d'Or Sans-Faute réunis)
 * ==========================================================================*/
export interface ShowcaseRecordItem {
    id: string;
    kind: 'course' | 'ski' | 'lap';
    label: string;
    location: string;
    discipline: string;
    timeMs: number;
    eventId: number;
    eventName: string;
    date?: Date;
    year: number;
    isActive?: boolean;
    previousTimeMs?: number | null;
    previousHolderName?: string | null;
    improvementMs?: number | null;
    beatenByTimeMs?: number | null;
    beatenByHolderName?: string | null;
    beatenYear?: number | null;
}

export interface ShowcaseCleanShootItem {
    raceId: number;
    eventId: number;
    eventName: string;
    date: Date;
    year: number;
    location: string;
    discipline: string;
    totalShots: number;
    rank: number;
    totalTime: number;
}

type ShelfDistinctionEntry =
    | { entryType: 'record'; key: string; data: ShowcaseRecordItem }
    | { entryType: 'clean'; key: string; data: ShowcaseCleanShootItem };

const FramedBibGalleryItem = ({
    kind,
    title,
    subtitle,
    count,
}: {
    kind: 'bib_yellow' | 'bib_violet' | 'bib_red';
    title: string;
    subtitle: string;
    count: number;
}) => {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setTilt({ rx: (0.5 - y) * 14, ry: (x - 0.5) * 20, hovering: true });
    };

    const lightColor =
        kind === 'bib_yellow'
            ? 'rgba(250, 204, 21, 0.25)'
            : kind === 'bib_violet'
                ? 'rgba(168, 85, 247, 0.24)'
                : 'rgba(244, 63, 94, 0.24)';

    const textColor =
        kind === 'bib_yellow'
            ? 'text-yellow-300'
            : kind === 'bib_violet'
                ? 'text-violet-300'
                : 'text-rose-300';

    const borderColor =
        kind === 'bib_yellow'
            ? 'border-yellow-400/45'
            : kind === 'bib_violet'
                ? 'border-violet-400/45'
                : 'border-rose-400/45';

    return (
        <div
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, hovering: false })}
            style={{ perspective: '900px' }}
            className="relative group flex flex-col items-center pt-5 pb-2 px-3 select-none"
        >
            {/* Gallery Picture Light Fixture above frame */}
            <div className="w-16 h-2 rounded-full bg-gradient-to-r from-stone-800 via-amber-200/80 to-stone-800 border border-amber-200/30 shadow-[0_4px_18px_rgba(253,224,71,0.45)] mb-2 z-20" />

            {/* Light Cone on Framed Jersey */}
            <div
                className="pointer-events-none absolute top-6 left-1/2 -translate-x-1/2 w-36 h-36 transition-opacity duration-300"
                style={{
                    background: `linear-gradient(180deg, ${lightColor} 0%, transparent 100%)`,
                    clipPath: 'polygon(26% 0%, 74% 0%, 100% 100%, 0% 100%)',
                    opacity: tilt.hovering ? 1 : 0.65,
                    filter: 'blur(6px)',
                }}
            />

            {/* 3D Framed Biathlon Bib */}
            <div
                className="relative z-10 transition-transform duration-200 ease-out will-change-transform"
                style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${tilt.hovering ? 1.06 : 1})`,
                    filter: 'drop-shadow(0 16px 20px rgba(0,0,0,0.85))',
                }}
            >
                <SpecialTrophySvg kind={kind} label={`${count}×`} size={96} />
            </div>

            {/* Engraved Museum Wall Plaque */}
            <div
                className={clsx(
                    'relative z-20 mt-2 px-3 py-1.5 rounded-lg bg-gradient-to-b from-slate-900/95 to-black/95 border text-center min-w-[144px] shadow-lg',
                    borderColor
                )}
            >
                <div className={clsx('text-[10px] font-black uppercase tracking-wider', textColor)}>
                    {title} · {count} course{count > 1 ? 's' : ''}
                </div>
                <div className="text-[9px] text-slate-400 mt-0.5">{subtitle}</div>
            </div>
        </div>
    );
};

const ShowcaseDistinction3D = ({
    entry,
    onOpenEvent,
}: {
    entry: ShelfDistinctionEntry;
    onOpenEvent: (eventId: number) => void;
}) => {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });
    const isRecord = entry.entryType === 'record';

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setTilt({ rx: (0.5 - y) * 16, ry: (x - 0.5) * 24, hovering: true });
    };

    const spotlightColor = isRecord ? 'rgba(34, 211, 238, 0.24)' : 'rgba(250, 204, 21, 0.22)';
    const eventId = entry.data.eventId;

    const svgNode = isRecord ? (
        <SpecialTrophySvg
            kind="site_record"
            label={entry.data.kind === 'lap' ? 'TOUR' : entry.data.kind === 'ski' ? 'SKI' : 'SITE'}
            size={88}
        />
    ) : (
        <SpecialTrophySvg
            kind="clean_shoot"
            label={`${entry.data.totalShots}/${entry.data.totalShots}`}
            size={96}
        />
    );

    const topLabel = isRecord
        ? `${entry.data.label.toUpperCase()}`
        : `SANS-FAUTE ${entry.data.totalShots}/${entry.data.totalShots}`;

    const subLabel = isRecord
        ? `${entry.data.location} · ${formatClock(entry.data.timeMs)}`
        : `${entry.data.location} ${entry.data.year} · #${entry.data.rank}`;

    return (
        <button
            type="button"
            onClick={() => onOpenEvent(eventId)}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, hovering: false })}
            style={{ perspective: '900px' }}
            className="relative group flex flex-col items-center justify-end pt-6 pb-1 px-1.5 sm:px-2.5 focus:outline-none cursor-pointer select-none flex-1 max-w-[168px]"
        >
            {/* Overhead Volumetric Spotlight */}
            <div
                className="pointer-events-none absolute -top-5 left-1/2 -translate-x-1/2 w-32 h-40 transition-opacity duration-500"
                style={{
                    background: `linear-gradient(180deg, ${spotlightColor} 0%, rgba(255,255,255,0.02) 65%, transparent 100%)`,
                    clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                    opacity: tilt.hovering ? 1 : 0.58,
                    filter: 'blur(6px)',
                }}
            />

            {/* 3D Tiltable Distinction Object */}
            <div
                className="relative z-10 transition-transform duration-200 ease-out will-change-transform"
                style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hovering ? -10 : 0}px) scale(${tilt.hovering ? 1.08 : 1})`,
                    transformStyle: 'preserve-3d',
                    filter: tilt.hovering
                        ? isRecord
                            ? 'drop-shadow(0 16px 20px rgba(0,0,0,0.8)) drop-shadow(0 0 18px rgba(34,211,238,0.35))'
                            : 'drop-shadow(0 16px 20px rgba(0,0,0,0.8)) drop-shadow(0 0 18px rgba(250,204,21,0.32))'
                        : 'drop-shadow(0 11px 13px rgba(0,0,0,0.75))',
                }}
            >
                {svgNode}
            </div>

            {/* Cast Shadow on Glass */}
            <div
                className="pointer-events-none relative z-0 -mt-2 h-2.5 rounded-full transition-all duration-300"
                style={{
                    width: '68px',
                    background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.38) 55%, transparent 78%)',
                    transform: `scale(${tilt.hovering ? 0.84 : 1})`,
                    opacity: tilt.hovering ? 0.6 : 0.95,
                }}
            />

            {/* Mirror Reflection on Glass */}
            <div
                className="pointer-events-none relative z-0 -mt-1 overflow-hidden select-none"
                style={{
                    height: '16px',
                    opacity: tilt.hovering ? 0.14 : 0.24,
                    maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    filter: 'blur(1.4px)',
                }}
            >
                <div style={{ transform: 'scaleY(-1) translateY(72%)' }}>{svgNode}</div>
            </div>

            {/* Museum Plaque */}
            <div
                className={clsx(
                    'relative z-20 -mt-1.5 px-2 py-1.5 rounded-lg border backdrop-blur-md text-center transition-all duration-300 shadow-lg w-full max-w-[140px] bg-gradient-to-b from-slate-900/95 to-black/95',
                    isRecord
                        ? 'border-cyan-400/40 group-hover:border-cyan-300'
                        : 'border-amber-400/40 group-hover:border-amber-300'
                )}
            >
                <div className="flex items-center justify-center gap-1.5">
                    <span
                        className={clsx(
                            'w-1.5 h-1.5 rounded-full shrink-0',
                            isRecord
                                ? 'bg-cyan-400 shadow-[0_0_7px_#22d3ee]'
                                : 'bg-amber-400 shadow-[0_0_7px_#facc15]'
                        )}
                    />
                    <span className={clsx('text-[8.5px] font-black tracking-wider truncate', isRecord ? 'text-cyan-200' : 'text-amber-200')}>
                        {topLabel}
                    </span>
                </div>
                <div className="text-[8.5px] font-mono text-slate-400 group-hover:text-slate-200 truncate mt-0.5">
                    {subLabel}
                </div>
            </div>
        </button>
    );
};

export const DistinctionsShowcaseCabinet = ({
    bibTotals,
    activeRecords,
    cleanShoots,
    onOpenEvent,
}: {
    bibTotals?: CompetitorBibSummary | null;
    activeRecords: ShowcaseRecordItem[];
    cleanShoots: ShowcaseCleanShootItem[];
    onOpenEvent: (eventId: number) => void;
}) => {
    const perShelf = useShelfCapacity(5, 3, 2);

    const hasYellow = Boolean(bibTotals && bibTotals.yellowBibRaces > 0);
    const hasViolet = Boolean(bibTotals && bibTotals.violetBibRaces > 0);
    const hasRed = Boolean(bibTotals && bibTotals.totalRedBibRaces > 0);
    const bibCount = (hasYellow ? 1 : 0) + (hasViolet ? 1 : 0) + (hasRed ? 1 : 0);

    // Combine standing sculptural distinctions (Active Records + Golden Clean-Shoot Plaques) onto unified 3D glass shelves
    const standingItems: ShelfDistinctionEntry[] = [
        ...activeRecords.map(r => ({ entryType: 'record' as const, key: r.id, data: r })),
        ...cleanShoots.map(c => ({ entryType: 'clean' as const, key: `cs-${c.raceId}`, data: c })),
    ];
    const shelves = chunkIntoShelves(standingItems, perShelf);
    const totalCount = bibCount + standingItems.length;

    if (totalCount === 0) return null;

    return (
        <MuseumCabinetShell
            headerIcon={
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400/25 via-amber-400/20 to-violet-500/20 border border-cyan-400/40 flex items-center justify-center shadow-lg">
                    <Zap className="w-5 h-5 text-cyan-300" />
                </div>
            }
            title="Vitrine des Exploits & Distinctions"
            count={totalCount}
            subtitle="Dossards de leader encadrés au mur + Chronos Records Absolus & Plaques Cible d'Or sur étagères en verre"
            accentBorder="border-cyan-500/25"
            legend={
                <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-300 bg-black/50 px-3 py-1.5 rounded-xl border border-white/10">
                    {bibCount > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-yellow-400 shadow-[0_0_6px_#facc15]" />
                            Dossards Encadrés
                        </span>
                    )}
                    {activeRecords.length > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
                            Records Actifs ({activeRecords.length})
                        </span>
                    )}
                    {cleanShoots.length > 0 && (
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#f59e0b]" />
                            Sans-Faute ({cleanShoots.length})
                        </span>
                    )}
                </div>
            }
        >
            {/* Upper Gallery Wall: Framed Distinctive Jerseys under Picture Lights */}
            {bibCount > 0 && bibTotals && (
                <div className="relative py-5 px-4 sm:px-8">
                    <div className="text-center mb-2">
                        <span className="inline-block text-[10px] font-black uppercase tracking-[0.24em] px-3 py-0.5 rounded-full border border-white/10 bg-white/[0.03] text-slate-300/80">
                            Mur des Maillots de Leader Encadrés
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-10">
                        {hasYellow && (
                            <FramedBibGalleryItem
                                kind="bib_yellow"
                                title="Dossard Jaune"
                                subtitle="Leader Général Mondial"
                                count={bibTotals.yellowBibRaces}
                            />
                        )}
                        {hasViolet && (
                            <FramedBibGalleryItem
                                kind="bib_violet"
                                title="Dossard Violet"
                                subtitle="Leader Général d'un Site"
                                count={bibTotals.violetBibRaces}
                            />
                        )}
                        {hasRed && (
                            <FramedBibGalleryItem
                                kind="bib_red"
                                title="Dossard Rouge"
                                subtitle="Leader de Spécialité"
                                count={bibTotals.totalRedBibRaces}
                            />
                        )}
                    </div>
                </div>
            )}

            {/* Illuminated 3D Glass Shelves: Active Site Record Stopwatches & Golden Clean-Shoot Plaques */}
            {shelves.map((row, sIdx) => (
                <IlluminatedGlassShelf
                    key={sIdx}
                    spotCount={row.length}
                    tone={row.some(x => x.entryType === 'record') ? 'crystal' : 'gold'}
                >
                    {row.map(entry => (
                        <ShowcaseDistinction3D key={entry.key} entry={entry} onOpenEvent={onOpenEvent} />
                    ))}
                </IlluminatedGlassShelf>
            ))}
        </MuseumCabinetShell>
    );
};

