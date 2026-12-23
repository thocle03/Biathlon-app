import { useState } from 'react';
import clsx from 'clsx';
import { Crown, Sparkles } from 'lucide-react';
import type { GlobeAward } from '../utils/globes';
import { CrystalGlobeSvg, type CrystalGlobeVariant } from './TrophyArtworks';

const DISC_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

function getVariant(g: GlobeAward): CrystalGlobeVariant {
    if (g.type === 'gros') return 'gros';
    if (g.category === 'location') return 'location';
    if (g.category === 'discipline') return 'discipline';
    return 'cyan';
}

/* ============================================================================
 * 3D INTERACTIVE FREE-STANDING CRYSTAL GLOBE ON GLASS SHELF
 * ==========================================================================*/
const ShowcaseGlobe3D = ({
    globe,
    onInspect,
}: {
    globe: GlobeAward;
    onInspect: (g: GlobeAward) => void;
}) => {
    const [tilt, setTilt] = useState<{ rx: number; ry: number; hovering: boolean }>({
        rx: 0,
        ry: 0,
        hovering: false,
    });

    const variant = getVariant(globe);
    const isBig = globe.type === 'gros';
    const size = isBig ? 124 : 96;

    const handleMouseMove = (e: React.MouseEvent<HTMLButtonElement>) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const y = (e.clientY - rect.top) / rect.height;
        const ry = (x - 0.5) * 24;
        const rx = (0.5 - y) * 16;
        setTilt({ rx, ry, hovering: true });
    };

    const handleMouseLeave = () => setTilt({ rx: 0, ry: 0, hovering: false });

    const accentPip =
        isBig
            ? 'bg-amber-400 shadow-[0_0_8px_rgba(250,204,21,0.9)]'
            : variant === 'location'
                ? 'bg-violet-400 shadow-[0_0_8px_rgba(168,85,247,0.9)]'
                : 'bg-rose-400 shadow-[0_0_8px_rgba(244,63,94,0.9)]';

    const spotlightColor =
        isBig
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
        ? `Mondial · ${globe.points} pts`
        : globe.category === 'discipline'
            ? `${globe.location} · ${globe.year}`
            : `Général · ${globe.year}`;

    return (
        <button
            type="button"
            onClick={() => onInspect(globe)}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            style={{ perspective: '900px' }}
            className={clsx(
                'relative group flex flex-col items-center justify-end pt-8 pb-1 px-2 sm:px-3 focus:outline-none cursor-pointer select-none',
                isBig ? 'min-w-[155px]' : 'min-w-[132px]'
            )}
        >
            {/* Individual Overhead Volumetric Spotlight Cone */}
            <div
                className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 w-36 h-48 transition-opacity duration-500"
                style={{
                    background: `linear-gradient(180deg, ${spotlightColor} 0%, rgba(255,255,255,0.03) 65%, transparent 100%)`,
                    clipPath: 'polygon(36% 0%, 64% 0%, 100% 100%, 0% 100%)',
                    opacity: tilt.hovering ? 1 : 0.62,
                    filter: 'blur(6px)',
                }}
            />

            {/* 3D Tiltable Physical Globe */}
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
                <CrystalGlobeSvg variant={variant} year={globe.year} size={size} />
            </div>

            {/* Cast Contact Shadow on the Glass Shelf */}
            <div
                className="pointer-events-none relative z-0 -mt-2.5 h-3 rounded-full transition-all duration-300"
                style={{
                    width: isBig ? '88px' : '68px',
                    background: 'radial-gradient(ellipse at center, rgba(0,0,0,0.88) 0%, rgba(0,0,0,0.38) 55%, transparent 78%)',
                    transform: `scale(${tilt.hovering ? 0.84 : 1})`,
                    opacity: tilt.hovering ? 0.65 : 0.95,
                }}
            />

            {/* Subtle Upside-Down Mirror Reflection on the Glass Shelf */}
            <div
                className="pointer-events-none relative z-0 -mt-1.5 overflow-hidden select-none"
                style={{
                    height: isBig ? '24px' : '18px',
                    opacity: tilt.hovering ? 0.14 : 0.24,
                    maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.85), transparent)',
                    filter: 'blur(1.6px)',
                }}
            >
                <div style={{ transform: 'scaleY(-1) translateY(72%)' }}>
                    <CrystalGlobeSvg variant={variant} year={globe.year} size={size} />
                </div>
            </div>

            {/* Small Angled Museum Brass/Obsidian Nameplate sitting on front of glass shelf */}
            <div
                className={clsx(
                    'relative z-20 -mt-2 px-2.5 py-1.5 rounded-lg border backdrop-blur-md text-center transition-all duration-300 shadow-lg min-w-[116px]',
                    isBig
                        ? 'bg-gradient-to-b from-stone-900/95 to-black/95 border-amber-400/55 group-hover:border-amber-300 group-hover:shadow-amber-500/20'
                        : 'bg-gradient-to-b from-slate-900/95 to-black/95 border-white/15 group-hover:border-white/40'
                )}
            >
                <div className="flex items-center justify-center gap-1.5">
                    <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', accentPip)} />
                    <span
                        className={clsx(
                            'text-[9.5px] font-black tracking-wider truncate max-w-[100px]',
                            isBig ? 'text-amber-300' : 'text-slate-100'
                        )}
                    >
                        {topLabel}
                    </span>
                </div>
                <div className="text-[9px] font-mono text-slate-400 group-hover:text-slate-200 truncate mt-0.5">
                    {subLabel}
                </div>
            </div>
        </button>
    );
};

