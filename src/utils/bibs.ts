import type { BiathlonEvent, Race } from '../db/db';
import { getEventPoints } from './globes';

export interface CompetitorBibSummary {
    competitorId: number;
    yellowBibRaces: number; // Global #1 carried into a race
    siteYellowBibRaces: number; // Site #1 carried into a race (when scoped by location)
    redBibByDiscipline: Record<string, number>; // discipline -> races carried
    totalRedBibRaces: number;
}

export interface BibHistoryBySeason {
    year: number;
    byCompetitor: Map<number, CompetitorBibSummary>;
    yellowHoldersByEvent: Map<number, Set<number>>; // eventId -> competitorId(s) who wore yellow into this event
    redHoldersByEvent: Map<number, Set<number>>; // eventId -> competitorId(s) who wore red (discipline) into this event
}

export interface SeasonProgressionPoint {
    eventId: number;
    eventName: string;
    dateLabel: string;
    shortLabel: string;
    location: string;
    discipline: string;
    leaderIds: number[];
    pointsByCompetitor: Record<number, number>;
    gainedByCompetitor: Record<number, number>;
}

export interface SeasonProgressionData {
    events: SeasonProgressionPoint[];
    topCompetitorIds: number[];
    maxPoints: number;
}

const getWinPriority = (level: number): number => {
    if (level === 5) return 6;
    if (level === 4) return 5;
    if (level === 3) return 4;
    if (level === 2) return 3;
    if (level === 1 || level === 10) return 2;
    if (level === 0 || level === 11) return 1;
    if (level === 12) return 0;
    return -1;
};

interface RunningEntry {
    pointsList: number[];
    wins: number;
    podiums: number;
    winsByPriority: number[];
}

function getStandingLeaders(scoresMap: Map<number, RunningEntry>): Set<number> {
    const entries = Array.from(scoresMap.entries())
        .map(([competitorId, d]) => {
            const totalPoints = [...d.pointsList]
                .sort((a, b) => b - a)
                .slice(0, 10)
                .reduce((s, p) => s + p, 0);
            return { competitorId, totalPoints, ...d };
        })
        .filter(e => e.totalPoints > 0);

    if (entries.length === 0) return new Set();

    entries.sort((a, b) => {
        if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
        for (let i = 6; i >= 0; i--) {
            if (b.winsByPriority[i] !== a.winsByPriority[i]) {
                return b.winsByPriority[i] - a.winsByPriority[i];
            }
        }
        if (b.wins !== a.wins) return b.wins - a.wins;
        return b.podiums - a.podiums;
    });

    const top = entries[0];
    // Return top leader(s) if completely tied on points + wins + podiums
    const leaders = entries.filter(
        e =>
            e.totalPoints === top.totalPoints &&
            e.wins === top.wins &&
            e.podiums === top.podiums
    );
    return new Set(leaders.map(l => l.competitorId));
}

function getStandingPoints(scoresMap: Map<number, RunningEntry>): Record<number, number> {
    const out: Record<number, number> = {};
    scoresMap.forEach((d, cid) => {
        out[cid] = [...d.pointsList]
            .sort((a, b) => b - a)
            .slice(0, 10)
            .reduce((s, p) => s + p, 0);
    });
    return out;
}

function recordEventResults(
    ev: BiathlonEvent,
    evRaces: Race[],
    targetMap: Map<number, RunningEntry>
): Record<number, number> {
    const gained: Record<number, number> = {};
    const sorted = [...evRaces];
    if (ev.type !== 'relay') {
        sorted.sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
    }

    sorted.forEach((r, idx) => {
        const rank = ev.type === 'relay' && r.rank ? r.rank : idx + 1;
        const pts = getEventPoints(ev, rank);
        gained[r.competitorId] = (gained[r.competitorId] || 0) + pts;

        let entry = targetMap.get(r.competitorId);
        if (!entry) {
            entry = { pointsList: [], wins: 0, podiums: 0, winsByPriority: [0, 0, 0, 0, 0, 0, 0] };
            targetMap.set(r.competitorId, entry);
        }
        entry.pointsList.push(pts);
        if (rank === 1) {
            entry.wins += 1;
            const p = getWinPriority(ev.level ?? 0);
            if (p >= 0 && p < 7) entry.winsByPriority[p] += 1;
        }
        if (rank <= 3) entry.podiums += 1;
    });

    return gained;
}

