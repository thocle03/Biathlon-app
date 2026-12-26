import type {
    Competitor,
    ShootingContest,
    ShootingFormat,
    ShootingMatch,
    ShootingMatchParticipant,
    ShootingSeriesScore,
    ShootingStage,
    ShootingWeapon,
} from '../db/db';
import { getFirstName } from './formatName';

// ============================================================================
// CONSTANTS & LABELS
// ============================================================================

export const SHOOTING_WEAPON_META: Record<
    ShootingWeapon,
    { label: string; short: string; emoji: string; badgeClass: string; accentColor: string }
> = {
    rifle: {
        label: 'Carabine',
        short: 'Carabine',
        emoji: '🎯',
        badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
        accentColor: 'cyan',
    },
    pistol: {
        label: 'Pistolet',
        short: 'Pistolet',
        emoji: '🔫',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
        accentColor: 'amber',
    },
};

export const SHOOTING_FORMAT_META: Record<
    ShootingFormat,
    { label: string; short: string; description: string; badgeClass: string }
> = {
    poules_ko: {
        label: 'Poules + Phase Finale',
        short: 'Poules + KO',
        description: 'Phase de poules équilibrées puis Quarts / Demies / Finale avec têtes de série.',
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    },
    bracket: {
        label: 'Tableau Élimination Directe',
        short: 'Tableau KO',
        description: 'Arbre à élimination directe (Quarts, Demies, Petite Finale, Finale).',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    },
    league: {
        label: 'Championnat (Toutes rondes)',
        short: 'Championnat',
        description: 'Tout le monde s’affronte en poule unique ; le classement final désigne le champion.',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    },
    duels: {
        label: 'Session de Duels / Triels',
        short: 'Duels Libres',
        description: 'Enchaînez librement des duels à 2 ou triels à 3 tireurs à la carte.',
        badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    },
    relay: {
        label: 'Relais Tir par Équipes',
        short: 'Relais Équipes',
        description: 'Affrontement par équipes (2 ou 3 équipes) sur des séries de 5 cibles.',
        badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
    },
};

export const SHOOTING_PRESTIGE_LEVELS: {
    level: number;
    label: string;
    stars: string;
    points: number[];
    colorClass: string;
}[] = [
    {
        level: 0,
        label: 'Amical / Entraînement',
        stars: 'Amical',
        points: [],
        colorClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
    },
    {
        level: 1,
        label: 'Tournoi Local',
        stars: '★',
        points: [15, 10, 7, 4, 2],
        colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    },
    {
        level: 2,
        label: 'Open Régional',
        stars: '★★',
        points: [30, 22, 16, 10, 6, 3],
        colorClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    },
    {
        level: 3,
        label: 'Coupe des Copains',
        stars: '★★★',
        points: [60, 45, 32, 22, 15, 10, 6, 3],
        colorClass: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    },
    {
        level: 4,
        label: 'Masters / Grand Chelem',
        stars: '★★★★',
        points: [120, 90, 65, 45, 30, 20, 12, 8],
        colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    },
    {
        level: 5,
        label: 'Championnat Suprême',
        stars: '★★★★★',
        points: [200, 150, 110, 80, 55, 40, 25, 15, 10, 5],
        colorClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/45',
    },
];

export function getPrestigeMeta(level: number) {
    return SHOOTING_PRESTIGE_LEVELS.find(p => p.level === level) || SHOOTING_PRESTIGE_LEVELS[0];
}

export function getPrestigeEloMultiplier(level: number): number {
    if (level <= 0) return 0.8;
    if (level === 1) return 1.0;
    if (level === 2) return 1.15;
    if (level === 3) return 1.3;
    if (level === 4) return 1.45;
    return 1.65;
}

export function getStageEloMultiplier(stage: ShootingStage): number {
    if (stage === 'final') return 1.45;
    if (stage === 'semi' || stage === 'third_place') return 1.25;
    if (stage === 'quarter' || stage === 'round_of_16') return 1.15;
    return 1.0;
}

export function getShootingContestPoints(_prestige: number, _rank: number): number {
    return 0; // Pure Elo system — legacy prestige points disabled
}

// ============================================================================
// SERIES & MATCH HELPERS
// ============================================================================

export function createDefaultSeries(shotsPerMatch: number): ShootingSeriesScore[] {
    const count = Math.max(1, Math.round(shotsPerMatch / 5));
    return Array.from({ length: count }, () => ({ hits: 5, spares: 0 }));
}

export function createMatchParticipant(competitorId: number, shotsPerMatch: number, teamId?: number): ShootingMatchParticipant {
    const series = createDefaultSeries(shotsPerMatch);
    return {
        competitorId,
        teamId,
        series,
        totalHits: series.reduce((s, x) => s + x.hits, 0),
        totalSpares: series.reduce((s, x) => s + x.spares, 0),
    };
}

export function recomputeParticipantTotals(p: ShootingMatchParticipant): ShootingMatchParticipant {
    const totalHits = p.series.reduce((s, x) => s + x.hits, 0);
    const totalSpares = p.series.reduce((s, x) => s + x.spares, 0);
    return { ...p, totalHits, totalSpares };
}

