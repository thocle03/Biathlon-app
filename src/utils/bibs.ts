import type { BiathlonEvent, Race } from '../db/db';
import { getEventPoints } from './globes';

export type BibColor = 'yellow' | 'violet' | 'red';

export interface EventBibWearerDetail {
    competitorId: number;
    primaryBib: BibColor; // Priority: yellow > violet > red
    bibs: BibColor[]; // All bibs worn simultaneously in priority order
}

export interface EventBibRecord {
    eventId: number;
    eventName: string;
    date: Date;
    year: number;
    location: string;
    discipline: string;
    participantsCount: number;
    // Actual wearers (participated in this event)
    yellowWearers: number[];
    violetWearers: number[];
    redWearers: number[];
    // Defending/current leaders who did NOT start this event -> bib remained vacant
    yellowAbsentLeaders: number[];
    violetAbsentLeaders: number[];
    redAbsentLeaders: number[];
    // True if a leader existed entering the race (false on very first race with no defending champion)
    yellowHadLeader: boolean;
    violetHadLeader: boolean;
    redHadLeader: boolean;
    // Combined per-athlete view with priority
    wearerDetails: EventBibWearerDetail[];
}

export interface CompetitorBibSummary {
    competitorId: number;
    yellowBibRaces: number; // Global #1 carried into a race
    violetBibRaces: number; // Location #1 carried into a race
    siteYellowBibRaces: number; // Backward-compat alias for violetBibRaces
    violetBibByLocation: Record<string, number>; // location -> races carried
    redBibByDiscipline: Record<string, number>; // discipline -> races carried (across all locations)
    redBibByLocationDiscipline: Record<string, number>; // `${location}___${discipline}` -> races carried
    totalRedBibRaces: number;
    // Combined / multi-bib metrics
    anyBibRaces: number; // Distinct races where athlete wore >= 1 bib
    doubleBibRaces: number; // Races where athlete held >= 2 bibs simultaneously
    tripleBibRaces: number; // Races where athlete held all 3 bibs (Yellow + Violet + Red)
    totalBibCarries: number; // yellow + violet + red total carries
    // Streaks & participation
    maxYellowStreak: number;
    maxVioletStreak: number;
    maxRedStreak: number;
    totalRacesParticipated: number;
    // Times athlete held a bib lead but missed the race (vacant)
    absentAsLeader: {
        yellow: number;
        violet: number;
        red: number;
    };
}

