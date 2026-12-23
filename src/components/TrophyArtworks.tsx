import { useId } from 'react';

/* ============================================================================
 * 1. CRYSTAL GLOBE SVG (Bohemian 3D Crystal — Clear Cut Glass + Refined Accents)
 *    - gros: Champagne-Gold Clear Crystal & Gold Crown
 *    - location: Pure Icy-White Crystal with refined Violet collar & caustic glint
 *    - discipline: Pure Icy-White Crystal with refined Ruby-Red collar & caustic glint
 * ==========================================================================*/
export type CrystalGlobeVariant = 'gros' | 'location' | 'discipline' | 'cyan';

export const CrystalGlobeSvg = ({
    variant = 'gros',
    year,
    size = 110,
    className = '',
}: {
    variant?: CrystalGlobeVariant;
    year?: number | string;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');
    const isBig = variant === 'gros';

    // Pure crystal glass body + refined colored accents (never garish full-colored balls!)
    const palette =
        variant === 'gros'
            ? {
                ambientGlow: '#facc15',
                glassHighlight: '#fffef5',
                glassMid: '#fde68a',
                glassEdge: '#b45309',
                causticColor: '#f59e0b',
                rimStroke: '#fef08a',
                metalTop: '#fef3c7',
                metalMid: '#f59e0b',
                metalDark: '#78350f',
                accentBand: '#facc15',
                accentGlow: '#fde047',
                plinthTop: '#292524',
                plinthFront: '#141211',
                plinthSide: '#0c0a09',
                plaqueBg: '#f59e0b',
                plaqueBorder: '#fef08a',
                plaqueText: '#1c1917',
            }
            : variant === 'location'
                ? {
                    ambientGlow: '#a855f7',
                    glassHighlight: '#ffffff',
                    glassMid: '#e2e8f0',
                    glassEdge: '#475569',
                    causticColor: '#a855f7',
                    rimStroke: '#e9d5ff',
                    metalTop: '#f8fafc',
                    metalMid: '#94a3b8',
                    metalDark: '#334155',
                    accentBand: '#9333ea',
                    accentGlow: '#c084fc',
                    plinthTop: '#1e1b2e',
                    plinthFront: '#0f111c',
                    plinthSide: '#07080f',
                    plaqueBg: '#1e1b4b',
                    plaqueBorder: '#c084fc',
                    plaqueText: '#f3e8ff',
                }
                : variant === 'discipline'
                    ? {
                        ambientGlow: '#f43f5e',
                        glassHighlight: '#ffffff',
                        glassMid: '#e2e8f0',
                        glassEdge: '#475569',
                        causticColor: '#e11d48',
                        rimStroke: '#fecdd3',
                        metalTop: '#f8fafc',
                        metalMid: '#94a3b8',
                        metalDark: '#334155',
                        accentBand: '#e11d48',
                        accentGlow: '#fb7185',
                        plinthTop: '#26141c',
                        plinthFront: '#120b10',
                        plinthSide: '#090508',
                        plaqueBg: '#4c0519',
                        plaqueBorder: '#fb7185',
                        plaqueText: '#ffe4e6',
                    }
                    : {
                        ambientGlow: '#38bdf8',
                        glassHighlight: '#ffffff',
                        glassMid: '#e0f2fe',
                        glassEdge: '#334155',
                        causticColor: '#0ea5e9',
                        rimStroke: '#bae6fd',
                        metalTop: '#f8fafc',
                        metalMid: '#94a3b8',
                        metalDark: '#334155',
                        accentBand: '#0284c7',
                        accentGlow: '#38bdf8',
                        plinthTop: '#0f1e2e',
                        plinthFront: '#09111a',
                        plinthSide: '#050a10',
                        plaqueBg: '#0c4a6e',
                        plaqueBorder: '#7dd3fc',
                        plaqueText: '#e0f2fe',
                    };

    const r = isBig ? 41 : 36;

    return (
        <svg
            width={size}
            height={Math.round(size * 1.24)}
            viewBox="0 0 128 158"
            fill="none"
            className={className}
            aria-hidden="true"
        >
            <defs>
                {/* Soft halo behind crystal */}
                <radialGradient id={`cg-halo-${uid}`} cx="50%" cy="40%" r="50%">
                    <stop offset="0%" stopColor={palette.ambientGlow} stopOpacity={isBig ? '0.32' : '0.20'} />
                    <stop offset="65%" stopColor={palette.ambientGlow} stopOpacity="0.06" />
                    <stop offset="100%" stopColor={palette.ambientGlow} stopOpacity="0" />
                </radialGradient>

                {/* True 3D clear glass sphere gradient */}
                <radialGradient id={`cg-glass-${uid}`} cx="32%" cy="26%" r="72%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
                    <stop offset="18%" stopColor={palette.glassHighlight} stopOpacity="0.92" />
                    <stop offset="56%" stopColor={palette.glassMid} stopOpacity={isBig ? '0.88' : '0.78'} />
                    <stop offset="86%" stopColor={palette.glassEdge} stopOpacity="0.88" />
                    <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
                </radialGradient>

                {/* Subtle internal colored caustic refraction at bottom-right of crystal */}
                <radialGradient id={`cg-caustic-${uid}`} cx="68%" cy="76%" r="52%">
                    <stop offset="0%" stopColor={palette.accentGlow} stopOpacity={isBig ? '0.55' : '0.62'} />
                    <stop offset="48%" stopColor={palette.causticColor} stopOpacity={isBig ? '0.26' : '0.22'} />
                    <stop offset="100%" stopColor={palette.causticColor} stopOpacity="0" />
                </radialGradient>

                {/* Top-left bright specular lens highlight */}
                <linearGradient id={`cg-spec-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                    <stop offset="55%" stopColor="#ffffff" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>

                {/* Brushed metallic neck gradient */}
                <linearGradient id={`cg-metal-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={palette.metalDark} />
                    <stop offset="28%" stopColor={palette.metalTop} />
                    <stop offset="52%" stopColor={palette.metalMid} />
                    <stop offset="78%" stopColor={palette.metalTop} />
                    <stop offset="100%" stopColor={palette.metalDark} />
                </linearGradient>

                {/* Enameled accent collar ring gradient */}
                <linearGradient id={`cg-band-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={palette.plinthSide} />
                    <stop offset="22%" stopColor={palette.accentBand} />
                    <stop offset="50%" stopColor={palette.accentGlow} />
                    <stop offset="78%" stopColor={palette.accentBand} />
                    <stop offset="100%" stopColor={palette.plinthSide} />
                </linearGradient>

                {/* 3D Obsidian plinth front gradient */}
                <linearGradient id={`cg-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.plinthTop} />
                    <stop offset="100%" stopColor={palette.plinthFront} />
                </linearGradient>

                <clipPath id={`cg-clip-${uid}`}>
                    <circle cx="64" cy="58" r={r} />
                </clipPath>
            </defs>

            {/* Ambient aura */}
            <circle cx="64" cy="58" r="58" fill={`url(#cg-halo-${uid})`} />

            {/* Subtle sculpted golden crown crest for Gros Globe */}
            {isBig && (
                <g>
                    <path
                        d="M50 14 L54 6 L59 11 L64 3 L69 11 L74 6 L78 14 Z"
                        fill={`url(#cg-metal-${uid})`}
                        stroke="#fef08a"
                        strokeWidth="0.9"
                        strokeLinejoin="round"
                    />
                    <circle cx="64" cy="3" r="1.8" fill="#ffffff" />
                </g>
            )}

            {/* Main 3D Crystal Sphere Base */}
            <circle
                cx="64"
                cy="58"
                r={r}
                fill={`url(#cg-glass-${uid})`}
                stroke={palette.rimStroke}
                strokeOpacity="0.7"
                strokeWidth="1.4"
            />

            {/* Internal Crystal Cut Facets, Etchings & Caustic Refraction */}
            <g clipPath={`url(#cg-clip-${uid})`}>
                {/* Colored internal caustic refraction (refined accent — NOT painted solid!) */}
                <circle cx="64" cy="58" r={r} fill={`url(#cg-caustic-${uid})`} />

                {/* Upper-left crystal diamond cut facets */}
                <polygon points="64,16 88,36 64,56 40,36" fill="#ffffff" fillOpacity="0.24" />
                <polygon points="40,36 64,56 32,64 22,44" fill="#ffffff" fillOpacity="0.14" />
                <polygon points="88,36 106,44 96,64 64,56" fill="#0f172a" fillOpacity="0.18" />
                <polygon points="64,56 96,64 84,92 64,100" fill="#0f172a" fillOpacity="0.28" />
                <polygon points="64,56 32,64 44,92 64,100" fill="#0f172a" fillOpacity="0.16" />

                {/* Frosted-glass globe meridians & parallels */}
                <ellipse cx="64" cy="58" rx="18" ry={r} stroke="rgba(255,255,255,0.48)" strokeWidth="0.95" fill="none" />
                <ellipse cx="64" cy="58" rx="31" ry={r} stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" fill="none" />
                <ellipse cx="64" cy="58" rx={r} ry="13" stroke="rgba(255,255,255,0.42)" strokeWidth="0.95" fill="none" />
                <ellipse cx="64" cy="40" rx={r * 0.88} ry="7" stroke="rgba(255,255,255,0.25)" strokeWidth="0.8" fill="none" />
                <ellipse cx="64" cy="76" rx={r * 0.88} ry="7" stroke="rgba(255,255,255,0.25)" strokeWidth="0.8" fill="none" />

                {/* 5 Etched Biathlon Targets across the crystal equator */}
                {[-16, -8, 0, 8, 16].map((dx, i) => (
                    <g key={i}>
                        <circle cx={64 + dx} cy="58" r="2.6" fill="#ffffff" fillOpacity="0.92" />
                        <circle cx={64 + dx} cy="58" r="3.6" stroke={palette.accentGlow} strokeOpacity="0.6" strokeWidth="0.6" fill="none" />
                    </g>
                ))}

                {/* Curved specular window reflection (gives real 3D glass ball realism) */}
                <ellipse
                    cx="46"
                    cy="37"
                    rx="17"
                    ry="9.5"
                    transform="rotate(-34 46 37)"
                    fill={`url(#cg-spec-${uid})`}
                />
                {/* Secondary bottom rim bounce light */}
                <path
                    d="M42 89 Q64 98 88 86"
                    stroke={palette.accentGlow}
                    strokeOpacity="0.72"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    fill="none"
                />
            </g>

            {/* Crisp outer glass specular glint */}
            <path d="M88 26 L90 31 L95 33 L90 35 L88 40 L86 35 L81 33 L86 31 Z" fill="#ffffff" opacity="0.92" />

            {/* Sculpted 3D Brushed Metal Cradle & Neck */}
            <path
                d="M45 96 Q64 103 83 96 L77 107 Q64 111 51 107 Z"
                fill={`url(#cg-metal-${uid})`}
                stroke="#ffffff"
                strokeOpacity="0.35"
                strokeWidth="0.7"
            />
            {/* Refined Colored Enamel Ring Collar (the key violet/red/gold signature!) */}
            <rect
                x="47"
                y="107"
                width="34"
                height="5.5"
                rx="2.75"
                fill={`url(#cg-band-${uid})`}
                stroke={palette.accentGlow}
                strokeOpacity="0.65"
                strokeWidth="0.7"
            />

            {/* 3D Beveled Obsidian Marble Plinth */}
            {/* Top 3D bevel face */}
            <polygon
                points="38,113 90,113 98,120 30,120"
                fill={palette.plinthTop}
                stroke="#ffffff"
                strokeOpacity="0.16"
                strokeWidth="0.8"
            />
            {/* Main plinth front face */}
            <polygon
                points="30,120 98,120 103,146 25,146"
                fill={`url(#cg-plinth-${uid})`}
                stroke="#ffffff"
                strokeOpacity="0.12"
                strokeWidth="0.9"
            />
            {/* Thin colored luminous accent line along plinth edge */}
            <line x1="30" y1="120" x2="98" y2="120" stroke={palette.accentGlow} strokeOpacity="0.85" strokeWidth="1.5" />

            {/* Plinth Foot Step */}
            <rect
                x="20"
                y="145"
                width="88"
                height="7.5"
                rx="3"
                fill={palette.plinthSide}
                stroke={palette.metalMid}
                strokeOpacity="0.45"
                strokeWidth="1"
            />

            {/* Engraved Metallic Nameplate */}
            <rect
                x="42"
                y="126"
                width="44"
                height="14"
                rx="2.5"
                fill={palette.plaqueBg}
                stroke={palette.plaqueBorder}
                strokeWidth="1"
            />
            <text
                x="64"
                y="136.2"
                textAnchor="middle"
                fill={palette.plaqueText}
                fontSize="9.5"
                fontWeight="900"
                fontFamily="ui-monospace, SFMono-Regular, monospace"
            >
                {year ?? (isBig ? 'WORLD' : 'CUP')}
            </text>
        </svg>
    );
};

/* ============================================================================
 * 2. LOCATION-THEMED VICTORY TROPHY SVG
 *    - Méribel: Alpine Snow Peak Ice-Gold Chalice
 *    - Le Home: Coastal Ocean Wave & Lighthouse Gold-Teal Cup
 *    - Feucherolles: Royal Forest / Golden Oak Laurel Goblet
 * ==========================================================================*/
export const LocationVictoryTrophySvg = ({
    location,
    discipline = 'sprint',
    size = 74,
    className = '',
}: {
    location: string;
    discipline?: string;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');
    const locLow = (location || '').toLowerCase();
    const theme = locLow.includes('meribel') || locLow.includes('méribel')
        ? 'mountain'
        : locLow.includes('home')
            ? 'coast'
            : locLow.includes('feucherolles')
                ? 'forest'
                : 'classic';

    const discAccent =
        discipline === 'individual' ? '#facc15'
            : discipline === 'pursuit' ? '#c084fc'
                : discipline === 'relay' ? '#34d399'
                    : '#38bdf8';

    if (theme === 'mountain') {
        // MÉRIBEL — High-Craft 3D Faceted Alpine Crystal Summit & Platinum-Gold Sculpture
        return (
            <svg width={size} height={Math.round(size * 1.24)} viewBox="0 0 120 148" fill="none" className={className} aria-hidden="true">
                <defs>
                    <radialGradient id={`m-aura-${uid}`} cx="50%" cy="42%" r="50%">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.34" />
                        <stop offset="65%" stopColor="#0284c7" stopOpacity="0.08" />
                        <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                    </radialGradient>
                    {/* Sunlit left crystal face */}
                    <linearGradient id={`m-lit-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="32%" stopColor="#e0f2fe" />
                        <stop offset="72%" stopColor="#7dd3fc" />
                        <stop offset="100%" stopColor="#0284c7" />
                    </linearGradient>
                    {/* Deep shadowed right crystal face (creates true 3D ridge volume!) */}
                    <linearGradient id={`m-shd-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#38bdf8" />
                        <stop offset="48%" stopColor="#0369a1" />
                        <stop offset="100%" stopColor="#0f172a" />
                    </linearGradient>
                    {/* Secondary side crystal face */}
                    <linearGradient id={`m-side-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#bae6fd" />
                        <stop offset="60%" stopColor="#0284c7" />
                        <stop offset="100%" stopColor="#1e3a8a" />
                    </linearGradient>
                    {/* Cylindrical brushed gold metal */}
                    <linearGradient id={`m-gold-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#78350f" />
                        <stop offset="25%" stopColor="#fef08a" />
                        <stop offset="50%" stopColor="#f59e0b" />
                        <stop offset="78%" stopColor="#fef9c3" />
                        <stop offset="100%" stopColor="#78350f" />
                    </linearGradient>
                    {/* Brushed platinum collar */}
                    <linearGradient id={`m-plat-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#334155" />
                        <stop offset="30%" stopColor="#f8fafc" />
                        <stop offset="55%" stopColor="#94a3b8" />
                        <stop offset="80%" stopColor="#e2e8f0" />
                        <stop offset="100%" stopColor="#1e293b" />
                    </linearGradient>
                    <linearGradient id={`m-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1e293b" />
                        <stop offset="100%" stopColor="#070b14" />
                    </linearGradient>
                </defs>

                {/* Ice-Blue Alpine Halo */}
                <circle cx="60" cy="56" r="52" fill={`url(#m-aura-${uid})`} />

                {/* Floating 3D Beveled Golden Alpine Star Crown */}
                <g>
                    <polygon points="60,4 63.5,12 72,12.5 65.5,17.5 67.5,25.5 60,21 52.5,25.5 54.5,17.5 48,12.5 56.5,12" fill={`url(#m-gold-${uid})`} stroke="#fef9c3" strokeWidth="0.9" strokeLinejoin="round" />
                    <polygon points="60,4 60,21 52.5,25.5 54.5,17.5 48,12.5 56.5,12" fill="#ffffff" fillOpacity="0.28" />
                    <circle cx="60" cy="15" r="2.2" fill="#ffffff" />
                </g>

                {/* Sculpted 3D Crystal Mountain Massif — Left Wing Peak */}
                <polygon points="20,86 40,42 48,86" fill={`url(#m-lit-${uid})`} stroke="#e0f2fe" strokeWidth="0.8" strokeLinejoin="round" />
                <polygon points="40,42 52,58 48,86" fill={`url(#m-shd-${uid})`} stroke="#7dd3fc" strokeOpacity="0.4" strokeWidth="0.7" strokeLinejoin="round" />
                {/* Left Snow Cap */}
                <polygon points="40,42 34,55 40,52 44,56" fill="#ffffff" fillOpacity="0.92" />

                {/* Right Wing Peak */}
                <polygon points="68,86 80,44 74,86" fill={`url(#m-side-${uid})`} />
                <polygon points="68,58 80,44 82,86 70,86" fill={`url(#m-lit-${uid})`} stroke="#e0f2fe" strokeOpacity="0.85" strokeWidth="0.8" strokeLinejoin="round" />
                <polygon points="80,44 100,86 82,86" fill={`url(#m-shd-${uid})`} stroke="#38bdf8" strokeOpacity="0.4" strokeWidth="0.7" strokeLinejoin="round" />
                {/* Right Snow Cap */}
                <polygon points="80,44 75,55 81,52 86,57" fill="#ffffff" fillOpacity="0.9" />

                {/* HERO CENTRAL ALPINE CRYSTAL PEAK (3D Razor Ridge) */}
                <polygon points="37,86 60,26 60,86" fill={`url(#m-lit-${uid})`} stroke="#ffffff" strokeWidth="1" strokeLinejoin="round" />
                <polygon points="60,26 83,86 60,86" fill={`url(#m-shd-${uid})`} stroke="#7dd3fc" strokeOpacity="0.6" strokeWidth="0.9" strokeLinejoin="round" />
                {/* Crisp Specular Facet Cut across central summit */}
                <polygon points="60,26 48,58 60,64" fill="#ffffff" fillOpacity="0.34" />
                <polygon points="60,26 69,54 60,64" fill="#0ea5e9" fillOpacity="0.32" />
                {/* Central Snow Glacier Cap */}
                <polygon points="60,26 52,45 57,41 60,46 64,41 68,45" fill="#ffffff" fillOpacity="0.96" />
                {/* Subtle Etched 5 Biathlon Targets along base crystal */}
                {[-12, -6, 0, 6, 12].map((dx, i) => (
                    <circle key={i} cx={60 + dx} cy="77" r="1.7" fill="#ffffff" fillOpacity="0.88" />
                ))}
                {/* Bright Specular Glint on Summit */}
                <path d="M60 22 L61.5 25 L64.5 26.5 L61.5 28 L60 31 L58.5 28 L55.5 26.5 L58.5 25 Z" fill="#ffffff" />

                {/* 3D Sculpted Gold Cradle Band & Platinum Turned Stem */}
                <path d="M17,86 L103,86 L96,93 L24,93 Z" fill={`url(#m-gold-${uid})`} stroke="#fef08a" strokeOpacity="0.7" strokeWidth="0.8" />
                <rect x="28" y="93" width="64" height="3.5" rx="1.75" fill={`url(#m-plat-${uid})`} />
                <path d="M51,96.5 L69,96.5 L66,112 L54,112 Z" fill={`url(#m-gold-${uid})`} />
                <ellipse cx="60" cy="112" rx="14" ry="3.2" fill={`url(#m-plat-${uid})`} />

                {/* 3D Beveled Obsidian-Glacier Marble Plinth */}
                <polygon points="34,113 86,113 94,120 26,120" fill="#1e293b" stroke="#bae6fd" strokeOpacity="0.35" strokeWidth="0.8" />
                <polygon points="26,120 94,120 99,140 21,140" fill={`url(#m-plinth-${uid})`} stroke="#ffffff" strokeOpacity="0.12" strokeWidth="0.8" />
                <line x1="26" y1="120" x2="94" y2="120" stroke="#38bdf8" strokeOpacity="0.9" strokeWidth="1.6" />
                <rect x="17" y="139" width="86" height="6.5" rx="3" fill="#04070d" stroke="#38bdf8" strokeOpacity="0.4" strokeWidth="0.9" />

                {/* Embedded Discipline Crystal Gem Plaque */}
                <rect x="44" y="124.5" width="32" height="11" rx="2.5" fill="#0f172a" stroke="#7dd3fc" strokeOpacity="0.6" strokeWidth="0.9" />
                <circle cx="60" cy="130" r="3.4" fill={discAccent} stroke="#ffffff" strokeWidth="0.7" />
            </svg>
        );
    }

    if (theme === 'coast') {
        // LE HOME — High-Craft 3D Sculpted Turquoise Crystal Wave & 24k Coastal Sun Sculpture
        return (
            <svg width={size} height={Math.round(size * 1.24)} viewBox="0 0 120 148" fill="none" className={className} aria-hidden="true">
                <defs>
                    <radialGradient id={`c-aura-${uid}`} cx="50%" cy="44%" r="50%">
                        <stop offset="0%" stopColor="#2dd4bf" stopOpacity="0.32" />
                        <stop offset="65%" stopColor="#f59e0b" stopOpacity="0.08" />
                        <stop offset="100%" stopColor="#0d9488" stopOpacity="0" />
                    </radialGradient>
                    {/* 3D Brushed Gold Sun Sphere */}
                    <radialGradient id={`c-sun-${uid}`} cx="34%" cy="30%" r="68%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="22%" stopColor="#fef08a" />
                        <stop offset="65%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#92400e" />
                    </radialGradient>
                    {/* Translucent Turquoise Glass Wave */}
                    <linearGradient id={`c-wave-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ccfbf1" />
                        <stop offset="35%" stopColor="#2dd4bf" />
                        <stop offset="75%" stopColor="#0d9488" />
                        <stop offset="100%" stopColor="#134e4a" />
                    </linearGradient>
                    <linearGradient id={`c-wave-deep-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#14b8a6" />
                        <stop offset="100%" stopColor="#042f2e" />
                    </linearGradient>
                    <linearGradient id={`c-gold-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#78350f" />
                        <stop offset="26%" stopColor="#fef08a" />
                        <stop offset="52%" stopColor="#f59e0b" />
                        <stop offset="78%" stopColor="#fde68a" />
                        <stop offset="100%" stopColor="#78350f" />
                    </linearGradient>
                    <linearGradient id={`c-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#112b2a" />
                        <stop offset="100%" stopColor="#040d0e" />
                    </linearGradient>
                </defs>

                <circle cx="60" cy="54" r="52" fill={`url(#c-aura-${uid})`} />

                {/* Sculpted Golden Sun Rays Arch */}
                <path
                    d="M36,42 A26,26 0 0,1 84,42"
                    stroke="#fde68a"
                    strokeOpacity="0.45"
                    strokeWidth="1.4"
                    strokeDasharray="3 3"
                    fill="none"
                />

                {/* 3D Brushed Gold Sun Orb */}
                <circle cx="60" cy="36" r="17" fill={`url(#c-sun-${uid})`} stroke="#fef9c3" strokeWidth="1.2" />
                <ellipse cx="53" cy="29" rx="6" ry="3.5" transform="rotate(-30 53 29)" fill="#ffffff" fillOpacity="0.72" />

                {/* Back Sculpted Coastal Crystal Wave Crest (Left Sweeping Ribbon) */}
                <path
                    d="M34,88 C16,74 14,42 35,28 C25,44 30,62 50,66 C38,72 38,82 46,88 Z"
                    fill={`url(#c-wave-deep-${uid})`}
                    stroke="#5eead4"
                    strokeOpacity="0.65"
                    strokeWidth="1"
                />
                {/* Foreground Hero Curling 3D Glass Ocean Wave */}
                <path
                    d="M28,88 C22,68 38,50 62,52 C80,54 90,40 84,26 C100,40 100,72 80,88 Z"
                    fill={`url(#c-wave-${uid})`}
                    stroke="#ccfbf1"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                />
                {/* Inner Sculpted Glass Foam Highlight Ridge */}
                <path
                    d="M38,84 C36,68 50,58 68,58 C82,58 90,48 90,38"
                    stroke="#ffffff"
                    strokeOpacity="0.82"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                />
                {/* Golden Sand Dune Sculpted Ribbon across wave base */}
                <path
                    d="M28,88 Q52,72 78,82 Q88,85 92,88 Z"
                    fill={`url(#c-gold-${uid})`}
                    stroke="#fef08a"
                    strokeOpacity="0.7"
                    strokeWidth="0.8"
                />
                {/* Specular Sparkle on Wave Crest */}
                <path d="M86 24 L87.5 27.5 L91 29 L87.5 30.5 L86 34 L84.5 30.5 L81 29 L84.5 27.5 Z" fill="#ffffff" />

                {/* Sculpted Gold Stem & Turquoise Enamel Ring Collar */}
                <path d="M26,88 L94,88 L88,94 L32,94 Z" fill={`url(#c-gold-${uid})`} />
                <rect x="45" y="94" width="30" height="4.5" rx="2.2" fill="#14b8a6" stroke="#99f6e4" strokeWidth="0.7" />
                <path d="M51,98.5 L69,98.5 L66,112 L54,112 Z" fill={`url(#c-gold-${uid})`} />
                <ellipse cx="60" cy="112" rx="14" ry="3.2" fill={`url(#c-gold-${uid})`} />

                {/* 3D Beveled Obsidian-Teal Plinth */}
                <polygon points="34,113 86,113 94,120 26,120" fill="#134e4a" stroke="#99f6e4" strokeOpacity="0.35" strokeWidth="0.8" />
                <polygon points="26,120 94,120 99,140 21,140" fill={`url(#c-plinth-${uid})`} stroke="#ffffff" strokeOpacity="0.12" strokeWidth="0.8" />
                <line x1="26" y1="120" x2="94" y2="120" stroke="#2dd4bf" strokeOpacity="0.92" strokeWidth="1.6" />
                <rect x="17" y="139" width="86" height="6.5" rx="3" fill="#030b0c" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="0.9" />

                {/* Discipline Gem Plaque */}
                <rect x="44" y="124.5" width="32" height="11" rx="2.5" fill="#042f2e" stroke="#fde68a" strokeOpacity="0.65" strokeWidth="0.9" />
                <circle cx="60" cy="130" r="3.4" fill={discAccent} stroke="#ffffff" strokeWidth="0.7" />
            </svg>
        );
    }

    if (theme === 'forest') {
        // FEUCHEROLLES — High-Craft 3D Royal 24k Gold & Emerald Laurel Grand Chalice
        return (
            <svg width={size} height={Math.round(size * 1.24)} viewBox="0 0 120 148" fill="none" className={className} aria-hidden="true">
                <defs>
                    <radialGradient id={`f-aura-${uid}`} cx="50%" cy="42%" r="50%">
                        <stop offset="0%" stopColor="#facc15" stopOpacity="0.30" />
                        <stop offset="65%" stopColor="#10b981" stopOpacity="0.08" />
                        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                    </radialGradient>
                    {/* True 3D Cylindrical Goldsmith Specular Gradient */}
                    <linearGradient id={`f-gold-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#78350f" />
                        <stop offset="18%" stopColor="#f59e0b" />
                        <stop offset="36%" stopColor="#fef9c3" />
                        <stop offset="52%" stopColor="#facc15" />
                        <stop offset="76%" stopColor="#b45309" />
                        <stop offset="90%" stopColor="#fde68a" />
                        <stop offset="100%" stopColor="#78350f" />
                    </linearGradient>
                    <linearGradient id={`f-inner-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#451a03" />
                        <stop offset="100%" stopColor="#b45309" />
                    </linearGradient>
                    <radialGradient id={`f-em-${uid}`} cx="35%" cy="30%" r="70%">
                        <stop offset="0%" stopColor="#34d399" />
                        <stop offset="55%" stopColor="#059669" />
                        <stop offset="100%" stopColor="#022c22" />
                    </radialGradient>
                    <linearGradient id={`f-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1f2421" />
                        <stop offset="100%" stopColor="#090b0a" />
                    </linearGradient>
                </defs>

                <circle cx="60" cy="54" r="52" fill={`url(#f-aura-${uid})`} />

                {/* Sculpted 3D Double Ribbon Handles (with bevel highlight) */}
                <path d="M32,32 C11,30 11,64 34,70 C24,62 22,42 33,39" stroke={`url(#f-gold-${uid})`} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d="M29,34 C15,34 15,60 31,66" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round" fill="none" />
                <path d="M88,32 C109,30 109,64 86,70 C96,62 98,42 87,39" stroke={`url(#f-gold-${uid})`} strokeWidth="5.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                <path d="M91,34 C105,34 105,60 89,66" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round" fill="none" />

                {/* Main 3D Chalice Bowl */}
                <path
                    d="M28,24 L92,24 L85,72 C80,88 40,88 35,72 Z"
                    fill={`url(#f-gold-${uid})`}
                    stroke="#fef08a"
                    strokeOpacity="0.8"
                    strokeWidth="1.2"
                />
                {/* 3D Hollow Elliptical Rim Opening (creates instant 3D vessel depth!) */}
                <ellipse cx="60" cy="24" rx="32" ry="6.5" fill={`url(#f-inner-${uid})`} stroke="#fef9c3" strokeWidth="1.6" />
                <ellipse cx="60" cy="25" rx="27" ry="4" fill="#291002" fillOpacity="0.65" />

                {/* Upper Rim 5 Micro Targets Etched */}
                {[-14, -7, 0, 7, 14].map((dx, i) => (
                    <circle key={i} cx={60 + dx} cy="34.5" r="1.4" fill="#fef9c3" fillOpacity="0.88" />
                ))}

                {/* Relief Specular Vertical Sheen on Left Curve */}
                <path d="M36,33 L44,33 L41,72 C39,75 36,72 35,69 Z" fill="#ffffff" fillOpacity="0.28" />

                {/* Embossed Royal Emerald & Gold Laurel Medallion Crest */}
                <circle cx="60" cy="56" r="15.5" fill="#78350f" />
                <circle cx="60" cy="56" r="14" fill={`url(#f-em-${uid})`} stroke="#fef08a" strokeWidth="1.6" />
                {/* Sculpted Golden Laurel Wreath */}
                <path d="M52,62 C49,55 51,48 58,45" stroke="#fef08a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
                <path d="M68,62 C71,55 69,48 62,45" stroke="#fef08a" strokeWidth="2.2" strokeLinecap="round" fill="none" />
                <path d="M55,63 L60,65 L65,63" stroke="#fef08a" strokeWidth="1.5" strokeLinecap="round" fill="none" />
                <polygon points="60,48 62,53 67,53.5 63,56.5 64,61 60,58.5 56,61 57,56.5 53,53.5 58,53" fill="#fef08a" />

                {/* Specular Sparkle */}
                <path d="M84 26 L85.5 29.5 L89 31 L85.5 32.5 L84 36 L82.5 32.5 L79 31 L82.5 29.5 Z" fill="#ffffff" />

                {/* Turned Fluted 3D Stem + Emerald Collar Ring */}
                <ellipse cx="60" cy="87" rx="14" ry="3.5" fill={`url(#f-gold-${uid})`} />
                <rect x="49" y="89" width="22" height="4.5" rx="2.2" fill="#059669" stroke="#6ee7b7" strokeWidth="0.7" />
                <path d="M52,93.5 L68,93.5 L72,111 L48,111 Z" fill={`url(#f-gold-${uid})`} />
                <ellipse cx="60" cy="111.5" rx="16" ry="3.5" fill={`url(#f-gold-${uid})`} stroke="#fef08a" strokeOpacity="0.6" strokeWidth="0.7" />

                {/* 3D Beveled Obsidian-Emerald Plinth */}
                <polygon points="34,113 86,113 94,120 26,120" fill="#1f2922" stroke="#fef08a" strokeOpacity="0.35" strokeWidth="0.8" />
                <polygon points="26,120 94,120 99,140 21,140" fill={`url(#f-plinth-${uid})`} stroke="#ffffff" strokeOpacity="0.12" strokeWidth="0.8" />
                <line x1="26" y1="120" x2="94" y2="120" stroke="#facc15" strokeOpacity="0.92" strokeWidth="1.6" />
                <rect x="17" y="139" width="86" height="6.5" rx="3" fill="#080a09" stroke="#10b981" strokeOpacity="0.5" strokeWidth="0.9" />

                {/* Discipline Gem Plaque */}
                <rect x="44" y="124.5" width="32" height="11" rx="2.5" fill="#064e3b" stroke="#fef08a" strokeOpacity="0.75" strokeWidth="0.9" />
                <circle cx="60" cy="130" r="3.4" fill={discAccent} stroke="#ffffff" strokeWidth="0.7" />
            </svg>
        );
    }

    // CLASSIC — 3D Cylindrical Goldsmith Cup
    return (
        <svg width={size} height={Math.round(size * 1.24)} viewBox="0 0 120 148" fill="none" className={className} aria-hidden="true">
            <defs>
                <linearGradient id={`k-gold-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="#78350f" />
                    <stop offset="28%" stopColor="#fef08a" />
                    <stop offset="55%" stopColor="#f59e0b" />
                    <stop offset="82%" stopColor="#fde68a" />
                    <stop offset="100%" stopColor="#78350f" />
                </linearGradient>
            </defs>
            <path d="M32,34 C14,34 15,64 36,68" stroke={`url(#k-gold-${uid})`} strokeWidth="4.8" strokeLinecap="round" fill="none" />
            <path d="M88,34 C106,34 105,64 84,68" stroke={`url(#k-gold-${uid})`} strokeWidth="4.8" strokeLinecap="round" fill="none" />
            <path d="M30,26 L90,26 L83,74 C78,88 42,88 37,74 Z" fill={`url(#k-gold-${uid})`} stroke="#fef08a" strokeWidth="1.2" />
            <ellipse cx="60" cy="26" rx="30" ry="6" fill="#451a03" stroke="#fef9c3" strokeWidth="1.4" />
            <path d="M52,88 L68,88 L71,111 L49,111 Z" fill={`url(#k-gold-${uid})`} />
            <polygon points="34,113 86,113 94,120 26,120" fill="#1e293b" />
            <polygon points="26,120 94,120 99,140 21,140" fill="#090d16" stroke="#facc15" strokeOpacity="0.45" strokeWidth="0.9" />
            <line x1="26" y1="120" x2="94" y2="120" stroke="#facc15" strokeWidth="1.5" />
            <rect x="44" y="124.5" width="32" height="11" rx="2.5" fill="#1e293b" stroke="#fde68a" strokeWidth="0.9" />
            <circle cx="60" cy="130" r="3.4" fill={discAccent} stroke="#ffffff" strokeWidth="0.7" />
        </svg>
    );
};

/* ============================================================================
 * 3. PODIUM MEDAL SVG (Or 1er · Argent 2e · Bronze 3e + Ruban aux couleurs du site)
 * ==========================================================================*/
export const PodiumMedalSvg = ({
    rank,
    location = '',
    size = 56,
    className = '',
}: {
    rank: 1 | 2 | 3;
    location?: string;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');
    const metal =
        rank === 1
            ? { start: '#fef9c3', mid: '#facc15', end: '#a16207', rim: '#fef08a', text: '#422006' }
            : rank === 2
                ? { start: '#f8fafc', mid: '#cbd5e1', end: '#475569', rim: '#f1f5f9', text: '#0f172a' }
                : { start: '#fed7aa', mid: '#d97706', end: '#7c2d12', rim: '#fdba74', text: '#431407' };

    const locLow = location.toLowerCase();
    const ribbon = locLow.includes('meribel') || locLow.includes('méribel')
        ? { main: '#0284c7', stripe: '#bae6fd' }
        : locLow.includes('home')
            ? { main: '#0d9488', stripe: '#fde68a' }
            : { main: '#059669', stripe: '#facc15' };

    return (
        <svg width={size} height={Math.round(size * 1.25)} viewBox="0 0 80 100" fill="none" className={className} aria-hidden="true">
            <defs>
                <linearGradient id={`med-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={metal.start} />
                    <stop offset="50%" stopColor={metal.mid} />
                    <stop offset="100%" stopColor={metal.end} />
                </linearGradient>
            </defs>
            {/* V-shaped Ribbon */}
            <path d="M18 4 L34 4 L44 42 L30 42 Z" fill={ribbon.main} />
            <path d="M62 4 L46 4 L36 42 L50 42 Z" fill={ribbon.main} opacity="0.85" />
            <path d="M24 4 L28 4 L38 42 L34 42 Z" fill={ribbon.stripe} opacity="0.85" />
            <path d="M56 4 L52 4 L42 42 L46 42 Z" fill={ribbon.stripe} opacity="0.85" />
            {/* Metallic Clasp */}
            <rect x="33" y="39" width="14" height="6" rx="2" fill={metal.mid} stroke={metal.rim} strokeWidth="1" />
            {/* Medal Disc */}
            <circle cx="40" cy="68" r="25" fill={`url(#med-${uid})`} stroke={metal.rim} strokeWidth="2.2" />
            <circle cx="40" cy="68" r="19" fill="none" stroke={metal.end} strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="3 2" />
            {/* Specular Shine */}
            <path d="M25 56 Q34 48 48 52" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" opacity="0.55" />
            {/* Rank Numeral */}
            <text
                x="40"
                y="75"
                textAnchor="middle"
                fill={metal.text}
                fontSize="22"
                fontWeight="900"
                fontFamily="system-ui, sans-serif"
            >
                {rank}
            </text>
        </svg>
    );
};

/* ============================================================================
 * 4. SPECIAL TROPHY SVGS (Cible d'Or Sans-Faute · Chrono Record · Dossard Encadré · Roi du Tir)
 * ==========================================================================*/
export const SpecialTrophySvg = ({
    kind,
    accentColor,
    label,
    size = 76,
    className = '',
}: {
    kind: 'clean_shoot' | 'site_record' | 'bib_yellow' | 'bib_violet' | 'bib_red' | 'shooting_contest';
    accentColor?: string;
    label?: string;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');

    if (kind === 'clean_shoot') {
        // Golden 5-Target Plaque (Sans-Faute 10/10 ou 20/20)
        return (
            <svg width={size} height={Math.round(size * 0.95)} viewBox="0 0 110 104" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`cs-frame-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="55%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#92400e" />
                    </linearGradient>
                </defs>
                {/* Plaque */}
                <rect x="8" y="14" width="94" height="54" rx="12" fill="#0f172a" stroke={`url(#cs-frame-${uid})`} strokeWidth="3" />
                <rect x="14" y="20" width="82" height="42" rx="8" fill="#1e293b" stroke="#facc15" strokeOpacity="0.3" strokeWidth="1" />
                {/* 5 Glowing White-Gold Targets */}
                {[26, 40.5, 55, 69.5, 84].map((cx, i) => (
                    <g key={i}>
                        <circle cx={cx} cy="41" r="6.2" fill="#ffffff" stroke="#facc15" strokeWidth="1.5" />
                        <circle cx={cx} cy="41" r="2.2" fill="#fef08a" />
                    </g>
                ))}
                {/* Stand */}
                <path d="M42 68 L68 68 L74 86 L36 86 Z" fill={`url(#cs-frame-${uid})`} />
                <rect x="26" y="85" width="58" height="9" rx="4" fill="#1c1917" stroke="#fbbf24" strokeWidth="1.2" />
                <text x="55" y="92" textAnchor="middle" fill="#fde047" fontSize="7.5" fontWeight="900" fontFamily="ui-monospace, monospace">
                    {label || '10/10'}
                </text>
            </svg>
        );
    }

    if (kind === 'site_record') {
        // Electric Cyan Platinum Stopwatch Trophy
        return (
            <svg width={size} height={Math.round(size * 1.1)} viewBox="0 0 100 110" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`sr-ring-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#cffafe" />
                        <stop offset="50%" stopColor="#06b6d4" />
                        <stop offset="100%" stopColor="#1d4ed8" />
                    </linearGradient>
                </defs>
                <circle cx="50" cy="54" r="38" fill="#06b6d4" fillOpacity="0.16" />
                {/* Top Crown Button */}
                <rect x="43" y="10" width="14" height="7" rx="3" fill="#67e8f9" />
                <rect x="47" y="16" width="6" height="6" fill="#0891b2" />
                {/* Side Pusher */}
                <rect x="74" y="25" width="8" height="5" rx="2" transform="rotate(38 74 25)" fill="#67e8f9" />
                {/* Stopwatch Body */}
                <circle cx="50" cy="54" r="30" fill="#020617" stroke={`url(#sr-ring-${uid})`} strokeWidth="4" />
                <circle cx="50" cy="54" r="24" fill="none" stroke="#22d3ee" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="2 3" />
                {/* Lightning bolt & needle */}
                <path d="M52 36 L43 55 L51 55 L48 70 L59 51 L51 51 Z" fill="#facc15" />
                {/* Pedestal */}
                <path d="M32 86 L68 86 L74 100 L26 100 Z" fill="#0f172a" stroke="#22d3ee" strokeWidth="1.3" />
                <text x="50" y="96" textAnchor="middle" fill="#67e8f9" fontSize="7.5" fontWeight="900" fontFamily="ui-monospace, monospace">
                    {label || 'RECORD'}
                </text>
            </svg>
        );
    }

    if (kind === 'shooting_contest') {
        // Golden Bullseye Cup for Concours de Tir victories
        return (
            <svg width={size} height={Math.round(size * 1.1)} viewBox="0 0 100 110" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`sc-g-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fde68a" />
                        <stop offset="50%" stopColor="#f97316" />
                        <stop offset="100%" stopColor="#9a3412" />
                    </linearGradient>
                </defs>
                <circle cx="50" cy="48" r="34" fill="#f97316" fillOpacity="0.16" />
                <circle cx="50" cy="48" r="27" fill="#0f172a" stroke={`url(#sc-g-${uid})`} strokeWidth="3.5" />
                <circle cx="50" cy="48" r="18" fill="none" stroke="#fb923c" strokeWidth="2" />
                <circle cx="50" cy="48" r="10" fill="none" stroke="#fde047" strokeWidth="2" />
                <circle cx="50" cy="48" r="4" fill="#ef4444" />
                <line x1="50" y1="16" x2="50" y2="80" stroke="#fde047" strokeOpacity="0.45" strokeWidth="1" />
                <line x1="18" y1="48" x2="82" y2="48" stroke="#fde047" strokeOpacity="0.45" strokeWidth="1" />
                <path d="M32 80 L68 80 L74 98 L26 98 Z" fill={`url(#sc-g-${uid})`} />
                <text x="50" y="92" textAnchor="middle" fill="#0f172a" fontSize="8" fontWeight="900" fontFamily="ui-monospace, monospace">
                    {label || 'TIR'}
                </text>
            </svg>
        );
    }

    // Framed Distinctive Bib Jersey (Yellow / Violet / Red)
    const bibFill =
        kind === 'bib_yellow'
            ? { bg: '#facc15', border: '#fef08a', text: '#0f172a' }
            : kind === 'bib_violet'
                ? { bg: '#9333ea', border: '#d8b4fe', text: '#ffffff' }
                : { bg: '#e11d48', border: '#fda4af', text: '#ffffff' };

    return (
        <svg width={size} height={Math.round(size * 1.1)} viewBox="0 0 100 110" fill="none" className={className} aria-hidden="true">
            {/* Museum Frame */}
            <rect x="10" y="8" width="80" height="94" rx="10" fill="#020617" stroke={accentColor || bibFill.border} strokeWidth="2.5" />
            <rect x="16" y="14" width="68" height="82" rx="6" fill="#0f172a" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="1" />
            {/* Bib Silhouette */}
            <path
                d="M34 24 L42 24 C44 30, 56 30, 58 24 L66 24 L74 36 L67 42 L67 80 L33 80 L33 42 L26 36 Z"
                fill={bibFill.bg}
                stroke={bibFill.border}
                strokeWidth="1.5"
                strokeLinejoin="round"
            />
            <text x="50" y="61" textAnchor="middle" fill={bibFill.text} fontSize="18" fontWeight="900" fontFamily="ui-monospace, monospace">
                {label || '1'}
            </text>
            <text x="50" y="73" textAnchor="middle" fill={bibFill.text} fillOpacity="0.75" fontSize="6.5" fontWeight="800" fontFamily="system-ui, sans-serif">
                LEADER
            </text>
        </svg>
    );
};

