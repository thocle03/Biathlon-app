import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Crown, Sparkles } from 'lucide-react';
import type { GlobeAward, GrosGlobePodiumAward } from '../utils/globes';
import type { CompetitorBibSummary } from '../utils/bibs';
import {
    CrystalGlobeSvg,
    GrosGlobePodiumTrophySvg,
    LocationVictoryTrophySvg,
    PrestigeBiathlonBibSvg,
    SiteRecordTrophySvg,
    SpecialTrophySvg,
    StandingPodiumMedalSvg,
    type CrystalGlobeVariant,
} from './TrophyArtworks';
import type {
    ShowcaseCleanShootItem,
    ShowcaseMedalItem,
    ShowcaseRecordItem,
    ShowcaseVictoryCup,
} from './CrystalGlobeShowcaseCabinet';

export type InspectedBibKind = 'bib_yellow' | 'bib_violet' | 'bib_red';

function getGlobeVariant(g: GlobeAward): CrystalGlobeVariant {
    if (g.type === 'gros') return 'gros';
    if (g.category === 'location') return 'location';
    if (g.category === 'discipline') return 'discipline';
    return 'cyan';
}

/**
 * Measures the real pixel width of the museum cabinet so every shelf uses all
 * available horizontal glass space (no unnecessary wrap or lonely 1-item rows!).
 */
function useCabinetInnerWidth(ref: React.RefObject<HTMLElement | null>): number {
    const [width, setWidth] = useState<number>(() => {
        if (typeof window === 'undefined') return 1200;
        const est = window.innerWidth >= 768 ? Math.min(1680, window.innerWidth - 256) - 64 : window.innerWidth - 32;
        return Math.max(300, est - 52);
    });

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const update = (w: number) => {
            if (w > 0) setWidth(Math.max(280, Math.floor(w - 52)));
        };
        update(el.getBoundingClientRect().width);
        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(entries => {
                for (const entry of entries) {
                    update(entry.contentRect.width);
                }
            });
            ro.observe(el);
            return () => ro.disconnect();
        }
        const onWin = () => update(el.getBoundingClientRect().width);
        window.addEventListener('resize', onWin);
        return () => window.removeEventListener('resize', onWin);
    }, [ref]);

    return width;
}

/**
 * Splits items into balanced shelves: if everything fits on 1 shelf, keeps 1 row;
 * if 2+ rows are genuinely required, balances them evenly (e.g. 9+9 instead of 16+2).
 */
function chunkBalancedRows<T>(items: T[], maxPerShelf: number): T[][] {
    if (items.length === 0) return [];
    const safeMax = Math.max(2, maxPerShelf);
    if (items.length <= safeMax) return [items];
    const rowCount = Math.ceil(items.length / safeMax);
    const perRow = Math.ceil(items.length / rowCount);
    const rows: T[][] = [];
    for (let i = 0; i < items.length; i += perRow) {
        rows.push(items.slice(i, i + perRow));
    }
    return rows;
}

/* ============================================================================
 * FLUSH 3D GLASS SHELF — Every trophy base rests directly ON the glass surface
 * ==========================================================================*/
