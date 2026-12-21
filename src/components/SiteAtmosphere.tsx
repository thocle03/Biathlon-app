import { useEffect, useState } from 'react';
import { useLocation } from '../context/LocationContext';

const ATMOSPHERE_KEY = 'biathlon_atmosphere_enabled_v1';

export function useAtmosphereEnabled(): [boolean, () => void] {
    const [enabled, setEnabled] = useState<boolean>(() => {
        try {
            const raw = localStorage.getItem(ATMOSPHERE_KEY);
            return raw === null ? true : raw === 'true';
        } catch {
            return true;
        }
    });

    useEffect(() => {
        const sync = () => {
            try {
                const raw = localStorage.getItem(ATMOSPHERE_KEY);
                setEnabled(raw === null ? true : raw === 'true');
            } catch {
                // ignore
            }
        };
        window.addEventListener('biathlon-atmosphere-toggle', sync);
        return () => window.removeEventListener('biathlon-atmosphere-toggle', sync);
    }, []);

    const toggle = () => {
        setEnabled(prev => {
            const next = !prev;
            try {
                localStorage.setItem(ATMOSPHERE_KEY, String(next));
                window.dispatchEvent(new CustomEvent('biathlon-atmosphere-toggle'));
            } catch {
                // ignore
            }
            return next;
        });
    };

    return [enabled, toggle];
}

// Deterministic snowflake/particle seeds so there are zero layout shifts or re-renders
const PARTICLES = Array.from({ length: 28 }, (_, i) => ({
    id: i,
    left: ((i * 37 + 11) % 98) + 1,
    size: 2.5 + ((i * 13) % 4),
    duration: 9 + ((i * 7) % 10),
    delay: -((i * 1.37) % 14),
    opacity: 0.22 + (((i * 19) % 45) / 100),
    drift: ((i % 2 === 0 ? 1 : -1) * (14 + ((i * 11) % 24))),
}));

/**
 * Dynamic Site-Aware Background Atmosphere:
 * - Meribel: Glacier mountain lighting + soft falling snow
 * - Le Home: Coastal ocean/golden-dune sunset aura + subtle warm shimmer
 * - Feucherolles / Other: Midnight alpine biathlon stadium floodlight glow
 */
export const SiteAtmosphere = ({ enabled }: { enabled: boolean }) => {
    const { location } = useLocation();
    if (!enabled) return null;

    const isMeribel = location === 'Meribel';
    const isLeHome = location === 'Le Home';

    return (
        <div className="pointer-events-none fixed inset-0 z-[1] overflow-hidden" aria-hidden="true">
            <style>{`
                @keyframes biathlonSnowFall {
                    0% { transform: translate3d(0, -8vh, 0); }
                    50% { transform: translate3d(var(--drift), 48vh, 0); }
                    100% { transform: translate3d(0, 108vh, 0); }
                }
                @keyframes biathlonSandFloat {
                    0% { transform: translate3d(-4vw, 0, 0); opacity: 0.1; }
                    50% { transform: translate3d(6vw, -22px, 0); opacity: 0.45; }
                    100% { transform: translate3d(-4vw, 0, 0); opacity: 0.1; }
                }
            `}</style>

            {isMeribel ? (
                <>
                    {/* Glacial Mountain Ambient Lighting */}
                    <div className="absolute -top-32 left-1/4 w-[36rem] h-[22rem] rounded-full bg-cyan-400/15 blur-[110px]" />
                    <div className="absolute bottom-0 right-1/5 w-[32rem] h-[20rem] rounded-full bg-sky-500/12 blur-[110px]" />
                    {/* Soft Falling Snowflakes */}
                    {PARTICLES.map(p => (
                        <span
                            key={p.id}
                            style={{
                                left: `${p.left}%`,
                                width: `${p.size}px`,
                                height: `${p.size}px`,
                                opacity: p.opacity,
                                ['--drift' as string]: `${p.drift}px`,
                                animation: `biathlonSnowFall ${p.duration}s linear ${p.delay}s infinite`,
                            }}
                            className="absolute top-0 rounded-full bg-white shadow-[0_0_8px_rgba(186,230,253,0.9)]"
                        />
                    ))}
                </>
            ) : isLeHome ? (
                <>
                    {/* Coastal Ocean & Golden Dunes Sunset Aura */}
                    <div className="absolute -top-28 right-1/4 w-[38rem] h-[22rem] rounded-full bg-amber-400/14 blur-[115px]" />
                    <div className="absolute -bottom-24 left-1/5 w-[36rem] h-[22rem] rounded-full bg-teal-400/14 blur-[115px]" />
                    {PARTICLES.slice(0, 14).map(p => (
                        <span
                            key={p.id}
                            style={{
                                left: `${p.left}%`,
                                top: `${15 + ((p.id * 29) % 75)}%`,
                                width: `${p.size}px`,
                                height: `${p.size}px`,
                                animation: `biathlonSandFloat ${p.duration + 4}s ease-in-out ${p.delay}s infinite`,
                            }}
                            className="absolute rounded-full bg-amber-200/70 shadow-[0_0_10px_rgba(251,191,36,0.5)]"
                        />
                    ))}
                </>
            ) : (
                <>
                    {/* Classic Feucherolles Midnight Biathlon Stadium Floodlights */}
                    <div className="absolute -top-32 left-1/3 w-[36rem] h-[20rem] rounded-full bg-blue-500/12 blur-[115px]" />
                    <div className="absolute bottom-0 right-1/4 w-[30rem] h-[18rem] rounded-full bg-emerald-500/10 blur-[115px]" />
                </>
            )}
        </div>
    );
};