/**
 * Computes Yellow Bib (overall season leader) and Red Bib (discipline leader) counts
 * carried into races for every season.
 *
 * Scope options:
 * - If `locationFilter` is omitted/'all', Yellow Bib = Global #1 across all sites, Red Bib = Global discipline #1.
 * - If `locationFilter` is a specific site (e.g. 'Feucherolles'), siteYellowBibRaces & redBibByDiscipline
 *   track leaders strictly within that site's standings.
 */
export function computeBibCarries(
    allEvents: BiathlonEvent[],
    allRaces: Race[],
    locationFilter?: string
): {
    bySeason: Map<number, BibHistoryBySeason>;
    totalsByCompetitor: Map<number, CompetitorBibSummary>;
} {
    const racesByEvent = new Map<number, Race[]>();
    allRaces.forEach(r => {
        if (r.totalTime !== undefined || r.rank !== undefined) {
            const list = racesByEvent.get(r.eventId) || [];
            list.push(r);
            racesByEvent.set(r.eventId, list);
        }
    });

    const completedEvents = allEvents
        .filter(e => e.id !== undefined && (racesByEvent.get(e.id)?.length || 0) > 0)
        .filter(e => !locationFilter || locationFilter === 'all' || (e.location || 'Feucherolles') === locationFilter)
        .sort((a, b) => {
            const da = new Date(a.date).getTime();
            const db = new Date(b.date).getTime();
            return da !== db ? da - db : (a.id || 0) - (b.id || 0);
        });

    const years = Array.from(
        new Set(completedEvents.map(e => new Date(e.date).getFullYear()).filter(y => !isNaN(y)))
    ).sort((a, b) => a - b);

    const bySeason = new Map<number, BibHistoryBySeason>();
    const totalsByCompetitor = new Map<number, CompetitorBibSummary>();

    const ensureSummary = (map: Map<number, CompetitorBibSummary>, cid: number): CompetitorBibSummary => {
        let s = map.get(cid);
        if (!s) {
            s = {
                competitorId: cid,
                yellowBibRaces: 0,
                siteYellowBibRaces: 0,
                redBibByDiscipline: {},
                totalRedBibRaces: 0,
            };
            map.set(cid, s);
        }
        return s;
    };

    // Track previous season's final champions to wear bibs on Event 1 of next season (World Cup rule)
    let defendingYellow = new Set<number>();
    const defendingRedByDisc = new Map<string, Set<number>>();

    years.forEach(year => {
        const yearEvents = completedEvents.filter(e => new Date(e.date).getFullYear() === year);
        const seasonMap = new Map<number, CompetitorBibSummary>();
        const yellowHoldersByEvent = new Map<number, Set<number>>();
        const redHoldersByEvent = new Map<number, Set<number>>();

        const overallScores = new Map<number, RunningEntry>();
        const discScores = new Map<string, Map<number, RunningEntry>>();
        let overallRaceIndex = 0;
        const discRaceIndex = new Map<string, number>();

        yearEvents.forEach(ev => {
            const evId = ev.id!;
            const disc = ev.type || 'sprint';
            const evRaces = racesByEvent.get(evId) || [];
            const participants = new Set(evRaces.map(r => r.competitorId));

            // 1. Determine Yellow Bib wearer(s) entering this race
            const currentYellowLeaders =
                overallRaceIndex === 0 ? defendingYellow : getStandingLeaders(overallScores);
            const actualYellowWearers = new Set<number>();
            currentYellowLeaders.forEach(cid => {
                if (participants.has(cid)) {
                    actualYellowWearers.add(cid);
                    const s = ensureSummary(seasonMap, cid);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    s.yellowBibRaces += 1;
                    s.siteYellowBibRaces += 1;
                    t.yellowBibRaces += 1;
                    t.siteYellowBibRaces += 1;
                }
            });
            yellowHoldersByEvent.set(evId, actualYellowWearers);

            // 2. Determine Red Bib (discipline) wearer(s) entering this race
            const dIdx = discRaceIndex.get(disc) || 0;
            if (!discScores.has(disc)) discScores.set(disc, new Map());
            const currentRedLeaders =
                dIdx === 0
                    ? (defendingRedByDisc.get(disc) || new Set<number>())
                    : getStandingLeaders(discScores.get(disc)!);

            const actualRedWearers = new Set<number>();
            currentRedLeaders.forEach(cid => {
                if (participants.has(cid)) {
                    actualRedWearers.add(cid);
                    const s = ensureSummary(seasonMap, cid);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    s.redBibByDiscipline[disc] = (s.redBibByDiscipline[disc] || 0) + 1;
                    s.totalRedBibRaces += 1;
                    t.redBibByDiscipline[disc] = (t.redBibByDiscipline[disc] || 0) + 1;
                    t.totalRedBibRaces += 1;
                }
            });
            redHoldersByEvent.set(evId, actualRedWearers);

            // 3. Record this event's results into cumulative standings
            recordEventResults(ev, evRaces, overallScores);
            recordEventResults(ev, evRaces, discScores.get(disc)!);

            overallRaceIndex += 1;
            discRaceIndex.set(disc, dIdx + 1);
        });

        // Update defending champions for the next season
        defendingYellow = getStandingLeaders(overallScores);
        discScores.forEach((map, disc) => {
            defendingRedByDisc.set(disc, getStandingLeaders(map));
        });

        bySeason.set(year, {
            year,
            byCompetitor: seasonMap,
            yellowHoldersByEvent,
            redHoldersByEvent,
        });
    });

    return { bySeason, totalsByCompetitor };
}

