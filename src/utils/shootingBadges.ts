import type { Competitor, ShootingContest, ShootingMatch } from '../db/db';
import { computeShootingGlobalStats } from './shootingStats';
import { getFirstName } from './formatName';

export type SniperBadgeTier = 'locked' | 'bronze' | 'gold' | 'legend';

export interface SniperBadgeDef {
    id: string;
    title: string;
    emoji: string;
    description: string;
    category: 'weapon' | 'clutch' | 'domination' | 'endurance';
    tiers: [
        { tier: 'bronze'; threshold: number; label: string },
        { tier: 'gold'; threshold: number; label: string },
        { tier: 'legend'; threshold: number; label: string }
    ];
}

export interface AthleteSniperBadge {
    def: SniperBadgeDef;
    tier: SniperBadgeTier;
    value: number;
    valueLabel: string;
    nextTier: 'bronze' | 'gold' | 'legend' | null;
    nextLabel: string | null;
    progressPct: number;
}

export interface AthleteSniperBadgeProfile {
    competitorId: number;
    firstName: string;
    badges: AthleteSniperBadge[];
    unlockedCount: number;
    legendCount: number;
    goldCount: number;
    bronzeCount: number;
    score: number;
}

export const SNIPER_BADGE_DEFS: SniperBadgeDef[] = [
    {
        id: 'rifle_king',
        title: 'Roi de la Carabine',
        emoji: '🎯',
        description: 'Remporter des matchs ou tournois au tir à la carabine.',
        category: 'weapon',
        tiers: [
            { tier: 'bronze', threshold: 3, label: '3 victoires en match Carabine' },
            { tier: 'gold', threshold: 10, label: '10 victoires en match Carabine' },
            { tier: 'legend', threshold: 25, label: '25 victoires en match Carabine' },
        ],
    },
    {
        id: 'pistol_ace',
        title: 'As du Pistolet',
        emoji: '🔫',
        description: 'Dominer les duels et tournois au pistolet.',
        category: 'weapon',
        tiers: [
            { tier: 'bronze', threshold: 3, label: '3 victoires en match Pistolet' },
            { tier: 'gold', threshold: 10, label: '10 victoires en match Pistolet' },
            { tier: 'legend', threshold: 25, label: '25 victoires en match Pistolet' },
        ],
    },
    {
        id: 'tournament_champ',
        title: 'Champion du Stand',
        emoji: '🏆',
        description: 'Soulever le trophée de champion sur un concours de tir.',
        category: 'domination',
        tiers: [
            { tier: 'bronze', threshold: 1, label: '1 titre remporté' },
            { tier: 'gold', threshold: 3, label: '3 titres remportés' },
            { tier: 'legend', threshold: 6, label: '6 titres remportés' },
        ],
    },
    {
        id: 'finals_lord',
        title: 'Seigneur des Finales',
        emoji: '👑',
        description: 'Gagner en phase finale à élimination directe (Quarts, Demies ou Finale).',
        category: 'domination',
        tiers: [
            { tier: 'bronze', threshold: 2, label: '2 victoires en phase KO' },
            { tier: 'gold', threshold: 6, label: '6 victoires en phase KO' },
            { tier: 'legend', threshold: 14, label: '14 victoires en phase KO' },
        ],
    },
    {
        id: 'podium_hunter',
        title: 'Habitué du Podium',
        emoji: '🥉',
        description: 'Monter sur le podium (Top 3) des concours de tir.',
        category: 'domination',
        tiers: [
            { tier: 'bronze', threshold: 2, label: '2 podiums en concours de tir' },
            { tier: 'gold', threshold: 5, label: '5 podiums en concours de tir' },
            { tier: 'legend', threshold: 10, label: '10 podiums en concours de tir' },
        ],
    },
    {
        id: 'ten_shots_ace',
        title: 'Spécialiste 10 Tirs',
        emoji: '⚡',
        description: 'Enchaîner les victoires sur le format rapide 10 tirs.',
        category: 'clutch',
        tiers: [
            { tier: 'bronze', threshold: 3, label: '3 victoires en 10 tirs' },
            { tier: 'gold', threshold: 10, label: '10 victoires en 10 tirs' },
            { tier: 'legend', threshold: 25, label: '25 victoires en 10 tirs' },
        ],
    },
    {
        id: 'unbeaten_streak',
        title: 'Série d’Invincibilité',
        emoji: '🔥',
        description: 'Enchaîner les victoires consécutives en duels/triels de tir.',
        category: 'domination',
        tiers: [
            { tier: 'bronze', threshold: 3, label: '3 victoires d’affilée' },
            { tier: 'gold', threshold: 6, label: '6 victoires d’affilée' },
            { tier: 'legend', threshold: 10, label: '10 victoires d’affilée' },
        ],
    },
    {
        id: 'elo_titan',
        title: 'Sniper Élite (Elo)',
        emoji: '💎',
        description: 'Gravir les paliers (+250 Elo) du classement Elo Sniper.',
        category: 'domination',
        tiers: [
            { tier: 'bronze', threshold: 1250, label: 'Palier Argent — Elo ≥ 1250' },
            { tier: 'gold', threshold: 1500, label: 'Palier Or — Elo ≥ 1500' },
            { tier: 'legend', threshold: 1750, label: 'Palier Platine — Elo ≥ 1750' },
        ],
    },
    {
        id: 'duel_killer',
        title: 'Machine à Victoires',
        emoji: '💥',
        description: 'Cumuler un maximum de victoires en duels et triels.',
        category: 'endurance',
        tiers: [
            { tier: 'bronze', threshold: 5, label: '5 victoires en match' },
            { tier: 'gold', threshold: 15, label: '15 victoires en match' },
            { tier: 'legend', threshold: 35, label: '35 victoires en match' },
        ],
    },
    {
        id: 'range_veteran',
        title: 'Vétéran du Stand',
        emoji: '🎖️',
        description: 'Multiplier les duels et triels disputés en concours de tir.',
        category: 'endurance',
        tiers: [
            { tier: 'bronze', threshold: 5, label: '5 matchs disputés' },
            { tier: 'gold', threshold: 15, label: '15 matchs disputés' },
            { tier: 'legend', threshold: 35, label: '35 matchs disputés' },
        ],
    },
];