export function autoRankParticipants(participants: ShootingMatchParticipant[]): ShootingMatchParticipant[] {
    const updated = participants.map(recomputeParticipantTotals);
    const sorted = [...updated].sort((a, b) => {
        if (b.totalHits !== a.totalHits) return b.totalHits - a.totalHits;
        if (a.totalSpares !== b.totalSpares) return a.totalSpares - b.totalSpares;
        if (a.timeMs && b.timeMs && a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
        return 0;
    });
    const rankById = new Map<number, number>();
    sorted.forEach((p, idx) => {
        rankById.set(p.teamId ?? p.competitorId, idx + 1);
    });
    return updated.map(p => ({
        ...p,
        rank: rankById.get(p.teamId ?? p.competitorId) || 1,
    }));
}

export function computeShotAccuracy(totalHits: number, totalSpares: number): number {
    const fired = totalHits + totalSpares;
    if (fired <= 0) return 0;
    return (totalHits / fired) * 100;
}

// ============================================================================
// POOL & CONTEST STANDINGS
// ============================================================================

export interface PoolStandingRow {
    competitorId: number;
    played: number;
    wins: number;
    seconds: number;
    losses: number;
    poolPoints: number; // 3 pts win, 1 pt 2nd in 3-player match, 0 loss
    totalHits: number;
    totalSpares: number;
    seriesCount: number;
    perfectSeries: number;
    avgSparesPerSeries: number;
    accuracy: number;
}

export function computePoolStandings(
    participantIds: number[],
    matches: ShootingMatch[]
): PoolStandingRow[] {
    const map = new Map<number, PoolStandingRow>();
    participantIds.forEach(cid => {
        map.set(cid, {
            competitorId: cid,
            played: 0,
            wins: 0,
            seconds: 0,
            losses: 0,
            poolPoints: 0,
            totalHits: 0,
            totalSpares: 0,
            seriesCount: 0,
            perfectSeries: 0,
            avgSparesPerSeries: 0,
            accuracy: 0,
        });
    });

    for (const m of matches) {
        if (m.status !== 'finished') continue;
        const nPlayers = m.participants.length;
        for (const p of m.participants) {
            const row = map.get(p.competitorId);
            if (!row) continue;
            row.played++;
            const rank = p.rank || (m.winnerId === p.competitorId ? 1 : nPlayers);
            if (rank === 1) {
                row.wins++;
                row.poolPoints += 3;
            } else if (nPlayers >= 3 && rank === 2) {
                row.seconds++;
                row.poolPoints += 1;
            } else {
                row.losses++;
            }
            row.totalHits += p.totalHits;
            row.totalSpares += p.totalSpares;
            row.seriesCount += p.series.length;
            row.perfectSeries += p.series.filter(s => s.hits === 5 && s.spares === 0).length;
        }
    }

    const rows = Array.from(map.values()).map(r => ({
        ...r,
        avgSparesPerSeries: r.seriesCount > 0 ? r.totalSpares / r.seriesCount : 0,
        accuracy: computeShotAccuracy(r.totalHits, r.totalSpares),
    }));

    // Chronologically ordered finished matches for direct Head-to-Head & Last-Match tie-breakers
    const finishedChrono = matches
        .filter(m => m.status === 'finished' && m.participants.length >= 2)
        .sort((a, b) => (a.roundNumber - b.roundNumber) || ((a.id || 0) - (b.id || 0)));

    const getDirectH2H = (idA: number, idB: number): { winsA: number; winsB: number; lastWinner: number | null } => {
        let winsA = 0;
        let winsB = 0;
        let lastWinner: number | null = null;
        for (const m of finishedChrono) {
            const pA = m.participants.find(p => p.competitorId === idA);
            const pB = m.participants.find(p => p.competitorId === idB);
            if (!pA || !pB) continue;
            const rA = pA.rank || (m.winnerId === idA ? 1 : m.participants.length);
            const rB = pB.rank || (m.winnerId === idB ? 1 : m.participants.length);
            if (rA < rB) {
                winsA++;
                lastWinner = idA;
            } else if (rB < rA) {
                winsB++;
                lastWinner = idB;
            }
        }
        return { winsA, winsB, lastWinner };
    };

    // Precompute mini-group H2H wins for multi-way ties (3+ players tied on same wins)
    const winsGroupMap = new Map<number, number[]>();
    rows.forEach(r => {
        const arr = winsGroupMap.get(r.wins) || [];
        arr.push(r.competitorId);
        winsGroupMap.set(r.wins, arr);
    });
    const miniGroupWins = new Map<number, number>();
    winsGroupMap.forEach(tiedIds => {
        if (tiedIds.length >= 3) {
            const tiedSet = new Set(tiedIds);
            tiedIds.forEach(id => miniGroupWins.set(id, 0));
            for (const m of finishedChrono) {
                const involved = m.participants.filter(p => tiedSet.has(p.competitorId));
                if (involved.length < 2) continue;
                const sortedInv = [...involved].sort(
                    (a, b) => (a.rank || (m.winnerId === a.competitorId ? 1 : 99)) - (b.rank || (m.winnerId === b.competitorId ? 1 : 99))
                );
                const best = sortedInv[0];
                if (best) miniGroupWins.set(best.competitorId, (miniGroupWins.get(best.competitorId) || 0) + 1);
            }
        }
    });

    rows.sort((a, b) => {
        // 1. Most wins first
        if (b.wins !== a.wins) return b.wins - a.wins;
        // 2. For 3-player triels, 2nd places break ties when wins are equal
        if (b.poolPoints !== a.poolPoints) return b.poolPoints - a.poolPoints;
        // 3. Direct Head-to-Head confrontation between the tied players
        const h2h = getDirectH2H(a.competitorId, b.competitorId);
        if (h2h.winsA !== h2h.winsB) return h2h.winsB - h2h.winsA;
        // 4. If still tied in H2H wins (e.g. 1-1 in Aller-Retour), winner of the LAST direct match wins!
        if (h2h.lastWinner !== null) {
            return h2h.lastWinner === a.competitorId ? -1 : 1;
        }
        // 5. Multi-way tie mini-table H2H wins
        const mgA = miniGroupWins.get(a.competitorId) || 0;
        const mgB = miniGroupWins.get(b.competitorId) || 0;
        if (mgA !== mgB) return mgB - mgA;
        // 6. Better win ratio (fewer matches played for same wins)
        const rateA = a.played > 0 ? a.wins / a.played : 0;
        const rateB = b.played > 0 ? b.wins / b.played : 0;
        if (Math.abs(rateB - rateA) > 0.0001) return rateB - rateA;
        return a.competitorId - b.competitorId;
    });

    return rows;
}

export interface ContestStandingRow {
    competitorId: number;
    rank: number;
    prestigePoints: number;
    stageReached: string;
    played: number;
    wins: number;
    losses: number;
    totalHits: number;
    totalSpares: number;
    avgSparesPerSeries: number;
    accuracy: number;
    perfectSeries: number;
    teamName?: string;
}

export function computeContestStandings(
    contest: ShootingContest,
    contestMatches: ShootingMatch[]
): ContestStandingRow[] {
    const finishedMatches = contestMatches.filter(m => m.status === 'finished');
    if (finishedMatches.length === 0) return [];

    // Relay format: rank teams, then award every team member that team's rank & prestige points
    if (contest.format === 'relay' && contest.teams && contest.teams.length > 0) {
        const teamStats = new Map<
            number,
            { teamId: number; name: string; memberIds: number[]; wins: number; played: number; hits: number; spares: number; series: number; perfect: number }
        >();
        contest.teams.forEach(t => {
            teamStats.set(t.id, {
                teamId: t.id,
                name: t.name,
                memberIds: t.memberIds,
                wins: 0,
                played: 0,
                hits: 0,
                spares: 0,
                series: 0,
                perfect: 0,
            });
        });

        for (const m of finishedMatches) {
            const matchTeamAgg = new Map<number, { hits: number; spares: number; series: number; perfect: number; bestRank: number }>();
            for (const p of m.participants) {
                const tid = p.teamId;
                if (tid === undefined) continue;
                const cur = matchTeamAgg.get(tid) || { hits: 0, spares: 0, series: 0, perfect: 0, bestRank: 99 };
                cur.hits += p.totalHits;
                cur.spares += p.totalSpares;
                cur.series += p.series.length;
                cur.perfect += p.series.filter(s => s.hits === 5 && s.spares === 0).length;
                if (p.rank && p.rank < cur.bestRank) cur.bestRank = p.rank;
                matchTeamAgg.set(tid, cur);
            }
            matchTeamAgg.forEach((agg, tid) => {
                const ts = teamStats.get(tid);
                if (!ts) return;
                ts.played++;
                if (m.winnerId === tid || agg.bestRank === 1) ts.wins++;
                ts.hits += agg.hits;
                ts.spares += agg.spares;
                ts.series += agg.series;
                ts.perfect += agg.perfect;
            });
        }

        const sortedTeams = Array.from(teamStats.values()).sort((a, b) => {
            if (b.wins !== a.wins) return b.wins - a.wins;
            if (b.hits !== a.hits) return b.hits - a.hits;
            return a.spares - b.spares;
        });

        const rows: ContestStandingRow[] = [];
        sortedTeams.forEach((t, idx) => {
            const rank = idx + 1;
            const pts = getShootingContestPoints(contest.prestige, rank);
            t.memberIds.forEach(cid => {
                rows.push({
                    competitorId: cid,
                    rank,
                    prestigePoints: pts,
                    stageReached: rank === 1 ? 'Vainqueur Relais' : `${rank}e Relais`,
                    played: t.played,
                    wins: t.wins,
                    losses: Math.max(0, t.played - t.wins),
                    totalHits: t.hits,
                    totalSpares: t.spares,
                    avgSparesPerSeries: t.series > 0 ? t.spares / t.series : 0,
                    accuracy: computeShotAccuracy(t.hits, t.spares),
                    perfectSeries: t.perfect,
                    teamName: t.name,
                });
            });
        });
        return rows;
    }

    // Aggregate individual match metrics across all matches of this contest
    const baseStats = computePoolStandings(contest.participantIds, finishedMatches);
    const baseMap = new Map<number, PoolStandingRow>();
    baseStats.forEach(s => baseMap.set(s.competitorId, s));

    // For KO / Poules+KO, determine final placement from knockout stages first
    const koStages: ShootingStage[] = ['final', 'third_place', 'semi', 'quarter', 'round_of_16'];
    const koMatches = finishedMatches.filter(m => koStages.includes(m.stage));

    if ((contest.format === 'poules_ko' || contest.format === 'bracket') && koMatches.length > 0) {
        // Assign tier priority (lower = better)
        // 1: Final winner, 2: Final loser, 3: 3rd place winner, 4: 3rd place loser, 5: Semi loser (no 3rd match), 6: Quarter loser, 7: R16 loser, 8: Pool eliminated
        const tierMap = new Map<number, { tier: number; label: string }>();

        const setBestTier = (cid: number, tier: number, label: string) => {
            const cur = tierMap.get(cid);
            if (!cur || tier < cur.tier) {
                tierMap.set(cid, { tier, label });
            }
        };

        for (const m of koMatches) {
            const sortedP = [...m.participants].sort((a, b) => (a.rank || 99) - (b.rank || 99));
            const winner = sortedP.find(p => p.competitorId === m.winnerId) || sortedP[0];
            const losers = sortedP.filter(p => p.competitorId !== winner?.competitorId);

            if (m.stage === 'final') {
                if (winner) setBestTier(winner.competitorId, 1, 'Vainqueur');
                losers.forEach(l => setBestTier(l.competitorId, 2, 'Finaliste'));
            } else if (m.stage === 'third_place') {
                if (winner) setBestTier(winner.competitorId, 3, '3e Place');
                losers.forEach(l => setBestTier(l.competitorId, 4, '4e Place'));
            } else if (m.stage === 'semi') {
                if (winner) setBestTier(winner.competitorId, 2.5, 'Qualifié Finale');
                losers.forEach(l => setBestTier(l.competitorId, 5, 'Demi-finaliste'));
            } else if (m.stage === 'quarter') {
                if (winner) setBestTier(winner.competitorId, 5.5, 'Qualifié Demie');
                losers.forEach(l => setBestTier(l.competitorId, 6, 'Quart de finale'));
            } else if (m.stage === 'round_of_16') {
                if (winner) setBestTier(winner.competitorId, 6.5, 'Qualifié Quart');
                losers.forEach(l => setBestTier(l.competitorId, 7, 'Huitième de finale'));
            }
        }

        const ordered = [...contest.participantIds].sort((a, b) => {
            const ta = tierMap.get(a)?.tier ?? 9;
            const tb = tierMap.get(b)?.tier ?? 9;
            if (ta !== tb) return ta - tb;
            const sa = baseMap.get(a);
            const sb = baseMap.get(b);
            if ((sb?.poolPoints || 0) !== (sa?.poolPoints || 0)) return (sb?.poolPoints || 0) - (sa?.poolPoints || 0);
            if ((sb?.wins || 0) !== (sa?.wins || 0)) return (sb?.wins || 0) - (sa?.wins || 0);
            return (sa?.avgSparesPerSeries || 99) - (sb?.avgSparesPerSeries || 99);
        });

        return ordered.map((cid, idx) => {
            const rank = idx + 1;
            const st = baseMap.get(cid);
            return {
                competitorId: cid,
                rank,
                prestigePoints: getShootingContestPoints(contest.prestige, rank),
                stageReached: tierMap.get(cid)?.label || 'Poules',
                played: st?.played || 0,
                wins: st?.wins || 0,
                losses: st?.losses || 0,
                totalHits: st?.totalHits || 0,
                totalSpares: st?.totalSpares || 0,
                avgSparesPerSeries: st?.avgSparesPerSeries || 0,
                accuracy: st?.accuracy || 0,
                perfectSeries: st?.perfectSeries || 0,
            };
        });
    }

    // League / Duels / Pools-in-progress fallback
    return baseStats.map((st, idx) => {
        const rank = idx + 1;
        return {
            competitorId: st.competitorId,
            rank,
            prestigePoints: getShootingContestPoints(contest.prestige, rank),
            stageReached: rank === 1 ? '1er' : `${rank}e`,
            played: st.played,
            wins: st.wins,
            losses: st.losses,
            totalHits: st.totalHits,
            totalSpares: st.totalSpares,
            avgSparesPerSeries: st.avgSparesPerSeries,
            accuracy: st.accuracy,
            perfectSeries: st.perfectSeries,
        };
    });
}

// ============================================================================
// GLOBAL RANKINGS, ELO SNIPER RATING, H2H & RECORDS
// ============================================================================

export interface ShootingGlobalRow {
    competitorId: number;
    firstName: string;
    totalPoints: number; // Legacy field kept at 0 for backward compat
    elo: number;
    eloDeltaFromStart: number; // elo - 1000
    contestsPlayed: number;
    titles: number;
    podiums: number;
    matchesPlayed: number;
    matchWins: number;
    matchLosses: number;
    winRate: number;
    koPlayed: number;
    koWins: number;
    finalsPlayed: number;
    finalsWon: number;
    totalHits: number;
    totalSpares: number;
    seriesCount: number;
    avgSparesPerSeries: number;
    accuracy: number;
    perfectSeries: number;
    perfectSeriesRate: number;
    currentStreak: number;
    bestWinStreak: number;
    rifleWins: number;
    riflePlayed: number;
    pistolWins: number;
    pistolPlayed: number;
    byShots: Record<number, { played: number; wins: number; winRate: number }>;
    byGun: Record<1 | 2 | 3, { played: number; wins: number }>;
}

export interface ShootingGunStatSummary {
    gunNumber: 1 | 2 | 3;
    played: number;
    wins: number;
    winRate: number;
}

export interface ShootingRecordItem {
    id: string;
    title: string;
    subtitle: string;
    value: string;
    competitorId: number;
    firstName: string;
    accent: 'amber' | 'cyan' | 'emerald' | 'rose' | 'purple' | 'yellow';
}

export interface ShootingGlobalAnalytics {
    rankings: ShootingGlobalRow[];
    records: ShootingRecordItem[];
    totalContests: number;
    totalFinishedMatches: number;
    totalTargetsCleared: number;
    totalPerfectSeries: number;
    availableYears: number[];
    availableShotCounts: number[];
    gunStats: ShootingGunStatSummary[];
    eloMap: Map<number, number>; // ONLY contains athletes with >= 1 played match/leg!
}

export interface ContestCompetitorEloDelta {
    competitorId: number;
    eloBefore: number;
    eloAfter: number;
    delta: number;
    isDebut: boolean;
    matchesCounted: number;
}

export interface ContestEloDeltaSummary {
    byCompetitor: Map<number, ContestCompetitorEloDelta>;
    byMatchId: Map<number, Record<number, number>>;
}

export interface ShootingEloTier {
    tierNumber: number;
    label: string;
    shortLabel: string;
    minElo: number;
    maxElo: number | null;
    winMult: number;
    lossMult: number;
    badgeClass: string;
}

export const SHOOTING_ELO_TIERS: ShootingEloTier[] = [
    {
        tierNumber: 0,
        label: 'Recrue (< 1000)',
        shortLabel: 'Recrue',
        minElo: 0,
        maxElo: 999,
        winMult: 1.15,
        lossMult: 0.55,
        badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/35',
    },
    {
        tierNumber: 1,
        label: 'Palier I · Bronze (1000–1249)',
        shortLabel: 'Bronze 1000+',
        minElo: 1000,
        maxElo: 1249,
        winMult: 1.0,
        lossMult: 0.75,
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/35',
    },
    {
        tierNumber: 2,
        label: 'Palier II · Argent (1250–1499)',
        shortLabel: 'Argent 1250+',
        minElo: 1250,
        maxElo: 1499,
        winMult: 0.8,
        lossMult: 0.9,
        badgeClass: 'bg-slate-300/15 text-slate-200 border-slate-300/40',
    },
    {
        tierNumber: 3,
        label: 'Palier III · Or (1500–1749)',
        shortLabel: 'Or 1500+',
        minElo: 1500,
        maxElo: 1749,
        winMult: 0.62,
        lossMult: 1.05,
        badgeClass: 'bg-yellow-500/20 text-yellow-300 border-yellow-400/45',
    },
    {
        tierNumber: 4,
        label: 'Palier IV · Platine (1750–1999)',
        shortLabel: 'Platine 1750+',
        minElo: 1750,
        maxElo: 1999,
        winMult: 0.46,
        lossMult: 1.2,
        badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/45',
    },
    {
        tierNumber: 5,
        label: 'Palier V · Diamant (2000–2249)',
        shortLabel: 'Diamant 2000+',
        minElo: 2000,
        maxElo: 2249,
        winMult: 0.34,
        lossMult: 1.3,
        badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-400/50',
    },
    {
        tierNumber: 6,
        label: 'Palier VI · Légende (2250+)',
        shortLabel: 'Légende 2250+',
        minElo: 2250,
        maxElo: null,
        winMult: 0.25,
        lossMult: 1.4,
        badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-400/55',
    },
];

export function getShootingEloTier(elo: number): ShootingEloTier {
    for (let i = SHOOTING_ELO_TIERS.length - 1; i >= 0; i--) {
        if (elo >= SHOOTING_ELO_TIERS[i].minElo) return SHOOTING_ELO_TIERS[i];
    }
    return SHOOTING_ELO_TIERS[0];
}

/**
 * Helper: applies asymmetric, non-zero-sum Elo update with 250-Elo progression tiers.
 * - Winners gain significantly more than losers lose so every player can climb over time.
 * - Losing against a much higher-rated opponent costs barely anything (-1 to -3).
 * - Every +250 Elo bracket reduces win gains and increases stakes, making top tiers harder to climb.
 * - Players with no prior Elo initialize at 1000 right before their 1st match/leg.
 */
function applyEloStep(
    eloStore: Map<number, number>,
    participants: ShootingMatchParticipant[],
    winnerId: number | undefined,
    prestige: number,
    stage: ShootingStage,
    legScale = 1.0
): Record<number, number> {
    if (participants.length < 2) return {};
    const sortedP = [...participants].sort((a, b) => {
        const ra = a.rank || (winnerId === a.competitorId ? 1 : 99);
        const rb = b.rank || (winnerId === b.competitorId ? 1 : 99);
        return ra - rb;
    });
    const isTriel = sortedP.length >= 3;
    const contextMult = getPrestigeEloMultiplier(prestige) * getStageEloMultiplier(stage) * legScale;
    const kWin = (isTriel ? 42 : 64) * contextMult;
    const kLoss = (isTriel ? 14 : 22) * contextMult;

    // Ensure every participant entering this match has a starting Elo of 1000
    sortedP.forEach(p => {
        if (!eloStore.has(p.competitorId)) eloStore.set(p.competitorId, 1000);
    });

    const deltas: Record<number, number> = {};
    for (let i = 0; i < sortedP.length; i++) {
        for (let j = i + 1; j < sortedP.length; j++) {
            const winId = sortedP[i].competitorId;
            const loseId = sortedP[j].competitorId;
            const rW = eloStore.get(winId) ?? 1000;
            const rL = eloStore.get(loseId) ?? 1000;
            const expectedW = 1 / (1 + Math.pow(10, (rL - rW) / 400));
            const expectedL = 1 - expectedW;

            const winTier = getShootingEloTier(rW);
            const lossTier = getShootingEloTier(rL);

            // Asymmetric gain: generous base + upset bonus, scaled down every +250 Elo tier
            const minGain = legScale < 1 ? 2 : 4;
            const gain = Math.max(
                minGain,
                Math.round(kWin * (0.28 + 0.92 * expectedL) * winTier.winMult)
            );

            // Gentle loss: heavily cushioned when losing as underdog (expectedL^1.35)
            const loss = Math.max(
                1,
                Math.round(kLoss * Math.pow(expectedL, 1.35) * lossTier.lossMult)
            );

            deltas[winId] = (deltas[winId] || 0) + gain;
            deltas[loseId] = (deltas[loseId] || 0) - loss;
        }
    }

    Object.entries(deltas).forEach(([cidStr, d]) => {
        const cid = Number(cidStr);
        eloStore.set(cid, Math.max(600, (eloStore.get(cid) ?? 1000) + d));
    });

    return deltas;
}

/**
 * Replays all shooting contests chronologically (scoped by the target contest's weapon or all)
 * to compute exact live & final Elo gain/loss for every athlete in `targetContestId`,
 * plus the exact Elo delta for every finished match / in-progress BO3-BO5 match!
 */
export function computeContestEloDeltas(
    targetContestId: number,
    allContests: ShootingContest[],
    allMatches: ShootingMatch[]
): ContestEloDeltaSummary {
    const byCompetitor = new Map<number, ContestCompetitorEloDelta>();
    const byMatchId = new Map<number, Record<number, number>>();

    const sortedContests = [...allContests]
        .filter(c => c.id !== undefined)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || (a.id! - b.id!));

    const matchesByContest = new Map<number, ShootingMatch[]>();
    allMatches.forEach(m => {
        const arr = matchesByContest.get(m.contestId) || [];
        arr.push(m);
        matchesByContest.set(m.contestId, arr);
    });

    const eloStore = new Map<number, number>();

    for (const contest of sortedContests) {
        const isTarget = contest.id === targetContestId;
        const cMatches = (matchesByContest.get(contest.id!) || [])
            .slice()
            .sort((a, b) => a.roundNumber - b.roundNumber || ((a.id || 0) - (b.id || 0)));

        const beforeSnapshot = new Map<number, { elo: number; isDebut: boolean }>();
        const contestMatchCounts = new Map<number, number>();

        if (isTarget) {
            contest.participantIds.forEach(cid => {
                const hadElo = eloStore.has(cid);
                beforeSnapshot.set(cid, { elo: eloStore.get(cid) ?? 1000, isDebut: !hadElo });
            });
        }

        if (contest.format !== 'relay') {
            for (const m of cMatches) {
                const hasLegs = m.legs && m.legs.length > 0;
                if (!hasLegs && m.status !== 'finished') continue;
                if (m.participants.length < 2) continue;

                const matchAggDelta: Record<number, number> = {};

                if (hasLegs && m.legs) {
                    const legScale = m.legs.length > 1 || (m.bestOfWinsRequired ?? 1) > 1 ? 0.7 : 1.0;
                    for (const leg of m.legs) {
                        const legDeltas = applyEloStep(
                            eloStore,
                            leg.participants,
                            leg.winnerId,
                            contest.prestige,
                            m.stage,
                            legScale
                        );
                        Object.entries(legDeltas).forEach(([cidStr, d]) => {
                            const cid = Number(cidStr);
                            matchAggDelta[cid] = (matchAggDelta[cid] || 0) + d;
                        });
                    }
                    if (isTarget) {
                        m.participants.forEach(p => {
                            if (!beforeSnapshot.has(p.competitorId)) {
                                beforeSnapshot.set(p.competitorId, { elo: 1000, isDebut: true });
                            }
                            contestMatchCounts.set(p.competitorId, (contestMatchCounts.get(p.competitorId) || 0) + m.legs!.length);
                        });
                    }
                } else {
                    const d = applyEloStep(
                        eloStore,
                        m.participants,
                        m.winnerId,
                        contest.prestige,
                        m.stage,
                        1.0
                    );
                    Object.assign(matchAggDelta, d);
                    if (isTarget) {
                        m.participants.forEach(p => {
                            if (!beforeSnapshot.has(p.competitorId)) {
                                beforeSnapshot.set(p.competitorId, { elo: 1000, isDebut: true });
                            }
                            contestMatchCounts.set(p.competitorId, (contestMatchCounts.get(p.competitorId) || 0) + 1);
                        });
                    }
                }

                if (isTarget && m.id !== undefined && Object.keys(matchAggDelta).length > 0) {
                    byMatchId.set(m.id, matchAggDelta);
                }
            }
        }

        if (isTarget) {
            contestMatchCounts.forEach((cnt, cid) => {
                if (cnt <= 0) return;
                const snap = beforeSnapshot.get(cid) || { elo: 1000, isDebut: true };
                const eloAfter = eloStore.get(cid) ?? 1000;
                byCompetitor.set(cid, {
                    competitorId: cid,
                    eloBefore: snap.elo,
                    eloAfter,
                    delta: eloAfter - snap.elo,
                    isDebut: snap.isDebut,
                    matchesCounted: cnt,
                });
            });
            break;
        }
    }

    return { byCompetitor, byMatchId };
}