/**
 * Builds event-by-event cumulative points progression for a filtered list of events
 * (used for the interactive "Course au Gros Globe" chart).
 */
export function computeSeasonProgression(
    filteredEvents: BiathlonEvent[],
    allRaces: Race[],
    maxAthletes = 7
): SeasonProgressionData {
    const racesByEvent = new Map<number, Race[]>();
    allRaces.forEach(r => {
        if (r.totalTime !== undefined || r.rank !== undefined) {
            const list = racesByEvent.get(r.eventId) || [];
            list.push(r);
            racesByEvent.set(r.eventId, list);
        }
    });

    const sortedEvents = [...filteredEvents]
        .filter(e => e.id !== undefined && (racesByEvent.get(e.id)?.length || 0) > 0)
        .sort((a, b) => {
            const da = new Date(a.date).getTime();
            const db = new Date(b.date).getTime();
            return da !== db ? da - db : (a.id || 0) - (b.id || 0);
        });

    const running = new Map<number, RunningEntry>();
    const pointsSeries: SeasonProgressionPoint[] = [];

    sortedEvents.forEach((ev, idx) => {
        const evId = ev.id!;
        const evRaces = racesByEvent.get(evId) || [];
        const gained = recordEventResults(ev, evRaces, running);
        const cumulative = getStandingPoints(running);
        const leaders = Array.from(getStandingLeaders(running));

        const d = new Date(ev.date);
        const dateLabel = d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
        const shortLabel = `E${idx + 1}`;

        pointsSeries.push({
            eventId: evId,
            eventName: ev.name,
            dateLabel,
            shortLabel,
            location: ev.location || 'Feucherolles',
            discipline: ev.type || 'sprint',
            leaderIds: leaders,
            pointsByCompetitor: cumulative,
            gainedByCompetitor: gained,
        });
    });

    // Final top athletes
    const finalScores = getStandingPoints(running);
    const topCompetitorIds = Object.entries(finalScores)
        .map(([id, pts]) => ({ id: Number(id), pts }))
        .filter(x => x.pts > 0)
        .sort((a, b) => b.pts - a.pts)
        .slice(0, maxAthletes)
        .map(x => x.id);

    const maxPoints = topCompetitorIds.length > 0
        ? Math.max(...topCompetitorIds.map(id => finalScores[id] || 0), 10)
        : 10;

    return {
        events: pointsSeries,
        topCompetitorIds,
        maxPoints,
    };
}

