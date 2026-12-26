import type { NavigateFunction } from 'react-router-dom';

/**
 * Steps back exactly ONE page in browser/app history when available,
 * falling back cleanly to `fallback` if the user opened a deep link directly.
 */
export function goBack(navigate: NavigateFunction, fallback = '/') {
    const idx =
        typeof window !== 'undefined'
            ? (window.history.state as { idx?: number } | null)?.idx
            : undefined;
    if (typeof idx === 'number' && idx > 0) {
        navigate(-1);
    } else {
        navigate(fallback);
    }
}