/* ============================================================================
 * ILLUMINATED 3D GLASS SHELF TIER (LED ceiling rail + back wall + beveled glass)
 * ==========================================================================*/
const VitrineShelfTier = ({
    tierLabel,
    tierTone,
    globes,
    onInspect,
}: {
    tierLabel: string;
    tierTone: 'gold' | 'crystal';
    globes: GlobeAward[];
    onInspect: (g: GlobeAward) => void;
}) => {
    const spotCount = Math.min(6, Math.max(3, globes.length));

    return (
        <div className="relative pt-4 pb-6 px-3 sm:px-6">
            {/* Recessed LED Ceiling Spotlights Rail */}
            <div className="flex items-center justify-around px-8 mb-1 relative z-10">
                {Array.from({ length: spotCount }).map((_, idx) => (
                    <div key={idx} className="flex flex-col items-center">
                        <div className="w-7 h-2 rounded-b-full bg-slate-900 border-x border-b border-white/15 flex items-center justify-center shadow-md">
                            <div
                                className={clsx(
                                    'w-4 h-1 rounded-full',
                                    tierTone === 'gold'
                                        ? 'bg-amber-200 shadow-[0_0_14px_4px_rgba(253,224,71,0.75)]'
                                        : 'bg-cyan-100 shadow-[0_0_14px_4px_rgba(224,242,254,0.7)]'
                                )}
                            />
                        </div>
                    </div>
                ))}
            </div>

            {/* Subtle engraved tier label on back museum wall */}
            <div className="text-center mb-1 relative z-10">
                <span
                    className={clsx(
                        'inline-block text-[10px] font-black uppercase tracking-[0.26em] px-3 py-0.5 rounded-full border',
                        tierTone === 'gold'
                            ? 'text-amber-300/80 border-amber-400/20 bg-amber-500/[0.06]'
                            : 'text-slate-300/75 border-white/10 bg-white/[0.03]'
                    )}
                >
                    {tierLabel}
                </span>
            </div>

            {/* Free-Standing Trophies Row */}
            <div className="relative z-10 flex flex-wrap items-end justify-center gap-4 sm:gap-7 pb-1">
                {globes.map(g => (
                    <ShowcaseGlobe3D key={g.id} globe={g} onInspect={onInspect} />
                ))}
            </div>

            {/* REAL 3D PERSPECTIVE THICK BEVELED GLASS SHELF */}
            <div className="relative -mt-12 pt-10 pointer-events-none select-none">
                {/* Back wall shadow under shelf */}
                <div className="mx-2 h-6 rounded-t-sm bg-gradient-to-b from-white/[0.07] via-cyan-100/[0.11] to-white/[0.18] border-t border-x border-white/20 transform-gpu [clip-path:polygon(3%_0%,97%_0%,100%_100%,0%_100%)]" />
                {/* Thick Frosted Glass Front Lip */}
                <div
                    className={clsx(
                        'h-3 w-full rounded-b-md border-t border-b relative overflow-hidden shadow-[0_14px_28px_rgba(0,0,0,0.85)]',
                        tierTone === 'gold'
                            ? 'bg-gradient-to-r from-slate-800/80 via-amber-100/35 to-slate-800/80 border-t-amber-200/65 border-b-amber-500/30'
                            : 'bg-gradient-to-r from-slate-800/80 via-cyan-100/35 to-slate-800/80 border-t-white/60 border-b-cyan-300/25'
                    )}
                >
                    {/* Specular light streak along glass front thickness */}
                    <div className="absolute inset-y-0 left-1/4 right-1/4 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                </div>
                {/* Left & Right Brushed Chrome Shelf Brackets */}
                <div className="flex justify-between px-4 -mt-0.5">
                    <div className="w-6 h-2.5 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
                    <div className="w-6 h-2.5 rounded-b-md bg-gradient-to-b from-slate-400/50 to-slate-900 border-x border-b border-white/20" />
                </div>
                {/* Soft downward ambient light spill below the glass shelf */}
                <div
                    className={clsx(
                        'mx-auto w-3/4 h-5 -mt-1 blur-xl opacity-35',
                        tierTone === 'gold' ? 'bg-amber-400/40' : 'bg-cyan-300/30'
                    )}
                />
            </div>
        </div>
    );
};