export function computeShootingGlobalStats(
    competitors: Competitor[],
    contests: ShootingContest[],
    matches: ShootingMatch[],
    options: { weapon?: 'all' | ShootingWeapon; year?: 'all' | number; shots?: 'all' | number } = {}
): ShootingGlobalAnalytics {
    const { weapon = 'all', year = 'all', shots = 'all' } = options;

    const compMap = new Map<number, string>();
    competitors.forEach(c => {
        if (c.id !== undefined) compMap.set(c.id, getFirstName(c.name) || c.name);
    });

    const availableYears = Array.from(
        new Set(contests.map(c => new Date(c.date).getFullYear()).filter(y => !isNaN(y)))
    ).sort((a, b) => b - a);

    const availableShotCounts = Array.from(
        new Set(contests.map(c => c.shotsPerMatch).filter(s => s > 0))
    ).sort((a, b) => a - b);

    const filteredContests = contests
        .filter(c => {
            if (weapon !== 'all' && c.weapon !== weapon) return false;
            if (year !== 'all' && new Date(c.date).getFullYear() !== year) return false;
            if (shots !== 'all' && c.shotsPerMatch !== shots) return false;
            return true;
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || ((a.id || 0) - (b.id || 0)));

    const contestMap = new Map<number, ShootingContest>();
    filteredContests.forEach(c => {
        if (c.id !== undefined) contestMap.set(c.id, c);
    });

    const matchesByContest = new Map<number, ShootingMatch[]>();
    matches.forEach(m => {
        if (!contestMap.has(m.contestId)) return;
        const arr = matchesByContest.get(m.contestId) || [];
        arr.push(m);
        matchesByContest.set(m.contestId, arr);
    });

    const rowsMap = new Map<number, ShootingGlobalRow>();
    const eloStore = new Map<number, number>();
    const globalGunAgg: Record<1 | 2 | 3, { played: number; wins: number }> = {
        1: { played: 0, wins: 0 },
        2: { played: 0, wins: 0 },
        3: { played: 0, wins: 0 },
    };

    const ensureRow = (cid: number): ShootingGlobalRow => {
        let r = rowsMap.get(cid);
        if (!r) {
            r = {
                competitorId: cid,
                firstName: compMap.get(cid) || 'Inconnu',
                totalPoints: 0,
                elo: 1000,
                eloDeltaFromStart: 0,
                contestsPlayed: 0,
                titles: 0,
                podiums: 0,
                matchesPlayed: 0,
                matchWins: 0,
                matchLosses: 0,
                winRate: 0,
                koPlayed: 0,
                koWins: 0,
                finalsPlayed: 0,
                finalsWon: 0,
                totalHits: 0,
                totalSpares: 0,
                seriesCount: 0,
                avgSparesPerSeries: 0,
                accuracy: 0,
                perfectSeries: 0,
                perfectSeriesRate: 0,
                currentStreak: 0,
                bestWinStreak: 0,
                rifleWins: 0,
                riflePlayed: 0,
                pistolWins: 0,
                pistolPlayed: 0,
                byShots: {},
                byGun: {
                    1: { played: 0, wins: 0 },
                    2: { played: 0, wins: 0 },
                    3: { played: 0, wins: 0 },
                },
            };
            rowsMap.set(cid, r);
        }
        return r;
    };

    let totalFinishedMatches = 0;
    let totalTargetsCleared = 0;
    let totalPerfectSeries = 0;
    const koStages: ShootingStage[] = ['round_of_16', 'quarter', 'semi', 'third_place', 'final'];

    const recordParticipantResult = (
        row: ShootingGlobalRow,
        isWinner: boolean,
        contest: ShootingContest,
        stage: ShootingStage,
        weaponNumber?: 1 | 2 | 3,
        countKoStage = true
    ) => {
        row.matchesPlayed++;
        if (contest.weapon === 'rifle') row.riflePlayed++;
        else row.pistolPlayed++;

        const sKey = contest.shotsPerMatch || 10;
        if (!row.byShots[sKey]) row.byShots[sKey] = { played: 0, wins: 0, winRate: 0 };
        row.byShots[sKey].played++;

        if (weaponNumber === 1 || weaponNumber === 2 || weaponNumber === 3) {
            row.byGun[weaponNumber].played++;
            globalGunAgg[weaponNumber].played++;
            if (isWinner) {
                row.byGun[weaponNumber].wins++;
                globalGunAgg[weaponNumber].wins++;
            }
        }

        if (isWinner) {
            row.matchWins++;
            row.byShots[sKey].wins++;
            if (contest.weapon === 'rifle') row.rifleWins++;
            else row.pistolWins++;
            row.currentStreak++;
            if (row.currentStreak > row.bestWinStreak) row.bestWinStreak = row.currentStreak;
        } else {
            row.matchLosses++;
            row.currentStreak = 0;
        }

        if (countKoStage && koStages.includes(stage)) {
            row.koPlayed++;
            if (isWinner) row.koWins++;
        }
        if (countKoStage && stage === 'final') {
            row.finalsPlayed++;
            if (isWinner) row.finalsWon++;
        }
    };

    // Process contests chronologically so Elo & Streaks evolve realistically
    for (const contest of filteredContests) {
        const cMatches = (matchesByContest.get(contest.id!) || []).sort(
            (a, b) => a.roundNumber - b.roundNumber || ((a.id || 0) - (b.id || 0))
        );
        const standings = computeContestStandings(contest, cMatches);

        // Award titles & podiums ONLY for athletes who actually played in this contest
        const countedContestPlayers = new Set<number>();
        for (const st of standings) {
            if (st.played <= 0) continue;
            const row = ensureRow(st.competitorId);
            if (!countedContestPlayers.has(st.competitorId)) {
                row.contestsPlayed++;
                countedContestPlayers.add(st.competitorId);
            }
            if (contest.status === 'finished') {
                if (st.rank === 1) row.titles++;
                if (st.rank <= 3) row.podiums++;
            }
        }

        const isRelay = contest.format === 'relay';

        for (const m of cMatches) {
            const hasLegs = !isRelay && m.legs && m.legs.length > 0;
            if (!hasLegs && m.status !== 'finished') continue;
            if (m.status === 'finished') totalFinishedMatches++;

            if (isRelay) {
                continue;
            }
            if (m.participants.length < 2) continue;

            if (hasLegs && m.legs) {
                // Multi-leg BO3 / BO5 match: each played leg updates Elo & gun/shots win-rate immediately!
                const legScale = m.legs.length > 1 || (m.bestOfWinsRequired ?? 1) > 1 ? 0.7 : 1.0;
                m.legs.forEach((leg, lIdx) => {
                    applyEloStep(eloStore, leg.participants, leg.winnerId, contest.prestige, m.stage, legScale);
                    leg.participants.forEach(lp => {
                        const row = ensureRow(lp.competitorId);
                        const isW = lp.rank === 1 || leg.winnerId === lp.competitorId;
                        recordParticipantResult(
                            row,
                            isW,
                            contest,
                            m.stage,
                            lp.weaponNumber,
                            m.status === 'finished' && lIdx === m.legs!.length - 1
                        );
                    });
                });
            } else {
                applyEloStep(eloStore, m.participants, m.winnerId, contest.prestige, m.stage, 1.0);
                m.participants.forEach(p => {
                    const row = ensureRow(p.competitorId);
                    const isW = p.rank === 1 || m.winnerId === p.competitorId;
                    recordParticipantResult(row, isW, contest, m.stage, p.weaponNumber, true);
                });
            }
        }
    }

    // ONLY include athletes who have actually played >= 1 match/leg (no phantom 1000 Elo players!)
    const rankings = Array.from(rowsMap.values())
        .filter(r => r.matchesPlayed > 0)
        .map(r => {
            const finalElo = eloStore.get(r.competitorId) ?? 1000;
            const byShotsFinal: Record<number, { played: number; wins: number; winRate: number }> = {};
            Object.entries(r.byShots).forEach(([k, v]) => {
                byShotsFinal[Number(k)] = {
                    played: v.played,
                    wins: v.wins,
                    winRate: v.played > 0 ? (v.wins / v.played) * 100 : 0,
                };
            });
            return {
                ...r,
                elo: finalElo,
                eloDeltaFromStart: finalElo - 1000,
                winRate: r.matchesPlayed > 0 ? (r.matchWins / r.matchesPlayed) * 100 : 0,
                byShots: byShotsFinal,
            };
        })
        .sort((a, b) => {
            if (b.elo !== a.elo) return b.elo - a.elo;
            if (b.titles !== a.titles) return b.titles - a.titles;
            if (b.winRate !== a.winRate) return b.winRate - a.winRate;
            return b.matchWins - a.matchWins;
        });

    const eloMap = new Map<number, number>();
    rankings.forEach(r => eloMap.set(r.competitorId, r.elo));

    const gunStats: ShootingGunStatSummary[] = ([1, 2, 3] as const).map(num => ({
        gunNumber: num,
        played: globalGunAgg[num].played,
        wins: globalGunAgg[num].wins,
        winRate: globalGunAgg[num].played > 0 ? (globalGunAgg[num].wins / globalGunAgg[num].played) * 100 : 0,
    }));

    // Build Records & Hall of Fame Highlights (Pure Elo, Win Ratio, Streaks, Titles, KO Clutch, Shots)
    const records: ShootingRecordItem[] = [];

    const topElo = [...rankings].sort((a, b) => b.elo - a.elo)[0];
    if (topElo) {
        records.push({
            id: 'top-elo',
            title: 'N°1 Classement Elo',
            subtitle: `${topElo.matchWins}V - ${topElo.matchLosses}D (${topElo.winRate.toFixed(0)}%)`,
            value: `${topElo.elo} Elo`,
            competitorId: topElo.competitorId,
            firstName: topElo.firstName,
            accent: 'amber',
        });
    }

    const topWinRate = [...rankings]
        .filter(r => r.matchesPlayed >= 3)
        .sort((a, b) => b.winRate - a.winRate || b.matchWins - a.matchWins)[0];
    if (topWinRate) {
        records.push({
            id: 'top-winrate',
            title: 'Meilleur Ratio de Victoires',
            subtitle: `${topWinRate.matchWins} victoires sur ${topWinRate.matchesPlayed} matchs`,
            value: `${topWinRate.winRate.toFixed(0)}%`,
            competitorId: topWinRate.competitorId,
            firstName: topWinRate.firstName,
            accent: 'emerald',
        });
    }

    const topStreak = [...rankings].filter(r => r.bestWinStreak >= 2).sort((a, b) => b.bestWinStreak - a.bestWinStreak)[0];
    if (topStreak) {
        records.push({
            id: 'top-streak',
            title: 'Plus longue série (Duels)',
            subtitle: 'Victoires consécutives',
            value: `${topStreak.bestWinStreak} de suite`,
            competitorId: topStreak.competitorId,
            firstName: topStreak.firstName,
            accent: 'rose',
        });
    }

    const topTitles = [...rankings].filter(r => r.titles >= 1).sort((a, b) => b.titles - a.titles || b.podiums - a.podiums)[0];
    if (topTitles) {
        records.push({
            id: 'top-titles',
            title: 'Le Plus Titré',
            subtitle: `${topTitles.podiums} podium${topTitles.podiums > 1 ? 's' : ''}`,
            value: `${topTitles.titles} titre${topTitles.titles > 1 ? 's' : ''}`,
            competitorId: topTitles.competitorId,
            firstName: topTitles.firstName,
            accent: 'yellow',
        });
    }

    const topClutch = [...rankings]
        .filter(r => r.koPlayed >= 2)
        .sort((a, b) => b.koWins / b.koPlayed - a.koWins / a.koPlayed || b.koWins - a.koWins)[0];
    if (topClutch) {
        records.push({
            id: 'top-clutch',
            title: 'Clutch Master (Phase Finale)',
            subtitle: `${topClutch.koWins}/${topClutch.koPlayed} matchs KO gagnés`,
            value: `${((topClutch.koWins / topClutch.koPlayed) * 100).toFixed(0)}%`,
            competitorId: topClutch.competitorId,
            firstName: topClutch.firstName,
            accent: 'purple',
        });
    }

    // Best specialist in 10 or 20 shots if data exists
    const top10 = [...rankings]
        .filter(r => (r.byShots[10]?.played || 0) >= 2)
        .sort((a, b) => (b.byShots[10]?.winRate || 0) - (a.byShots[10]?.winRate || 0) || (b.byShots[10]?.wins || 0) - (a.byShots[10]?.wins || 0))[0];
    if (top10) {
        records.push({
            id: 'top-10',
            title: 'Roi du 10 Tirs',
            subtitle: `${top10.byShots[10].wins}V / ${top10.byShots[10].played} matchs en 10 tirs`,
            value: `${top10.byShots[10].winRate.toFixed(0)}%`,
            competitorId: top10.competitorId,
            firstName: top10.firstName,
            accent: 'cyan',
        });
    }

    return {
        rankings,
        records,
        totalContests: filteredContests.length,
        totalFinishedMatches,
        totalTargetsCleared,
        totalPerfectSeries,
        availableYears,
        availableShotCounts,
        gunStats,
        eloMap,
    };
}

// ============================================================================
// HEAD-TO-HEAD DUELS BETWEEN TWO SHOOTERS
// ============================================================================

export interface ShootingH2HResult {
    totalMatches: number;
    winsA: number;
    winsB: number;
    avgSparesA: number;
    avgSparesB: number;
    accuracyA: number;
    accuracyB: number;
    byShots: Record<number, { total: number; winsA: number; winsB: number }>;
    history: {
        matchId: number;
        contestId: number;
        contestName: string;
        weapon: ShootingWeapon;
        shotsPerMatch: number;
        date: Date;
        label: string;
        winnerId?: number;
        weaponNumberA?: 1 | 2 | 3;
        weaponNumberB?: 1 | 2 | 3;
        pA: ShootingMatchParticipant;
        pB: ShootingMatchParticipant;
    }[];
}

export function computeShootingH2H(
    idA: number,
    idB: number,
    contests: ShootingContest[],
    matches: ShootingMatch[]
): ShootingH2HResult {
    const contestMap = new Map<number, ShootingContest>();
    contests.forEach(c => {
        if (c.id !== undefined) contestMap.set(c.id, c);
    });

    let winsA = 0;
    let winsB = 0;
    const byShots: Record<number, { total: number; winsA: number; winsB: number }> = {};
    const history: ShootingH2HResult['history'] = [];

    for (const m of matches) {
        const contest = contestMap.get(m.contestId);
        if (!contest || contest.format === 'relay') continue;
        const hasLegs = m.legs && m.legs.length > 0;
        if (!hasLegs && m.status !== 'finished') continue;

        const shotKey = contest.shotsPerMatch || 10;

        const processUnit = (
            participants: ShootingMatchParticipant[],
            winnerId: number | undefined,
            label: string,
            uid: number
        ) => {
            const pA = participants.find(p => p.competitorId === idA);
            const pB = participants.find(p => p.competitorId === idB);
            if (!pA || !pB) return;

            const rA = pA.rank || (winnerId === idA ? 1 : 2);
            const rB = pB.rank || (winnerId === idB ? 1 : 2);
            if (!byShots[shotKey]) byShots[shotKey] = { total: 0, winsA: 0, winsB: 0 };
            byShots[shotKey].total++;
            if (rA < rB) {
                winsA++;
                byShots[shotKey].winsA++;
            } else if (rB < rA) {
                winsB++;
                byShots[shotKey].winsB++;
            }

            history.push({
                matchId: uid,
                contestId: contest.id!,
                contestName: contest.name,
                weapon: contest.weapon,
                shotsPerMatch: shotKey,
                date: new Date(contest.date),
                label,
                winnerId: rA < rB ? idA : rB < rA ? idB : undefined,
                weaponNumberA: pA.weaponNumber,
                weaponNumberB: pB.weaponNumber,
                pA,
                pB,
            });
        };

        if (hasLegs && m.legs) {
            m.legs.forEach(leg => {
                processUnit(
                    leg.participants,
                    leg.winnerId,
                    `${m.label || m.groupName || 'Match'} • M${leg.legNumber}`,
                    (m.id || 0) * 100 + leg.legNumber
                );
            });
        } else {
            processUnit(m.participants, m.winnerId, m.label || m.groupName || 'Duel', m.id || 0);
        }
    }

    history.sort((a, b) => b.date.getTime() - a.date.getTime() || b.matchId - a.matchId);

    return {
        totalMatches: history.length,
        winsA,
        winsB,
        avgSparesA: 0,
        avgSparesB: 0,
        accuracyA: 0,
        accuracyB: 0,
        byShots,
        history,
    };
}

// ============================================================================
// TOURNAMENT & BRACKET GENERATORS
// ============================================================================

function shuffleArr<T>(arr: T[]): T[] {
    const c = [...arr];
    for (let i = c.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [c[i], c[j]] = [c[j], c[i]];
    }
    return c;
}

export function orderBySeeding(
    participantIds: number[],
    seedingMode: 'random' | 'seeded',
    eloMap: Map<number, number>
): number[] {
    if (seedingMode === 'random') return shuffleArr(participantIds);
    return [...participantIds].sort((a, b) => (eloMap.get(b) || 1000) - (eloMap.get(a) || 1000));
}

export function splitIntoPools(
    participantIds: number[],
    numPools: number,
    seedingMode: 'random' | 'seeded',
    eloMap: Map<number, number>
): Record<string, number[]> {
    const ordered = orderBySeeding(participantIds, seedingMode, eloMap);
    const letters = ['Poule A', 'Poule B', 'Poule C', 'Poule D'];
    const safePools = Math.max(1, Math.min(4, numPools, Math.floor(ordered.length / 2) || 1));
    const pools: Record<string, number[]> = {};
    for (let i = 0; i < safePools; i++) pools[letters[i]] = [];

    // Snake draft so pools have balanced top seeds
    ordered.forEach((cid, idx) => {
        const row = Math.floor(idx / safePools);
        const col = idx % safePools;
        const target = row % 2 === 0 ? col : safePools - 1 - col;
        pools[letters[target]].push(cid);
    });
    return pools;
}

/**
 * Computes suggested start-delay handicaps (in seconds) based on Elo spread
 * and number of shots per match (more shots => slightly larger delay spread).
 * The weakest shooter in the selected field starts at 0s; stronger shooters receive
 * a fair delay (e.g., 1s to 8s) so duels stay super exciting!
 */
export function computeAutoShootingHandicaps(
    participantIds: number[],
    eloMap: Map<number, number>,
    shotsPerMatch: number
): Record<number, number> {
    if (participantIds.length < 2) return {};
    const elos = participantIds.map(id => eloMap.get(id) ?? 1000);
    const minElo = Math.min(...elos);
    const maxElo = Math.max(...elos);
    const spread = maxElo - minElo;
    if (spread < 25) {
        return Object.fromEntries(participantIds.map(id => [id, 0]));
    }
    // Scale roughly: 10 shots -> ~1s per 55 Elo gap; 20 shots -> ~2s per 55 Elo gap
    const shotFactor = Math.max(0.5, shotsPerMatch / 10);
    const maxCap = Math.min(12, Math.max(3, Math.round(4 * shotFactor)));
    const result: Record<number, number> = {};
    participantIds.forEach(id => {
        const diff = (eloMap.get(id) ?? 1000) - minElo;
        const rawSec = (diff / 55) * shotFactor;
        result[id] = Math.min(maxCap, Math.max(0, Math.round(rawSec)));
    });
    return result;
}

/**
 * Given a contest's handicap table and a specific match's participants, computes
 * the RELATIVE start delay (in seconds) so the least-handicapped player in THAT match
 * always starts immediately at 0s (GO!) and stronger players wait only the difference.
 */
export function getMatchRelativeHandicaps(
    contest: ShootingContest | undefined,
    participantIds: number[]
): Record<number, number> {
    if (!contest?.handicapsEnabled || !contest.handicaps || participantIds.length < 2) {
        return {};
    }
    const raw = participantIds.map(id => Math.max(0, Math.round(contest.handicaps?.[id] || 0)));
    const minDelay = Math.min(...raw);
    const rel: Record<number, number> = {};
    participantIds.forEach((id, idx) => {
        rel[id] = Math.max(0, raw[idx] - minDelay);
    });
    return rel;
}

/** Generate balanced 2-player round-robin or 3-player heats for a group (with optional Aller-Retour) */
export function buildGroupMatches(
    contestId: number,
    groupParticipants: number[],
    shotsPerMatch: number,
    playersPerMatch: 2 | 3,
    stage: ShootingStage,
    groupName?: string,
    startRound = 1,
    doubleRoundRobin = false
): Omit<ShootingMatch, 'id'>[] {
    const matches: Omit<ShootingMatch, 'id'>[] = [];
    let round = startRound;
    const totalLegs = doubleRoundRobin ? 2 : 1;

    if (playersPerMatch === 2 || groupParticipants.length < 3) {
        // Circle-method round robin so players alternate cleanly without consecutive repeats
        const baseList: (number | null)[] = [...groupParticipants];
        if (baseList.length % 2 !== 0) baseList.push(null);
        const n = baseList.length;
        const totalRounds = n - 1;

        for (let leg = 0; leg < totalLegs; leg++) {
            const list: (number | null)[] = [...baseList];
            const legTag = doubleRoundRobin ? (leg === 0 ? 'Aller' : 'Retour') : '';
            for (let r = 0; r < totalRounds; r++) {
                for (let i = 0; i < n / 2; i++) {
                    const p1 = list[i];
                    const p2 = list[n - 1 - i];
                    if (p1 !== null && p2 !== null) {
                        const a = leg === 0 ? p1 : p2;
                        const b = leg === 0 ? p2 : p1;
                        const idxInGroup = round - startRound + 1;
                        matches.push({
                            contestId,
                            stage,
                            roundNumber: round,
                            groupName,
                            label: groupName
                                ? doubleRoundRobin
                                    ? `${groupName} • ${legTag} ${idxInGroup}`
                                    : `${groupName} • Duel ${idxInGroup}`
                                : doubleRoundRobin
                                    ? `Journée ${r + 1} (${legTag})`
                                    : `Journée ${r + 1}`,
                            status: 'pending',
                            participants: [
                                createMatchParticipant(a, shotsPerMatch),
                                createMatchParticipant(b, shotsPerMatch),
                            ],
                        });
                        round++;
                    }
                }
                // Rotate all except index 0
                const last = list.pop()!;
                list.splice(1, 0, last);
            }
        }
    } else {
        // Balanced 3-player heats (Triels)
        const n = groupParticipants.length;
        const baseHeats: number[][] = [];
        if (n === 3) {
            baseHeats.push([groupParticipants[0], groupParticipants[1], groupParticipants[2]]);
        } else if (n === 4) {
            for (let skip = 0; skip < 4; skip++) {
                baseHeats.push(groupParticipants.filter((_, idx) => idx !== skip));
            }
        } else if (n === 5) {
            for (let i = 0; i < 5; i++) {
                baseHeats.push([groupParticipants[i], groupParticipants[(i + 1) % 5], groupParticipants[(i + 2) % 5]]);
            }
        } else {
            for (let pass = 0; pass < 2; pass++) {
                const shifted = pass === 0 ? [...groupParticipants] : shuffleArr(groupParticipants);
                for (let i = 0; i < shifted.length; i += 3) {
                    const chunk = shifted.slice(i, i + 3);
                    if (chunk.length === 3 || chunk.length === 2) {
                        baseHeats.push(chunk);
                    } else if (chunk.length === 1 && baseHeats.length > 0) {
                        const extras = shifted.filter(id => id !== chunk[0]).slice(0, 2);
                        baseHeats.push([chunk[0], ...extras]);
                    }
                }
            }
        }

        for (let leg = 0; leg < totalLegs; leg++) {
            const legTag = doubleRoundRobin ? (leg === 0 ? 'Aller' : 'Retour') : '';
            baseHeats.forEach((heat, idx) => {
                const orderedHeat = leg === 0 ? heat : [...heat].reverse();
                matches.push({
                    contestId,
                    stage,
                    roundNumber: round++,
                    groupName,
                    label: groupName
                        ? doubleRoundRobin
                            ? `${groupName} • ${legTag} ${idx + 1}`
                            : `${groupName} • Série ${idx + 1}`
                        : doubleRoundRobin
                            ? `Série ${idx + 1} (${legTag})`
                            : `Série ${idx + 1}`,
                    status: 'pending',
                    participants: orderedHeat.map(cid => createMatchParticipant(cid, shotsPerMatch)),
                });
            });
        }
    }

    return matches;
}

export function generateAllPoolMatches(
    contestId: number,
    poolAssignments: Record<string, number[]>,
    shotsPerMatch: number,
    playersPerMatch: 2 | 3,
    doubleRoundRobin = false
): Omit<ShootingMatch, 'id'>[] {
    const all: Omit<ShootingMatch, 'id'>[] = [];
    let round = 1;
    Object.entries(poolAssignments).forEach(([groupName, ids]) => {
        const gm = buildGroupMatches(contestId, ids, shotsPerMatch, playersPerMatch, 'pool', groupName, round, doubleRoundRobin);
        all.push(...gm);
        round += gm.length;
    });
    return all;
}

/** Standard seeded bracket pairing order (1 vs 8, 4 vs 5, 2 vs 7, 3 vs 6...) */
function getSeededBracketSlots(size: number): number[] {
    let slots = [0, 1];
    while (slots.length < size) {
        const nextSize = slots.length * 2;
        const next: number[] = [];
        for (const s of slots) {
            next.push(s, nextSize - 1 - s);
        }
        slots = next;
    }
    return slots;
}

export function generateBracketMatches(
    contestId: number,
    seededIds: number[],
    shotsPerMatch: number,
    startRoundNumber = 1,
    knockoutWinsRequired: 1 | 2 | 3 = 1
): Omit<ShootingMatch, 'id'>[] {
    const n = seededIds.length;
    if (n < 2) return [];

    // Choose bracket size: 2, 4, 8, or 16
    const size = n <= 2 ? 2 : n <= 4 ? 4 : n <= 8 ? 8 : 16;
    const slotIndices = getSeededBracketSlots(size);
    const matches: Omit<ShootingMatch, 'id'>[] = [];
    let roundNum = startRoundNumber;

    const firstStage: ShootingStage =
        size === 16 ? 'round_of_16' : size === 8 ? 'quarter' : size === 4 ? 'semi' : 'final';

    const stageBaseLabel = (st: ShootingStage): string => {
        if (st === 'round_of_16') return 'Huitième';
        if (st === 'quarter') return 'Quart de finale';
        if (st === 'semi') return 'Demi-finale';
        if (st === 'third_place') return 'Petite Finale (3e place)';
        return 'GRANDE FINALE';
    };

    // Build ONLY real matches in the first round (no fake "(Exempt)" cards!):
    // Top seeds with a BYE advance directly into the next round, while lower seeds play their barrage/quarter (e.g. 4e vs 5e for 5 players).
    const firstRoundSlots = size / 2;
    const autoWinners = new Map<number, number>(); // first-round slotIdx -> bye competitorId
    const realFirstRoundPairs: { slotIdx: number; seedA: number; seedB: number; cA: number; cB: number }[] = [];

    for (let i = 0; i < firstRoundSlots; i++) {
        const sA = slotIndices[i * 2];
        const sB = slotIndices[i * 2 + 1];
        const cA = seededIds[sA];
        const cB = seededIds[sB];

        if (cA !== undefined && cB !== undefined) {
            realFirstRoundPairs.push({ slotIdx: i, seedA: sA + 1, seedB: sB + 1, cA, cB });
        } else if (cA !== undefined || cB !== undefined) {
            autoWinners.set(i, (cA ?? cB)!);
        }
    }

    realFirstRoundPairs.forEach((pair, realIdx) => {
        const hasMultiple = realFirstRoundPairs.length > 1;
        const base = stageBaseLabel(firstStage);
        const label =
            firstStage === 'final'
                ? base
                : hasMultiple
                    ? `${base} ${realIdx + 1} (${pair.seedA}e vs ${pair.seedB}e)`
                    : `${base} (${pair.seedA}e vs ${pair.seedB}e)`;

        matches.push({
            contestId,
            stage: firstStage,
            roundNumber: roundNum++,
            label,
            status: 'pending',
            bestOfWinsRequired: knockoutWinsRequired,
            nextSlot: firstStage === 'final' ? undefined : Math.floor(pair.slotIdx / 2),
            participants: [
                { ...createMatchParticipant(pair.cA, shotsPerMatch), series: [], totalHits: 0, totalSpares: 0 },
                { ...createMatchParticipant(pair.cB, shotsPerMatch), series: [], totalHits: 0, totalSpares: 0 },
            ],
        });
    });

    // Build subsequent KO rounds as placeholders, pre-filling any BYE seeds directly into their match!
    const remainingStages: { stage: ShootingStage; count: number }[] = [];
    if (size === 16) remainingStages.push({ stage: 'quarter', count: 4 });
    if (size >= 8) remainingStages.push({ stage: 'semi', count: 2 });
    // Include 3rd place match whenever there are at least 4 players (2 semi-finals -> 2 semi losers)
    if (n >= 4) remainingStages.push({ stage: 'third_place', count: 1 });
    if (size >= 4) remainingStages.push({ stage: 'final', count: 1 });

    let prevAutoWinners = autoWinners;
    remainingStages.forEach(({ stage, count }) => {
        const nextAuto = new Map<number, number>();
        for (let i = 0; i < count; i++) {
            const participants: ShootingMatchParticipant[] = [];
            if (stage !== 'third_place') {
                const w1 = prevAutoWinners.get(i * 2);
                const w2 = prevAutoWinners.get(i * 2 + 1);
                if (w1 !== undefined) {
                    participants.push({ ...createMatchParticipant(w1, shotsPerMatch), series: [], totalHits: 0, totalSpares: 0 });
                }
                if (w2 !== undefined) {
                    participants.push({ ...createMatchParticipant(w2, shotsPerMatch), series: [], totalHits: 0, totalSpares: 0 });
                }
            }
            const base = stageBaseLabel(stage);
            const label =
                stage === 'final' || stage === 'third_place'
                    ? base
                    : count > 1
                        ? `${base} ${i + 1}`
                        : base;

            matches.push({
                contestId,
                stage,
                roundNumber: roundNum++,
                label,
                status: 'pending',
                bestOfWinsRequired: knockoutWinsRequired,
                nextSlot: stage === 'final' || stage === 'third_place' ? undefined : Math.floor(i / 2),
                participants,
            });
        }
        if (stage !== 'third_place') prevAutoWinners = nextAuto;
    });

    return matches;
}

/**
 * Qualifies ALL players from the pool stage (up to 16) into the knockout bracket,
 * properly seeded so top seeds get BYEs when count is not a power of 2
 * (e.g. 5 players: 4e vs 5e in Quarter-Final -> winner faces 1er in SF1, while 2e vs 3e play SF2!).
 */
export function buildKnockoutQualifiersFromPools(
    contest: ShootingContest,
    poolMatches: ShootingMatch[]
): number[] {
    if (!contest.poolAssignments) return [];
    const poolEntries = Object.entries(contest.poolAssignments);
    const poolRankings = poolEntries.map(([name, ids]) => ({
        name,
        standings: computePoolStandings(
            ids,
            poolMatches.filter(m => m.groupName === name)
        ),
    }));

    const numPools = poolRankings.length;
    if (numPools === 0) return [];

    // 1 single pool -> EVERYONE qualifies in exact pool ranking order (1er, 2e, 3e, 4e, 5e, ...)
    if (numPools === 1) {
        return poolRankings[0].standings.slice(0, 16).map(s => s.competitorId);
    }

    // 2+ pools -> EVERYONE qualifies, interleaved by pool rank & cross-seeded across pools!
    // Sort pools by their #1 finisher's record so the strongest pool winner gets Seed #1.
    const sortedPools = [...poolRankings].sort((a, b) => {
        const sA = a.standings[0];
        const sB = b.standings[0];
        if (!sA && !sB) return 0;
        if (!sA) return 1;
        if (!sB) return -1;
        if (sB.wins !== sA.wins) return sB.wins - sA.wins;
        const rA = sA.played > 0 ? sA.wins / sA.played : 0;
        const rB = sB.played > 0 ? sB.wins / sB.played : 0;
        return rB - rA;
    });

    const maxDepth = Math.max(...sortedPools.map(p => p.standings.length));
    const qualifiers: number[] = [];
    for (let depth = 0; depth < maxDepth; depth++) {
        // For 2 pools, alternating [A0, B0, A1, B1, A2, B2...] naturally guarantees cross-pool matchups
        // across all standard bracket sizes (4, 5, 6, 7, 8 players)!
        const tierList = sortedPools
            .map(p => p.standings[depth])
            .filter((s): s is PoolStandingRow => Boolean(s));

        if (numPools > 2) {
            tierList.sort((a, b) => {
                if (b.wins !== a.wins) return b.wins - a.wins;
                const rA = a.played > 0 ? a.wins / a.played : 0;
                const rB = b.played > 0 ? b.wins / b.played : 0;
                return rB - rA;
            });
        }

        tierList.forEach(s => {
            if (!qualifiers.includes(s.competitorId)) {
                qualifiers.push(s.competitorId);
            }
        });
    }

    return qualifiers.slice(0, 16);
}

/** Generate WhatsApp recap text for a shooting contest (Pure Elo + Wins) */
export function buildShootingWhatsAppRecap(
    contest: ShootingContest,
    standings: ContestStandingRow[],
    compNameMap: Map<number, string>,
    eloDeltas?: Map<number, ContestCompetitorEloDelta>
): string {
    const weapon = SHOOTING_WEAPON_META[contest.weapon];
    const fmt = SHOOTING_FORMAT_META[contest.format];
    const prestige = getPrestigeMeta(contest.prestige);
    const dateStr = new Date(contest.date).toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    const lines = [
        `${weapon.emoji} *CONCOURS DE TIR — ${contest.name}*`,
        `📍 ${contest.location || 'Stand de tir'} • 📅 ${dateStr}`,
        `🔫 ${weapon.label} • 🏆 ${fmt.short} • ${prestige.stars} • ${contest.shotsPerMatch} tirs/duel`,
        '',
    ];

    standings.slice(0, 8).forEach((row, idx) => {
        const medal = idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${row.rank}`;
        const name = getFirstName(compNameMap.get(row.competitorId)) || 'Inconnu';
        const dInfo = eloDeltas?.get(row.competitorId);
        const eloStr = dInfo
            ? ` • Elo ${dInfo.eloAfter} (${dInfo.delta >= 0 ? `+${dInfo.delta}` : dInfo.delta})`
            : '';
        lines.push(`${medal} ${name} — ${row.wins}V/${row.played}${eloStr}`);
    });

    return lines.join('\n');
}

