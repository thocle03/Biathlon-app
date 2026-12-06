import { useEffect } from 'react';
import { db } from '../db/db';
import { getCachedAiAnalysis } from '../utils/aiEngine';

/**
 * Runs once on page load / reload.
 * Checks the database signature against localStorage and ONLY recalculates AI
 * predictions if new events or race results have been entered.
 */
export const AiCacheSync = () => {
    useEffect(() => {
        let cancelled = false;
        const sync = async () => {
            try {
                const [competitors, events, races] = await Promise.all([
                    db.competitors.toArray(),
                    db.events.toArray(),
                    db.races.toArray(),
                ]);
                if (cancelled || events.length === 0) return;
                const result = getCachedAiAnalysis(competitors, events, races);
                if (!result.fromCache) {
                    console.log('[Biathlon AI] Nouvelles données détectées : prédictions IA recalculées et mises en cache.');
                }
            } catch (err) {
                console.error('[Biathlon AI] Erreur lors de la vérification du cache IA:', err);
            }
        };
        sync();
        return () => {
            cancelled = true;
        };
    }, []);

    return null;
};

