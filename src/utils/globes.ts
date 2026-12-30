import { getDisciplineLabel, getSpecialtyDiscipline, isIndividualLike } from './raceRules';

export interface Competitor {
    id?: number;
    name: string;
    totalRaces?: number;
    podiums?: number;
}

export interface BiathlonEvent {
    id?: number;
    name: string;
    date: Date | string;
    level: number;
    type?: string;
    location?: string;
}

export interface Race {
    id?: number;
    eventId: number;
    competitorId: number;
    totalTime?: number;
    rank?: number;
    splits?: any;
}

export const POINTS_SYSTEM = {
    0: [5, 3, 1], // Level 0 - Only top 3
    1: [10, 7, 5, 3, 1], // Level 1
    2: [20, 14, 10, 6, 3], // Level 2
    3: [50, 35, 25, 15, 10], // Level 3
    4: [100, 80, 60, 40, 20, 16, 12, 8], // Level 4 - Top 8
    5: [200, 140, 100, 60, 40, 30, 20, 10, 5, 2] // Level 5 - Top 10
};

export function getEventPoints(event: { level: number; type?: string }, rank: number): number {
    if (event.level >= 10) {
        if (event.level === 10) return (rank === 1) ? 10 : 4;
        if (event.level === 11) return (rank === 1) ? 5 : 2;
        if (event.level === 12) return (rank === 1) ? 3 : 1;
        return 0;
    }
    const scale = POINTS_SYSTEM[event.level as keyof typeof POINTS_SYSTEM] || [];
    let p = scale[rank - 1] || 0;
    if (isIndividualLike(event.type)) {
        p = Math.ceil(p * 1.5);
    }
    return p;
}

export interface GlobeStandingEntry {
    id: number;
    name: string;
    rank?: number;
    points: number;
    wins: number;
    podiums: number;
}

export interface GlobeDecisiveEvent {
    id: number;
    name: string;
    date: string;
    location: string;
    winnerPoints: number;
    winnerRank: number;
}

export interface GrosGlobePodiumAward {
    id: string;
    year: number;
    rank: 2 | 3;
    competitorId: number;
    competitorName: string;
    points: number;
    winnerPoints: number;
    gapToWinner: number;
    wins: number;
    podiums: number;
    racesCount: number;
    eventsCount: number;
    totalParticipants: number;
    isTie: boolean;
    standingsTop3: GlobeStandingEntry[];
    bestEvent?: GlobeDecisiveEvent | null;
}

export interface GlobeAward {
    id: string;
    year: number;
    type: 'gros' | 'petit';
    category: 'global' | 'location' | 'discipline';
    title: string;
    subtitle?: string;
    location?: string;
    discipline?: string;
    points: number;
    winners: { id: number; name: string }[];
    isTie: boolean;
    /** Enriched season conquest details for interactive Globe Inspector */
    standingsTop3?: GlobeStandingEntry[];
    runnerUpGap?: number | null;
    eventsCount?: number;
    winnerWins?: number;
    winnerPodiums?: number;
    decisiveEvent?: GlobeDecisiveEvent | null;
}

export interface YearRankingDetail {
    year: number;
    globalRank: number;
    globalPoints: number;
    globalParticipants: number;
    wins: number;
    podiums: number;
    racesCount: number;
    locationRankings: {
        location: string;
        rank: number;
        points: number;
        totalParticipants: number;
    }[];
    disciplineRankings: {
        location: string;
        discipline: string;
        rank: number;
        points: number;
        totalParticipants: number;
    }[];
}

export interface CompetitorGlobeStats {
    competitorId: number;
    competitorName: string;
    grosGlobesCount: number;
    petitsGlobesCount: number;
    totalGlobes: number;
    grosGlobeSilverCount: number;
    grosGlobeBronzeCount: number;
    grosGlobePodiums: GrosGlobePodiumAward[];
    totalWins: number;
    totalPodiums: number;
    totalRaces: number;
    wonGlobes: GlobeAward[];
    yearlyRankings: YearRankingDetail[];
}

export interface GlobesComputationResult {
    pastYears: number[];
    allGlobes: GlobeAward[];
    globesByYear: { [year: number]: GlobeAward[] };
    allGrosGlobePodiums: GrosGlobePodiumAward[];
    grosGlobePodiumsByYear: { [year: number]: GrosGlobePodiumAward[] };
    competitorStats: CompetitorGlobeStats[];
    getCompetitorStats: (competitorId: number) => CompetitorGlobeStats | undefined;
}

