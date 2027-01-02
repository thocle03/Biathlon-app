import { useId } from 'react';

/* ============================================================================
 * 1. CRYSTAL GLOBE SVG (Bohemian 3D Crystal — Clear Cut Glass + Refined Accents)
 *    - gros: Champagne-Gold Clear Crystal & Gold Crown
 *    - location: Bespoke site-themed 3D Crystal Globe per site:
 *        * Méribel: Alpine Glacier Peak Crystal Massif + Ice-Star Crest + Platinum
 *        * Feucherolles: Royal Emerald & 24k Gold Oak/Laurel Branches + Crown Leaf
 *        * Le Home: Sculpted Turquoise Crystal Ocean Waves + Golden Coastal Sun
 *        * Default: Pure Icy-White Crystal with refined Violet collar
 *    - discipline: Pure Icy-White Crystal with refined Ruby-Red collar & caustic glint
 * ==========================================================================*/
export type CrystalGlobeVariant = 'gros' | 'location' | 'discipline' | 'cyan';

export const CrystalGlobeSvg = ({
    variant = 'gros',
    year,
    location,
    discipline,
    size = 110,
    className = '',
}: {
    variant?: CrystalGlobeVariant;
    year?: number | string;
    location?: string;
    discipline?: string;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');
    const isBig = variant === 'gros';

    // Bespoke site-specific 3D Crystal Globes for Petits Globes de Lieu
    const locLow = (location || '').toLowerCase();
    const siteKey: 'meribel' | 'le_home' | 'feucherolles' | 'default' =
        locLow.includes('meribel') || locLow.includes('méribel')
            ? 'meribel'
            : locLow.includes('home')
                ? 'le_home'
                : locLow.includes('feucherolles')
                    ? 'feucherolles'
                    : 'default';

    const locTheme = variant === 'location' && siteKey !== 'default' ? siteKey : null;

    if (locTheme === 'meribel') {
        // =====================================================================
        // MÉRIBEL — « Globe de Cristal Alpin » (Série B : Pics Ancrés au Socle)
        // Bohemian Ice Crystal Sphere held by 3D Faceted Alpine Glacier Peaks
        // rooted directly into the wide platinum-and-obsidian plinth deck.
        // =====================================================================
        const r = 34;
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
                    <radialGradient id={`cgm-halo-${uid}`} cx="50%" cy="38%" r="50%">
                        <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.34" />
                        <stop offset="65%" stopColor="#0284c7" stopOpacity="0.08" />
                        <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id={`cgm-glass-${uid}`} cx="32%" cy="24%" r="72%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.99" />
                        <stop offset="22%" stopColor="#f0f9ff" stopOpacity="0.92" />
                        <stop offset="60%" stopColor="#bae6fd" stopOpacity="0.78" />
                        <stop offset="88%" stopColor="#0369a1" stopOpacity="0.88" />
                        <stop offset="100%" stopColor="#0c192f" stopOpacity="0.95" />
                    </radialGradient>
                    <radialGradient id={`cgm-caustic-${uid}`} cx="68%" cy="74%" r="54%">
                        <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.58" />
                        <stop offset="50%" stopColor="#818cf8" stopOpacity="0.24" />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id={`cgm-spec-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
                        <stop offset="55%" stopColor="#ffffff" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id={`cgm-peak-lit-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="45%" stopColor="#bae6fd" />
                        <stop offset="100%" stopColor="#0284c7" />
                    </linearGradient>
                    <linearGradient id={`cgm-peak-shd-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#0ea5e9" />
                        <stop offset="55%" stopColor="#075985" />
                        <stop offset="100%" stopColor="#0b1526" />
                    </linearGradient>
                    <linearGradient id={`cgm-plat-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#334155" />
                        <stop offset="30%" stopColor="#f8fafc" />
                        <stop offset="52%" stopColor="#94a3b8" />
                        <stop offset="78%" stopColor="#f1f5f9" />
                        <stop offset="100%" stopColor="#1e293b" />
                    </linearGradient>
                    <linearGradient id={`cgm-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#17253a" />
                        <stop offset="100%" stopColor="#070d19" />
                    </linearGradient>
                    <clipPath id={`cgm-clip-${uid}`}>
                        <circle cx="64" cy="52" r={r} />
                    </clipPath>
                </defs>

                {/* Glacier Halo */}
                <circle cx="64" cy="52" r="54" fill={`url(#cgm-halo-${uid})`} />

                {/* Main 3D Ice Crystal Sphere */}
                <circle
                    cx="64"
                    cy="52"
                    r={r}
                    fill={`url(#cgm-glass-${uid})`}
                    stroke="#e0f2fe"
                    strokeOpacity="0.86"
                    strokeWidth="1.4"
                />

                {/* Internal Crystal Facets, Etched Meridians & 5 Biathlon Targets */}
                <g clipPath={`url(#cgm-clip-${uid})`}>
                    <circle cx="64" cy="52" r={r} fill={`url(#cgm-caustic-${uid})`} />
                    <polygon points="64,18 84,35 64,51 44,35" fill="#ffffff" fillOpacity="0.26" />
                    <polygon points="44,35 64,51 34,58 26,41" fill="#ffffff" fillOpacity="0.14" />
                    <polygon points="84,35 102,41 94,58 64,51" fill="#0f172a" fillOpacity="0.18" />

                    <ellipse cx="64" cy="52" rx="15" ry={r} stroke="rgba(255,255,255,0.44)" strokeWidth="0.9" fill="none" />
                    <ellipse cx="64" cy="52" rx="26" ry={r} stroke="rgba(255,255,255,0.22)" strokeWidth="0.75" fill="none" />
                    <ellipse cx="64" cy="52" rx={r} ry="11" stroke="rgba(255,255,255,0.36)" strokeWidth="0.9" fill="none" />
                    <ellipse cx="64" cy="36" rx={r * 0.85} ry="6" stroke="rgba(255,255,255,0.24)" strokeWidth="0.75" fill="none" />

                    {[-14, -7, 0, 7, 14].map((dx, i) => (
                        <g key={i}>
                            <circle cx={64 + dx} cy="50" r="2.2" fill="#ffffff" fillOpacity="0.95" />
                            <circle cx={64 + dx} cy="50" r="3.2" stroke="#7dd3fc" strokeOpacity="0.7" strokeWidth="0.55" fill="none" />
                        </g>
                    ))}

                    <ellipse cx="48" cy="34" rx="14" ry="7.5" transform="rotate(-34 48 34)" fill={`url(#cgm-spec-${uid})`} />
                </g>

                {/* Crisp Specular Glint */}
                <path d="M86 24 L87.8 28 L91.8 29.8 L87.8 31.6 L86 35.6 L84.2 31.6 L80.2 29.8 L84.2 28 Z" fill="#ffffff" opacity="0.94" />

                {/* SOLIDLY GROUNDED 3D ALPINE PEAKS GROWING STRAIGHT OUT OF THE PLINTH TOP DECK (y=118) */}
                {/* Left Peak rooted at x=27..52 */}
                <polygon points="27,118 35,62 48,118" fill={`url(#cgm-peak-lit-${uid})`} stroke="#e0f2fe" strokeWidth="0.8" strokeLinejoin="round" />
                <polygon points="35,62 52,88 48,118" fill={`url(#cgm-peak-shd-${uid})`} stroke="#7dd3fc" strokeOpacity="0.35" strokeWidth="0.6" strokeLinejoin="round" />
                <polygon points="35,62 31,75 36,72 41,76" fill="#ffffff" fillOpacity="0.95" />

                {/* Right Peak rooted at x=76..101 */}
                <polygon points="80,118 93,62 76,88" fill={`url(#cgm-peak-lit-${uid})`} stroke="#e0f2fe" strokeWidth="0.8" strokeLinejoin="round" />
                <polygon points="93,62 101,118 80,118" fill={`url(#cgm-peak-shd-${uid})`} stroke="#7dd3fc" strokeOpacity="0.35" strokeWidth="0.6" strokeLinejoin="round" />
                <polygon points="93,62 87,75 93,72 97,76" fill="#ffffff" fillOpacity="0.95" />

                {/* Front Center Glacier Ridge rooted across x=40..88 */}
                <polygon points="40,118 64,74 64,118" fill={`url(#cgm-peak-lit-${uid})`} stroke="#ffffff" strokeWidth="0.9" strokeLinejoin="round" />
                <polygon points="64,74 88,118 64,118" fill={`url(#cgm-peak-shd-${uid})`} stroke="#7dd3fc" strokeOpacity="0.55" strokeWidth="0.7" strokeLinejoin="round" />
                <polygon points="64,74 56,88 61,85 64,89 67,85 72,88" fill="#ffffff" fillOpacity="0.96" />

                {/* Wide Grounded Platinum & Obsidian Plinth Supporting Every Mountain Base */}
                <polygon points="24,115 104,115 107,121 21,121" fill={`url(#cgm-plat-${uid})`} />
                <polygon points="21,121 107,121 110,146 18,146" fill={`url(#cgm-plinth-${uid})`} stroke="#38bdf8" strokeOpacity="0.4" strokeWidth="0.9" />
                <line x1="21" y1="121" x2="107" y2="121" stroke="#7dd3fc" strokeOpacity="0.95" strokeWidth="1.6" />
                <rect x="15" y="145" width="98" height="7.5" rx="3" fill="#040812" stroke="#38bdf8" strokeOpacity="0.55" strokeWidth="1" />

                {/* Engraved Glacial Nameplate */}
                <rect x="42" y="126.5" width="44" height="14" rx="2.5" fill="#0c2d48" stroke="#7dd3fc" strokeWidth="1" />
                <text
                    x="64"
                    y="136.7"
                    textAnchor="middle"
                    fill="#e0f2fe"
                    fontSize="9.5"
                    fontWeight="900"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                    {year ?? 'MER'}
                </text>
            </svg>
        );
    }

    if (locTheme === 'feucherolles') {
        // =====================================================================
        // FEUCHEROLLES — « Globe Royal des Lauriers & Émeraude » (Série B)
        // Bohemian Clear-Emerald Crystal Sphere held by tight sculpted 24k Gold
        // laurel branches rooted directly into the collar + front emerald seal.
        // =====================================================================
        const r = 35;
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
                    <radialGradient id={`cgf-halo-${uid}`} cx="50%" cy="40%" r="50%">
                        <stop offset="0%" stopColor="#facc15" stopOpacity="0.28" />
                        <stop offset="65%" stopColor="#10b981" stopOpacity="0.14" />
                        <stop offset="100%" stopColor="#059669" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id={`cgf-glass-${uid}`} cx="32%" cy="24%" r="72%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.99" />
                        <stop offset="22%" stopColor="#ecfdf5" stopOpacity="0.93" />
                        <stop offset="58%" stopColor="#a7f3d0" stopOpacity="0.78" />
                        <stop offset="86%" stopColor="#065f46" stopOpacity="0.88" />
                        <stop offset="100%" stopColor="#041c15" stopOpacity="0.95" />
                    </radialGradient>
                    <radialGradient id={`cgf-caustic-${uid}`} cx="68%" cy="75%" r="54%">
                        <stop offset="0%" stopColor="#34d399" stopOpacity="0.60" />
                        <stop offset="50%" stopColor="#facc15" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#059669" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id={`cgf-spec-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.96" />
                        <stop offset="55%" stopColor="#ffffff" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                    </linearGradient>
                    <linearGradient id={`cgf-gold-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#78350f" />
                        <stop offset="26%" stopColor="#fef08a" />
                        <stop offset="52%" stopColor="#f59e0b" />
                        <stop offset="78%" stopColor="#fde68a" />
                        <stop offset="100%" stopColor="#78350f" />
                    </linearGradient>
                    <linearGradient id={`cgf-leaf-${uid}`} x1="0" y1="0" x2="0.4" y2="1">
                        <stop offset="0%" stopColor="#fef9c3" />
                        <stop offset="45%" stopColor="#facc15" />
                        <stop offset="100%" stopColor="#92400e" />
                    </linearGradient>
                    <linearGradient id={`cgf-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#142921" />
                        <stop offset="100%" stopColor="#060f0c" />
                    </linearGradient>
                    <clipPath id={`cgf-clip-${uid}`}>
                        <circle cx="64" cy="56" r={r} />
                    </clipPath>
                </defs>

                {/* Emerald-Gold Halo */}
                <circle cx="64" cy="56" r="55" fill={`url(#cgf-halo-${uid})`} />

                {/* Sleek Tight-Hugging 24k Gold Laurel Cradle Born Directly from Collar Stem */}
                <g>
                    <path
                        d="M51 105 C26 95, 19 68, 26 41 C28 35, 31 31, 34 29 C29 42, 29 60, 36 76 C42 89, 50 97, 58 102 Z"
                        fill={`url(#cgf-leaf-${uid})`}
                        stroke="#fef9c3"
                        strokeOpacity="0.6"
                        strokeWidth="0.7"
                    />
                    <path d="M25 53 C18 49, 18 42, 25 42 Z" fill={`url(#cgf-leaf-${uid})`} />
                    <path d="M26 70 C19 67, 18 60, 26 59 Z" fill={`url(#cgf-leaf-${uid})`} />
                    <path d="M32 85 C25 84, 24 77, 31 75 Z" fill={`url(#cgf-leaf-${uid})`} />
                </g>
                <g>
                    <path
                        d="M77 105 C102 95, 109 68, 102 41 C100 35, 97 31, 94 29 C99 42, 99 60, 92 76 C86 89, 78 97, 70 102 Z"
                        fill={`url(#cgf-leaf-${uid})`}
                        stroke="#fef9c3"
                        strokeOpacity="0.6"
                        strokeWidth="0.7"
                    />
                    <path d="M103 53 C110 49, 110 42, 103 42 Z" fill={`url(#cgf-leaf-${uid})`} />
                    <path d="M102 70 C109 67, 110 60, 102 59 Z" fill={`url(#cgf-leaf-${uid})`} />
                    <path d="M96 85 C103 84, 104 77, 97 75 Z" fill={`url(#cgf-leaf-${uid})`} />
                </g>

                {/* Main 3D Bohemian Emerald-Clear Crystal Sphere */}
                <circle
                    cx="64"
                    cy="56"
                    r={r}
                    fill={`url(#cgf-glass-${uid})`}
                    stroke="#a7f3d0"
                    strokeOpacity="0.82"
                    strokeWidth="1.4"
                />

                {/* Internal Crystal Facets, Meridians & Targets */}
                <g clipPath={`url(#cgf-clip-${uid})`}>
                    <circle cx="64" cy="56" r={r} fill={`url(#cgf-caustic-${uid})`} />
                    <polygon points="64,21 84,38 64,54 44,38" fill="#ffffff" fillOpacity="0.25" />
                    <polygon points="44,38 64,54 34,62 26,44" fill="#ffffff" fillOpacity="0.14" />
                    <polygon points="84,38 102,44 94,62 64,54" fill="#022c22" fillOpacity="0.18" />

                    <ellipse cx="64" cy="56" rx="15" ry={r} stroke="rgba(255,255,255,0.45)" strokeWidth="0.9" fill="none" />
                    <ellipse cx="64" cy="56" rx="27" ry={r} stroke="rgba(255,255,255,0.22)" strokeWidth="0.75" fill="none" />
                    <ellipse cx="64" cy="56" rx={r} ry="11.5" stroke="rgba(255,255,255,0.38)" strokeWidth="0.9" fill="none" />
                    <ellipse cx="64" cy="40" rx={r * 0.86} ry="6.5" stroke="rgba(255,255,255,0.24)" strokeWidth="0.75" fill="none" />

                    {[-14, -7, 0, 7, 14].map((dx, i) => (
                        <g key={i}>
                            <circle cx={64 + dx} cy="56" r="2.3" fill="#ffffff" fillOpacity="0.94" />
                            <circle cx={64 + dx} cy="56" r="3.3" stroke="#fde047" strokeOpacity="0.65" strokeWidth="0.55" fill="none" />
                        </g>
                    ))}

                    <ellipse cx="47" cy="37" rx="14" ry="7.5" transform="rotate(-34 47 37)" fill={`url(#cgf-spec-${uid})`} />
                    <path d="M44 83 Q64 91 84 82" stroke="#34d399" strokeOpacity="0.76" strokeWidth="2.1" strokeLinecap="round" fill="none" />
                </g>

                {/* Crisp Specular Glint */}
                <path d="M87 27 L88.8 31 L92.8 32.8 L88.8 34.6 L87 38.6 L85.2 34.6 L81.2 32.8 L85.2 31 Z" fill="#ffffff" opacity="0.92" />

                {/* Gold Pedestal + Front Royal Emerald Star Medallion */}
                <path
                    d="M45 93 Q64 100 83 93 L77 109 Q64 113 51 109 Z"
                    fill={`url(#cgf-gold-${uid})`}
                    stroke="#fef9c3"
                    strokeOpacity="0.45"
                    strokeWidth="0.7"
                />
                <circle cx="64" cy="99" r="9.5" fill="#065f46" stroke="#fef08a" strokeWidth="1.6" />
                <polygon
                    points="64,93.5 65.7,97.2 69.7,97.6 66.6,100.1 67.5,104 64,102 60.5,104 61.4,100.1 58.3,97.6 62.3,97.2"
                    fill="#fef08a"
                />

                {/* 3D Beveled Obsidian-Emerald Marble Plinth */}
                <polygon points="38,113 90,113 98,120 30,120" fill="#182e25" stroke="#fef08a" strokeOpacity="0.25" strokeWidth="0.8" />
                <polygon points="30,120 98,120 103,146 25,146" fill={`url(#cgf-plinth-${uid})`} stroke="#10b981" strokeOpacity="0.35" strokeWidth="0.9" />
                <line x1="30" y1="120" x2="98" y2="120" stroke="#facc15" strokeOpacity="0.94" strokeWidth="1.7" />
                <rect x="20" y="145" width="88" height="7.5" rx="3" fill="#040b08" stroke="#10b981" strokeOpacity="0.55" strokeWidth="1" />

                {/* Engraved Emerald & Gold Nameplate */}
                <rect x="42" y="126" width="44" height="14" rx="2.5" fill="#064e3b" stroke="#fde047" strokeWidth="1" />
                <text
                    x="64"
                    y="136.2"
                    textAnchor="middle"
                    fill="#fef9c3"
                    fontSize="9.5"
                    fontWeight="900"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                    {year ?? 'FEU'}
                </text>
            </svg>
        );
    }

    if (locTheme === 'le_home') {
        // =====================================================================
        // LE HOME — « Globe Armillaire Plage & Mer » (Série C1)
        // Gold nautical armillary meridian ring & compass rose crest framing a
        // crystal sphere with an interior golden sand beach, white foam & sea.
        // =====================================================================
        const r = 33;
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
                    <radialGradient id={`cgh-halo-${uid}`} cx="50%" cy="40%" r="52%">
                        <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.30" />
                        <stop offset="55%" stopColor="#2dd4bf" stopOpacity="0.18" />
                        <stop offset="100%" stopColor="#0d9488" stopOpacity="0" />
                    </radialGradient>
                    <linearGradient id={`cgh-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0c3a54" />
                        <stop offset="55%" stopColor="#2296a8" />
                        <stop offset="100%" stopColor="#fef3c7" />
                    </linearGradient>
                    <linearGradient id={`cgh-sand-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef3c7" />
                        <stop offset="45%" stopColor="#f5c16c" />
                        <stop offset="100%" stopColor="#b45309" />
                    </linearGradient>
                    <linearGradient id={`cgh-sand2-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fde68a" />
                        <stop offset="100%" stopColor="#c27803" />
                    </linearGradient>
                    <linearGradient id={`cgh-sea-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#5eead4" />
                        <stop offset="55%" stopColor="#0d9488" />
                        <stop offset="100%" stopColor="#0c4a6e" />
                    </linearGradient>
                    <radialGradient id={`cgh-glass-${uid}`} cx="30%" cy="22%" r="74%">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                        <stop offset="25%" stopColor="#fffbeb" stopOpacity="0.52" />
                        <stop offset="68%" stopColor="#2dd4bf" stopOpacity="0.22" />
                        <stop offset="100%" stopColor="#082f49" stopOpacity="0.72" />
                    </radialGradient>
                    <linearGradient id={`cgh-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef9c3" />
                        <stop offset="38%" stopColor="#facc15" />
                        <stop offset="75%" stopColor="#b45309" />
                        <stop offset="100%" stopColor="#78350f" />
                    </linearGradient>
                    <linearGradient id={`cgh-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#141e20" />
                        <stop offset="100%" stopColor="#050b0c" />
                    </linearGradient>
                    <clipPath id={`cgh-clip-${uid}`}>
                        <circle cx="64" cy="58" r={r} />
                    </clipPath>
                </defs>

                {/* Warm Sand & Lagoon Halo */}
                <circle cx="64" cy="58" r="56" fill={`url(#cgh-halo-${uid})`} />

                {/* Sculpted Golden Compass Rose Crest */}
                <g>
                    <polygon
                        points="64,3 66.5,11 74,13.5 66.5,16 64,23 61.5,16 54,13.5 61.5,11"
                        fill={`url(#cgh-gold-${uid})`}
                        stroke="#fef9c3"
                        strokeWidth="0.7"
                    />
                    <circle cx="64" cy="13.5" r="2" fill="#2dd4bf" />
                </g>

                {/* Outer Nautical Gold Armillary Meridian Ring Anchored to Pedestal */}
                <circle cx="64" cy="58" r="41" fill="none" stroke={`url(#cgh-gold-${uid})`} strokeWidth="3.6" />
                <circle cx="64" cy="58" r="38" fill="none" stroke="#fef9c3" strokeOpacity="0.45" strokeWidth="0.8" strokeDasharray="3 3" />
                <rect x="20" y="56.5" width="6" height="3" rx="1" fill="#fef08a" />
                <rect x="102" y="56.5" width="6" height="3" rx="1" fill="#fef08a" />

                {/* Crystal Sphere Interior: Warm Golden Sand Beach & Turquoise Sea Shoreline */}
                <circle cx="64" cy="58" r={r} fill={`url(#cgh-sky-${uid})`} />
                <g clipPath={`url(#cgh-clip-${uid})`}>
                    {/* Warm Coastal Sun Glow */}
                    <circle cx="48" cy="40" r="10" fill="#fef08a" opacity="0.42" />

                    {/* 5 Biathlon Targets Over Coastal Horizon */}
                    {[-16, -8, 0, 8, 16].map((dx, i) => (
                        <circle key={i} cx={64 + dx} cy="43" r="1.9" fill="#ffffff" opacity="0.94" />
                    ))}

                    {/* Turquoise Sea Horizon (Right & Back) */}
                    <path d="M28 59 Q50 56 72 58 T100 57 L100 92 L28 92 Z" fill={`url(#cgh-sea-${uid})`} />
                    <path d="M58 63 Q70 61 82 63" stroke="#ccfbf1" strokeOpacity="0.65" strokeWidth="1" fill="none" />
                    <path d="M68 68 Q80 66 94 69" stroke="#ccfbf1" strokeOpacity="0.7" strokeWidth="1.1" fill="none" />

                    {/* Wide Golden Sand Beach & Dune (Left & Foreground!) */}
                    <path d="M26 67 Q46 61 66 72 Q82 79 98 76 L98 94 L26 94 Z" fill={`url(#cgh-sand-${uid})`} />

                    {/* Crisp White Sea-Foam Shoreline Kissing the Sand */}
                    <path d="M28 67 Q48 61 67 72 Q82 79 97 75" stroke="#ffffff" strokeOpacity="0.92" strokeWidth="2" strokeLinecap="round" fill="none" />

                    {/* Foreground Warm Sand Dune Curve & Subtle Sand Grain Accents */}
                    <path d="M26 78 Q50 72 78 84 Q90 88 98 85 L98 95 L26 95 Z" fill={`url(#cgh-sand2-${uid})`} />
                    <circle cx="42" cy="77" r="0.9" fill="#fffbeb" opacity="0.72" />
                    <circle cx="53" cy="82" r="0.8" fill="#92400e" opacity="0.45" />
                    <circle cx="64" cy="85" r="0.9" fill="#fffbeb" opacity="0.76" />
                    <circle cx="47" cy="86" r="0.8" fill="#92400e" opacity="0.4" />

                    {/* Specular Crystal Dome Overlay */}
                    <circle cx="64" cy="58" r={r} fill={`url(#cgh-glass-${uid})`} opacity="0.44" />
                    <ellipse cx="48" cy="40" rx="13" ry="6.8" transform="rotate(-34 48 40)" fill="#ffffff" opacity="0.64" />
                </g>
                <circle cx="64" cy="58" r={r} stroke="#fde68a" strokeOpacity="0.82" strokeWidth="1.3" />

                {/* Nautical Gold Pedestal Stem Directly Supporting Armillary Ring */}
                <path d="M51 98 L77 98 L74 108 L54 108 Z" fill={`url(#cgh-gold-${uid})`} />
                <rect x="46" y="107" width="36" height="5.5" rx="2.75" fill="#0d9488" stroke="#fde68a" strokeWidth="0.8" />

                {/* 3D Beveled Sand-Gold & Ocean Obsidian Plinth */}
                <polygon points="38,113 90,113 98,120 30,120" fill="#2c2416" stroke="#fde68a" strokeOpacity="0.28" strokeWidth="0.8" />
                <polygon points="30,120 98,120 103,146 25,146" fill={`url(#cgh-plinth-${uid})`} stroke="#f5c16c" strokeOpacity="0.4" strokeWidth="0.9" />
                <line x1="30" y1="120" x2="98" y2="120" stroke="#fde68a" strokeOpacity="0.95" strokeWidth="1.7" />
                <rect x="20" y="145" width="88" height="7.5" rx="3" fill="#050b0c" stroke="#2dd4bf" strokeOpacity="0.55" strokeWidth="1" />

                {/* Engraved Coastal Lagoon & Warm Sand Nameplate */}
                <rect x="42" y="126" width="44" height="14" rx="2.5" fill="#042f2e" stroke="#fde68a" strokeWidth="1" />
                <text
                    x="64"
                    y="136.2"
                    textAnchor="middle"
                    fill="#fef3c7"
                    fontSize="9.5"
                    fontWeight="900"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                    {year ?? 'HOM'}
                </text>
            </svg>
        );
    }

    if (variant === 'discipline') {
        // =====================================================================
        // PETITS GLOBES DE SPÉCIALITÉ — Concept 2 (Famille du Lieu en Rubis +
        // Grand Médaillon de Spécialité : Sprint ⚡ · Poursuite ⟫ · Indiv 🎯 · Relais 🔗)
        // =====================================================================
        const discKey =
            discipline === 'individual' || discipline === 'short_individual'
                ? 'individual'
                : discipline === 'pursuit'
                    ? 'pursuit'
                    : discipline === 'relay'
                        ? 'relay'
                        : 'sprint';

        const siteStyle =
            siteKey === 'meribel'
                ? {
                    accent: '#38bdf8',
                    plinthTop: '#1c2b40',
                    plinthFront: '#09111f',
                    plinthSide: '#040812',
                    metalHi: '#ffffff',
                    metalTop: '#f1f5f9',
                    metalMid: '#94a3b8',
                    metalDeep: '#334155',
                    plaqueBg: '#172554',
                    plaqueBorder: '#7dd3fc',
                    plaqueText: '#e0f2fe',
                }
                : siteKey === 'feucherolles'
                    ? {
                        accent: '#34d399',
                        plinthTop: '#182e25',
                        plinthFront: '#07120e',
                        plinthSide: '#040a08',
                        metalHi: '#fef9c3',
                        metalTop: '#fde68a',
                        metalMid: '#f59e0b',
                        metalDeep: '#78350f',
                        plaqueBg: '#064e3b',
                        plaqueBorder: '#fde047',
                        plaqueText: '#fef9c3',
                    }
                    : siteKey === 'le_home'
                        ? {
                            accent: '#f5c16c',
                            plinthTop: '#2c2416',
                            plinthFront: '#0a1214',
                            plinthSide: '#050a0b',
                            metalHi: '#fffbeb',
                            metalTop: '#fde68a',
                            metalMid: '#eab308',
                            metalDeep: '#78350f',
                            plaqueBg: '#042f2e',
                            plaqueBorder: '#fde68a',
                            plaqueText: '#fef3c7',
                        }
                        : {
                            accent: '#fb7185',
                            plinthTop: '#26141c',
                            plinthFront: '#120b10',
                            plinthSide: '#090508',
                            metalHi: '#ffffff',
                            metalTop: '#f1f5f9',
                            metalMid: '#94a3b8',
                            metalDeep: '#334155',
                            plaqueBg: '#4c0519',
                            plaqueBorder: '#fb7185',
                            plaqueText: '#ffe4e6',
                        };

        const r = 32;
        const isWidePlinth = siteKey === 'meribel';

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
                    <radialGradient id={`cgd-halo-${uid}`} cx="50%" cy="38%" r="52%">
                        <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.30" />
                        <stop offset="65%" stopColor={siteStyle.accent} stopOpacity="0.12" />
                        <stop offset="100%" stopColor="#e11d48" stopOpacity="0" />
                    </radialGradient>
                    <radialGradient id={`cgd-glass-${uid}`} cx="32%" cy="24%" r="74%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="22%" stopColor="#fff1f2" stopOpacity="0.94" />
                        <stop offset="56%" stopColor="#fda4af" stopOpacity="0.65" />
                        <stop offset="86%" stopColor="#9f1239" stopOpacity="0.88" />
                        <stop offset="100%" stopColor="#1e0a14" stopOpacity="0.96" />
                    </radialGradient>
                    <linearGradient id={`cgd-ruby-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fecdd3" />
                        <stop offset="40%" stopColor="#e11d48" />
                        <stop offset="100%" stopColor="#4c0519" />
                    </linearGradient>
                    <linearGradient id={`cgd-metal-${uid}`} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor={siteStyle.metalDeep} />
                        <stop offset="28%" stopColor={siteStyle.metalTop} />
                        <stop offset="52%" stopColor={siteStyle.metalHi} />
                        <stop offset="78%" stopColor={siteStyle.metalMid} />
                        <stop offset="100%" stopColor={siteStyle.metalDeep} />
                    </linearGradient>
                    <linearGradient id={`cgd-spec-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                        <stop offset="55%" stopColor="#ffffff" stopOpacity="0.20" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                    </linearGradient>
                    <clipPath id={`cgd-clip-${uid}`}>
                        <circle cx="64" cy="54" r={r} />
                    </clipPath>
                </defs>

                {/* Ruby-Site Ambient Halo */}
                <circle cx="64" cy="54" r="54" fill={`url(#cgd-halo-${uid})`} />

                {/* Le Home Site Frame: Nautical Armillary Meridian Ring behind sphere */}
                {siteKey === 'le_home' && (
                    <g>
                        <circle cx="64" cy="54" r="39" fill="none" stroke={`url(#cgd-metal-${uid})`} strokeWidth="3.1" />
                        <circle cx="64" cy="54" r="36.2" fill="none" stroke="#fef9c3" strokeOpacity="0.4" strokeWidth="0.7" strokeDasharray="3 3" />
                        <rect x="22" y="52.5" width="5" height="3" rx="1" fill="#fef08a" />
                        <rect x="101" y="52.5" width="5" height="3" rx="1" fill="#fef08a" />
                    </g>
                )}

                {/* Main 3D Bohemian Ruby Crystal Sphere */}
                <circle
                    cx="64"
                    cy="54"
                    r={r}
                    fill={`url(#cgd-glass-${uid})`}
                    stroke="#fecdd3"
                    strokeOpacity="0.86"
                    strokeWidth="1.35"
                />

                {/* Internal Crystal Facets, Meridians & 5 Biathlon Targets */}
                <g clipPath={`url(#cgd-clip-${uid})`}>
                    <polygon points="64,22 82,37 64,52 46,37" fill="#ffffff" fillOpacity="0.25" />
                    <polygon points="46,37 64,52 36,60 28,44" fill="#ffffff" fillOpacity="0.14" />
                    <polygon points="82,37 100,44 92,60 64,52" fill="#4c0519" fillOpacity="0.18" />

                    <ellipse cx="64" cy="54" rx="14" ry={r} stroke="rgba(255,255,255,0.42)" strokeWidth="0.85" fill="none" />
                    <ellipse cx="64" cy="54" rx="25" ry={r} stroke="rgba(255,255,255,0.20)" strokeWidth="0.7" fill="none" />
                    <ellipse cx="64" cy="54" rx={r} ry="10.5" stroke="rgba(255,255,255,0.34)" strokeWidth="0.85" fill="none" />

                    {[-14, -7, 0, 7, 14].map((dx, i) => (
                        <g key={i}>
                            <circle cx={64 + dx} cy="54" r="2.1" fill="#ffffff" fillOpacity="0.95" />
                            <circle cx={64 + dx} cy="54" r="3" stroke="#fda4af" strokeOpacity="0.6" strokeWidth="0.5" fill="none" />
                        </g>
                    ))}

                    <ellipse cx="48" cy="36" rx="12.5" ry="6.5" transform="rotate(-34 48 36)" fill={`url(#cgd-spec-${uid})`} />
                    <path d="M44 79 Q64 87 84 78" stroke={siteStyle.accent} strokeOpacity="0.86" strokeWidth="2.2" strokeLinecap="round" fill="none" />
                </g>

                {/* Crisp Specular Glint */}
                <path d="M85 26 L86.6 29.8 L90.4 31.4 L86.6 33 L85 36.8 L83.4 33 L79.6 31.4 L83.4 29.8 Z" fill="#ffffff" opacity="0.92" />

                {/* Méribel Site Frame: Anchored Mini Glacier Peaks rooted directly to wide plinth */}
                {siteKey === 'meribel' && (
                    <g>
                        <polygon points="27,118 36,68 48,118" fill={`url(#cgd-metal-${uid})`} stroke="#e0f2fe" strokeWidth="0.7" strokeLinejoin="round" />
                        <polygon points="36,68 50,90 48,118" fill="#075985" />
                        <polygon points="36,68 32,79 37,77 41,80" fill="#ffffff" opacity="0.92" />

                        <polygon points="80,118 92,68 78,90" fill={`url(#cgd-metal-${uid})`} stroke="#e0f2fe" strokeWidth="0.7" strokeLinejoin="round" />
                        <polygon points="92,68 101,118 80,118" fill="#075985" />
                        <polygon points="92,68 87,79 92,77 96,80" fill="#ffffff" opacity="0.92" />
                    </g>
                )}

                {/* Feucherolles Site Frame: Tight 24k Gold Laurel Cradle hugging sphere */}
                {siteKey === 'feucherolles' && (
                    <g>
                        <path
                            d="M51 104 C28 94, 22 68, 29 44 C31 59, 36 80, 56 97 Z"
                            fill={`url(#cgd-metal-${uid})`}
                            stroke="#fef9c3"
                            strokeOpacity="0.55"
                            strokeWidth="0.6"
                        />
                        <path
                            d="M77 104 C100 94, 106 68, 99 44 C97 59, 92 80, 72 97 Z"
                            fill={`url(#cgd-metal-${uid})`}
                            stroke="#fef9c3"
                            strokeOpacity="0.55"
                            strokeWidth="0.6"
                        />
                    </g>
                )}

                {/* Pedestal Neck + Hero Ruby-Enamel Specialty Medallion */}
                <path d="M48 92 Q64 98 80 92 L76 112 L52 112 Z" fill={`url(#cgd-metal-${uid})`} />
                <circle cx="64" cy="98" r="12.5" fill={`url(#cgd-ruby-${uid})`} stroke="#fef08a" strokeWidth="1.6" />
                <circle cx="64" cy="98" r="9.6" fill="#4c0519" fillOpacity="0.55" />

                {/* Specialty Emblem Inside Medallion */}
                {discKey === 'sprint' && (
                    <path
                        d="M66 91 L59.5 98.5 L63.8 98.5 L62 105 L69 97 L64.6 97 Z"
                        fill="#fef08a"
                        stroke="#ffffff"
                        strokeWidth="0.5"
                        strokeLinejoin="round"
                    />
                )}
                {discKey === 'pursuit' && (
                    <g stroke="#fef08a" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
                        <path d="M58.5 93.5 L63 98 L58.5 102.5" />
                        <path d="M64.5 93.5 L69 98 L64.5 102.5" />
                    </g>
                )}
                {discKey === 'individual' && (
                    <g>
                        <circle cx="64" cy="98" r="5.5" fill="none" stroke="#fef08a" strokeWidth="1.4" />
                        <circle cx="64" cy="98" r="2.2" fill="#ffffff" />
                        <line x1="64" y1="90.5" x2="64" y2="94" stroke="#fef08a" strokeWidth="1.1" />
                        <line x1="64" y1="102" x2="64" y2="105.5" stroke="#fef08a" strokeWidth="1.1" />
                        <line x1="56.5" y1="98" x2="60" y2="98" stroke="#fef08a" strokeWidth="1.1" />
                        <line x1="68" y1="98" x2="71.5" y2="98" stroke="#fef08a" strokeWidth="1.1" />
                    </g>
                )}
                {discKey === 'relay' && (
                    <g fill="none" strokeWidth="1.7">
                        <circle cx="61.2" cy="98" r="4" stroke="#fef08a" />
                        <circle cx="66.8" cy="98" r="4" stroke="#ffffff" strokeOpacity="0.92" />
                    </g>
                )}

                {/* Grounded 3D Beveled Plinth (Wide for Méribel Peaks, Classic for Others) */}
                {isWidePlinth ? (
                    <>
                        <polygon points="24,115 104,115 107,121 21,121" fill={siteStyle.plinthTop} />
                        <polygon points="21,121 107,121 110,146 18,146" fill={siteStyle.plinthFront} stroke="#f43f5e" strokeOpacity="0.4" strokeWidth="0.9" />
                        <line x1="21" y1="121" x2="107" y2="121" stroke="#fb7185" strokeWidth="1.6" />
                        <rect x="15" y="145" width="98" height="7.5" rx="3" fill={siteStyle.plinthSide} stroke={siteStyle.accent} strokeOpacity="0.55" strokeWidth="1" />
                    </>
                ) : (
                    <>
                        <polygon points="38,113 90,113 98,120 30,120" fill={siteStyle.plinthTop} />
                        <polygon points="30,120 98,120 103,146 25,146" fill={siteStyle.plinthFront} stroke="#f43f5e" strokeOpacity="0.4" strokeWidth="0.9" />
                        <line x1="30" y1="120" x2="98" y2="120" stroke="#fb7185" strokeWidth="1.6" />
                        <rect x="20" y="145" width="88" height="7.5" rx="3" fill={siteStyle.plinthSide} stroke={siteStyle.accent} strokeOpacity="0.55" strokeWidth="1" />
                    </>
                )}

                {/* Site-Colored Engraved Season Year Nameplate */}
                <rect x="42" y="126.5" width="44" height="14" rx="2.5" fill={siteStyle.plaqueBg} stroke={siteStyle.plaqueBorder} strokeWidth="1" />
                <text
                    x="64"
                    y="136.7"
                    textAnchor="middle"
                    fill={siteStyle.plaqueText}
                    fontSize="9.5"
                    fontWeight="900"
                    fontFamily="ui-monospace, SFMono-Regular, monospace"
                >
                    {year ?? 'CUP'}
                </text>
            </svg>
        );
    }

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
 * 1B. GROS GLOBE PODIUM TROPHY SVG (Vice-Champion #2 Argent · 3e Mondial #3 Bronze)
 *     3D Bohemian Cut Crystal Globe cradled inside sculpted Sterling Silver or
 *     Burnished Bronze Laurel Wings, with a front bullion rank medallion (#2/#3)
 *     and beveled obsidian marble plinth engraved with the season year.
 * ==========================================================================*/
export const GrosGlobePodiumTrophySvg = ({
    rank,
    year,
    size = 100,
    className = '',
}: {
    rank: 2 | 3;
    year?: number | string;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');
    const isSilver = rank === 2;

    const palette = isSilver
        ? {
            ambientGlow: '#e2e8f0',
            glassHighlight: '#ffffff',
            glassMid: '#e2e8f0',
            glassEdge: '#475569',
            causticColor: '#94a3b8',
            causticGlow: '#f8fafc',
            rimStroke: '#f1f5f9',
            metalHi: '#ffffff',
            metalTop: '#f1f5f9',
            metalMid: '#94a3b8',
            metalDeep: '#334155',
            accentBand: '#cbd5e1',
            accentGlow: '#f8fafc',
            plinthTop: '#1e293b',
            plinthFront: '#0c111d',
            plinthSide: '#060911',
            plaqueBg: '#cbd5e1',
            plaqueBorder: '#ffffff',
            plaqueText: '#0f172a',
            sealBg: '#e2e8f0',
            sealDeep: '#475569',
            sealText: '#0f172a',
        }
        : {
            ambientGlow: '#f59e0b',
            glassHighlight: '#fffbeb',
            glassMid: '#fed7aa',
            glassEdge: '#7c2d12',
            causticColor: '#c2410c',
            causticGlow: '#fdba74',
            rimStroke: '#fed7aa',
            metalHi: '#ffedd5',
            metalTop: '#fdba74',
            metalMid: '#c2410c',
            metalDeep: '#431407',
            accentBand: '#b45309',
            accentGlow: '#fb923c',
            plinthTop: '#291c15',
            plinthFront: '#140d09',
            plinthSide: '#0a0604',
            plaqueBg: '#b45309',
            plaqueBorder: '#fed7aa',
            plaqueText: '#fff7ed',
            sealBg: '#f59e0b',
            sealDeep: '#7c2d12',
            sealText: '#291002',
        };

    const r = isSilver ? 35 : 33.5;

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
                {/* Ambient Museum Aura */}
                <radialGradient id={`ggp-halo-${uid}`} cx="50%" cy="40%" r="50%">
                    <stop offset="0%" stopColor={palette.ambientGlow} stopOpacity={isSilver ? '0.26' : '0.28'} />
                    <stop offset="65%" stopColor={palette.ambientGlow} stopOpacity="0.06" />
                    <stop offset="100%" stopColor={palette.ambientGlow} stopOpacity="0" />
                </radialGradient>

                {/* 3D Cut Crystal Sphere Gradient */}
                <radialGradient id={`ggp-glass-${uid}`} cx="32%" cy="25%" r="72%">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.98" />
                    <stop offset="20%" stopColor={palette.glassHighlight} stopOpacity="0.92" />
                    <stop offset="56%" stopColor={palette.glassMid} stopOpacity="0.80" />
                    <stop offset="86%" stopColor={palette.glassEdge} stopOpacity="0.88" />
                    <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
                </radialGradient>

                {/* Internal Metallic Caustic Refraction */}
                <radialGradient id={`ggp-caustic-${uid}`} cx="68%" cy="76%" r="54%">
                    <stop offset="0%" stopColor={palette.causticGlow} stopOpacity="0.58" />
                    <stop offset="50%" stopColor={palette.causticColor} stopOpacity="0.26" />
                    <stop offset="100%" stopColor={palette.causticColor} stopOpacity="0" />
                </radialGradient>

                {/* Top-Left Specular Window Reflection */}
                <linearGradient id={`ggp-spec-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
                    <stop offset="55%" stopColor="#ffffff" stopOpacity="0.20" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>

                {/* Brushed Bullion Silver / Bronze Gradient */}
                <linearGradient id={`ggp-metal-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={palette.metalDeep} />
                    <stop offset="24%" stopColor={palette.metalTop} />
                    <stop offset="50%" stopColor={palette.metalHi} />
                    <stop offset="76%" stopColor={palette.metalMid} />
                    <stop offset="100%" stopColor={palette.metalDeep} />
                </linearGradient>

                {/* Sculpted Laurel Wing Vertical Sheen */}
                <linearGradient id={`ggp-wing-${uid}`} x1="0" y1="0" x2="0.4" y2="1">
                    <stop offset="0%" stopColor={palette.metalHi} />
                    <stop offset="40%" stopColor={palette.metalTop} />
                    <stop offset="75%" stopColor={palette.metalMid} />
                    <stop offset="100%" stopColor={palette.metalDeep} />
                </linearGradient>

                {/* Front Rank Bullion Medallion */}
                <radialGradient id={`ggp-seal-${uid}`} cx="35%" cy="30%" r="72%">
                    <stop offset="0%" stopColor={palette.metalHi} />
                    <stop offset="45%" stopColor={palette.sealBg} />
                    <stop offset="100%" stopColor={palette.sealDeep} />
                </radialGradient>

                {/* Obsidian Plinth Gradient */}
                <linearGradient id={`ggp-plinth-${uid}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={palette.plinthTop} />
                    <stop offset="100%" stopColor={palette.plinthFront} />
                </linearGradient>

                <clipPath id={`ggp-clip-${uid}`}>
                    <circle cx="64" cy="56" r={r} />
                </clipPath>
            </defs>

            {/* Ambient Halo */}
            <circle cx="64" cy="56" r="56" fill={`url(#ggp-halo-${uid})`} />

            {/* Sculpted 3D Brushed Metal Laurel Wings Cradling the Crystal Globe */}
            {/* Left Laurel Arc & Leaves */}
            <g>
                <path
                    d="M44 96 C22 86, 15 62, 23 36 C25 30, 29 26, 33 23 C28 33, 26 48, 30 62 C33 74, 41 84, 52 90 Z"
                    fill={`url(#ggp-wing-${uid})`}
                    stroke={palette.metalHi}
                    strokeOpacity="0.6"
                    strokeWidth="0.8"
                    strokeLinejoin="round"
                />
                {/* Sculpted Outer Laurel Leaves — Left */}
                <path d="M22 46 C15 41, 14 34, 21 34 C23 38, 23 42, 22 46 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                <path d="M21 62 C13 58, 12 50, 19 50 C22 54, 22 58, 21 62 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                <path d="M26 77 C18 75, 16 68, 23 66 C26 70, 27 73, 26 77 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                <path d="M35 89 C27 89, 24 83, 30 80 C34 83, 36 86, 35 89 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                {/* Inner Highlight Spine */}
                <path d="M27 32 C21 53, 25 76, 44 90" stroke={palette.metalHi} strokeOpacity="0.7" strokeWidth="1" strokeLinecap="round" fill="none" />
            </g>

            {/* Right Laurel Arc & Leaves */}
            <g>
                <path
                    d="M84 96 C106 86, 113 62, 105 36 C103 30, 99 26, 95 23 C100 33, 102 48, 98 62 C95 74, 87 84, 76 90 Z"
                    fill={`url(#ggp-wing-${uid})`}
                    stroke={palette.metalHi}
                    strokeOpacity="0.6"
                    strokeWidth="0.8"
                    strokeLinejoin="round"
                />
                {/* Sculpted Outer Laurel Leaves — Right */}
                <path d="M106 46 C113 41, 114 34, 107 34 C105 38, 105 42, 106 46 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                <path d="M107 62 C115 58, 116 50, 109 50 C106 54, 106 58, 107 62 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                <path d="M102 77 C110 75, 112 68, 105 66 C102 70, 101 73, 102 77 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                <path d="M93 89 C101 89, 104 83, 98 80 C94 83, 92 86, 93 89 Z" fill={`url(#ggp-wing-${uid})`} stroke={palette.metalHi} strokeOpacity="0.55" strokeWidth="0.6" />
                {/* Inner Highlight Spine */}
                <path d="M101 32 C107 53, 103 76, 84 90" stroke={palette.metalHi} strokeOpacity="0.7" strokeWidth="1" strokeLinecap="round" fill="none" />
            </g>

            {/* Sleek Top Podium Star Crest Above Globe */}
            <g>
                <polygon
                    points="64,7 66.4,13 72.8,13.4 67.8,17.4 69.4,23.5 64,20 58.6,23.5 60.2,17.4 55.2,13.4 61.6,13"
                    fill={`url(#ggp-metal-${uid})`}
                    stroke={palette.metalHi}
                    strokeWidth="0.8"
                    strokeLinejoin="round"
                />
                <circle cx="64" cy="15.5" r="1.6" fill="#ffffff" />
            </g>

            {/* Main 3D Bohemian Crystal Globe Sphere */}
            <circle
                cx="64"
                cy="56"
                r={r}
                fill={`url(#ggp-glass-${uid})`}
                stroke={palette.rimStroke}
                strokeOpacity="0.75"
                strokeWidth="1.4"
            />

            {/* Internal Crystal Cut Facets, Meridians & Targets */}
            <g clipPath={`url(#ggp-clip-${uid})`}>
                <circle cx="64" cy="56" r={r} fill={`url(#ggp-caustic-${uid})`} />

                {/* Cut Diamond Facets */}
                <polygon points="64,20 84,38 64,55 44,38" fill="#ffffff" fillOpacity="0.24" />
                <polygon points="44,38 64,55 34,62 26,44" fill="#ffffff" fillOpacity="0.14" />
                <polygon points="84,38 102,44 94,62 64,55" fill="#0f172a" fillOpacity="0.18" />
                <polygon points="64,55 94,62 82,88 64,92" fill="#0f172a" fillOpacity="0.28" />
                <polygon points="64,55 34,62 46,88 64,92" fill="#0f172a" fillOpacity="0.16" />

                {/* Frosted Globe Meridians & Parallels */}
                <ellipse cx="64" cy="56" rx="16" ry={r} stroke="rgba(255,255,255,0.46)" strokeWidth="0.9" fill="none" />
                <ellipse cx="64" cy="56" rx="27" ry={r} stroke="rgba(255,255,255,0.22)" strokeWidth="0.75" fill="none" />
                <ellipse cx="64" cy="56" rx={r} ry="11.5" stroke="rgba(255,255,255,0.40)" strokeWidth="0.9" fill="none" />
                <ellipse cx="64" cy="40" rx={r * 0.86} ry="6.5" stroke="rgba(255,255,255,0.24)" strokeWidth="0.75" fill="none" />
                <ellipse cx="64" cy="72" rx={r * 0.86} ry="6.5" stroke="rgba(255,255,255,0.24)" strokeWidth="0.75" fill="none" />

                {/* 5 Etched Biathlon Targets across equator */}
                {[-14, -7, 0, 7, 14].map((dx, i) => (
                    <g key={i}>
                        <circle cx={64 + dx} cy="56" r="2.3" fill="#ffffff" fillOpacity="0.92" />
                        <circle cx={64 + dx} cy="56" r="3.2" stroke={palette.accentGlow} strokeOpacity="0.6" strokeWidth="0.55" fill="none" />
                    </g>
                ))}

                {/* Specular Window Reflection */}
                <ellipse
                    cx="48"
                    cy="38"
                    rx="14.5"
                    ry="8"
                    transform="rotate(-34 48 38)"
                    fill={`url(#ggp-spec-${uid})`}
                />
                {/* Bottom Caustic Rim Bounce */}
                <path
                    d="M44 83 Q64 91 84 82"
                    stroke={palette.accentGlow}
                    strokeOpacity="0.78"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    fill="none"
                />
            </g>

            {/* Crisp Specular Glint */}
            <path d="M85 28 L86.8 32.2 L91 34 L86.8 35.8 L85 40 L83.2 35.8 L79 34 L83.2 32.2 Z" fill="#ffffff" opacity="0.92" />

            {/* Sculpted 3D Brushed Metal Cradle & Pedestal Neck */}
            <path
                d="M43 90 Q64 97 85 90 L79 107 Q64 111 49 107 Z"
                fill={`url(#ggp-metal-${uid})`}
                stroke={palette.metalHi}
                strokeOpacity="0.45"
                strokeWidth="0.7"
            />
            {/* Metallic Collar Ring */}
            <rect
                x="45"
                y="106"
                width="38"
                height="5.5"
                rx="2.75"
                fill={`url(#ggp-metal-${uid})`}
                stroke={palette.accentGlow}
                strokeOpacity="0.75"
                strokeWidth="0.75"
            />

            {/* Front Bullion Rank Seal Medallion (#2 Argent / #3 Bronze) */}
            <g>
                <circle cx="64" cy="98" r="12" fill={palette.metalDeep} />
                <circle
                    cx="64"
                    cy="97.2"
                    r="11.2"
                    fill={`url(#ggp-seal-${uid})`}
                    stroke={palette.metalHi}
                    strokeWidth="1.4"
                />
                <circle
                    cx="64"
                    cy="97.2"
                    r="8.8"
                    fill="none"
                    stroke={palette.metalDeep}
                    strokeOpacity="0.45"
                    strokeWidth="0.8"
                    strokeDasharray="2 1.5"
                />
                <text
                    x="64"
                    y="102.3"
                    textAnchor="middle"
                    fill={palette.sealText}
                    fontSize="14"
                    fontWeight="900"
                    fontFamily="system-ui, sans-serif"
                >
                    {rank}
                </text>
            </g>

            {/* 3D Beveled Obsidian Marble Plinth (Flush at bottom y=152.5) */}
            <polygon
                points="38,113 90,113 98,120 30,120"
                fill={palette.plinthTop}
                stroke="#ffffff"
                strokeOpacity="0.16"
                strokeWidth="0.8"
            />
            <polygon
                points="30,120 98,120 103,146 25,146"
                fill={`url(#ggp-plinth-${uid})`}
                stroke="#ffffff"
                strokeOpacity="0.12"
                strokeWidth="0.9"
            />
            <line x1="30" y1="120" x2="98" y2="120" stroke={palette.accentGlow} strokeOpacity="0.9" strokeWidth="1.6" />

            {/* Plinth Foot Step */}
            <rect
                x="20"
                y="145"
                width="88"
                height="7.5"
                rx="3"
                fill={palette.plinthSide}
                stroke={palette.metalMid}
                strokeOpacity="0.55"
                strokeWidth="1"
            />

            {/* Engraved Metallic Season Year Nameplate */}
            <rect
                x="41"
                y="126"
                width="46"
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
                {year ?? (isSilver ? '2e' : '3e')}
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
        const isPerfect20 = typeof label === 'string' && label.startsWith('20/');

        if (isPerfect20) {
            // =========================================================================
            // CIBLE D'OR SUPRÊME 20/20 — 24k Gold Crowned & Winged 4x5 Target Monument
            // Precision engraved golden bullseye crosshair + 4 gleaming rows of 5
            // white-gold targets (20/20), sculpted golden wings, royal crown & plinth.
            // =========================================================================
            return (
                <svg
                    width={size}
                    height={Math.round(size * 1.08)}
                    viewBox="0 0 136 146"
                    fill="none"
                    className={className}
                    aria-hidden="true"
                >
                    <defs>
                        <radialGradient id={`cs20-halo-${uid}`} cx="50%" cy="44%" r="50%">
                            <stop offset="0%" stopColor="#fde047" stopOpacity="0.38" />
                            <stop offset="60%" stopColor="#f59e0b" stopOpacity="0.12" />
                            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                        </radialGradient>
                        <linearGradient id={`cs20-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#fffbeb" />
                            <stop offset="22%" stopColor="#fef08a" />
                            <stop offset="52%" stopColor="#facc15" />
                            <stop offset="78%" stopColor="#d97706" />
                            <stop offset="100%" stopColor="#78350f" />
                        </linearGradient>
                        <linearGradient id={`cs20-gold-h-${uid}`} x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#78350f" />
                            <stop offset="22%" stopColor="#fef08a" />
                            <stop offset="50%" stopColor="#fffbeb" />
                            <stop offset="76%" stopColor="#f59e0b" />
                            <stop offset="100%" stopColor="#78350f" />
                        </linearGradient>
                        <linearGradient id={`cs20-wing-${uid}`} x1="0" y1="0" x2="0.4" y2="1">
                            <stop offset="0%" stopColor="#fef9c3" />
                            <stop offset="38%" stopColor="#facc15" />
                            <stop offset="78%" stopColor="#b45309" />
                            <stop offset="100%" stopColor="#451a03" />
                        </linearGradient>
                        <radialGradient id={`cs20-plate-${uid}`} cx="50%" cy="45%" r="65%">
                            <stop offset="0%" stopColor="#261f10" />
                            <stop offset="55%" stopColor="#11131d" />
                            <stop offset="100%" stopColor="#03050a" />
                        </radialGradient>
                        <linearGradient id={`cs20-sheen-${uid}`} x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
                            <stop offset="42%" stopColor="#fef9c3" stopOpacity="0.07" />
                            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                        </linearGradient>
                        <radialGradient id={`cs20-tgt-${uid}`} cx="36%" cy="30%" r="70%">
                            <stop offset="0%" stopColor="#ffffff" />
                            <stop offset="58%" stopColor="#fef9c3" />
                            <stop offset="100%" stopColor="#eab308" />
                        </radialGradient>
                    </defs>

                    {/* Radiant 24k Gold Prestige Halo */}
                    <ellipse cx="68" cy="60" rx="62" ry="52" fill={`url(#cs20-halo-${uid})`} />

                    {/* Sculpted 24k Gold Imperial Crown Crest at Top */}
                    <g>
                        <path
                            d="M48 21 L52 9 L60 15 L68 5 L76 15 L84 9 L88 21 Z"
                            fill={`url(#cs20-gold-h-${uid})`}
                            stroke="#fef9c3"
                            strokeWidth="1"
                            strokeLinejoin="round"
                        />
                        <circle cx="68" cy="5" r="2.1" fill="#ffffff" />
                        <circle cx="52" cy="9" r="1.5" fill="#fef9c3" />
                        <circle cx="84" cy="9" r="1.5" fill="#fef9c3" />
                        <rect x="46" y="19.5" width="44" height="3.2" rx="1.6" fill={`url(#cs20-gold-h-${uid})`} stroke="#fef9c3" strokeWidth="0.6" />
                    </g>

                    {/* Twin Sculpted 3D Golden Victory Wings Flanking the Monument */}
                    {/* Left Wing */}
                    <g>
                        <path
                            d="M24 31 C10 27, 4 38, 12 46 C7 49, 6 58, 14 63 C10 68, 12 76, 20 79 C17 85, 22 92, 31 94 L27 83 L24 31 Z"
                            fill={`url(#cs20-wing-${uid})`}
                            stroke="#fef08a"
                            strokeOpacity="0.7"
                            strokeWidth="0.8"
                            strokeLinejoin="round"
                        />
                        <path d="M21 37 C13 36, 11 41, 17 45" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="0.9" strokeLinecap="round" fill="none" />
                        <path d="M22 52 C14 52, 13 57, 19 60" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="0.9" strokeLinecap="round" fill="none" />
                        <path d="M23 67 C16 68, 16 73, 22 76" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="0.9" strokeLinecap="round" fill="none" />
                    </g>
                    {/* Right Wing */}
                    <g>
                        <path
                            d="M112 31 C126 27, 132 38, 124 46 C129 49, 130 58, 122 63 C126 68, 124 76, 116 79 C119 85, 114 92, 105 94 L109 83 L112 31 Z"
                            fill={`url(#cs20-wing-${uid})`}
                            stroke="#fef08a"
                            strokeOpacity="0.7"
                            strokeWidth="0.8"
                            strokeLinejoin="round"
                        />
                        <path d="M115 37 C123 36, 125 41, 119 45" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="0.9" strokeLinecap="round" fill="none" />
                        <path d="M114 52 C122 52, 123 57, 117 60" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="0.9" strokeLinecap="round" fill="none" />
                        <path d="M113 67 C120 68, 120 73, 114 76" stroke="#fef9c3" strokeOpacity="0.65" strokeWidth="0.9" strokeLinecap="round" fill="none" />
                    </g>

                    {/* 3D Side Thickness Shadow of Grand Monument Frame */}
                    <rect x="24" y="25" width="92" height="75" rx="13" fill="#451a03" opacity="0.88" />
                    {/* Outer Sculpted Double-Bevel 24k Gold Frame */}
                    <rect
                        x="22"
                        y="22"
                        width="92"
                        height="75"
                        rx="13"
                        fill={`url(#cs20-plate-${uid})`}
                        stroke={`url(#cs20-gold-${uid})`}
                        strokeWidth="3.6"
                    />
                    {/* Inner Engraved Golden Hairline Border */}
                    <rect
                        x="27.5"
                        y="27.5"
                        width="81"
                        height="64"
                        rx="8.5"
                        fill="#07090f"
                        stroke="#fde047"
                        strokeOpacity="0.5"
                        strokeWidth="1"
                    />

                    {/* HERO SCULPTED 3D 24K GOLD GRAND BULLSEYE TARGET */}
                    <g>
                        {/* Outer 3D Recessed Shadow & Brushed Gold Bezel Ring */}
                        <circle cx="69" cy="60.5" r="25.5" fill="#020408" opacity="0.85" />
                        <circle cx="68" cy="59.5" r="25" fill="#0b0f19" stroke={`url(#cs20-gold-${uid})`} strokeWidth="3.4" />
                        {/* Subtle Precision Degree Ring */}
                        <circle cx="68" cy="59.5" r="20.2" fill="none" stroke="#fde047" strokeOpacity="0.38" strokeWidth="0.9" strokeDasharray="2.5 3" />
                        {/* Middle Sculpted 24k Gold Target Ring */}
                        <circle cx="68" cy="59.5" r="15.5" fill="#12141e" stroke={`url(#cs20-gold-h-${uid})`} strokeWidth="2.4" />
                        {/* Glowing White-Gold Bullseye Core */}
                        <circle cx="68" cy="59.5" r="8.6" fill={`url(#cs20-tgt-${uid})`} stroke="#fef9c3" strokeWidth="1.2" />
                        <circle cx="68" cy="59.5" r="3.2" fill="#ffffff" stroke="#d97706" strokeWidth="0.7" />
                        {/* Precision Gold Crosshair Arms (4 Cardinal Sighting Ticks = 4 Perfect Stages) */}
                        <line x1="68" y1="30.5" x2="68" y2="48.5" stroke="#fef08a" strokeWidth="1.4" strokeLinecap="round" />
                        <line x1="68" y1="70.5" x2="68" y2="88.5" stroke="#fef08a" strokeWidth="1.4" strokeLinecap="round" />
                        <line x1="39" y1="59.5" x2="57" y2="59.5" stroke="#fef08a" strokeWidth="1.4" strokeLinecap="round" />
                        <line x1="79" y1="59.5" x2="97" y2="59.5" stroke="#fef08a" strokeWidth="1.4" strokeLinecap="round" />
                        {/* 4 Cardinal White-Gold Diamond Gems Marking the 4 Clean Shoots */}
                        <polygon points="68,31.5 70,34 68,36.5 66,34" fill="#fffbeb" stroke="#d97706" strokeWidth="0.5" />
                        <polygon points="68,82.5 70,85 68,87.5 66,85" fill="#fffbeb" stroke="#d97706" strokeWidth="0.5" />
                        <polygon points="40,59.5 42.5,57.5 45,59.5 42.5,61.5" fill="#fffbeb" stroke="#d97706" strokeWidth="0.5" />
                        <polygon points="91,59.5 93.5,57.5 96,59.5 93.5,61.5" fill="#fffbeb" stroke="#d97706" strokeWidth="0.5" />
                        {/* Subtle Corner Rivets */}
                        <circle cx="33.5" cy="33.5" r="1.4" fill="#facc15" opacity="0.7" />
                        <circle cx="102.5" cy="33.5" r="1.4" fill="#facc15" opacity="0.7" />
                        <circle cx="33.5" cy="85.5" r="1.4" fill="#facc15" opacity="0.7" />
                        <circle cx="102.5" cy="85.5" r="1.4" fill="#facc15" opacity="0.7" />
                    </g>

                    {/* Diagonal Museum Glass Reflection Sheen */}
                    <path d="M29 28 L79 28 L46 91 L29 91 Z" fill={`url(#cs20-sheen-${uid})`} />

                    {/* Crisp Diamond Star Sparkles on Upper Corners */}
                    <path d="M107 24 L108.6 27.6 L112.2 29.2 L108.6 30.8 L107 34.4 L105.4 30.8 L101.8 29.2 L105.4 27.6 Z" fill="#ffffff" opacity="0.95" />
                    <path d="M28 84 L29 86.2 L31.2 87.2 L29 88.2 L28 90.4 L27 88.2 L24.8 87.2 L27 86.2 Z" fill="#fef08a" opacity="0.85" />

                    {/* Sculpted Fluted 24k Gold Pedestal Neck + Center Diamond Boss */}
                    <path
                        d="M51 97 L85 97 L91 112 L45 112 Z"
                        fill={`url(#cs20-gold-h-${uid})`}
                        stroke="#fef08a"
                        strokeOpacity="0.55"
                        strokeWidth="0.8"
                    />
                    <polygon points="68,99.5 72.5,104.5 68,109.5 63.5,104.5" fill="#fffbeb" stroke="#b45309" strokeWidth="0.8" />

                    {/* Double-Stepped Luxury Obsidian & 24k Gold Museum Plinth (Flush at bottom y=142) */}
                    <polygon points="34,112 102,112 110,118.5 26,118.5" fill="#292524" stroke="#fde047" strokeOpacity="0.35" strokeWidth="0.8" />
                    <polygon
                        points="26,118.5 110,118.5 116,136 20,136"
                        fill="#0a0908"
                        stroke="#facc15"
                        strokeOpacity="0.65"
                        strokeWidth="1"
                    />
                    <line x1="26" y1="118.5" x2="110" y2="118.5" stroke="#fef08a" strokeWidth="1.8" />
                    {/* Plinth Base Step */}
                    <rect x="16" y="135.5" width="104" height="6.5" rx="3" fill="#050404" stroke="#f59e0b" strokeOpacity="0.6" strokeWidth="1" />

                    {/* Flanking Micro Gold Stars on Plinth */}
                    <polygon points="34,124 35,126.2 37.3,126.5 35.6,128 36,130.3 34,129.1 32,130.3 32.4,128 30.7,126.5 33,126.2" fill="#fde047" />
                    <polygon points="102,124 103,126.2 105.3,126.5 103.6,128 104,130.3 102,129.1 100,130.3 100.4,128 98.7,126.5 101,126.2" fill="#fde047" />

                    {/* Solid Brushed 24k Gold Engraved 20/20 Nameplate */}
                    <rect x="44" y="122" width="48" height="11.5" rx="2.5" fill={`url(#cs20-gold-h-${uid})`} stroke="#fef9c3" strokeWidth="0.9" />
                    <text
                        x="68"
                        y="130.3"
                        textAnchor="middle"
                        fill="#1c1917"
                        fontSize="9"
                        fontWeight="900"
                        fontFamily="ui-monospace, SFMono-Regular, monospace"
                    >
                        {label}
                    </text>
                </svg>
            );
        }

        // 3D Sculpted Golden 5-Target Museum Plaque on Obsidian Beveled Plinth (10/10 — unchanged!)
        return (
            <svg width={size} height={Math.round(size * 1.02)} viewBox="0 0 112 114" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`cs-frame-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef9c3" />
                        <stop offset="32%" stopColor="#facc15" />
                        <stop offset="70%" stopColor="#d97706" />
                        <stop offset="100%" stopColor="#78350f" />
                    </linearGradient>
                    <linearGradient id={`cs-plate-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1e293b" />
                        <stop offset="55%" stopColor="#0f172a" />
                        <stop offset="100%" stopColor="#020617" />
                    </linearGradient>
                    <linearGradient id={`cs-sheen-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.34" />
                        <stop offset="45%" stopColor="#ffffff" stopOpacity="0.04" />
                        <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                    </linearGradient>
                    <radialGradient id={`cs-tgt-${uid}`} cx="38%" cy="32%" r="68%">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="65%" stopColor="#fef9c3" />
                        <stop offset="100%" stopColor="#eab308" />
                    </radialGradient>
                </defs>
                {/* 3D Side Thickness Shadow of Plaque */}
                <rect x="9" y="13" width="96" height="58" rx="12" fill="#451a03" opacity="0.8" />
                {/* Main Sculpted Gold Frame */}
                <rect x="7" y="10" width="96" height="58" rx="12" fill={`url(#cs-plate-${uid})`} stroke={`url(#cs-frame-${uid})`} strokeWidth="3.2" />
                <rect x="13" y="16" width="84" height="46" rx="8" fill="#090d16" stroke="#fde047" strokeOpacity="0.35" strokeWidth="1" />
                {/* Top Crown Accent Bar */}
                <line x1="26" y1="13" x2="84" y2="13" stroke="#fef9c3" strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
                {/* 5 Glowing 3D Recessed White-Gold Targets */}
                {[24, 39.5, 55, 70.5, 86].map((cx, i) => (
                    <g key={i}>
                        <circle cx={cx} cy="39" r="7.2" fill="#020617" stroke="#b45309" strokeWidth="1" />
                        <circle cx={cx} cy="39" r="5.8" fill={`url(#cs-tgt-${uid})`} stroke="#fef08a" strokeWidth="1.1" />
                        <circle cx={cx - 1.5} cy="37" r="1.6" fill="#ffffff" opacity="0.95" />
                    </g>
                ))}
                {/* Diagonal Crystal Glass Sheen */}
                <path d="M15 17 L64 17 L34 61 L15 61 Z" fill={`url(#cs-sheen-${uid})`} />
                {/* Brushed Gold Support Neck */}
                <path d="M44 68 L66 68 L71 84 L39 84 Z" fill={`url(#cs-frame-${uid})`} />
                <path d="M47 68 L53 68 L51 84 L43 84 Z" fill="#fef9c3" opacity="0.35" />
                {/* 3D Beveled Obsidian Museum Plinth */}
                <polygon points="28,84 82,84 90,91 20,91" fill="#1e293b" />
                <polygon points="20,91 90,91 95,110 15,110" fill="#090d16" stroke="#facc15" strokeOpacity="0.5" strokeWidth="1" />
                <line x1="20" y1="91" x2="90" y2="91" stroke="#fde047" strokeWidth="1.5" />
                <rect x="37" y="95" width="36" height="11" rx="2.5" fill="#1c1917" stroke="#fbbf24" strokeWidth="0.9" />
                <text x="55" y="103" textAnchor="middle" fill="#fde047" fontSize="8" fontWeight="900" fontFamily="ui-monospace, monospace">
                    {label || '10/10'}
                </text>
            </svg>
        );
    }

    if (kind === 'site_record') {
        // 3D Platinum & Electric-Cyan Chronometer Trophy on Obsidian Beveled Plinth
        return (
            <svg width={size} height={Math.round(size * 1.14)} viewBox="0 0 104 118" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`sr-ring-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#f0fdfa" />
                        <stop offset="30%" stopColor="#67e8f9" />
                        <stop offset="68%" stopColor="#0891b2" />
                        <stop offset="100%" stopColor="#1e3a8a" />
                    </linearGradient>
                    <radialGradient id={`sr-dial-${uid}`} cx="38%" cy="32%" r="70%">
                        <stop offset="0%" stopColor="#164e63" />
                        <stop offset="55%" stopColor="#082f49" />
                        <stop offset="100%" stopColor="#020617" />
                    </radialGradient>
                    <linearGradient id={`sr-bolt-${uid}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fef9c3" />
                        <stop offset="55%" stopColor="#facc15" />
                        <stop offset="100%" stopColor="#d97706" />
                    </linearGradient>
                </defs>
                {/* Ambient Halo */}
                <circle cx="52" cy="54" r="38" fill="#06b6d4" fillOpacity="0.14" />
                {/* Crown & Stem */}
                <rect x="44" y="8" width="16" height="7" rx="3" fill={`url(#sr-ring-${uid})`} stroke="#e0f2fe" strokeWidth="0.8" />
                <rect x="48.5" y="15" width="7" height="7" fill="#0e7490" />
                {/* Angled Side Pusher */}
                <rect x="75" y="23" width="9" height="5.5" rx="2" transform="rotate(38 75 23)" fill={`url(#sr-ring-${uid})`} />
                {/* 3D Outer Metallic Case Thickness */}
                <circle cx="53.5" cy="55.5" r="31.5" fill="#0c4a6e" />
                <circle cx="52" cy="54" r="31" fill={`url(#sr-dial-${uid})`} stroke={`url(#sr-ring-${uid})`} strokeWidth="4.4" />
                {/* Inner Precision Tachymeter Ring */}
                <circle cx="52" cy="54" r="24.5" fill="none" stroke="#67e8f9" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="2 3.2" />
                {/* Cardinal Tick Marks */}
                <line x1="52" y1="30" x2="52" y2="34" stroke="#cffafe" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="52" y1="74" x2="52" y2="78" stroke="#cffafe" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="28" y1="54" x2="32" y2="54" stroke="#cffafe" strokeWidth="1.6" strokeLinecap="round" />
                <line x1="72" y1="54" x2="76" y2="54" stroke="#cffafe" strokeWidth="1.6" strokeLinecap="round" />
                {/* Glass Lens Specular Crescent */}
                <path d="M32 42 Q44 28 65 34 Q48 36 35 49 Z" fill="#ffffff" opacity="0.22" />
                {/* Sculpted Gold Speed Lightning */}
                <path d="M55 34 L43 55 L52 55 L48 73 L63 50 L53 50 Z" fill={`url(#sr-bolt-${uid})`} stroke="#fef9c3" strokeWidth="0.7" strokeLinejoin="round" />
                {/* Cradle Stem */}
                <path d="M41 84 L63 84 L67 90 L37 90 Z" fill={`url(#sr-ring-${uid})`} />
                {/* 3D Beveled Obsidian Museum Plinth */}
                <polygon points="28,90 76,90 83,96 21,96" fill="#1e293b" />
                <polygon points="21,96 83,96 88,114 16,114" fill="#090d16" stroke="#22d3ee" strokeOpacity="0.55" strokeWidth="1" />
                <line x1="21" y1="96" x2="83" y2="96" stroke="#67e8f9" strokeWidth="1.5" />
                <rect x="34" y="100" width="36" height="10" rx="2.5" fill="#0f172a" stroke="#22d3ee" strokeWidth="0.8" />
                <text x="52" y="107.5" textAnchor="middle" fill="#67e8f9" fontSize="7.5" fontWeight="900" fontFamily="ui-monospace, monospace">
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

/* ============================================================================
 * 5. 3D STANDING PODIUM MEDAL ON REAL BOTTOM EASEL STAND (Silver #2 / Bronze #3)
 *    Realistic museum display cradle gripping the medal from below + neatly folded
 *    site-colored woven ribbon tucked behind on an obsidian-velvet weighted plinth.
 * ==========================================================================*/
export const StandingPodiumMedalSvg = ({
    rank,
    location = '',
    size = 86,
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
            ? {
                hi: '#fefce8',
                light: '#fde047',
                mid: '#eab308',
                deep: '#854d0e',
                edge: '#713f12',
                rim: '#fef08a',
                text: '#422006',
                claw: '#facc15',
            }
            : rank === 2
                ? {
                    hi: '#ffffff',
                    light: '#f1f5f9',
                    mid: '#cbd5e1',
                    deep: '#64748b',
                    edge: '#334155',
                    rim: '#f8fafc',
                    text: '#0f172a',
                    claw: '#e2e8f0',
                }
                : {
                    hi: '#ffedd5',
                    light: '#fdba74',
                    mid: '#d97706',
                    deep: '#7c2d12',
                    edge: '#431407',
                    rim: '#fed7aa',
                    text: '#431407',
                    claw: '#f59e0b',
                };

    const locLow = location.toLowerCase();
    const ribbon = locLow.includes('meribel') || locLow.includes('méribel')
        ? { main: '#0369a1', dark: '#0c4a6e', stripe: '#7dd3fc', edge: '#e0f2fe' }
        : locLow.includes('home')
            ? { main: '#0f766e', dark: '#134e4a', stripe: '#fde68a', edge: '#ccfbf1' }
            : { main: '#047857', dark: '#064e3b', stripe: '#facc15', edge: '#d1fae5' };

    return (
        <svg
            width={size}
            height={Math.round(size * 1.18)}
            viewBox="0 0 100 118"
            fill="none"
            className={className}
            aria-hidden="true"
        >
            <defs>
                {/* Brushed Bullion Metal Face */}
                <linearGradient id={`sm-face-${uid}`} x1="0.15" y1="0" x2="0.85" y2="1">
                    <stop offset="0%" stopColor={metal.hi} />
                    <stop offset="28%" stopColor={metal.light} />
                    <stop offset="62%" stopColor={metal.mid} />
                    <stop offset="100%" stopColor={metal.deep} />
                </linearGradient>
                {/* Recessed Inner Coin Dish */}
                <radialGradient id={`sm-dish-${uid}`} cx="38%" cy="30%" r="68%">
                    <stop offset="0%" stopColor={metal.hi} stopOpacity="0.95" />
                    <stop offset="48%" stopColor={metal.mid} stopOpacity="0.95" />
                    <stop offset="100%" stopColor={metal.deep} />
                </radialGradient>
                {/* 3D Easel Velvet Backplate */}
                <linearGradient id={`sm-easel-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#1e293b" />
                    <stop offset="50%" stopColor="#0f172a" />
                    <stop offset="100%" stopColor="#020617" />
                </linearGradient>
                {/* Specular Coin Glare */}
                <linearGradient id={`sm-glare-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.65" />
                    <stop offset="40%" stopColor="#ffffff" stopOpacity="0.08" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
                {/* Plinth Metal Trim */}
                <linearGradient id={`sm-trim-${uid}`} x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor={metal.deep} />
                    <stop offset="50%" stopColor={metal.hi} />
                    <stop offset="100%" stopColor={metal.deep} />
                </linearGradient>
            </defs>

            {/* 1. Rear Angled Museum Velvet Easel Support (gives realistic standing depth) */}
            <path
                d="M36 22 L64 22 L73 96 L27 96 Z"
                fill={`url(#sm-easel-${uid})`}
                stroke="#334155"
                strokeOpacity="0.6"
                strokeWidth="1"
            />
            {/* Subtle Rear Easel Prop Leg Shadow */}
            <path d="M46 18 L54 18 L57 96 L43 96 Z" fill="#020617" opacity="0.55" />

            {/* 2. Neatly Folded Woven Site Ribbon Draped Behind Medal on the Stand */}
            {/* Left Fold */}
            <path d="M27 16 L45 14 L50 66 L26 60 Z" fill={ribbon.dark} />
            <path d="M29 18 L43 16 L47 56 L29 52 Z" fill={ribbon.main} />
            <path d="M35 17 L38.5 16.5 L42 54 L38.5 53 Z" fill={ribbon.stripe} opacity="0.9" />
            {/* Right Fold */}
            <path d="M73 16 L55 14 L50 66 L74 60 Z" fill={ribbon.main} />
            <path d="M71 18 L57 16 L53 56 L71 52 Z" fill={ribbon.dark} opacity="0.5" />
            <path d="M61.5 17 L65 16.5 L61.5 53 L58 54 Z" fill={ribbon.stripe} opacity="0.9" />
            {/* Top Ribbon Fold Crease Highlight */}
            <path d="M28 16 Q50 11 72 16" stroke={ribbon.edge} strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round" />

            {/* Metallic Ribbon Loop Bail at Top of Medal */}
            <rect x="43" y="25" width="14" height="7" rx="2.5" fill={`url(#sm-face-${uid})`} stroke={metal.rim} strokeWidth="0.9" />

            {/* 3. Struck 3D Bullion Medal Disc (with 3D coin thickness rim) */}
            {/* 3D Side Thickness Cylinder */}
            <ellipse cx="52" cy="61" rx="29" ry="29" fill={metal.edge} />
            <ellipse cx="50.8" cy="60.4" rx="29" ry="29" fill={metal.deep} />
            {/* Main Outer Bevel Coin Face */}
            <circle cx="50" cy="59" r="28.5" fill={`url(#sm-face-${uid})`} stroke={metal.rim} strokeWidth="1.8" />
            {/* Fluted Milled Inner Ring */}
            <circle cx="50" cy="59" r="23.5" fill={`url(#sm-dish-${uid})`} stroke={metal.edge} strokeOpacity="0.55" strokeWidth="1.2" />
            <circle cx="50" cy="59" r="21.5" fill="none" stroke={metal.hi} strokeOpacity="0.5" strokeWidth="0.8" strokeDasharray="2.5 2" />

            {/* Sculpted Embossed Laurel Wreath Arcs */}
            <path
                d="M35 71 C29 63, 30 51, 37 44"
                stroke={metal.deep}
                strokeWidth="2.4"
                strokeLinecap="round"
                opacity="0.55"
            />
            <path
                d="M65 71 C71 63, 70 51, 63 44"
                stroke={metal.deep}
                strokeWidth="2.4"
                strokeLinecap="round"
                opacity="0.55"
            />
            <path
                d="M34.5 70 C29 62.5, 30 51, 36.5 44.5"
                stroke={metal.hi}
                strokeWidth="1.1"
                strokeLinecap="round"
                opacity="0.7"
            />
            <path
                d="M65.5 70 C71 62.5, 70 51, 63.5 44.5"
                stroke={metal.hi}
                strokeWidth="1.1"
                strokeLinecap="round"
                opacity="0.7"
            />
            {/* Top Micro Star Crest */}
            <polygon
                points="50,37.5 51.3,40.3 54.4,40.7 52.1,42.7 52.7,45.7 50,44.2 47.3,45.7 47.9,42.7 45.6,40.7 48.7,40.3"
                fill={metal.hi}
                stroke={metal.deep}
                strokeWidth="0.5"
            />

            {/* Diagonal Specular Metallic Glint */}
            <path d="M28 46 Q42 30 67 39 Q46 43 31 58 Z" fill={`url(#sm-glare-${uid})`} />

            {/* Bold 3D Embossed Rank Numeral */}
            <text
                x="50.8"
                y="69.8"
                textAnchor="middle"
                fill={metal.hi}
                fillOpacity="0.65"
                fontSize="26"
                fontWeight="900"
                fontFamily="system-ui, sans-serif"
            >
                {rank}
            </text>
            <text
                x="50"
                y="69"
                textAnchor="middle"
                fill={metal.text}
                fontSize="26"
                fontWeight="900"
                fontFamily="system-ui, sans-serif"
            >
                {rank}
            </text>

            {/* 4. REALISTIC 3D BOTTOM CRADLE STAND / PRONGS (Holding the Medal from Below) */}
            {/* Curved Metal Cradle Arms Gripping Lower Rim of Coin */}
            <path
                d="M31 82 Q36 89 44 91 L44 96 Q33 93 28 84 Z"
                fill={`url(#sm-trim-${uid})`}
                stroke={metal.hi}
                strokeOpacity="0.6"
                strokeWidth="0.6"
            />
            <path
                d="M69 82 Q64 89 56 91 L56 96 Q67 93 72 84 Z"
                fill={`url(#sm-trim-${uid})`}
                stroke={metal.hi}
                strokeOpacity="0.6"
                strokeWidth="0.6"
            />
            {/* Front Center Stabilizer Lip */}
            <rect x="42" y="88" width="16" height="6" rx="2" fill={`url(#sm-face-${uid})`} stroke={metal.rim} strokeWidth="0.7" />

            {/* 5. Weighted 3D Beveled Obsidian Museum Pedestal Plinth (Flush on Glass Shelf at y=114) */}
            {/* Top Angled Deck */}
            <polygon points="22,94 78,94 86,100 14,100" fill="#1e293b" />
            <polygon points="26,95 74,95 80,99 20,99" fill="#0f172a" />
            {/* Front Beveled Face */}
            <polygon
                points="14,100 86,100 90,114 10,114"
                fill="#070a12"
                stroke={metal.claw}
                strokeOpacity="0.45"
                strokeWidth="0.9"
            />
            {/* Razor Metallic Bevel Highlight Along Front Top Edge */}
            <line x1="14" y1="100" x2="86" y2="100" stroke={`url(#sm-trim-${uid})`} strokeWidth="1.6" />
            {/* Recessed Micro Location Color Accent Bar on Front Base */}
            <rect x="35" y="104.5" width="30" height="5" rx="2" fill={ribbon.main} stroke={ribbon.stripe} strokeWidth="0.7" />
        </svg>
    );
};

/* ============================================================================
 * 6. ULTRA-STYLISH 3D PRESTIGE BIATHLON LEADER BIB (Yellow · Violet · Red)
 *    Museum-grade Coupe du Monde sleeveless race chasuble inside a dark beveled
 *    shadow-box display frame with brushed brass corner pins, realistic fabric
 *    drape folds, breathable micro-mesh, speed chevrons & chest number plate.
 * ==========================================================================*/
export const PrestigeBiathlonBibSvg = ({
    kind,
    countLabel = '1',
    size = 124,
    className = '',
}: {
    kind: 'bib_yellow' | 'bib_violet' | 'bib_red';
    countLabel?: string;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');

    const theme =
        kind === 'bib_yellow'
            ? {
                fabricHi: '#fef08a',
                fabricMid: '#facc15',
                fabricDeep: '#ca8a04',
                fabricFold: '#a16207',
                chevron: '#fde047',
                chevronAccent: '#0f172a',
                collar: '#1e293b',
                collarTrim: '#fef9c3',
                frameRim: '#facc15',
                frameGlow: '#fde047',
                plateAccent: '#eab308',
                plateText: '#0f172a',
                emblemTitle: 'WORLD LEADER',
            }
            : kind === 'bib_violet'
                ? {
                    fabricHi: '#c084fc',
                    fabricMid: '#9333ea',
                    fabricDeep: '#581c87',
                    fabricFold: '#3b0764',
                    chevron: '#e9d5ff',
                    chevronAccent: '#3b0764',
                    collar: '#1e1b4b',
                    collarTrim: '#e9d5ff',
                    frameRim: '#a855f7',
                    frameGlow: '#d8b4fe',
                    plateAccent: '#9333ea',
                    plateText: '#2e1065',
                    emblemTitle: 'SITE LEADER',
                }
                : {
                    fabricHi: '#fb7185',
                    fabricMid: '#e11d48',
                    fabricDeep: '#881337',
                    fabricFold: '#4c0519',
                    chevron: '#fecdd3',
                    chevronAccent: '#4c0519',
                    collar: '#1f0710',
                    collarTrim: '#fecdd3',
                    frameRim: '#f43f5e',
                    frameGlow: '#fda4af',
                    plateAccent: '#e11d48',
                    plateText: '#4c0519',
                    emblemTitle: 'DISC. LEADER',
                };

    return (
        <svg
            width={size}
            height={Math.round(size * 1.18)}
            viewBox="0 0 130 154"
            fill="none"
            className={className}
            aria-hidden="true"
        >
            <defs>
                {/* Brushed Dark Luxury Frame Bevel */}
                <linearGradient id={`pb-frame-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#3f3f46" />
                    <stop offset="30%" stopColor="#18181b" />
                    <stop offset="70%" stopColor="#09090b" />
                    <stop offset="100%" stopColor="#27272a" />
                </linearGradient>
                {/* Inner Recessed Museum Velvet Backing */}
                <radialGradient id={`pb-velvet-${uid}`} cx="50%" cy="32%" r="72%">
                    <stop offset="0%" stopColor="#1e293b" />
                    <stop offset="60%" stopColor="#0b101d" />
                    <stop offset="100%" stopColor="#020617" />
                </radialGradient>
                {/* 3D Draped Technical Fabric Gradient */}
                <linearGradient id={`pb-fab-${uid}`} x1="0" y1="0" x2="1" y2="0.15">
                    <stop offset="0%" stopColor={theme.fabricDeep} />
                    <stop offset="18%" stopColor={theme.fabricMid} />
                    <stop offset="38%" stopColor={theme.fabricHi} />
                    <stop offset="56%" stopColor={theme.fabricMid} />
                    <stop offset="82%" stopColor={theme.fabricDeep} />
                    <stop offset="100%" stopColor={theme.fabricFold} />
                </linearGradient>
                {/* Vertical Drape Shading Overlay */}
                <linearGradient id={`pb-vshade-${uid}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
                    <stop offset="48%" stopColor="#000000" stopOpacity="0" />
                    <stop offset="100%" stopColor="#000000" stopOpacity="0.32" />
                </linearGradient>
                {/* Diagonal Museum Glass Reflection */}
                <linearGradient id={`pb-glass-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                    <stop offset="30%" stopColor="#ffffff" stopOpacity="0.06" />
                    <stop offset="52%" stopColor="#ffffff" stopOpacity="0" />
                    <stop offset="82%" stopColor="#ffffff" stopOpacity="0.09" />
                    <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
                </linearGradient>
                {/* Breathable Sports Mesh Micro-Dot Pattern */}
                <pattern id={`pb-mesh-${uid}`} width="4" height="4" patternUnits="userSpaceOnUse">
                    <circle cx="1.5" cy="1.5" r="0.55" fill="#000000" fillOpacity="0.14" />
                </pattern>
                <clipPath id={`pb-bibclip-${uid}`}>
                    <path d="M40 24 L51 24 C54 35, 76 35, 79 24 L90 24 L103 34 C96 44, 94 56, 97 68 L94 122 Q65 127 36 122 L33 68 C36 56, 34 44, 27 34 Z" />
                </clipPath>
            </defs>

            {/* 1. 3D Luxury Shadow-Box Frame */}
            {/* Outer Bevel Box */}
            <rect x="6" y="6" width="118" height="142" rx="12" fill={`url(#pb-frame-${uid})`} stroke={theme.frameRim} strokeOpacity="0.65" strokeWidth="1.8" />
            {/* Inner Gold/Accent Hairline Fillet */}
            <rect x="12" y="12" width="106" height="130" rx="8" fill={`url(#pb-velvet-${uid})`} stroke={theme.frameGlow} strokeOpacity="0.35" strokeWidth="1" />
            {/* 4 Corner Brushed-Metal Museum Pins */}
            {[
                [16, 16],
                [114, 16],
                [16, 138],
                [114, 138],
            ].map(([cx, cy], idx) => (
                <circle key={idx} cx={cx} cy={cy} r="1.8" fill={theme.frameGlow} opacity="0.7" />
            ))}

            {/* Soft Overhead Gallery Spotlight Wash Inside Frame */}
            <ellipse cx="65" cy="36" rx="44" ry="30" fill={theme.frameRim} opacity="0.16" />

            {/* Drop Shadow Cast by Draped Jersey onto Velvet Backboard */}
            <path
                d="M42 28 L53 28 C56 39, 78 39, 81 28 L92 28 L105 38 C98 48, 96 60, 99 72 L96 125 Q67 130 38 125 L35 72 C38 60, 36 48, 29 38 Z"
                fill="#000000"
                opacity="0.6"
            />

            {/* Side Elastic Biathlon Bib Straps (Authentic Competition Detail!) */}
            <rect x="27" y="79" width="10" height="4.5" rx="1.5" fill="#1e293b" stroke={theme.frameGlow} strokeOpacity="0.5" strokeWidth="0.6" />
            <rect x="93" y="79" width="10" height="4.5" rx="1.5" fill="#1e293b" stroke={theme.frameGlow} strokeOpacity="0.5" strokeWidth="0.6" />
            <rect x="28" y="96" width="9" height="4.5" rx="1.5" fill="#1e293b" stroke={theme.frameGlow} strokeOpacity="0.5" strokeWidth="0.6" />
            <rect x="93" y="96" width="9" height="4.5" rx="1.5" fill="#1e293b" stroke={theme.frameGlow} strokeOpacity="0.5" strokeWidth="0.6" />

            {/* 2. Authentic Sleeveless Biathlon Competition Bib */}
            <g clipPath={`url(#pb-bibclip-${uid})`}>
                {/* Main 3D Draped Fabric */}
                <rect x="24" y="20" width="82" height="112" fill={`url(#pb-fab-${uid})`} />
                {/* Dynamic World Cup Diagonal Speed Chevrons */}
                <polygon points="24,102 65,86 106,102 106,112 65,96 24,112" fill={theme.chevronAccent} opacity="0.22" />
                <polygon points="24,112 65,96 106,112 106,117 65,101 24,117" fill={theme.chevron} opacity="0.45" />
                {/* Shoulder Accent Stripes */}
                <path d="M35 23 L48 42 L43 44 L30 25 Z" fill={theme.chevron} opacity="0.45" />
                <path d="M95 23 L82 42 L87 44 L100 25 Z" fill={theme.chevron} opacity="0.45" />
                {/* Micro-Perforated Technical Mesh Texture */}
                <rect x="24" y="20" width="82" height="112" fill={`url(#pb-mesh-${uid})`} />
                {/* Soft Vertical Fabric Drape Creases */}
                <path d="M46 32 Q44 76 47 124" stroke="#000000" strokeOpacity="0.16" strokeWidth="2.6" />
                <path d="M84 32 Q86 76 83 124" stroke="#000000" strokeOpacity="0.18" strokeWidth="2.6" />
                <path d="M58 34 Q57 74 59 124" stroke="#ffffff" strokeOpacity="0.16" strokeWidth="2" />
                {/* Vertical Lighting Gradient */}
                <rect x="24" y="20" width="82" height="112" fill={`url(#pb-vshade-${uid})`} />
            </g>

            {/* Crisp Stitched Bib Outline & Ribbed Collar Trim */}
            <path
                d="M40 24 L51 24 C54 35, 76 35, 79 24 L90 24 L103 34 C96 44, 94 56, 97 68 L94 122 Q65 127 36 122 L33 68 C36 56, 34 44, 27 34 Z"
                fill="none"
                stroke={theme.collarTrim}
                strokeOpacity="0.7"
                strokeWidth="1.2"
                strokeLinejoin="round"
            />
            {/* Sculpted Dark Athletic Neckline Ribbing */}
            <path
                d="M50 24 C53 36.5, 77 36.5, 80 24"
                fill="none"
                stroke={theme.collar}
                strokeWidth="3.6"
                strokeLinecap="round"
            />
            <path
                d="M51 24.2 C54 35.2, 76 35.2, 79 24.2"
                fill="none"
                stroke={theme.collarTrim}
                strokeOpacity="0.8"
                strokeWidth="0.9"
            />

            {/* 3. Crisp World Cup Chest Number Plate (Official Biathlon Panel) */}
            <rect
                x="41"
                y="49"
                width="48"
                height="44"
                rx="5"
                fill="#ffffff"
                fillOpacity="0.95"
                stroke={theme.collar}
                strokeOpacity="0.28"
                strokeWidth="1"
            />
            {/* Top Header Band on Chest Plate with 5 Micro Targets */}
            <rect x="41" y="49" width="48" height="10" rx="4" fill={theme.collar} />
            <rect x="41" y="55" width="48" height="4" fill={theme.collar} />
            {[51, 58, 65, 72, 79].map((cx, i) => (
                <circle key={i} cx={cx} cy="54" r="1.8" fill={theme.frameGlow} />
            ))}
            {/* Bold Competition Count Numeral */}
            <text
                x="65"
                y="80.5"
                textAnchor="middle"
                fill={theme.plateText}
                fontSize={countLabel.length > 3 ? '18' : '22'}
                fontWeight="900"
                fontFamily="ui-monospace, system-ui, sans-serif"
                letterSpacing="-0.5"
            >
                {countLabel}
            </text>
            {/* Tiny Leader Category Micro-Stripe */}
            <rect x="46" y="85.5" width="38" height="4.5" rx="1.5" fill={theme.plateAccent} opacity="0.22" />
            <text
                x="65"
                y="89"
                textAnchor="middle"
                fill={theme.plateText}
                fontSize="4.6"
                fontWeight="900"
                letterSpacing="0.8"
                fontFamily="system-ui, sans-serif"
            >
                {theme.emblemTitle}
            </text>

            {/* Top Center Prestige Micro-Emblem Above Plate */}
            {kind === 'bib_yellow' && (
                <path
                    d="M59 44 L61 39.5 L65 42 L69 39.5 L71 44 Z"
                    fill="#0f172a"
                    stroke="#fef9c3"
                    strokeWidth="0.6"
                />
            )}
            {kind === 'bib_violet' && (
                <polygon
                    points="65,38.5 68.5,42 65,45.5 61.5,42"
                    fill="#fef9c3"
                    stroke="#2e1065"
                    strokeWidth="0.7"
                />
            )}
            {kind === 'bib_red' && (
                <g>
                    <circle cx="65" cy="42" r="3.4" fill="none" stroke="#ffffff" strokeWidth="0.9" />
                    <circle cx="65" cy="42" r="1.2" fill="#fef08a" />
                </g>
            )}

            {/* 4. Museum Glass Diagonal Glare Across Entire Frame */}
            <path d="M13 13 L82 13 L35 141 L13 141 Z" fill={`url(#pb-glass-${uid})`} />

            {/* 5. Bottom Recessed Engraved Brass Accent Bar on Frame Rim */}
            <rect x="44" y="135" width="42" height="6" rx="2" fill="#09090b" stroke={theme.frameRim} strokeWidth="0.9" />
            <line x1="50" y1="138" x2="80" y2="138" stroke={theme.frameGlow} strokeWidth="1.2" strokeLinecap="round" opacity="0.85" />
        </svg>
    );
};

/* ============================================================================
 * 7. DIFFERENTIATED 3D RECORD TROPHIES (Course · Ski · Fastest Lap)
 *    Distinct 3D sculptural silhouette per record type, color-keyed by site
 *    (Méribel Glacier-Blue · Le Home Lagoon-Teal · Feucherolles Emerald-Gold),
 *    discipline crystal gem (Sprint / Poursuite / Individuel), and active vs
 *    historic prestige patina.
 * ==========================================================================*/
export const SiteRecordTrophySvg = ({
    kind,
    location = 'Feucherolles',
    discipline = 'sprint',
    isActive = true,
    size = 92,
    className = '',
}: {
    kind: 'course' | 'ski' | 'lap';
    location?: string;
    discipline?: string;
    isActive?: boolean;
    size?: number;
    className?: string;
}) => {
    const uid = useId().replace(/:/g, '');
    const locLow = (location || '').toLowerCase();
    const isMeribel = locLow.includes('meribel') || locLow.includes('méribel');
    const isLeHome = locLow.includes('home');

    // Site-specific metallic & crystal color palette
    const site = isMeribel
        ? {
            hi: '#e0f2fe',
            bright: '#38bdf8',
            mid: '#0284c7',
            deep: '#0c4a6e',
            glow: '#7dd3fc',
            accent: '#bae6fd',
        }
        : isLeHome
            ? {
                hi: '#ccfbf1',
                bright: '#2dd4bf',
                mid: '#0d9488',
                deep: '#134e4a',
                glow: '#5eead4',
                accent: '#fde68a',
            }
            : {
                hi: '#d1fae5',
                bright: '#34d399',
                mid: '#059669',
                deep: '#064e3b',
                glow: '#6ee7b7',
                accent: '#fde047',
            };

    // Discipline crystal gem & micro code
    const disc =
        discipline === 'individual'
            ? { gem: '#f59e0b', gemHi: '#fef3c7', code: 'IND' }
            : discipline === 'pursuit'
                ? { gem: '#a855f7', gemHi: '#f3e8ff', code: 'PRS' }
                : { gem: '#3b82f6', gemHi: '#dbeafe', code: 'SPR' };

    const plinthLip = isActive ? '#fde047' : site.bright;
    const plinthBorder = isActive ? '#facc15' : site.mid;
    const codeLabel = kind === 'lap' ? 'TOUR' : `${kind === 'ski' ? 'SKI' : 'CHR'}·${disc.code}`;

    // Shared 3D Beveled Museum Plinth (aligned cleanly to bottom y=120 for flush shelf resting)
    const renderPlinth = () => (
        <g>
            {/* Top Deck */}
            <polygon points="26,95 84,95 92,102 18,102" fill="#1e293b" />
            {/* Front Beveled Obsidian Face */}
            <polygon
                points="18,102 92,102 97,120 13,120"
                fill="#070a12"
                stroke={plinthBorder}
                strokeOpacity={isActive ? '0.65' : '0.45'}
                strokeWidth="1"
            />
            {/* Front Edge Specular Trim (Bright Gold for Active Record, Site Tone for Historic) */}
            <line x1="18" y1="102" x2="92" y2="102" stroke={plinthLip} strokeWidth={isActive ? '1.8' : '1.4'} />

            {/* Subtle Site Micro-Crest on Left of Plinth */}
            {isMeribel ? (
                <path d="M22 114 L26 107 L29 111 L32 106 L36 114 Z" fill={site.bright} opacity="0.85" />
            ) : isLeHome ? (
                <path d="M22 112 Q26 107 30 111 T37 110" stroke={site.bright} strokeWidth="1.6" strokeLinecap="round" fill="none" />
            ) : (
                <path d="M24 114 L29 107 L34 114 M26.5 111 L29 108 L31.5 111" stroke={site.bright} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            )}

            {/* Center Engraved Micro Tag */}
            <rect x="39" y="106" width="32" height="10" rx="2.5" fill="#0f172a" stroke={site.bright} strokeOpacity="0.6" strokeWidth="0.75" />
            <text
                x="55"
                y="113.3"
                textAnchor="middle"
                fill={isActive ? '#fef08a' : site.hi}
                fontSize="6.4"
                fontWeight="900"
                fontFamily="ui-monospace, monospace"
                letterSpacing="0.2"
            >
                {codeLabel}
            </text>

            {/* Right Faceted Discipline Crystal Gem */}
            <circle cx="81" cy="111" r="4" fill={disc.gem} stroke={disc.gemHi} strokeWidth="0.85" />
            <circle cx="79.8" cy="109.7" r="1.2" fill="#ffffff" opacity="0.9" />
        </g>
    );

    // Subtle Active Crown-Star Glint at Very Top
    const renderActiveSpark = (cy: number) =>
        isActive ? (
            <g>
                <polygon
                    points={`55,${cy - 5} 56.4,${cy - 1.4} 60,${cy} 56.4,${cy + 1.4} 55,${cy + 5} 53.6,${cy + 1.4} 50,${cy} 53.6,${cy - 1.4}`}
                    fill="#fef9c3"
                    stroke="#f59e0b"
                    strokeWidth="0.5"
                />
            </g>
        ) : null;

    if (kind === 'ski') {
        // =========================================================================
        // RECORD TEMPS DE SKI : 3D Sculpted Crystal Twin Ski-Blade Speed Obelisk
        // =========================================================================
        return (
            <svg width={size} height={Math.round(size * 1.15)} viewBox="0 0 110 126" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`rski-l-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="28%" stopColor={site.hi} />
                        <stop offset="68%" stopColor={site.bright} />
                        <stop offset="100%" stopColor={site.deep} />
                    </linearGradient>
                    <linearGradient id={`rski-r-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor={site.bright} />
                        <stop offset="55%" stopColor={site.mid} />
                        <stop offset="100%" stopColor="#020617" />
                    </linearGradient>
                    <linearGradient id={`rski-gold-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef9c3" />
                        <stop offset="48%" stopColor="#facc15" />
                        <stop offset="100%" stopColor="#a16207" />
                    </linearGradient>
                </defs>
                {/* Ambient Speed Aura */}
                <ellipse cx="55" cy="52" rx="34" ry="38" fill={site.bright} fillOpacity={isActive ? '0.16' : '0.09'} />

                {/* Kinetic Wind-Trail Ribbons Sweeping Behind the Blades */}
                <path d="M22 72 Q36 52 54 16 Q42 54 32 76 Z" fill={site.glow} opacity="0.28" />
                <path d="M88 68 Q74 48 60 22 Q70 50 78 73 Z" fill={site.accent} opacity="0.24" />

                {/* Left Swept 3D Faceted Crystal Ski-Blade */}
                <path d="M41 88 C36 62, 37 36, 48 13 C52 10, 56 12, 55 18 C49 40, 49 64, 52 88 Z" fill={`url(#rski-l-${uid})`} stroke={site.hi} strokeWidth="0.9" />
                <path d="M47 16 C43 38, 43 62, 46 88 L52 88 C49 64, 49 40, 55 18 Z" fill={`url(#rski-r-${uid})`} opacity="0.72" />

                {/* Right Twin 3D Faceted Crystal Ski-Blade (Offset in Dynamic Parallel Carve) */}
                <path d="M56 88 C55 62, 58 38, 70 19 C74 16, 77 18, 75 24 C67 44, 65 65, 67 88 Z" fill={`url(#rski-l-${uid})`} stroke={site.hi} strokeWidth="0.9" />
                <path d="M70 22 C63 42, 62 64, 64 88 L67 88 C65 65, 67 44, 75 24 Z" fill={`url(#rski-r-${uid})`} opacity="0.78" />

                {/* Central Luminous Speed Crest Chevron */}
                <path d="M43 58 L56 42 L69 55 L56 51 Z" fill={`url(#rski-gold-${uid})`} stroke="#fef9c3" strokeWidth="0.6" />
                <path d="M46 69 L56 56 L66 66 L56 63 Z" fill={site.hi} opacity="0.88" />

                {/* Sculpted Metallic Binding Cradle Collar */}
                <path d="M36 86 L74 86 L77 95 L33 95 Z" fill={isActive ? `url(#rski-gold-${uid})` : `url(#rski-r-${uid})`} stroke={site.hi} strokeOpacity="0.6" strokeWidth="0.8" />
                <line x1="38" y1="88.5" x2="72" y2="88.5" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1" />

                {renderActiveSpark(7)}
                {renderPlinth()}
            </svg>
        );
    }

    if (kind === 'lap') {
        // =========================================================================
        // RECORD DU TOUR LE PLUS RAPIDE : 3D Orbital Track-Loop + Supersonic Flash
        // =========================================================================
        return (
            <svg width={size} height={Math.round(size * 1.15)} viewBox="0 0 110 126" fill="none" className={className} aria-hidden="true">
                <defs>
                    <linearGradient id={`rlap-ring-${uid}`} x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="28%" stopColor={site.hi} />
                        <stop offset="65%" stopColor={site.bright} />
                        <stop offset="100%" stopColor={site.deep} />
                    </linearGradient>
                    <linearGradient id={`rlap-bolt-${uid}`} x1="0" y1="0" x2="0.8" y2="1">
                        <stop offset="0%" stopColor="#ffffff" />
                        <stop offset="26%" stopColor="#fef08a" />
                        <stop offset="62%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#92400e" />
                    </linearGradient>
                    <radialGradient id={`rlap-core-${uid}`} cx="42%" cy="35%" r="65%">
                        <stop offset="0%" stopColor={site.mid} stopOpacity="0.55" />
                        <stop offset="65%" stopColor="#0f172a" stopOpacity="0.92" />
                        <stop offset="100%" stopColor="#020617" />
                    </radialGradient>
                </defs>
                {/* Ambient Velocity Halo */}
                <circle cx="55" cy="52" r="36" fill={site.bright} fillOpacity={isActive ? '0.17' : '0.09'} />

                {/* 3D Depth Shadow of Orbital Track Ring */}
                <circle cx="56.8" cy="53.5" r="30.5" fill="none" stroke={site.deep} strokeWidth="7.5" />
                {/* Dark Translucent Inner Core */}
                <circle cx="55" cy="52" r="27" fill={`url(#rlap-core-${uid})`} />
                {/* Beveled 3D Circular Track Loop */}
                <circle cx="55" cy="52" r="30" fill="none" stroke={`url(#rlap-ring-${uid})`} strokeWidth="6.5" />
                {/* Inner High-Speed Dashed Track Lane */}
                <circle cx="55" cy="52" r="22.5" fill="none" stroke={site.hi} strokeOpacity="0.55" strokeWidth="1.3" strokeDasharray="5 3" />
                {/* Dynamic Orbiting Arrowhead on Upper-Right Track Arc */}
                <polygon points="81,34 89,40 80,45" fill={site.hi} stroke={site.deep} strokeWidth="0.6" />

                {/* Piercing 3D Faceted Supersonic Lightning Bolt Breaking Out of the Ring */}
                <path
                    d="M65 14 L38 55 L53 55 L44 84 L74 44 L58 44 Z"
                    fill={`url(#rlap-bolt-${uid})`}
                    stroke="#fef9c3"
                    strokeWidth="1"
                    strokeLinejoin="round"
                />
                {/* Bolt Facet Highlight Ridge */}
                <path d="M63 17 L41 53 L54 53 L56 44 Z" fill="#ffffff" opacity="0.34" />

                {/* Tapered Pedestal Neck */}
                <path d="M44 82 L66 82 L71 95 L39 95 Z" fill={`url(#rlap-ring-${uid})`} stroke={site.hi} strokeOpacity="0.45" strokeWidth="0.7" />

                {renderActiveSpark(8)}
                {renderPlinth()}
            </svg>
        );
    }

    // =========================================================================
    // RECORD CHRONO GLOBAL (COURSE) : 3D Luxury Grand Chronometer Trophy
    // =========================================================================
    return (
        <svg width={size} height={Math.round(size * 1.15)} viewBox="0 0 110 126" fill="none" className={className} aria-hidden="true">
            <defs>
                <linearGradient id={`rcrs-bezel-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#ffffff" />
                    <stop offset="26%" stopColor={isActive ? '#fef08a' : site.hi} />
                    <stop offset="60%" stopColor={site.bright} />
                    <stop offset="100%" stopColor={site.deep} />
                </linearGradient>
                <radialGradient id={`rcrs-dial-${uid}`} cx="38%" cy="32%" r="72%">
                    <stop offset="0%" stopColor={site.deep} />
                    <stop offset="58%" stopColor="#081426" />
                    <stop offset="100%" stopColor="#020617" />
                </radialGradient>
                <linearGradient id={`rcrs-wing-${uid}`} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#fef9c3" />
                    <stop offset="50%" stopColor="#facc15" />
                    <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
            </defs>
            {/* Ambient Prestige Glow */}
            <circle cx="55" cy="56" r="38" fill={site.bright} fillOpacity={isActive ? '0.18' : '0.10'} />

            {/* Sculpted Twin Victory Wings Cradling the Chronometer */}
            <path d="M23 56 C16 68, 22 83, 38 89 L42 84 C30 79, 25 69, 29 58 Z" fill={`url(#rcrs-wing-${uid})`} stroke="#fef9c3" strokeOpacity="0.6" strokeWidth="0.6" />
            <path d="M87 56 C94 68, 88 83, 72 89 L68 84 C80 79, 85 69, 81 58 Z" fill={`url(#rcrs-wing-${uid})`} stroke="#fef9c3" strokeOpacity="0.6" strokeWidth="0.6" />

            {/* Top Crown Pusher & Angled Split-Time Pusher */}
            <rect x="46.5" y="13" width="17" height="7" rx="3" fill={`url(#rcrs-bezel-${uid})`} stroke="#ffffff" strokeOpacity="0.65" strokeWidth="0.7" />
            <rect x="51.5" y="20" width="7" height="6" fill={site.mid} />
            <rect x="78" y="27" width="9" height="5.5" rx="2" transform="rotate(38 78 27)" fill={`url(#rcrs-bezel-${uid})`} />
            <rect x="23" y="31" width="9" height="5.5" rx="2" transform="rotate(-38 23 31)" fill={`url(#rcrs-bezel-${uid})`} />

            {/* 3D Side Case Thickness */}
            <circle cx="56.6" cy="57.6" r="30.5" fill={site.deep} />
            {/* Main Beveled Metallic Chronometer Case */}
            <circle cx="55" cy="56" r="30" fill={`url(#rcrs-dial-${uid})`} stroke={`url(#rcrs-bezel-${uid})`} strokeWidth="4.4" />
            {/* Precision Tachymeter Ring */}
            <circle cx="55" cy="56" r="23.5" fill="none" stroke={site.glow} strokeOpacity="0.5" strokeWidth="1.2" strokeDasharray="2 3" />

            {/* Cardinal Dial Ticks */}
            <line x1="55" y1="33" x2="55" y2="37.5" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
            <line x1="55" y1="74.5" x2="55" y2="79" stroke={site.hi} strokeWidth="1.6" strokeLinecap="round" />
            <line x1="32" y1="56" x2="36.5" y2="56" stroke={site.hi} strokeWidth="1.6" strokeLinecap="round" />
            <line x1="73.5" y1="56" x2="78" y2="56" stroke={site.hi} strokeWidth="1.6" strokeLinecap="round" />

            {/* Glass Lens Specular Crescent */}
            <path d="M35 44 Q48 30 68 36 Q51 38 38 51 Z" fill="#ffffff" opacity="0.22" />

            {/* Precision Chrono Sweep Hands + Center Pin */}
            <line x1="55" y1="56" x2="55" y2="39" stroke={site.hi} strokeWidth="2.2" strokeLinecap="round" />
            <line x1="55" y1="56" x2="68" y2="47" stroke="#fde047" strokeWidth="2" strokeLinecap="round" />
            <circle cx="55" cy="56" r="3.4" fill="#fde047" stroke="#ffffff" strokeWidth="0.9" />

            {/* Pedestal Stem */}
            <path d="M43 86 L67 86 L72 95 L38 95 Z" fill={`url(#rcrs-bezel-${uid})`} />

            {renderActiveSpark(7)}
            {renderPlinth()}
        </svg>
    );
};

