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
        // MÉRIBEL — Sculpted Alpine Peak Crystal & Silver-Gold Chalice
        return (
            <svg width={size} height={Math.round(size * 1.2)} viewBox="0 0 100 120" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`m-cup-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#e0f2fe" />
                        <stop offset="45%" stopColor="#38bdf8" />
                        <stop offset="100%" stopColor="#1e3a8a" />
                    </linearGradient>
                    <linearGradient id={`m-gold-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="100%" stopColor="#b45309" />
                    </linearGradient>
                </defs>
                {/* Halo */}
                <circle cx="50" cy="46" r="38" fill="#38bdf8" fillOpacity="0.14" />
                {/* Alpine Star */}
                <path d="M50 5 L52.5 11 L59 11.5 L54 15.5 L55.5 22 L50 18.5 L44.5 22 L46 15.5 L41 11.5 L47.5 11 Z" fill="#fde047" />
                {/* Crystal Mountain Peak Body */}
                <path d="M22 68 L36 32 L44 44 L50 22 L58 43 L65 33 L78 68 Z" fill={`url(#m-cup-${uid})`} stroke="#bae6fd" strokeWidth="1.5" strokeLinejoin="round" />
                {/* Snow Caps */}
                <path d="M50 22 L55 34 L50 31 L46 35 Z" fill="#ffffff" opacity="0.92" />
                <path d="M36 32 L40 41 L35 39 L31 42 Z" fill="#ffffff" opacity="0.82" />
                <path d="M65 33 L69 42 L64 40 L61 43 Z" fill="#ffffff" opacity="0.82" />
                {/* Golden Crest Band */}
                <path d="M20 68 L80 68 L74 76 L26 76 Z" fill={`url(#m-gold-${uid})`} />
                {/* Stem */}
                <path d="M44 76 L56 76 L54 94 L46 94 Z" fill={`url(#m-gold-${uid})`} />
                {/* Pedestal */}
                <path d="M30 94 L70 94 L76 110 L24 110 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.3" />
                <rect x="20" y="109" width="60" height="6" rx="3" fill="#1e293b" stroke="#fbbf24" strokeOpacity="0.6" strokeWidth="1" />
                {/* Discipline gem */}
                <circle cx="50" cy="102" r="3.5" fill={discAccent} />
            </svg>
        );
    }

    if (theme === 'coast') {
        // LE HOME — Coastal Ocean Wave & Lighthouse Sun-Gold Cup
        return (
            <svg width={size} height={Math.round(size * 1.2)} viewBox="0 0 100 120" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`c-cup-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#99f6e4" />
                        <stop offset="50%" stopColor="#14b8a6" />
                        <stop offset="100%" stopColor="#0f766e" />
                    </linearGradient>
                    <linearGradient id={`c-sun-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="100%" stopColor="#f59e0b" />
                    </linearGradient>
                </defs>
                <circle cx="50" cy="46" r="38" fill="#14b8a6" fillOpacity="0.16" />
                {/* Radiant Coastal Sun */}
                <circle cx="50" cy="24" r="10" fill={`url(#c-sun-${uid})`} />
                {/* Wave Handles */}
                <path d="M26 36 C12 36, 12 60, 30 62" stroke="#5eead4" strokeWidth="4" strokeLinecap="round" fill="none" />
                <path d="M74 36 C88 36, 88 60, 70 62" stroke="#5eead4" strokeWidth="4" strokeLinecap="round" fill="none" />
                {/* Chalice */}
                <path d="M26 30 L74 30 L68 68 C65 76, 35 76, 32 68 Z" fill={`url(#c-cup-${uid})`} stroke="#fde68a" strokeWidth="1.6" />
                {/* Stylized Ocean Wave + Dune inside cup */}
                <path d="M29 52 Q40 42 50 52 T71 50 L68 68 C64 74 36 74 32 68 Z" fill="#fef3c7" fillOpacity="0.28" />
                <path d="M31 58 Q42 50 52 58 T70 57" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
                {/* Stem & Base */}
                <rect x="44" y="74" width="12" height="19" rx="3" fill={`url(#c-sun-${uid})`} />
                <path d="M30 93 L70 93 L76 110 L24 110 Z" fill="#042f2e" stroke="#f59e0b" strokeWidth="1.3" />
                <rect x="20" y="109" width="60" height="6" rx="3" fill="#0f172a" stroke="#2dd4bf" strokeOpacity="0.7" strokeWidth="1" />
                <circle cx="50" cy="102" r="3.5" fill={discAccent} />
            </svg>
        );
    }

    if (theme === 'forest') {
        // FEUCHEROLLES — Royal Golden Heritage Laurel Cup
        return (
            <svg width={size} height={Math.round(size * 1.2)} viewBox="0 0 100 120" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`f-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef9c3" />
                        <stop offset="45%" stopColor="#facc15" />
                        <stop offset="100%" stopColor="#b45309" />
                    </linearGradient>
                    <linearGradient id={`f-leaf-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#34d399" />
                        <stop offset="100%" stopColor="#047857" />
                    </linearGradient>
                </defs>
                <circle cx="50" cy="46" r="38" fill="#facc15" fillOpacity="0.14" />
                {/* Classic Handles */}
                <path d="M27 32 C10 32, 12 60, 31 62" stroke="#fbbf24" strokeWidth="4.2" strokeLinecap="round" fill="none" />
                <path d="M73 32 C90 32, 88 60, 69 62" stroke="#fbbf24" strokeWidth="4.2" strokeLinecap="round" fill="none" />
                {/* Golden Cup Body */}
                <path d="M25 22 L75 22 L69 66 C65 78, 35 78, 31 66 Z" fill={`url(#f-gold-${uid})`} stroke="#fef08a" strokeWidth="1.5" />
                {/* Gloss Highlight */}
                <path d="M33 27 L41 27 L38 64 L32 62 Z" fill="#ffffff" opacity="0.32" />
                {/* Emerald Forest Laurel Crest on cup */}
                <circle cx="50" cy="47" r="12" fill="#064e3b" stroke="#fef08a" strokeWidth="1.4" />
                <path d="M44 51 C42 45, 45 40, 50 38 C55 40, 58 45, 56 51" stroke={`url(#f-leaf-${uid})`} strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <circle cx="50" cy="47" r="3" fill="#fef08a" />
                {/* Stem & Base */}
                <path d="M44 76 L56 76 L59 93 L41 93 Z" fill={`url(#f-gold-${uid})`} />
                <path d="M28 93 L72 93 L78 110 L22 110 Z" fill="#1c1917" stroke="#fbbf24" strokeWidth="1.3" />
                <rect x="19" y="109" width="62" height="6" rx="3" fill="#0c0a09" stroke="#10b981" strokeOpacity="0.7" strokeWidth="1" />
                <circle cx="50" cy="102" r="3.5" fill={discAccent} />
            </svg>
        );
    }

    // CLASSIC — Generic Biathlon Cup
    return (
        <svg width={size} height={Math.round(size * 1.2)} viewBox="0 0 100 120" fill="none" className={className} aria-hidden="true">
            <defs>
                <linearGradient id={`k-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fde68a" />
                    <stop offset="50%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
            </defs>
            <path d="M27 32 C12 32, 14 58, 31 60" stroke="#fbbf24" strokeWidth="4" fill="none" />
            <path d="M73 32 C88 32, 86 58, 69 60" stroke="#fbbf24" strokeWidth="4" fill="none" />
            <path d="M26 24 L74 24 L68 68 C64 78, 36 78, 32 68 Z" fill={`url(#k-gold-${uid})`} stroke="#fef08a" strokeWidth="1.4" />
            <rect x="44" y="75" width="12" height="18" fill={`url(#k-gold-${uid})`} />
            <path d="M28 93 L72 93 L78 110 L22 110 Z" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.3" />
            <circle cx="50" cy="102" r="3.5" fill={discAccent} />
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