export function computeAllGlobes(
    competitors: Competitor[] = [],
    events: BiathlonEvent[] = [],
    races: Race[] = []
): GlobesComputationResult {
    const currentYear = new Date().getFullYear();

    // Past completed years sorted descending
    const pastYears = Array.from(
        new Set(
            events
                .map(e => new Date(e.date).getFullYear())
                .filter(y => !isNaN(y) && y < currentYear)
        )
    ).sort((a, b) => b - a);

    const allGlobes: GlobeAward[] = [];
    const globesByYear: { [year: number]: GlobeAward[] } = {};
    const allGrosGlobePodiums: GrosGlobePodiumAward[] = [];
    const grosGlobePodiumsByYear: { [year: number]: GrosGlobePodiumAward[] } = {};

    // Map to accumulate yearly competitor details
    const competitorYearDetails = new Map<number, Map<number, YearRankingDetail>>();
    const competitorWins = new Map<number, number>();
    const competitorPodiums = new Map<number, number>();
    const competitorRaces = new Map<number, number>();

    competitors.forEach(c => {
        if (c.id !== undefined) {
            competitorYearDetails.set(c.id, new Map());
            competitorWins.set(c.id, 0);
            competitorPodiums.set(c.id, 0);
            competitorRaces.set(c.id, 0);
        }
    });

    // Count overall wins and podiums across all completed events
    events.forEach(event => {
        const eventRaces = races.filter(r => r.eventId === event.id && r.totalTime !== undefined);
        if (event.type !== 'relay') {
            eventRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
        }
        eventRaces.forEach((r, idx) => {
            const rank = (event.type === 'relay' && r.rank) ? r.rank : idx + 1;
            const cid = r.competitorId;
            competitorRaces.set(cid, (competitorRaces.get(cid) || 0) + 1);
            if (rank === 1) competitorWins.set(cid, (competitorWins.get(cid) || 0) + 1);
            if (rank <= 3) competitorPodiums.set(cid, (competitorPodiums.get(cid) || 0) + 1);
        });
    });

    // Helper for computing rankings from points map
    function rankMap(ptsMap: Map<number, number>) {
        const sorted = Array.from(ptsMap.entries())
            .filter(([, pts]) => pts > 0)
            .sort((a, b) => b[1] - a[1]);

        const result = new Map<number, { rank: number; points: number }>();
        let currentRank = 1;
        for (let i = 0; i < sorted.length; i++) {
            if (i > 0 && sorted[i][1] < sorted[i - 1][1]) {
                currentRank = i + 1;
            }
            result.set(sorted[i][0], { rank: currentRank, points: sorted[i][1] });
        }
        return { list: sorted, ranks: result };
    }

    // Process each past year
    pastYears.forEach(year => {
        globesByYear[year] = [];
        grosGlobePodiumsByYear[year] = [];
        const yearEvents = events.filter(e => new Date(e.date).getFullYear() === year);
        if (yearEvents.length === 0) return;

        // Calculate points in each event for this year
        interface EventScore {
            eventId: number;
            competitorId: number;
            rank: number;
            points: number;
            location: string;
            discipline: string;
        }

        const scores: EventScore[] = [];
        const yearWinsByComp = new Map<number, number>();
        const yearPodiumsByComp = new Map<number, number>();
        const yearRacesByComp = new Map<number, number>();

        yearEvents.forEach(event => {
            const location = event.location || 'Feucherolles';
            const discipline = getSpecialtyDiscipline(event.type);
            const eventRaces = races.filter(r => r.eventId === event.id && r.totalTime !== undefined);

            if (event.type !== 'relay') {
                eventRaces.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
            }

            eventRaces.forEach((r, idx) => {
                const rank = (event.type === 'relay' && r.rank) ? r.rank : idx + 1;
                const points = getEventPoints(event, rank);
                scores.push({
                    eventId: event.id!,
                    competitorId: r.competitorId,
                    rank,
                    points,
                    location,
                    discipline
                });

                const cid = r.competitorId;
                yearRacesByComp.set(cid, (yearRacesByComp.get(cid) || 0) + 1);
                if (rank === 1) yearWinsByComp.set(cid, (yearWinsByComp.get(cid) || 0) + 1);
                if (rank <= 3) yearPodiumsByComp.set(cid, (yearPodiumsByComp.get(cid) || 0) + 1);
            });
        });

        const eventLookup = new Map(yearEvents.map(e => [e.id!, e]));

        const buildBestEvent = (
            scopeScores: EventScore[],
            targetCompId: number
        ): GlobeDecisiveEvent | null => {
            const cScores = scopeScores.filter(s => s.competitorId === targetCompId);
            if (cScores.length === 0) return null;
            const sortedBest = [...cScores].sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                if (a.rank !== b.rank) return a.rank - b.rank;
                const da = new Date(eventLookup.get(a.eventId)?.date || 0).getTime();
                const db = new Date(eventLookup.get(b.eventId)?.date || 0).getTime();
                return db - da;
            });
            const top = sortedBest[0];
            const ev = eventLookup.get(top.eventId);
            if (!ev) return null;
            return {
                id: top.eventId,
                name: ev.name,
                date: new Date(ev.date).toLocaleDateString('fr-FR'),
                location: ev.location || 'Feucherolles',
                winnerPoints: top.points,
                winnerRank: top.rank,
            };
        };

        const buildConquestDetails = (
            rankData: { list: [number, number][]; ranks: Map<number, { rank: number; points: number }> },
            scopeScores: EventScore[],
            primaryWinnerId: number
        ) => {
            const scopeEventsCount = new Set(scopeScores.map(s => s.eventId)).size;
            const podiumList = rankData.list.filter(([cid]) => (rankData.ranks.get(cid)?.rank || 99) <= 3);
            const standingsTop3: GlobeStandingEntry[] = podiumList.map(([cid, pts]) => {
                const comp = competitors.find(c => c.id === cid);
                const cScores = scopeScores.filter(s => s.competitorId === cid);
                return {
                    id: cid,
                    name: comp ? comp.name : `Athlète #${cid}`,
                    rank: rankData.ranks.get(cid)?.rank,
                    points: pts,
                    wins: cScores.filter(s => s.rank === 1).length,
                    podiums: cScores.filter(s => s.rank <= 3).length,
                };
            });

            const runnerUpGap =
                rankData.list.length >= 2 ? rankData.list[0][1] - rankData.list[1][1] : null;

            const wScores = scopeScores.filter(s => s.competitorId === primaryWinnerId);
            const winnerWins = wScores.filter(s => s.rank === 1).length;
            const winnerPodiums = wScores.filter(s => s.rank <= 3).length;
            const decisiveEvent = buildBestEvent(scopeScores, primaryWinnerId);

            return {
                standingsTop3,
                runnerUpGap,
                eventsCount: scopeEventsCount,
                winnerWins,
                winnerPodiums,
                decisiveEvent,
            };
        };

        // 1. GLOBAL STANDINGS & GROS GLOBE
        const globalPts = new Map<number, number>();
        scores.forEach(s => {
            globalPts.set(s.competitorId, (globalPts.get(s.competitorId) || 0) + s.points);
        });

        const globalRanking = rankMap(globalPts);

        if (globalRanking.list.length > 0) {
            const maxPts = globalRanking.list[0][1];
            if (maxPts > 0) {
                const winnerEntries = globalRanking.list.filter(([, pts]) => pts === maxPts);
                const winners = winnerEntries.map(([cid]) => {
                    const comp = competitors.find(c => c.id === cid);
                    return { id: cid, name: comp ? comp.name : `Athlète #${cid}` };
                });

                const globalDetails = buildConquestDetails(globalRanking, scores, winners[0].id);

                const grosGlobe: GlobeAward = {
                    id: `gros-globe-${year}`,
                    year,
                    type: 'gros',
                    category: 'global',
                    title: `Gros Globe de Cristal ${year}`,
                    subtitle: 'Classement Général Mondial (Tous lieux & disciplines)',
                    points: maxPts,
                    winners,
                    isTie: winners.length > 1,
                    ...globalDetails,
                };

                allGlobes.push(grosGlobe);
                globesByYear[year].push(grosGlobe);

                // Podium trophies for #2 (Argent) and #3 (Bronze) of the Gros Globe each completed year
                const podiumEntries = globalRanking.list.filter(([cid]) => {
                    const r = globalRanking.ranks.get(cid)?.rank;
                    return r === 2 || r === 3;
                });
                const rankCounts = new Map<number, number>();
                podiumEntries.forEach(([cid]) => {
                    const r = globalRanking.ranks.get(cid)!.rank;
                    rankCounts.set(r, (rankCounts.get(r) || 0) + 1);
                });

                podiumEntries.forEach(([cid, pts]) => {
                    const r = globalRanking.ranks.get(cid)!.rank as 2 | 3;
                    const comp = competitors.find(c => c.id === cid);
                    const compName = comp ? comp.name : `Athlète #${cid}`;
                    const cScores = scores.filter(s => s.competitorId === cid);

                    const podiumAward: GrosGlobePodiumAward = {
                        id: `gros-globe-podium-${year}-r${r}-${cid}`,
                        year,
                        rank: r,
                        competitorId: cid,
                        competitorName: compName,
                        points: pts,
                        winnerPoints: maxPts,
                        gapToWinner: Math.max(0, maxPts - pts),
                        wins: cScores.filter(s => s.rank === 1).length,
                        podiums: cScores.filter(s => s.rank <= 3).length,
                        racesCount: yearRacesByComp.get(cid) || 0,
                        eventsCount: globalDetails.eventsCount,
                        totalParticipants: globalRanking.list.length,
                        isTie: (rankCounts.get(r) || 0) > 1,
                        standingsTop3: globalDetails.standingsTop3,
                        bestEvent: buildBestEvent(scores, cid),
                    };

                    allGrosGlobePodiums.push(podiumAward);
                    grosGlobePodiumsByYear[year].push(podiumAward);
                });
            }
        }

        // 2. PETITS GLOBES PAR LIEU (Toutes disciplines du lieu)
        const locations = Array.from(new Set(yearEvents.map(e => e.location || 'Feucherolles')));
        const locationRankingsByLoc = new Map<string, { list: [number, number][]; ranks: Map<number, { rank: number; points: number }> }>();

        locations.forEach(loc => {
            const locScores = scores.filter(s => s.location === loc);
            const locPts = new Map<number, number>();
            locScores.forEach(s => {
                locPts.set(s.competitorId, (locPts.get(s.competitorId) || 0) + s.points);
            });
            const locRank = rankMap(locPts);
            locationRankingsByLoc.set(loc, locRank);

            if (locRank.list.length > 0) {
                const maxPts = locRank.list[0][1];
                if (maxPts > 0) {
                    const winnerEntries = locRank.list.filter(([, pts]) => pts === maxPts);
                    const winners = winnerEntries.map(([cid]) => {
                        const comp = competitors.find(c => c.id === cid);
                        return { id: cid, name: comp ? comp.name : `Athlète #${cid}` };
                    });

                    const petitGlobeLieu: GlobeAward = {
                        id: `petit-globe-loc-${year}-${loc}`,
                        year,
                        type: 'petit',
                        category: 'location',
                        title: `Globe ${loc} ${year}`,
                        subtitle: `Classement Général de ${loc}`,
                        location: loc,
                        points: maxPts,
                        winners,
                        isTie: winners.length > 1,
                        ...buildConquestDetails(locRank, locScores, winners[0].id),
                    };

                    allGlobes.push(petitGlobeLieu);
                    globesByYear[year].push(petitGlobeLieu);
                }
            }
        });

        // 3. PETITS GLOBES PAR DISCIPLINE ET PAR LIEU
        const locDiscPairs: { location: string; discipline: string }[] = [];
        yearEvents.forEach(e => {
            const loc = e.location || 'Feucherolles';
            const disc = getSpecialtyDiscipline(e.type);
            if (!locDiscPairs.some(p => p.location === loc && p.discipline === disc)) {
                locDiscPairs.push({ location: loc, discipline: disc });
            }
        });

        const discRankingsByPair = new Map<string, { list: [number, number][]; ranks: Map<number, { rank: number; points: number }> }>();

        locDiscPairs.forEach(pair => {
            const key = `${pair.location}___${pair.discipline}`;
            const pairScores = scores.filter(s => s.location === pair.location && s.discipline === pair.discipline);
            const pairPts = new Map<number, number>();
            pairScores.forEach(s => {
                pairPts.set(s.competitorId, (pairPts.get(s.competitorId) || 0) + s.points);
            });
            const pairRank = rankMap(pairPts);
            discRankingsByPair.set(key, pairRank);

            if (pairRank.list.length > 0) {
                const maxPts = pairRank.list[0][1];
                if (maxPts > 0) {
                    const winnerEntries = pairRank.list.filter(([, pts]) => pts === maxPts);
                    const winners = winnerEntries.map(([cid]) => {
                        const comp = competitors.find(c => c.id === cid);
                        return { id: cid, name: comp ? comp.name : `Athlète #${cid}` };
                    });

                    const discLabel = getDisciplineLabel(pair.discipline);

                    const petitGlobeDisc: GlobeAward = {
                        id: `petit-globe-disc-${year}-${pair.location}-${pair.discipline}`,
                        year,
                        type: 'petit',
                        category: 'discipline',
                        title: `Globe ${discLabel} (${pair.location}) ${year}`,
                        subtitle: `Spécialité ${discLabel} à ${pair.location}`,
                        location: pair.location,
                        discipline: pair.discipline,
                        points: maxPts,
                        winners,
                        isTie: winners.length > 1,
                        ...buildConquestDetails(pairRank, pairScores, winners[0].id),
                    };

                    allGlobes.push(petitGlobeDisc);
                    globesByYear[year].push(petitGlobeDisc);
                }
            }
        });

        // Store yearly rankings for each competitor
        competitors.forEach(comp => {
            if (comp.id === undefined) return;
            const cid = comp.id;
            const gRank = globalRanking.ranks.get(cid);
            const compYearRaces = yearRacesByComp.get(cid) || 0;

            if (gRank || compYearRaces > 0) {
                const locRankings = locations.map(loc => {
                    const lRank = locationRankingsByLoc.get(loc);
                    const r = lRank?.ranks.get(cid);
                    return {
                        location: loc,
                        rank: r?.rank || 0,
                        points: r?.points || 0,
                        totalParticipants: lRank?.list.length || 0
                    };
                }).filter(l => l.points > 0 || l.rank > 0);

                const discRankings = locDiscPairs.map(pair => {
                    const key = `${pair.location}___${pair.discipline}`;
                    const dRank = discRankingsByPair.get(key);
                    const r = dRank?.ranks.get(cid);
                    return {
                        location: pair.location,
                        discipline: pair.discipline,
                        rank: r?.rank || 0,
                        points: r?.points || 0,
                        totalParticipants: dRank?.list.length || 0
                    };
                }).filter(d => d.points > 0 || d.rank > 0);

                const detail: YearRankingDetail = {
                    year,
                    globalRank: gRank?.rank || 0,
                    globalPoints: gRank?.points || 0,
                    globalParticipants: globalRanking.list.length,
                    wins: yearWinsByComp.get(cid) || 0,
                    podiums: yearPodiumsByComp.get(cid) || 0,
                    racesCount: compYearRaces,
                    locationRankings: locRankings,
                    disciplineRankings: discRankings
                };

                competitorYearDetails.get(cid)?.set(year, detail);
            }
        });
    });

    // Compile CompetitorGlobeStats for each competitor
    const competitorStats: CompetitorGlobeStats[] = competitors.map(comp => {
        const cid = comp.id!;
        const wonGlobes = allGlobes.filter(g => g.winners.some(w => w.id === cid));
        const grosGlobesCount = wonGlobes.filter(g => g.type === 'gros').length;
        const petitsGlobesCount = wonGlobes.filter(g => g.type === 'petit').length;
        const totalGlobes = wonGlobes.length;

        const grosGlobePodiums = allGrosGlobePodiums
            .filter(p => p.competitorId === cid)
            .sort((a, b) => a.rank - b.rank || b.year - a.year);
        const grosGlobeSilverCount = grosGlobePodiums.filter(p => p.rank === 2).length;
        const grosGlobeBronzeCount = grosGlobePodiums.filter(p => p.rank === 3).length;

        const yearDetailsMap = competitorYearDetails.get(cid) || new Map();
        const yearlyRankings = Array.from(yearDetailsMap.values()).sort((a, b) => b.year - a.year);

        return {
            competitorId: cid,
            competitorName: comp.name,
            grosGlobesCount,
            petitsGlobesCount,
            totalGlobes,
            grosGlobeSilverCount,
            grosGlobeBronzeCount,
            grosGlobePodiums,
            totalWins: competitorWins.get(cid) || 0,
            totalPodiums: competitorPodiums.get(cid) || 0,
            totalRaces: competitorRaces.get(cid) || 0,
            wonGlobes,
            yearlyRankings
        };
    });

    // Sort competitors by Gros Globes (desc), then Petits Globes (desc), then totalWins (desc), then totalPodiums (desc)
    competitorStats.sort((a, b) => {
        if (b.grosGlobesCount !== a.grosGlobesCount) return b.grosGlobesCount - a.grosGlobesCount;
        if (b.petitsGlobesCount !== a.petitsGlobesCount) return b.petitsGlobesCount - a.petitsGlobesCount;
        if (b.totalWins !== a.totalWins) return b.totalWins - a.totalWins;
        return b.totalPodiums - a.totalPodiums;
    });

    return {
        pastYears,
        allGlobes,
        globesByYear,
        allGrosGlobePodiums,
        grosGlobePodiumsByYear,
        competitorStats,
        getCompetitorStats: (cid: number) => competitorStats.find(s => s.competitorId === cid)
    };
}