const FlushGlassShelf = ({
    spotCount,
    tone = 'crystal',
    sectionTag,
    children,
}: {
    spotCount: number;
    tone?: 'gold' | 'crystal';
    sectionTag?: string;
    children: React.ReactNode;
}) => (
    <div className="relative pt-2.5 pb-3.5 px-2 sm:px-5">
        {/* Ceiling Recessed Mini LED Spotlights */}
        <div className="flex items-center justify-around px-6 sm:px-14 relative z-10">
            {Array.from({ length: Math.min(8, Math.max(3, spotCount)) }).map((_, idx) => (
                <div key={idx} className="flex flex-col items-center">
                    <div className="w-6 h-1.5 rounded-b-full bg-slate-900 border-x border-b border-white/15 flex items-center justify-center shadow-md">
                        <div
                            className={clsx(
                                'w-3.5 h-0.5 rounded-full',
                                tone === 'gold'
                                    ? 'bg-amber-200 shadow-[0_0_12px_3px_rgba(253,224,71,0.75)]'
                                    : 'bg-cyan-100 shadow-[0_0_12px_3px_rgba(224,242,254,0.7)]'
                            )}
                        />
                    </div>
                </div>
            ))}
        </div>

        {/* Ultra-Discreet Brass Engraved Wall Tag (Only on first shelf of a category) */}
        {sectionTag && (
            <div className="flex items-center justify-center gap-3 mt-1.5 mb-0.5 relative z-10 pointer-events-none select-none">
                <div className="h-px flex-1 max-w-[120px] bg-gradient-to-r from-transparent to-amber-300/25" />
                <span className="text-[9px] font-black uppercase tracking-[0.28em] text-amber-200/65 px-2.5 py-0.5 rounded-full bg-black/45 border border-amber-400/20">
                    {sectionTag}
                </span>
                <div className="h-px flex-1 max-w-[120px] bg-gradient-to-l from-transparent to-amber-300/25" />
            </div>
        )}

        {/* Single Horizontal Row of Trophies — Bases Sit Flush on the Glass Deck */}
        <div className="relative z-10 flex flex-nowrap items-end justify-center gap-1 sm:gap-2.5 pt-2">
            {children}
        </div>

        {/* 3D Perspective Beveled Glass Shelf Deck (Positioned Right Under Trophy Plinths!) */}
        <div className="relative z-0 -mt-[22px] pointer-events-none select-none">
            {/* Angled Top Glass Plane where trophies physically rest */}
            <div
                className={clsx(
                    'mx-1.5 h-7 rounded-t-sm border-t border-x border-white/20 transform-gpu [clip-path:polygon(2%_0%,98%_0%,100%_100%,0%_100%)]',
                    tone === 'gold'
                        ? 'bg-gradient-to-b from-amber-100/[0.06] via-white/[0.09] to-amber-100/[0.17]'
                        : 'bg-gradient-to-b from-white/[0.06] via-cyan-100/[0.10] to-white/[0.18]'
                )}
            />
            {/* Thick Beveled Front Glass Lip */}
            <div
                className={clsx(
                    'h-2.5 w-full rounded-b-md border-t border-b relative overflow-hidden shadow-[0_12px_24px_rgba(0,0,0,0.88)]',
                    tone === 'gold'
                        ? 'bg-gradient-to-r from-slate-800/85 via-amber-100/40 to-slate-800/85 border-t-amber-200/70 border-b-amber-500/35'
                        : 'bg-gradient-to-r from-slate-800/85 via-cyan-100/40 to-slate-800/85 border-t-white/65 border-b-cyan-300/30'
                )}
            >
                <div className="absolute inset-y-0 left-1/4 right-1/4 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
            </div>
            {/* Brushed Metal Side Brackets */}
            <div className="flex justify-between px-4 -mt-0.5">
                <div className="w-5 h-2 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
                <div className="w-5 h-2 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
            </div>
            {/* Soft Under-Shelf Ambient Glow */}
            <div
                className={clsx(
                    'mx-auto w-3/4 h-3.5 -mt-1 blur-xl opacity-30',
                    tone === 'gold' ? 'bg-amber-400/45' : 'bg-cyan-300/35'
                )}
            />
        </div>
    </div>
);

/* ============================================================================
 * DUAL-ZONE FLUSH 3D GLASS SHELF — Two categories sharing the SAME glass level
 * Left column has its own engraved brass title & trophies, separated by a sleek
 * recessed vertical glass/brass divider from the right column & its trophies.
 * ==========================================================================*/
