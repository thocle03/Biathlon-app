import { useEffect, useRef, useState } from 'react';

interface AnimatedNumberProps {
    value: number;
    durationMs?: number;
    decimals?: number;
    prefix?: string;
    suffix?: string;
    className?: string;
}

export const AnimatedNumber = ({
    value,
    durationMs = 650,
    decimals = 0,
    prefix = '',
    suffix = '',
    className,
}: AnimatedNumberProps) => {
    const [display, setDisplay] = useState(value);
    const prevRef = useRef<number>(0);

    useEffect(() => {
        if (!Number.isFinite(value)) return;
        const prefersReduced =
            typeof window !== 'undefined' &&
            window.matchMedia &&
            window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced) {
            setDisplay(value);
            prevRef.current = value;
            return;
        }

        const startVal = prevRef.current;
        const diff = value - startVal;
        if (Math.abs(diff) < 0.001) {
            setDisplay(value);
            return;
        }

        let rafId = 0;
        const startTime = performance.now();

        const tick = (now: number) => {
            const elapsed = now - startTime;
            const t = Math.min(1, elapsed / durationMs);
            // Ease-out cubic
            const eased = 1 - Math.pow(1 - t, 3);
            setDisplay(startVal + diff * eased);
            if (t < 1) {
                rafId = requestAnimationFrame(tick);
            } else {
                prevRef.current = value;
                setDisplay(value);
            }
        };

        rafId = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(rafId);
    }, [value, durationMs]);

    const formatted =
        decimals > 0
            ? display.toFixed(decimals)
            : Math.round(display).toLocaleString('fr-FR');

    return (
        <span className={className}>
            {prefix}
            {formatted}
            {suffix}
        </span>
    );
};