/* ============================================================================
 * FULL MUSEUM VITRINE CABINET — ÉTAGÈRE PRESTIGE (GLOBES DE CRISTAL)
 * ==========================================================================*/
export const CrystalGlobeShowcaseCabinet = ({
    globes,
    onInspectGlobe,
}: {
    globes: GlobeAward[];
    onInspectGlobe: (g: GlobeAward) => void;
}) => {
    const grosGlobes = globes.filter(g => g.type === 'gros');
    const petitsGlobes = globes.filter(g => g.type === 'petit');

    return (
        <section className="relative rounded-[28px] p-[6px] bg-gradient-to-b from-stone-700/80 via-stone-900 to-black shadow-[0_30px_70px_rgba(0,0,0,0.85)] border border-amber-500/25">
            {/* Inner Beveled Wooden/Obsidian Museum Cabinet Interior */}
            <div
                className="relative overflow-hidden rounded-[22px] border border-white/10 shadow-[inset_0_0_60px_rgba(0,0,0,0.92)]"
                style={{
                    background:
                        'radial-gradient(ellipse at 50% 0%, rgba(45,42,58,0.65) 0%, rgba(10,12,20,0.97) 55%, rgba(4,6,12,1) 100%)',
                }}
            >
                {/* Architectural Fluted Museum Back Wall Texture */}
                <div
                    className="pointer-events-none absolute inset-0 opacity-[0.14]"
                    style={{
                        backgroundImage:
                            'repeating-linear-gradient(90deg, rgba(255,255,255,0.09) 0px, rgba(255,255,255,0.09) 1px, transparent 1px, transparent 34px)',
                    }}
                />
                {/* 3D Side-Wall Depth Vignette Shadows (Left & Right recessed cabinet walls) */}
                <div className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-16 bg-gradient-to-r from-black/80 via-black/35 to-transparent border-r border-white/[0.04]" />
                <div className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-16 bg-gradient-to-l from-black/80 via-black/35 to-transparent border-l border-white/[0.04]" />

                {/* Top Cabinet Cornice / Header Bar */}
                <div className="relative z-20 px-6 py-4 bg-gradient-to-b from-black/90 via-stone-950/90 to-transparent border-b border-amber-400/20 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-300/25 to-amber-600/15 border border-amber-400/40 flex items-center justify-center shadow-lg shadow-amber-500/10">
                            <Crown className="w-5 h-5 text-amber-300" />
                        </div>
                        <div>
                            <h3 className="text-lg sm:text-xl font-black text-white tracking-tight flex items-center gap-2">
                                <span>Vitrine Prestige — Globes de Cristal</span>
                                <span className="text-xs font-mono px-2 py-0.5 rounded-md bg-amber-400/15 text-amber-300 border border-amber-400/30">
                                    {globes.length}
                                </span>
                            </h3>
                            <p className="text-[11px] text-slate-400 flex items-center gap-2 mt-0.5">
                                <Sparkles className="w-3 h-3 text-amber-300" />
                                <span>Survole un globe pour le faire pivoter en 3D · Clique pour ouvrir le détail de la conquête</span>
                            </p>
                        </div>
                    </div>

                    {/* Refined Crystal Legend */}
                    <div className="flex flex-wrap items-center gap-3 text-[10px] font-bold text-slate-300 bg-black/50 px-3 py-1.5 rounded-xl border border-white/10">
                        <span className="inline-flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_6px_#facc15]" />
                            Gros Globe (Or)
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
                </div>

                {/* Illuminated Glass Shelves */}
                <div className="relative z-10 divide-y divide-white/[0.06]">
                    {grosGlobes.length > 0 && (
                        <VitrineShelfTier
                            tierLabel={`Étagère Supérieure · Gros Globes Mondiaux (${grosGlobes.length})`}
                            tierTone="gold"
                            globes={grosGlobes}
                            onInspect={onInspectGlobe}
                        />
                    )}
                    {petitsGlobes.length > 0 && (
                        <VitrineShelfTier
                            tierLabel={`Étagère Cristal · Petits Globes de Spécialité & Lieux (${petitsGlobes.length})`}
                            tierTone="crystal"
                            globes={petitsGlobes}
                            onInspect={onInspectGlobe}
                        />
                    )}
                </div>

                {/* Subtle Front Glass Display Door Reflection Sheen */}
                <div
                    className="pointer-events-none absolute inset-0 z-30 opacity-[0.12]"
                    style={{
                        background:
                            'linear-gradient(118deg, transparent 0%, transparent 28%, rgba(255,255,255,0.55) 33%, rgba(255,255,255,0.06) 37%, transparent 45%, transparent 72%, rgba(255,255,255,0.28) 76%, transparent 80%)',
                    }}
                />
            </div>
        </section>
    );
};