const DualZoneFlushGlassShelf = ({
    leftTag,
    leftCount,
    leftContent,
    rightTag,
    rightCount,
    rightContent,
    tone = 'gold',
}: {
    leftTag: string;
    leftCount: number;
    leftContent: React.ReactNode;
    rightTag: string;
    rightCount: number;
    rightContent: React.ReactNode;
    tone?: 'gold' | 'crystal';
}) => {
    const totalSpots = leftCount + rightCount;
    return (
        <div className="relative pt-2.5 pb-3.5 px-2 sm:px-5">
            {/* Ceiling Recessed Mini LED Spotlights */}
            <div className="flex items-center justify-around px-6 sm:px-14 relative z-10">
                {Array.from({ length: Math.min(8, Math.max(4, totalSpots)) }).map((_, idx) => (
                    <div key={idx} className="flex flex-col items-center">
                        <div className="w-6 h-1.5 rounded-b-full bg-slate-900 border-x border-b border-white/15 flex items-center justify-center shadow-md">
                            <div
                                className={clsx(
                                    'w-3.5 h-0.5 rounded-full',
                                    tone === 'gold'
                                        ? 'bg-amber-200 shadow-[0_0_12px_3px_rgba(253,224,71,0.75)]'
                                        : 'bg-cyan-100 shadow-[0_0_12px_3px_rgba(224,242,254,0.7)]'
                                )}
                            />
                        </div>
                    </div>
                ))}
            </div>

            {/* Dual-Column Zone Row Resting Together on the Same Glass Shelf */}
            <div className="relative z-10 flex flex-nowrap items-stretch justify-center gap-2 sm:gap-4 mt-1.5">
                {/* Left Column */}
                <div
                    className="flex flex-col justify-between min-w-0"
                    style={{ flexGrow: Math.max(1.4, leftCount), flexBasis: 0 }}
                >
                    <div className="flex items-center justify-center gap-2 mb-0.5 pointer-events-none select-none px-1">
                        <div className="h-px flex-1 max-w-[64px] bg-gradient-to-r from-transparent to-amber-300/25" />
                        <span className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-200/70 px-2.5 py-0.5 rounded-full bg-black/45 border border-amber-400/20 truncate">
                            {leftTag}
                        </span>
                        <div className="h-px flex-1 max-w-[64px] bg-gradient-to-l from-transparent to-amber-300/25" />
                    </div>
                    <div className="flex flex-nowrap items-end justify-center gap-1 sm:gap-2 pt-2">
                        {leftContent}
                    </div>
                </div>

                {/* Architectural Recessed Glass & Brass Vertical Partition */}
                <div className="flex flex-col items-center justify-end py-1 shrink-0 pointer-events-none select-none">
                    <div className="w-1.5 h-1.5 rounded-full bg-amber-300/45 border border-amber-200/40 mb-1" />
                    <div className="w-px flex-1 bg-gradient-to-b from-amber-300/35 via-white/20 to-white/40" />
                    <div className="w-2.5 h-1 rounded-full bg-white/30 mt-0.5 mb-2" />
                </div>

                {/* Right Column */}
                <div
                    className="flex flex-col justify-between min-w-0"
                    style={{ flexGrow: Math.max(1.4, rightCount), flexBasis: 0 }}
                >
                    <div className="flex items-center justify-center gap-2 mb-0.5 pointer-events-none select-none px-1">
                        <div className="h-px flex-1 max-w-[64px] bg-gradient-to-r from-transparent to-amber-300/25" />
                        <span className="text-[9px] font-black uppercase tracking-[0.22em] text-amber-200/70 px-2.5 py-0.5 rounded-full bg-black/45 border border-amber-400/20 truncate">
                            {rightTag}
                        </span>
                        <div className="h-px flex-1 max-w-[64px] bg-gradient-to-l from-transparent to-amber-300/25" />
                    </div>
                    <div className="flex flex-nowrap items-end justify-center gap-1 sm:gap-2 pt-2">
                        {rightContent}
                    </div>
                </div>
            </div>

            {/* Shared Continuous 3D Perspective Beveled Glass Shelf Deck */}
            <div className="relative z-0 -mt-[22px] pointer-events-none select-none">
                <div
                    className={clsx(
                        'mx-1.5 h-7 rounded-t-sm border-t border-x border-white/20 transform-gpu [clip-path:polygon(2%_0%,98%_0%,100%_100%,0%_100%)]',
                        tone === 'gold'
                            ? 'bg-gradient-to-b from-amber-100/[0.06] via-white/[0.09] to-amber-100/[0.17]'
                            : 'bg-gradient-to-b from-white/[0.06] via-cyan-100/[0.10] to-white/[0.18]'
                    )}
                />
                <div
                    className={clsx(
                        'h-2.5 w-full rounded-b-md border-t border-b relative overflow-hidden shadow-[0_12px_24px_rgba(0,0,0,0.88)]',
                        tone === 'gold'
                            ? 'bg-gradient-to-r from-slate-800/85 via-amber-100/40 to-slate-800/85 border-t-amber-200/70 border-b-amber-500/35'
                            : 'bg-gradient-to-r from-slate-800/85 via-cyan-100/40 to-slate-800/85 border-t-white/65 border-b-cyan-300/30'
                    )}
                >
                    <div className="absolute inset-y-0 left-1/4 right-1/4 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
                </div>
                <div className="flex justify-between px-4 -mt-0.5">
                    <div className="w-5 h-2 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
                    <div className="w-5 h-2 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
                </div>
                <div
                    className={clsx(
                        'mx-auto w-3/4 h-3.5 -mt-1 blur-xl opacity-30',
                        tone === 'gold' ? 'bg-amber-400/45' : 'bg-cyan-300/35'
                    )}
                />
            </div>
        </div>
    );
};

/* ============================================================================
 * GENERIC FLUSH 3D TROPHY SLOT — Pure sculptural object, zero text clutter!
 * Clickable to open full-detail enlarged inspector modal.
 * ==========================================================================*/