function evaluateTier(
    def: SniperBadgeDef,
    value: number,
    valueLabel: string
): AthleteSniperBadge {
    const [b, g, l] = def.tiers;
    let tier: SniperBadgeTier = 'locked';
    let nextTier: 'bronze' | 'gold' | 'legend' | null = 'bronze';
    let nextLabel: string | null = b.label;
    let progressPct = Math.min(100, Math.round((value / Math.max(1, b.threshold)) * 100));

    if (value >= l.threshold) {
        tier = 'legend';
        nextTier = null;
        nextLabel = null;
        progressPct = 100;
    } else if (value >= g.threshold) {
        tier = 'gold';
        nextTier = 'legend';
        nextLabel = l.label;
        progressPct = Math.min(100, Math.round(((value - g.threshold) / Math.max(1, l.threshold - g.threshold)) * 100));
    } else if (value >= b.threshold) {
        tier = 'bronze';
        nextTier = 'gold';
        nextLabel = g.label;
        progressPct = Math.min(100, Math.round(((value - b.threshold) / Math.max(1, g.threshold - b.threshold)) * 100));
    }

    return {
        def,
        tier,
        value,
        valueLabel,
        nextTier,
        nextLabel,
        progressPct: Math.max(0, progressPct),
    };
}

export function computeShootingBadges(
    competitors: Competitor[],
    contests: ShootingContest[],
    matches: ShootingMatch[]
): AthleteSniperBadgeProfile[] {
    const globalStats = computeShootingGlobalStats(competitors, contests, matches, {
        weapon: 'all',
        year: 'all',
    });
    const statsByComp = new Map(globalStats.rankings.map(r => [r.competitorId, r]));
    const contestById = new Map(contests.map(c => [c.id!, c]));

    // Sort finished non-relay matches chronologically for streaks & detailed flags
    const finishedMatches = matches
        .filter(m => m.status === 'finished' && m.stage !== 'relay')
        .sort((a, b) => {
            const ca = contestById.get(a.contestId);
            const cb = contestById.get(b.contestId);
            const da = ca ? new Date(ca.date).getTime() : 0;
            const db = cb ? new Date(cb.date).getTime() : 0;
            if (da !== db) return da - db;
            return (a.roundNumber - b.roundNumber) || ((a.id || 0) - (b.id || 0));
        });

    interface DetailedCounters {
        rifleWins: number;
        pistolWins: number;
        koWins: number;
        zeroSpareWins: number;
        clutchSpareWins: number;
        curStreak: number;
        bestStreak: number;
        matchesPlayed: number;
        totalHits: number;
    }

    const counters = new Map<number, DetailedCounters>();
    const getC = (id: number): DetailedCounters => {
        let c = counters.get(id);
        if (!c) {
            c = {
                rifleWins: 0,
                pistolWins: 0,
                koWins: 0,
                zeroSpareWins: 0,
                clutchSpareWins: 0,
                curStreak: 0,
                bestStreak: 0,
                matchesPlayed: 0,
                totalHits: 0,
            };
            counters.set(id, c);
        }
        return c;
    };

    const koStages = new Set(['round_of_16', 'quarter', 'semi', 'third_place', 'final']);

    for (const m of finishedMatches) {
        const contest = contestById.get(m.contestId);
        if (!contest) continue;
        for (const p of m.participants) {
            const c = getC(p.competitorId);
            c.matchesPlayed++;
            c.totalHits += p.totalHits || 0;
            const isWin = m.winnerId === p.competitorId || p.rank === 1;
            const hasDetailedScore = p.series.some(s => s.hits > 0 || s.spares > 0);
            if (isWin) {
                if (contest.weapon === 'rifle') c.rifleWins++;
                else c.pistolWins++;

                if (koStages.has(m.stage)) c.koWins++;

                if (hasDetailedScore) {
                    if ((p.totalSpares || 0) === 0 && (p.totalHits || 0) > 0) {
                        c.zeroSpareWins++;
                    } else if ((p.totalSpares || 0) >= 1) {
                        c.clutchSpareWins++;
                    }
                }

                c.curStreak++;
                if (c.curStreak > c.bestStreak) c.bestStreak = c.curStreak;
            } else {
                c.curStreak = 0;
            }
        }
    }

    const activeIds = new Set<number>([...statsByComp.keys(), ...counters.keys()]);
    const compMap = new Map(competitors.map(c => [c.id!, c]));

    const profiles: AthleteSniperBadgeProfile[] = [];
    for (const cid of activeIds) {
        const comp = compMap.get(cid);
        if (!comp) continue;
        const st = statsByComp.get(cid);
        const ct = getC(cid);

        const titles = st?.titles || 0;
        const podiums = st?.podiums || 0;
        const tenWins = st?.byShots[10]?.wins || 0;
        const elo = st ? Math.round(st.elo) : 0;
        const totalWins = st?.matchWins || 0;
        const matchesPlayed = Math.max(ct.matchesPlayed, st?.matchesPlayed || 0);
        const bestStreak = Math.max(ct.bestStreak, st?.bestWinStreak || 0);

        const badges: AthleteSniperBadge[] = [
            evaluateTier(SNIPER_BADGE_DEFS[0], st?.rifleWins ?? ct.rifleWins, `${st?.rifleWins ?? ct.rifleWins} V Carabine`),
            evaluateTier(SNIPER_BADGE_DEFS[1], st?.pistolWins ?? ct.pistolWins, `${st?.pistolWins ?? ct.pistolWins} V Pistolet`),
            evaluateTier(SNIPER_BADGE_DEFS[2], titles, `${titles} titre${titles > 1 ? 's' : ''}`),
            evaluateTier(SNIPER_BADGE_DEFS[3], st?.koWins ?? ct.koWins, `${st?.koWins ?? ct.koWins} V en KO`),
            evaluateTier(SNIPER_BADGE_DEFS[4], podiums, `${podiums} podium${podiums > 1 ? 's' : ''}`),
            evaluateTier(SNIPER_BADGE_DEFS[5], tenWins, `${tenWins} V en 10 tirs`),
            evaluateTier(SNIPER_BADGE_DEFS[6], bestStreak, `Série max ${bestStreak}`),
            evaluateTier(SNIPER_BADGE_DEFS[7], elo, elo > 0 ? `Elo ${elo}` : 'Non classé'),
            evaluateTier(SNIPER_BADGE_DEFS[8], totalWins, `${totalWins} victoire${totalWins > 1 ? 's' : ''}`),
            evaluateTier(SNIPER_BADGE_DEFS[9], matchesPlayed, `${matchesPlayed} matchs`),
        ];

        const legendCount = badges.filter(b => b.tier === 'legend').length;
        const goldCount = badges.filter(b => b.tier === 'gold').length;
        const bronzeCount = badges.filter(b => b.tier === 'bronze').length;
        const unlockedCount = legendCount + goldCount + bronzeCount;
        const score = legendCount * 5 + goldCount * 3 + bronzeCount;

        profiles.push({
            competitorId: cid,
            firstName: getFirstName(comp.name) || comp.name,
            badges,
            unlockedCount,
            legendCount,
            goldCount,
            bronzeCount,
            score,
        });
    }

    return profiles.sort((a, b) => b.score - a.score || b.unlockedCount - a.unlockedCount || a.firstName.localeCompare(b.firstName));
}