export interface BibHistoryBySeason {
    year: number;
    byCompetitor: Map<number, CompetitorBibSummary>;
    events: EventBibRecord[];
    yellowHoldersByEvent: Map<number, Set<number>>;
    violetHoldersByEvent: Map<number, Set<number>>;
    redHoldersByEvent: Map<number, Set<number>>;
    vacantCounts: {
        yellow: number;
        violet: number;
        red: number;
    };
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
    const leaders = entries.filter(
        e =>
            e.totalPoints === top.totalPoints &&
            e.wins === top.wins &&
            e.podiums === top.podiums &&
            e.winsByPriority.every((v, idx) => v === top.winsByPriority[idx])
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

function createEmptySummary(cid: number): CompetitorBibSummary {
    return {
        competitorId: cid,
        yellowBibRaces: 0,
        violetBibRaces: 0,
        siteYellowBibRaces: 0,
        violetBibByLocation: {},
        redBibByDiscipline: {},
        redBibByLocationDiscipline: {},
        totalRedBibRaces: 0,
        anyBibRaces: 0,
        doubleBibRaces: 0,
        tripleBibRaces: 0,
        totalBibCarries: 0,
        maxYellowStreak: 0,
        maxVioletStreak: 0,
        maxRedStreak: 0,
        totalRacesParticipated: 0,
        absentAsLeader: {
            yellow: 0,
            violet: 0,
            red: 0,
        },
    };
}

/**
 * Computes all 3 distinctive bibs carried into every completed race across every season:
 * - Yellow Bib: Global Overall Season Leader (all locations & disciplines)
 * - Violet Bib: Location Overall Season Leader (all disciplines on ev.location)
 * - Red Bib: Location + Discipline Season Leader (ev.location + ev.type)
 *
 * Rules:
 * - An athlete wears a bib ONLY if they actually participate in the event.
 * - If the current leader is absent, the bib stays vacant for that event (nobody inherits it).
 * - Multi-bib rule: holding Yellow also counts as wearing Violet/Red if the athlete leads those too.
 *   Visual display priority is strictly: Yellow > Violet > Red.
 * - Optional `locationFilter`: when specified, restricts the processed events to that location
 *   (used by legacy site-scoped pages). For complete global + site + discipline tracking, omit `locationFilter`.
 */
export function computeBibCarries(
    allEvents: BiathlonEvent[],
    allRaces: Race[],
    locationFilter?: string
): {
    bySeason: Map<number, BibHistoryBySeason>;
    totalsByCompetitor: Map<number, CompetitorBibSummary>;
    allEventRecords: EventBibRecord[];
    totalVacantCounts: { yellow: number; violet: number; red: number };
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
    const allEventRecords: EventBibRecord[] = [];
    const totalVacantCounts = { yellow: 0, violet: 0, red: 0 };

    const ensureSummary = (map: Map<number, CompetitorBibSummary>, cid: number): CompetitorBibSummary => {
        let s = map.get(cid);
        if (!s) {
            s = createEmptySummary(cid);
            map.set(cid, s);
        }
        return s;
    };

    // Career-level running streaks
    const careerYellowStreak = new Map<number, number>();
    const careerVioletStreakByLoc = new Map<string, Map<number, number>>();
    const careerRedStreakByLocDisc = new Map<string, Map<number, number>>();

    // Defending champions from previous season (World Cup rule for Event 1 of each category)
    let defendingYellow = new Set<number>();
    const defendingVioletByLoc = new Map<string, Set<number>>();
    const defendingRedByLocDisc = new Map<string, Set<number>>();

    years.forEach(year => {
        const yearEvents = completedEvents.filter(e => new Date(e.date).getFullYear() === year);
        const seasonMap = new Map<number, CompetitorBibSummary>();
        const seasonEvents: EventBibRecord[] = [];
        const yellowHoldersByEvent = new Map<number, Set<number>>();
        const violetHoldersByEvent = new Map<number, Set<number>>();
        const redHoldersByEvent = new Map<number, Set<number>>();
        const seasonVacant = { yellow: 0, violet: 0, red: 0 };

        // Season-level running streaks
        const seasonYellowStreak = new Map<number, number>();
        const seasonVioletStreakByLoc = new Map<string, Map<number, number>>();
        const seasonRedStreakByLocDisc = new Map<string, Map<number, number>>();

        const overallScores = new Map<number, RunningEntry>();
        const locScores = new Map<string, Map<number, RunningEntry>>();
        const locDiscScores = new Map<string, Map<number, RunningEntry>>();

        let overallRaceIndex = 0;
        const locRaceIndex = new Map<string, number>();
        const locDiscRaceIndex = new Map<string, number>();

        yearEvents.forEach(ev => {
            const evId = ev.id!;
            const loc = ev.location || 'Feucherolles';
            const disc = ev.type || 'sprint';
            const locDiscKey = `${loc}___${disc}`;
            const evRaces = racesByEvent.get(evId) || [];
            const participants = new Set(evRaces.map(r => r.competitorId));

            // Track participation counts
            participants.forEach(cid => {
                ensureSummary(seasonMap, cid).totalRacesParticipated += 1;
                ensureSummary(totalsByCompetitor, cid).totalRacesParticipated += 1;
            });

            // 1. YELLOW BIB (Global Overall)
            const currentYellowLeaders =
                overallRaceIndex === 0 ? defendingYellow : getStandingLeaders(overallScores);
            const actualYellowWearers = new Set<number>();
            const yellowAbsent: number[] = [];

            currentYellowLeaders.forEach(cid => {
                if (participants.has(cid)) {
                    actualYellowWearers.add(cid);
                    const s = ensureSummary(seasonMap, cid);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    s.yellowBibRaces += 1;
                    t.yellowBibRaces += 1;
                } else {
                    yellowAbsent.push(cid);
                    ensureSummary(seasonMap, cid).absentAsLeader.yellow += 1;
                    ensureSummary(totalsByCompetitor, cid).absentAsLeader.yellow += 1;
                }
            });
            if (currentYellowLeaders.size > 0 && actualYellowWearers.size === 0) {
                seasonVacant.yellow += 1;
                totalVacantCounts.yellow += 1;
            }
            yellowHoldersByEvent.set(evId, actualYellowWearers);

            // Update yellow streaks across all tracked competitors
            const allYellowTracked = new Set<number>([
                ...careerYellowStreak.keys(),
                ...seasonYellowStreak.keys(),
                ...actualYellowWearers,
            ]);
            allYellowTracked.forEach(cid => {
                if (actualYellowWearers.has(cid)) {
                    const nextC = (careerYellowStreak.get(cid) || 0) + 1;
                    const nextS = (seasonYellowStreak.get(cid) || 0) + 1;
                    careerYellowStreak.set(cid, nextC);
                    seasonYellowStreak.set(cid, nextS);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    const s = ensureSummary(seasonMap, cid);
                    if (nextC > t.maxYellowStreak) t.maxYellowStreak = nextC;
                    if (nextS > s.maxYellowStreak) s.maxYellowStreak = nextS;
                } else {
                    careerYellowStreak.set(cid, 0);
                    seasonYellowStreak.set(cid, 0);
                }
            });

            // 2. VIOLET BIB (Location Overall)
            const lIdx = locRaceIndex.get(loc) || 0;
            if (!locScores.has(loc)) locScores.set(loc, new Map());
            const currentVioletLeaders =
                lIdx === 0
                    ? (defendingVioletByLoc.get(loc) || new Set<number>())
                    : getStandingLeaders(locScores.get(loc)!);
            const actualVioletWearers = new Set<number>();
            const violetAbsent: number[] = [];

            currentVioletLeaders.forEach(cid => {
                if (participants.has(cid)) {
                    actualVioletWearers.add(cid);
                    const s = ensureSummary(seasonMap, cid);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    s.violetBibRaces += 1;
                    s.siteYellowBibRaces += 1;
                    s.violetBibByLocation[loc] = (s.violetBibByLocation[loc] || 0) + 1;
                    t.violetBibRaces += 1;
                    t.siteYellowBibRaces += 1;
                    t.violetBibByLocation[loc] = (t.violetBibByLocation[loc] || 0) + 1;
                } else {
                    violetAbsent.push(cid);
                    ensureSummary(seasonMap, cid).absentAsLeader.violet += 1;
                    ensureSummary(totalsByCompetitor, cid).absentAsLeader.violet += 1;
                }
            });
            if (currentVioletLeaders.size > 0 && actualVioletWearers.size === 0) {
                seasonVacant.violet += 1;
                totalVacantCounts.violet += 1;
            }
            violetHoldersByEvent.set(evId, actualVioletWearers);

            // Update violet streaks for this location
            if (!careerVioletStreakByLoc.has(loc)) careerVioletStreakByLoc.set(loc, new Map());
            if (!seasonVioletStreakByLoc.has(loc)) seasonVioletStreakByLoc.set(loc, new Map());
            const cVMap = careerVioletStreakByLoc.get(loc)!;
            const sVMap = seasonVioletStreakByLoc.get(loc)!;
            const allVioletTracked = new Set<number>([...cVMap.keys(), ...sVMap.keys(), ...actualVioletWearers]);
            allVioletTracked.forEach(cid => {
                if (actualVioletWearers.has(cid)) {
                    const nextC = (cVMap.get(cid) || 0) + 1;
                    const nextS = (sVMap.get(cid) || 0) + 1;
                    cVMap.set(cid, nextC);
                    sVMap.set(cid, nextS);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    const s = ensureSummary(seasonMap, cid);
                    if (nextC > t.maxVioletStreak) t.maxVioletStreak = nextC;
                    if (nextS > s.maxVioletStreak) s.maxVioletStreak = nextS;
                } else {
                    cVMap.set(cid, 0);
                    sVMap.set(cid, 0);
                }
            });

            // 3. RED BIB (Location + Discipline)
            const ldIdx = locDiscRaceIndex.get(locDiscKey) || 0;
            if (!locDiscScores.has(locDiscKey)) locDiscScores.set(locDiscKey, new Map());
            const currentRedLeaders =
                ldIdx === 0
                    ? (defendingRedByLocDisc.get(locDiscKey) || new Set<number>())
                    : getStandingLeaders(locDiscScores.get(locDiscKey)!);
            const actualRedWearers = new Set<number>();
            const redAbsent: number[] = [];

            currentRedLeaders.forEach(cid => {
                if (participants.has(cid)) {
                    actualRedWearers.add(cid);
                    const s = ensureSummary(seasonMap, cid);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    s.redBibByDiscipline[disc] = (s.redBibByDiscipline[disc] || 0) + 1;
                    s.redBibByLocationDiscipline[locDiscKey] = (s.redBibByLocationDiscipline[locDiscKey] || 0) + 1;
                    s.totalRedBibRaces += 1;
                    t.redBibByDiscipline[disc] = (t.redBibByDiscipline[disc] || 0) + 1;
                    t.redBibByLocationDiscipline[locDiscKey] = (t.redBibByLocationDiscipline[locDiscKey] || 0) + 1;
                    t.totalRedBibRaces += 1;
                } else {
                    redAbsent.push(cid);
                    ensureSummary(seasonMap, cid).absentAsLeader.red += 1;
                    ensureSummary(totalsByCompetitor, cid).absentAsLeader.red += 1;
                }
            });
            if (currentRedLeaders.size > 0 && actualRedWearers.size === 0) {
                seasonVacant.red += 1;
                totalVacantCounts.red += 1;
            }
            redHoldersByEvent.set(evId, actualRedWearers);

            // Update red streaks for this location + discipline
            if (!careerRedStreakByLocDisc.has(locDiscKey)) careerRedStreakByLocDisc.set(locDiscKey, new Map());
            if (!seasonRedStreakByLocDisc.has(locDiscKey)) seasonRedStreakByLocDisc.set(locDiscKey, new Map());
            const cRMap = careerRedStreakByLocDisc.get(locDiscKey)!;
            const sRMap = seasonRedStreakByLocDisc.get(locDiscKey)!;
            const allRedTracked = new Set<number>([...cRMap.keys(), ...sRMap.keys(), ...actualRedWearers]);
            allRedTracked.forEach(cid => {
                if (actualRedWearers.has(cid)) {
                    const nextC = (cRMap.get(cid) || 0) + 1;
                    const nextS = (sRMap.get(cid) || 0) + 1;
                    cRMap.set(cid, nextC);
                    sRMap.set(cid, nextS);
                    const t = ensureSummary(totalsByCompetitor, cid);
                    const s = ensureSummary(seasonMap, cid);
                    if (nextC > t.maxRedStreak) t.maxRedStreak = nextC;
                    if (nextS > s.maxRedStreak) s.maxRedStreak = nextS;
                } else {
                    cRMap.set(cid, 0);
                    sRMap.set(cid, 0);
                }
            });

            // 4. Multi-bib summary & priority per athlete for this event
            const eventWearerIds = new Set<number>([
                ...actualYellowWearers,
                ...actualVioletWearers,
                ...actualRedWearers,
            ]);
            const wearerDetails: EventBibWearerDetail[] = [];

            eventWearerIds.forEach(cid => {
                const bibs: BibColor[] = [];
                if (actualYellowWearers.has(cid)) bibs.push('yellow');
                if (actualVioletWearers.has(cid)) bibs.push('violet');
                if (actualRedWearers.has(cid)) bibs.push('red');
                if (bibs.length === 0) return;

                wearerDetails.push({
                    competitorId: cid,
                    primaryBib: bibs[0], // Priority: yellow > violet > red
                    bibs,
                });

                const s = ensureSummary(seasonMap, cid);
                const t = ensureSummary(totalsByCompetitor, cid);
                s.anyBibRaces += 1;
                t.anyBibRaces += 1;
                s.totalBibCarries += bibs.length;
                t.totalBibCarries += bibs.length;
                if (bibs.length >= 2) {
                    s.doubleBibRaces += 1;
                    t.doubleBibRaces += 1;
                }
                if (bibs.length === 3) {
                    s.tripleBibRaces += 1;
                    t.tripleBibRaces += 1;
                }
            });

            // Sort wearerDetails by priority (yellow -> violet -> red)
            const prioOrder: Record<BibColor, number> = { yellow: 0, violet: 1, red: 2 };
            wearerDetails.sort((a, b) => prioOrder[a.primaryBib] - prioOrder[b.primaryBib]);

            const record: EventBibRecord = {
                eventId: evId,
                eventName: ev.name,
                date: new Date(ev.date),
                year,
                location: loc,
                discipline: disc,
                participantsCount: participants.size,
                yellowWearers: Array.from(actualYellowWearers),
                violetWearers: Array.from(actualVioletWearers),
                redWearers: Array.from(actualRedWearers),
                yellowAbsentLeaders: yellowAbsent,
                violetAbsentLeaders: violetAbsent,
                redAbsentLeaders: redAbsent,
                yellowHadLeader: currentYellowLeaders.size > 0,
                violetHadLeader: currentVioletLeaders.size > 0,
                redHadLeader: currentRedLeaders.size > 0,
                wearerDetails,
            };
            seasonEvents.push(record);
            allEventRecords.push(record);

            // 5. Record this event's results into cumulative standings
            recordEventResults(ev, evRaces, overallScores);
            recordEventResults(ev, evRaces, locScores.get(loc)!);
            recordEventResults(ev, evRaces, locDiscScores.get(locDiscKey)!);

            overallRaceIndex += 1;
            locRaceIndex.set(loc, lIdx + 1);
            locDiscRaceIndex.set(locDiscKey, ldIdx + 1);
        });

        // Update defending champions for the next season
        defendingYellow = getStandingLeaders(overallScores);
        locScores.forEach((map, loc) => {
            defendingVioletByLoc.set(loc, getStandingLeaders(map));
        });
        locDiscScores.forEach((map, locDiscKey) => {
            defendingRedByLocDisc.set(locDiscKey, getStandingLeaders(map));
        });

        bySeason.set(year, {
            year,
            byCompetitor: seasonMap,
            events: seasonEvents,
            yellowHoldersByEvent,
            violetHoldersByEvent,
            redHoldersByEvent,
            vacantCounts: seasonVacant,
        });
    });

    return { bySeason, totalsByCompetitor, allEventRecords, totalVacantCounts };
}

/**
 * Returns the exact sets of competitor IDs who actually wore the Yellow, Violet,
 * and Red bibs at the start of `targetEvent` (based on chronological standings entering
 * that specific race, intersected with actual participants).
 * Works both for completed events and for newly created / in-progress events.
 */
export function getEventBibWearers(
    targetEvent: BiathlonEvent,
    allEvents: BiathlonEvent[],
    allRaces: Race[],
    targetEventRaces: Race[] = []
): {
    yellowIds: Set<number>;
    violetIds: Set<number>;
    redIds: Set<number>;
} {
    const empty = {
        yellowIds: new Set<number>(),
        violetIds: new Set<number>(),
        redIds: new Set<number>(),
    };
    if (targetEvent.id === undefined) return empty;

    const targetYear = new Date(targetEvent.date).getFullYear();
    if (isNaN(targetYear)) return empty;

    const evId = targetEvent.id;
    const hasCompletedInTarget = allRaces.some(
        r => r.eventId === evId && (r.totalTime !== undefined || r.rank !== undefined)
    );

    let effectiveEvents = allEvents;
    let effectiveRaces = allRaces;

    if (!hasCompletedInTarget) {
        if (targetEventRaces.length === 0) return empty;
        if (!allEvents.some(e => e.id === evId)) {
            effectiveEvents = [...allEvents, targetEvent];
        }
        // Provide placeholder entries so computeBibCarries evaluates who enters this event wearing bibs
        const syntheticRaces = targetEventRaces.map(r => ({
            ...r,
            rank: r.rank ?? 999,
        }));
        effectiveRaces = [
            ...allRaces.filter(r => r.eventId !== evId),
            ...syntheticRaces,
        ];
    }

    const { bySeason } = computeBibCarries(effectiveEvents, effectiveRaces);
    const season = bySeason.get(targetYear);
    if (!season) return empty;

    return {
        yellowIds: new Set(season.yellowHoldersByEvent.get(evId) || []),
        violetIds: new Set(season.violetHoldersByEvent.get(evId) || []),
        redIds: new Set(season.redHoldersByEvent.get(evId) || []),
    };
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