const FlushTrophySlot = ({
    ariaLabel,
    spotlightColor,
    hoverGlow,
    shadowWidth = 64,
    maxWidth = 128,
    onClick,
    children,
}: {
    ariaLabel: string;
    spotlightColor: string;
    hoverGlow: string;
    shadowWidth?: number;
    maxWidth?: number;
    onClick: () => void;
    children: React.ReactNode;
}) => {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setTilt({ rx: (0.5 - y) * 16, ry: (x - 0.5) * 26, hovering: true });
    };

    return (
        <button
            type="button"
            onClick={onClick}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, hovering: false })}
            aria-label={ariaLabel}
            title={ariaLabel}
            style={{ perspective: '900px', maxWidth: `${maxWidth}px` }}
            className="relative group flex flex-col items-center justify-end pt-2 pb-0 px-0.5 focus:outline-none cursor-pointer select-none flex-1 min-w-0"
        >
            {/* Volumetric Overhead Spotlight Beam */}
            <div
                className="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 w-24 h-36 transition-opacity duration-300"
                style={{
                    background: `linear-gradient(180deg, ${spotlightColor} 0%, rgba(255,255,255,0.02) 68%, transparent 100%)`,
                    clipPath: 'polygon(34% 0%, 66% 0%, 100% 100%, 0% 100%)',
                    opacity: tilt.hovering ? 1 : 0.45,
                    filter: 'blur(6px)',
                }}
            />

            {/* 3D Tiltable Sculpted Trophy */}
            <div
                className="relative z-10 transition-transform duration-200 ease-out will-change-transform flex items-end justify-center"
                style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hovering ? -9 : 0}px) scale(${tilt.hovering ? 1.09 : 1})`,
                    transformStyle: 'preserve-3d',
                    filter: tilt.hovering
                        ? `drop-shadow(0 16px 20px rgba(0,0,0,0.85)) drop-shadow(0 0 18px ${hoverGlow})`
                        : 'drop-shadow(0 8px 10px rgba(0,0,0,0.78))',
                }}
            >
                {children}
            </div>

            {/* Tight Grounding Contact Shadow Glued Right Under Plinth on the Glass */}
            <div
                className="pointer-events-none relative z-0 -mt-1.5 h-2 rounded-full transition-all duration-300"
                style={{
                    width: `${shadowWidth}px`,
                    background:
                        'radial-gradient(ellipse at center, rgba(0,0,0,0.94) 0%, rgba(0,0,0,0.45) 55%, transparent 80%)',
                    transform: `scale(${tilt.hovering ? 0.8 : 1})`,
                    opacity: tilt.hovering ? 0.55 : 0.98,
                }}
            />
        </button>
    );
};

/* ============================================================================
 * ULTRA-STYLISH WALL-MOUNTED PRESTIGE BIB SLOT (Zero text clutter, click to inspect)
 * ==========================================================================*/
const PrestigeBibWallSlot = ({
    kind,
    count,
    ariaLabel,
    onInspect,
}: {
    kind: InspectedBibKind;
    count: number;
    ariaLabel: string;
    onInspect: (k: InspectedBibKind) => void;
}) => {
    const [tilt, setTilt] = useState({ rx: 0, ry: 0, hovering: false });

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        setTilt({ rx: (0.5 - y) * 14, ry: (x - 0.5) * 22, hovering: true });
    };

    const lightColor =
        kind === 'bib_yellow'
            ? 'rgba(250, 204, 21, 0.30)'
            : kind === 'bib_violet'
                ? 'rgba(168, 85, 247, 0.30)'
                : 'rgba(244, 63, 94, 0.30)';

    const glow =
        kind === 'bib_yellow'
            ? 'rgba(250, 204, 21, 0.42)'
            : kind === 'bib_violet'
                ? 'rgba(168, 85, 247, 0.42)'
                : 'rgba(244, 63, 94, 0.42)';

    return (
        <button
            type="button"
            onClick={() => onInspect(kind)}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0, hovering: false })}
            aria-label={ariaLabel}
            title={ariaLabel}
            style={{ perspective: '950px' }}
            className="relative group flex flex-col items-center pt-2 pb-1 px-2 focus:outline-none cursor-pointer select-none"
        >
            {/* Gallery Brushed-Brass Picture Light Bar */}
            <div className="w-16 h-2 rounded-full bg-gradient-to-r from-stone-800 via-amber-200/85 to-stone-800 border border-amber-200/35 shadow-[0_4px_18px_rgba(253,224,71,0.5)] mb-2 z-20" />

            {/* Overhead Light Wash Cone */}
            <div
                className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 w-40 h-44 transition-opacity duration-300"
                style={{
                    background: `linear-gradient(180deg, ${lightColor} 0%, transparent 100%)`,
                    clipPath: 'polygon(24% 0%, 76% 0%, 100% 100%, 0% 100%)',
                    opacity: tilt.hovering ? 1 : 0.65,
                    filter: 'blur(7px)',
                }}
            />

            {/* 3D Tiltable Luxury Shadow-Box Framed Biathlon Bib */}
            <div
                className="relative z-10 transition-transform duration-200 ease-out will-change-transform"
                style={{
                    transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(${tilt.hovering ? -6 : 0}px) scale(${tilt.hovering ? 1.07 : 1})`,
                    transformStyle: 'preserve-3d',
                    filter: tilt.hovering
                        ? `drop-shadow(0 20px 24px rgba(0,0,0,0.9)) drop-shadow(0 0 22px ${glow})`
                        : 'drop-shadow(0 14px 18px rgba(0,0,0,0.85))',
                }}
            >
                <PrestigeBiathlonBibSvg kind={kind} countLabel={`${count}×`} size={126} />
            </div>
        </button>
    );
};

/* ============================================================================
 * GRAND UNIFIED MUSEUM TROPHY VITRINE (All Trophies in One Series of Shelves)
 * ==========================================================================*/
type StandingDistinctionEntry =
    | { entryType: 'record'; key: string; data: ShowcaseRecordItem }
    | { entryType: 'clean'; key: string; data: ShowcaseCleanShootItem };

export const UnifiedTrophyShowcaseCabinet = ({
    athleteName,
    globes,
    grosGlobePodiums = [],
    victories,
    podiumMedals,
    activeRecords,
    cleanShoots,
    bibTotals,
    onInspectGlobe,
    onInspectGrosGlobePodium,
    onInspectVictory,
    onInspectMedal,
    onInspectRecord,
    onInspectCleanShoot,
    onInspectBib,
}: {
    athleteName: string;
    globes: GlobeAward[];
    grosGlobePodiums?: GrosGlobePodiumAward[];
    victories: ShowcaseVictoryCup[];
    podiumMedals: ShowcaseMedalItem[]; // Silver (#2) & Bronze (#3) ONLY
    activeRecords: ShowcaseRecordItem[];
    cleanShoots: ShowcaseCleanShootItem[];
    bibTotals?: CompetitorBibSummary | null;
    onInspectGlobe: (g: GlobeAward) => void;
    onInspectGrosGlobePodium?: (p: GrosGlobePodiumAward) => void;
    onInspectVictory: (v: ShowcaseVictoryCup) => void;
    onInspectMedal: (m: ShowcaseMedalItem) => void;
    onInspectRecord: (r: ShowcaseRecordItem) => void;
    onInspectCleanShoot: (c: ShowcaseCleanShootItem) => void;
    onInspectBib: (k: InspectedBibKind) => void;
}) => {
    const cabinetRef = useRef<HTMLElement | null>(null);
    const innerWidth = useCabinetInnerWidth(cabinetRef);

    // Real comfortable slot widths (in px) matching each sculpted 3D trophy's footprint
    const GLOBE_SLOT_PX = 104;
    const GROS_PODIUM_SLOT_PX = 104;
    const CUP_SLOT_PX = 94;
    const MEDAL_SLOT_PX = 82;
    const DIST_SLOT_PX = 96;
    const PAIR_DIVIDER_PX = 52;

    const globesPerShelf = Math.max(2, Math.floor(innerWidth / GLOBE_SLOT_PX));
    const grosPodiumsPerShelf = Math.max(2, Math.floor(innerWidth / GROS_PODIUM_SLOT_PX));
    const cupsPerShelf = Math.max(2, Math.floor(innerWidth / CUP_SLOT_PX));
    const medalsPerShelf = Math.max(3, Math.floor(innerWidth / MEDAL_SLOT_PX));
    const distPerShelf = Math.max(2, Math.floor(innerWidth / DIST_SLOT_PX));

    const hasYellow = Boolean(bibTotals && bibTotals.yellowBibRaces > 0);
    const hasViolet = Boolean(bibTotals && bibTotals.violetBibRaces > 0);
    const hasRed = Boolean(bibTotals && bibTotals.totalRedBibRaces > 0);
    const bibCount = (hasYellow ? 1 : 0) + (hasViolet ? 1 : 0) + (hasRed ? 1 : 0);

    // Exclude 1st place medals (already represented by the sculpted victory cups)
    const silverAndBronze = podiumMedals.filter(m => m.rank === 2 || m.rank === 3);

    const standingDistinctions: StandingDistinctionEntry[] = [
        ...activeRecords.map(r => ({ entryType: 'record' as const, key: r.id, data: r })),
        ...cleanShoots.map(c => ({ entryType: 'clean' as const, key: `cs-${c.raceId}`, data: c })),
    ];

    const renderGlobeNode = (g: GlobeAward) => {
        const variant = getGlobeVariant(g);
        const isBig = g.type === 'gros';
        const size = isBig ? 114 : variant === 'location' ? 98 : 92;
        const locLow = (g.location || '').toLowerCase();
        const isMeribel = variant === 'location' && (locLow.includes('meribel') || locLow.includes('méribel'));
        const isLeHome = variant === 'location' && locLow.includes('home');
        const isFeucherolles = variant === 'location' && locLow.includes('feucherolles');
        const spot = isBig
            ? 'rgba(253,224,71,0.24)'
            : isMeribel
                ? 'rgba(56,189,248,0.22)'
                : isLeHome
                    ? 'rgba(45,212,191,0.22)'
                    : isFeucherolles
                        ? 'rgba(52,211,153,0.22)'
                        : variant === 'location'
                            ? 'rgba(216,180,254,0.18)'
                            : 'rgba(253,164,175,0.18)';
        const glow = isBig
            ? 'rgba(250,204,21,0.38)'
            : isMeribel
                ? 'rgba(56,189,248,0.40)'
                : isLeHome
                    ? 'rgba(45,212,191,0.40)'
                    : isFeucherolles
                        ? 'rgba(52,211,153,0.40)'
                        : variant === 'location'
                            ? 'rgba(192,132,252,0.32)'
                            : 'rgba(251,113,133,0.32)';
        const globeTitle = isBig
            ? `Gros Globe Général (${g.year})`
            : g.category === 'location'
                ? `Petit Globe ${g.location || ''} (${g.year})`
                : `Petit Globe ${g.discipline || ''} · ${g.location || ''} (${g.year})`;
        return (
            <FlushTrophySlot
                key={g.id}
                ariaLabel={globeTitle}
                spotlightColor={spot}
                hoverGlow={glow}
                shadowWidth={isBig ? 76 : 64}
                maxWidth={128}
                onClick={() => onInspectGlobe(g)}
            >
                <CrystalGlobeSvg variant={variant} year={g.year} location={g.location} discipline={g.discipline} size={size} />
            </FlushTrophySlot>
        );
    };

    const renderGrosPodiumNode = (p: GrosGlobePodiumAward) => {
        const isSilver = p.rank === 2;
        const size = isSilver ? 100 : 96;
        const spot = isSilver ? 'rgba(226,232,240,0.26)' : 'rgba(245,158,11,0.24)';
        const glow = isSilver ? 'rgba(226,232,240,0.40)' : 'rgba(217,119,6,0.42)';
        const label = isSilver
            ? `2e du Gros Globe (${p.year}) · Vice-Champion Mondial`
            : `3e du Gros Globe (${p.year}) · Podium Mondial`;
        return (
            <FlushTrophySlot
                key={p.id}
                ariaLabel={label}
                spotlightColor={spot}
                hoverGlow={glow}
                shadowWidth={isSilver ? 68 : 64}
                maxWidth={122}
                onClick={() => onInspectGrosGlobePodium?.(p)}
            >
                <GrosGlobePodiumTrophySvg rank={p.rank} year={p.year} size={size} />
            </FlushTrophySlot>
        );
    };

    const renderVictoryNode = (v: ShowcaseVictoryCup) => {
        const locLow = (v.location || '').toLowerCase();
        const isMountain = locLow.includes('meribel') || locLow.includes('méribel');
        const isCoast = locLow.includes('home');
        const spot = isMountain
            ? 'rgba(56,189,248,0.24)'
            : isCoast
                ? 'rgba(45,212,191,0.24)'
                : 'rgba(250,204,21,0.22)';
        const glow = isMountain
            ? 'rgba(56,189,248,0.38)'
            : isCoast
                ? 'rgba(45,212,191,0.38)'
                : 'rgba(250,204,21,0.35)';
        const cupSize = v.discipline === 'individual' ? 102 : 94;
        return (
            <FlushTrophySlot
                key={v.raceId}
                ariaLabel={`Victoire ${v.eventName} · ${v.location} (${v.year})`}
                spotlightColor={spot}
                hoverGlow={glow}
                shadowWidth={64}
                maxWidth={116}
                onClick={() => onInspectVictory(v)}
            >
                <LocationVictoryTrophySvg
                    location={v.location}
                    discipline={v.discipline}
                    size={cupSize}
                />
            </FlushTrophySlot>
        );
    };

    const renderMedalNode = (m: ShowcaseMedalItem) => {
        const isSilver = m.rank === 2;
        return (
            <FlushTrophySlot
                key={m.raceId}
                ariaLabel={`Médaille ${isSilver ? "d'Argent (#2)" : 'de Bronze (#3)'} · ${m.eventName} · ${m.location} (${m.year})`}
                spotlightColor={
                    isSilver ? 'rgba(226,232,240,0.22)' : 'rgba(245,158,11,0.22)'
                }
                hoverGlow={
                    isSilver ? 'rgba(226,232,240,0.36)' : 'rgba(217,119,6,0.38)'
                }
                shadowWidth={60}
                maxWidth={102}
                onClick={() => onInspectMedal(m)}
            >
                <StandingPodiumMedalSvg
                    rank={m.rank}
                    location={m.location}
                    size={82}
                />
            </FlushTrophySlot>
        );
    };

    const renderDistinctionNode = (entry: StandingDistinctionEntry) => {
        const isRecord = entry.entryType === 'record';
        if (isRecord) {
            const locLow = (entry.data.location || '').toLowerCase();
            const isMeribel = locLow.includes('meribel') || locLow.includes('méribel');
            const isLeHome = locLow.includes('home');
            const spot = isMeribel
                ? 'rgba(56,189,248,0.24)'
                : isLeHome
                    ? 'rgba(45,212,191,0.24)'
                    : 'rgba(52,211,153,0.24)';
            const glow = entry.data.isActive
                ? 'rgba(250,204,21,0.38)'
                : isMeribel
                    ? 'rgba(56,189,248,0.38)'
                    : isLeHome
                        ? 'rgba(45,212,191,0.38)'
                        : 'rgba(52,211,153,0.38)';
            return (
                <FlushTrophySlot
                    key={entry.key}
                    ariaLabel={`${entry.data.label} · ${entry.data.location} (${entry.data.year})${entry.data.isActive ? ' — Record actif' : ' — Record historique'}`}
                    spotlightColor={spot}
                    hoverGlow={glow}
                    shadowWidth={68}
                    maxWidth={114}
                    onClick={() => onInspectRecord(entry.data)}
                >
                    <SiteRecordTrophySvg
                        kind={entry.data.kind}
                        location={entry.data.location}
                        discipline={entry.data.discipline}
                        isActive={entry.data.isActive ?? true}
                        size={90}
                    />
                </FlushTrophySlot>
            );
        }

        const isPerfect20 = entry.data.totalShots >= 20;
        return (
            <FlushTrophySlot
                key={entry.key}
                ariaLabel={`${isPerfect20 ? 'Cible d\'Or Suprême' : 'Sans-Faute'} ${entry.data.totalShots}/${entry.data.totalShots} · ${entry.data.eventName} (${entry.data.year})`}
                spotlightColor={isPerfect20 ? 'rgba(253,224,71,0.34)' : 'rgba(250,204,21,0.24)'}
                hoverGlow={isPerfect20 ? 'rgba(250,204,21,0.55)' : 'rgba(250,204,21,0.36)'}
                shadowWidth={isPerfect20 ? 78 : 66}
                maxWidth={isPerfect20 ? 128 : 114}
                onClick={() => onInspectCleanShoot(entry.data)}
            >
                <SpecialTrophySvg
                    kind="clean_shoot"
                    label={`${entry.data.totalShots}/${entry.data.totalShots}`}
                    size={isPerfect20 ? 110 : 94}
                />
            </FlushTrophySlot>
        );
    };

    // Build ordered non-empty shelf categories and auto-pair consecutive categories
    // onto the same beveled glass shelf whenever both fit comfortably side by side!
    interface ShelfCategorySpec {
        id: 'globes' | 'grosPodiums' | 'victories' | 'medals' | 'distinctions';
        tag: string;
        shortTag: string;
        count: number;
        slotPx: number;
        perShelf: number;
        tone: 'gold' | 'crystal';
        nodes: React.ReactNode[];
    }

    const activeCategories: ShelfCategorySpec[] = [];
    if (globes.length > 0) {
        activeCategories.push({
            id: 'globes',
            tag: 'Globes de Cristal',
            shortTag: 'Globes de Cristal',
            count: globes.length,
            slotPx: GLOBE_SLOT_PX,
            perShelf: globesPerShelf,
            tone: globes.some(g => g.type === 'gros') ? 'gold' : 'crystal',
            nodes: globes.map(renderGlobeNode),
        });
    }
    if (grosGlobePodiums.length > 0) {
        activeCategories.push({
            id: 'grosPodiums',
            tag: 'Podiums du Gros Globe (2e & 3e Mondial)',
            shortTag: 'Podiums Gros Globe',
            count: grosGlobePodiums.length,
            slotPx: GROS_PODIUM_SLOT_PX,
            perShelf: grosPodiumsPerShelf,
            tone: 'gold',
            nodes: grosGlobePodiums.map(renderGrosPodiumNode),
        });
    }
    if (victories.length > 0) {
        activeCategories.push({
            id: 'victories',
            tag: 'Coupes des Victoires',
            shortTag: 'Victoires',
            count: victories.length,
            slotPx: CUP_SLOT_PX,
            perShelf: cupsPerShelf,
            tone: 'gold',
            nodes: victories.map(renderVictoryNode),
        });
    }
    if (silverAndBronze.length > 0) {
        activeCategories.push({
            id: 'medals',
            tag: 'Médailles de Podium (Argent & Bronze)',
            shortTag: 'Podiums (2e / 3e)',
            count: silverAndBronze.length,
            slotPx: MEDAL_SLOT_PX,
            perShelf: medalsPerShelf,
            tone: 'crystal',
            nodes: silverAndBronze.map(renderMedalNode),
        });
    }
    if (standingDistinctions.length > 0) {
        activeCategories.push({
            id: 'distinctions',
            tag: "Records & Cibles d'Or Sans-Faute",
            shortTag: "Records & Cibles d'Or",
            count: standingDistinctions.length,
            slotPx: DIST_SLOT_PX,
            perShelf: distPerShelf,
            tone: standingDistinctions.some(x => x.entryType === 'record') ? 'crystal' : 'gold',
            nodes: standingDistinctions.map(renderDistinctionNode),
        });
    }

    const shelfBlocks: React.ReactNode[] = [];
    for (let i = 0; i < activeCategories.length; i++) {
        const current = activeCategories[i];
        const next = activeCategories[i + 1];
        const requiredPairPx = next
            ? current.count * current.slotPx + next.count * next.slotPx + PAIR_DIVIDER_PX
            : Infinity;
        const canPair = Boolean(next) && innerWidth >= 560 && requiredPairPx <= innerWidth;

        if (canPair && next) {
            shelfBlocks.push(
                <DualZoneFlushGlassShelf
                    key={`pair-${current.id}-${next.id}`}
                    leftTag={current.shortTag}
                    leftCount={current.count}
                    leftContent={current.nodes}
                    rightTag={next.shortTag}
                    rightCount={next.count}
                    rightContent={next.nodes}
                    tone={current.tone === 'gold' || next.tone === 'gold' ? 'gold' : 'crystal'}
                />
            );
            i++; // Skip paired category
        } else {
            const rows = chunkBalancedRows(current.nodes, current.perShelf);
            rows.forEach((row, rIdx) => {
                shelfBlocks.push(
                    <FlushGlassShelf
                        key={`${current.id}-shelf-${rIdx}`}
                        spotCount={row.length}
                        tone={current.tone}
                        sectionTag={rIdx === 0 ? current.tag : undefined}
                    >
                        {row}
                    </FlushGlassShelf>
                );
            });
        }
    }

    const totalExposed =
        bibCount +
        globes.length +
        grosGlobePodiums.length +
        victories.length +
        silverAndBronze.length +
        standingDistinctions.length;

    if (totalExposed === 0) return null;

    return (
        <section
            ref={cabinetRef}
            className="relative rounded-[30px] p-[6px] bg-gradient-to-b from-stone-600/85 via-stone-900 to-black shadow-[0_32px_80px_rgba(0,0,0,0.9)] border border-amber-500/30"
        >
            <div
                className="relative overflow-hidden rounded-[24px] border border-white/10 shadow-[inset_0_0_70px_rgba(0,0,0,0.94)]"
                style={{
                    background:
                        'radial-gradient(ellipse at 50% 0%, rgba(50,45,62,0.68) 0%, rgba(10,12,20,0.97) 52%, rgba(4,6,12,1) 100%)',
                }}
            >
                {/* Fluted Architectural Museum Back-Wall Paneling */}
                <div
                    className="pointer-events-none absolute inset-0 opacity-[0.14]"
                    style={{
                        backgroundImage:
                            'repeating-linear-gradient(90deg, rgba(255,255,255,0.09) 0px, rgba(255,255,255,0.09) 1px, transparent 1px, transparent 34px)',
                    }}
                />
                {/* Recessed 3D Side Walls */}
                <div className="pointer-events-none absolute inset-y-0 left-0 w-7 sm:w-12 bg-gradient-to-r from-black/80 via-black/35 to-transparent border-r border-white/[0.04]" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-7 sm:w-12 bg-gradient-to-l from-black/80 via-black/35 to-transparent border-l border-white/[0.04]" />

                {/* Single Unified Prestige Cornice Header */}
                <div className="relative z-20 px-5 sm:px-7 py-4 bg-gradient-to-b from-black/92 via-stone-950/90 to-transparent border-b border-amber-400/20 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-300/30 via-yellow-500/20 to-amber-700/15 border border-amber-400/45 flex items-center justify-center shadow-lg shadow-amber-500/15">
                            <Crown className="w-5 h-5 text-amber-300" />
                        </div>
                        <div>
                            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight flex flex-wrap items-center gap-2.5">
                                <span>
                                    Vitrine Trophées{' '}
                                    <span className="bg-gradient-to-r from-amber-200 via-yellow-300 to-amber-400 bg-clip-text text-transparent">
                                        {athleteName}
                                    </span>
                                </span>
                                <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/35">
                                    {totalExposed} pièce{totalExposed > 1 ? 's' : ''}
                                </span>
                            </h2>
                            <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                                <Sparkles className="w-3 h-3 text-amber-300 shrink-0" />
                                <span>Clique sur un trophée, une médaille ou un dossard pour l&apos;ouvrir en grand</span>
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-300 bg-black/55 px-3 py-1.5 rounded-xl border border-white/10">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#facc15]" />
                            Globes ({globes.length})
                        </span>
                        {grosGlobePodiums.length > 0 && (
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-amber-600 shadow-[0_0_6px_#d97706]" />
                                Podiums Gros Globe ({grosGlobePodiums.length})
                            </span>
                        )}
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8]" />
                            Coupes ({victories.length})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-slate-300 shadow-[0_0_6px_#e2e8f0]" />
                            Médailles 2e/3e ({silverAndBronze.length})
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-cyan-400 shadow-[0_0_6px_#22d3ee]" />
                            Exploits ({standingDistinctions.length})
                        </span>
                    </div>
                </div>

                {/* =================================================================
                 * ALL SHELVES & WALL BAYS INSIDE ONE SINGLE CONTINUOUS CABINET
                 * ===============================================================*/}
                <div className="relative z-10 divide-y divide-white/[0.05]">
                    {/* TIER 1 : UPPER GALLERY WALL — ULTRA-STYLISH FRAMED LEADER BIBS */}
                    {bibCount > 0 && bibTotals && (
                        <div className="relative py-4 px-4 sm:px-8">
                            <div className="flex items-center justify-center gap-3 mb-2 pointer-events-none select-none">
                                <div className="h-px flex-1 max-w-[120px] bg-gradient-to-r from-transparent to-amber-300/25" />
                                <span className="text-[9px] font-black uppercase tracking-[0.28em] text-amber-200/65 px-2.5 py-0.5 rounded-full bg-black/45 border border-amber-400/20">
                                    Dossards Distinctifs Encadrés
                                </span>
                                <div className="h-px flex-1 max-w-[120px] bg-gradient-to-l from-transparent to-amber-300/25" />
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-10">
                                {hasYellow && (
                                    <PrestigeBibWallSlot
                                        kind="bib_yellow"
                                        count={bibTotals.yellowBibRaces}
                                        ariaLabel={`Dossard Jaune — ${bibTotals.yellowBibRaces} courses (cliquer pour détails)`}
                                        onInspect={onInspectBib}
                                    />
                                )}
                                {hasViolet && (
                                    <PrestigeBibWallSlot
                                        kind="bib_violet"
                                        count={bibTotals.violetBibRaces}
                                        ariaLabel={`Dossard Violet — ${bibTotals.violetBibRaces} courses (cliquer pour détails)`}
                                        onInspect={onInspectBib}
                                    />
                                )}
                                {hasRed && (
                                    <PrestigeBibWallSlot
                                        kind="bib_red"
                                        count={bibTotals.totalRedBibRaces}
                                        ariaLabel={`Dossard Rouge — ${bibTotals.totalRedBibRaces} courses (cliquer pour détails)`}
                                        onInspect={onInspectBib}
                                    />
                                )}
                            </div>
                        </div>
                    )}

                    {/* TIERS 2..N : ÉTAGÈRES EN VERRE 3D (Auto-groupées côte à côte quand elles tiennent sur un même niveau) */}
                    {shelfBlocks}
                </div>

                {/* Subtle Front Display Glass Door Sheen */}
                <div
                    className="pointer-events-none absolute inset-0 z-30 opacity-[0.10]"
                    style={{
                        background:
                            'linear-gradient(118deg, transparent 0%, transparent 26%, rgba(255,255,255,0.52) 31%, rgba(255,255,255,0.05) 36%, transparent 45%, transparent 72%, rgba(255,255,255,0.26) 76%, transparent 80%)',
                    }}
                />
            </div>
        </section>
    );
};

