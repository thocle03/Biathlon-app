import type { Competitor, BiathlonEvent, Race } from '../db/db';
import { getFirstName } from './formatName';

export interface EnrichedRace {
    raceId: number;
    eventId: number;
    eventName: string;
    competitorId: number;
    date: Date;
    timestamp: number;
    year: number;
    location: string;
    type: string;
    rank: number;
    participants: number;
    percentileRank: number; // 0..100 (Hazen midpoint formula, fair for small fields)
    totalTime: number; // ms
    skiTime: number | null; // ms
    avgLapTime: number | null; // ms (raw average lap)
    sprintEquivLapMs: number | null; // ms normalized to 3-lap sprint pace
    shootTime: number | null; // ms (raw range + penalty loop in sprint/pursuit)
    cleanShootPerVisitMs: number | null; // ms per shooting visit excluding penalty loops
    siteCleanShootRefMs: number; // empirical clean 5/5 shoot duration for this location
    sitePenaltyLoopMs: number; // empirical penalty loop cost per error for this location
    proneAcc: number | null; // 0..100
    standAcc: number | null; // 0..100
    totalAcc: number | null; // 0..100
    errors: number;
    totalShots: number;
    skiPaceIndex: number | null; // 100 = site historical median lap, >100 = faster than site median
    totalPaceIndex: number | null; // 100 = site+type historical median total time
}

export type TrendStatus = 'surging' | 'rising' | 'stable' | 'declining';

export interface AthleteAiProfile {
    id: number;
    name: string;
    firstName: string;
    totalRaces: number;
    distinctYears: number;
    years: number[];
    lastYear: number;
    isRecentlyActive: boolean;
    isEligible: boolean; // >= 3 races & >= 2 distinct years

    // Core ratings (0..100)
    formScore: number; // Current form (strongly recency weighted)
    careerPowerRating: number; // All-time composite rating
    consistencyScore: number; // 0..100 (higher = more regular)

    // Career vs Recent averages
    careerPercentile: number;
    recentPercentile: number;
    percentileDelta: number;

    careerTotalPaceIndex: number;
    recentTotalPaceIndex: number;
    totalPaceDelta: number; // % overall speed improvement vs site+type baseline

    careerShootingAcc: number;
    recentShootingAcc: number;
    shootingDelta: number; // percentage points
    careerProneAcc: number;
    recentProneAcc: number;
    proneDelta: number;
    careerStandAcc: number;
    recentStandAcc: number;
    standDelta: number;

    careerSkiIndex: number; // 100 = site median
    recentSkiIndex: number;
    skiDelta: number; // % ski speed gain vs site baseline

    avgCleanShootMs: number; // per visit
    recentCleanShootMs: number;
    cleanShootSpeedRatio: number; // <1.0 = faster than site median clean shoot, >1.0 = slower
    shootSpeedDeltaMs: number; // negative = faster

    winRate: number;
    podiumRate: number;
    wins: number;
    podiums: number;

    // Trend classification
    overallTrendScore: number; // composite objective progression score
    trendStatus: TrendStatus;
    archetype: string;
    archetypeEmoji: string;
    aiSummary: string;

    // Location & discipline breakdowns
    byLocation: Record<string, {
        races: number;
        avgLapMs: number | null;
        bestLapMs: number | null;
        recentAvgLapMs: number | null;
        avgCleanShootMs: number | null;
        avgTotalMs: number;
        bestTotalMs: number;
        shootingAcc: number;
        avgPercentile: number;
        wins: number;
    }>;

    // Last 6 races for mini-history
    recentHistory: {
        year: number;
        eventName: string;
        location: string;
        type: string;
        rank: number;
        participants: number;
        percentile: number;
        shootingAcc: number | null;
        skiPaceIndex: number | null;
        totalTime: number;
    }[];
}

export interface RacePredictionItem {
    competitorId: number;
    firstName: string;
    winProb: number; // 0..100
    podiumProb: number; // 0..100
    predictedTotalMs: number;
    predictedSkiMs: number;
    predictedRangeMs: number;
    predictedErrors: number;
    totalShots: number;
    confidence: 'Élevée' | 'Moyenne' | 'Extrapolée';
    verdict: string;
    formScore: number;
    siteRacesCount: number;
}

export interface SiteSpeedPrediction {
    location: string;
    eventsCount: number;
    dominantType: string;
    fastestSkiers: {
        competitorId: number;
        firstName: string;
        predictedLapMs: number;
        bestRecordedLapMs: number | null;
        skiDelta: number;
        siteRaces: number;
        confidence: 'Élevée' | 'Moyenne' | 'Extrapolée';
    }[];
    fastestOverall: {
        competitorId: number;
        firstName: string;
        predictedTotalMs: number;
        winProb: number;
        shootingAcc: number;
        siteRaces: number;
    }[];
    bestShootersOnSite: {
        competitorId: number;
        firstName: string;
        predictedAcc: number;
        shootingDelta: number;
        siteRaces: number;
    }[];
}

export interface DuelPrediction {
    a: AthleteAiProfile;
    b: AthleteAiProfile;
    location: string;
    type: string;
    aWinProb: number;
    bWinProb: number;
    aPredictedTotalMs: number;
    bPredictedTotalMs: number;
    aPredictedErrors: number;
    bPredictedErrors: number;
    skiAdvantage: { winnerId: number; diffSec: number };
    shootAdvantage: { winnerId: number; diffPct: number };
    formAdvantage: { winnerId: number; diffPts: number };
    xFactor: string;
}

export interface AiAnalysisBundle {
    allProfiles: AthleteAiProfile[];
    eligibleProfiles: AthleteAiProfile[];
    inFormRanking: AthleteAiProfile[];
    topProgressionsOverall: AthleteAiProfile[];
    topProgressionsShooting: AthleteAiProfile[];
    topProgressionsSki: AthleteAiProfile[];
    regressions: AthleteAiProfile[];
    mostConsistent: AthleteAiProfile[];
    sitePredictions: SiteSpeedPrediction[];
    availableLocations: string[];
    availableTypes: string[];
    maxYear: number;
    highlights: {
        hottestAthlete: AthleteAiProfile | null;
        biggestProgression: AthleteAiProfile | null;
        shootingImprover: AthleteAiProfile | null;
        skiImprover: AthleteAiProfile | null;
        metronome: AthleteAiProfile | null;
        watchAlert: AthleteAiProfile | null;
    };
}

const DEFAULT_PENALTY_LOOP_MS = 8200; // Fallback per missed target in sprint/pursuit
const INDIVIDUAL_MISS_PENALTY_MS = 15000; // Real Individual penalty rule (+15s per miss)

// Competitors explicitly excluded from ALL AI predictions/rankings regardless of theme
const EXCLUDED_AI_FIRST_NAMES = new Set(['mathis']);

export function isExcludedFromAi(name: string | undefined): boolean {
    if (!name) return false;
    return EXCLUDED_AI_FIRST_NAMES.has(getFirstName(name).trim().toLowerCase());
}

function getDisciplineLapFactor(type: string): number {
    if (type === 'individual') return 1.06;
    if (type === 'pursuit') return 1.02;
    return 1.0;
}

function getDuration(end: number | undefined, start: number): number | null {
    if (end === undefined) return null;
    const isEndTs = end > 1000000000000;
    const isStartTs = start > 1000000000000;
    const diff = isEndTs === isStartTs ? end - start : end;
    return diff > 0 ? diff : null;
}

function median(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) / 2
        : sorted[mid];
}

function mean(values: number[]): number {
    if (values.length === 0) return 0;
    return values.reduce((a, b) => a + b, 0) / values.length;
}

function stdDev(values: number[]): number {
    if (values.length <= 1) return 0;
    const m = mean(values);
    const variance = values.reduce((acc, v) => acc + (v - m) ** 2, 0) / values.length;
    return Math.sqrt(variance);
}

function weightedMean(items: { value: number; weight: number }[]): number {
    let sumW = 0;
    let sumV = 0;
    for (const item of items) {
        sumV += item.value * item.weight;
        sumW += item.weight;
    }
    return sumW > 0 ? sumV / sumW : 0;
}

function clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
}

function createRng(seed: number) {
    let t = seed >>> 0;
    return () => {
        t += 0x6D2B79F5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function gaussianRandom(rng: () => number): number {
    let u = 0;
    let v = 0;
    while (u === 0) u = rng();
    while (v === 0) v = rng();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

export function buildEnrichedRaces(events: BiathlonEvent[], races: Race[]): EnrichedRace[] {
    const nonRelayEvents = events.filter(e => e.type !== 'relay');

    // Pass 0: Measure empirical clean 5/5 shoot duration & penalty loop cost per site
    const maxDataYear = nonRelayEvents.reduce((mx, e) => Math.max(mx, new Date(e.date).getFullYear()), 0) || new Date().getFullYear();
    const cleanStagesByLoc = new Map<string, { dur: number; year: number }[]>();
    const dirtyStagesByLoc = new Map<string, { dur: number; errors: number; year: number }[]>();

    for (const event of nonRelayEvents) {
        const loc = event.location || 'Feucherolles';
        const isIndiv = event.type === 'individual';
        const usesLoops = !isIndiv || Boolean((event as BiathlonEvent & { usePenaltyLoops?: boolean }).usePenaltyLoops);
        const yr = new Date(event.date).getFullYear();
        const evRaces = races.filter(r => r.eventId === event.id && r.totalTime && r.totalTime > 0);

        for (const r of evRaces) {
            const s = r.splits || {};
            const stList: { start?: number; end?: number; errors: number }[] = isIndiv
                ? [
                    { start: s.lap1, end: s.shoot1, errors: r.shooting1?.errors || 0 },
                    { start: s.lap2, end: s.shoot2, errors: r.shooting2?.errors || 0 },
                    { start: s.lap3, end: s.shoot3, errors: r.shooting3?.errors || 0 },
                    { start: s.lap4, end: s.shoot4, errors: r.shooting4?.errors || 0 },
                ]
                : [
                    { start: s.lap1, end: s.shoot1, errors: r.shooting1?.errors || 0 },
                    { start: s.lap2, end: s.shoot2, errors: r.shooting2?.errors || 0 },
                ];

            for (const st of stList) {
                if (st.start === undefined || st.end === undefined || st.end <= st.start) continue;
                const dur = st.end - st.start;
                if (dur < 8000 || dur > 120000) continue;
                if (st.errors === 0 || !usesLoops) {
                    const arr = cleanStagesByLoc.get(loc) || [];
                    arr.push({ dur, year: yr });
                    cleanStagesByLoc.set(loc, arr);
                } else if (usesLoops && st.errors >= 1) {
                    const arr = dirtyStagesByLoc.get(loc) || [];
                    arr.push({ dur, errors: st.errors, year: yr });
                    dirtyStagesByLoc.set(loc, arr);
                }
            }
        }
    }

    const siteCleanShootRef = new Map<string, number>();
    const sitePenaltyLoopRef = new Map<string, number>();
    const allLocsPass0 = new Set([...cleanStagesByLoc.keys(), ...dirtyStagesByLoc.keys()]);
    for (const loc of allLocsPass0) {
        const cleanAll = cleanStagesByLoc.get(loc) || [];
        const cleanRecent = cleanAll.filter(x => x.year >= maxDataYear - 1);
        const cleanPool = cleanRecent.length >= 3 ? cleanRecent : cleanAll;
        const cleanMed = cleanPool.length > 0 ? clamp(median(cleanPool.map(x => x.dur)), 13000, 38000) : 19500;
        siteCleanShootRef.set(loc, cleanMed);

        const dirtyAll = dirtyStagesByLoc.get(loc) || [];
        const perErr = dirtyAll
            .map(d => (d.dur - cleanMed) / d.errors)
            .filter(v => v >= 3000 && v <= 20000);
        const penMed = perErr.length >= 2 ? clamp(median(perErr), 6500, 14000) : DEFAULT_PENALTY_LOOP_MS;
        sitePenaltyLoopRef.set(loc, penMed);
    }

    const rawRows: Omit<EnrichedRace, 'skiPaceIndex' | 'totalPaceIndex'>[] = [];

    for (const event of nonRelayEvents) {
        const evRaces = races
            .filter(r => r.eventId === event.id && r.totalTime && r.totalTime > 0)
            .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

        if (evRaces.length === 0) continue;

        const isIndividual = event.type === 'individual';
        const usesLoops = !isIndividual || Boolean((event as BiathlonEvent & { usePenaltyLoops?: boolean }).usePenaltyLoops);
        const dateObj = new Date(event.date);
        const year = dateObj.getFullYear();
        const location = event.location || 'Feucherolles';
        const type = event.type || 'sprint';
        const locCleanRef = siteCleanShootRef.get(location) || 19500;
        const locPenRef = sitePenaltyLoopRef.get(location) || DEFAULT_PENALTY_LOOP_MS;

        evRaces.forEach((race, idx) => {
            const rank = idx + 1;
            const participants = evRaces.length;
            // Hazen midpoint percentile: fair for both 2-person elite duels and 15-person sprints
            const percentileRank = ((participants - rank + 0.5) / participants) * 100;

            const s = race.splits || {};
            const startVal = s.start || 0;
            const finishVal = s.finish || race.totalTime || 0;
            const totalDuration = getDuration(finishVal, startVal) || race.totalTime || 0;

            const laps: number[] = [];
            const l1 = getDuration(s.lap1, startVal);
            if (l1 && l1 > 2000 && l1 < 600000) laps.push(l1);
            if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) laps.push(s.lap2 - s.shoot1);
            const lastShoot = isIndividual ? s.shoot4 : s.shoot2;
            const prevLapBeforeLastShoot = isIndividual ? s.lap4 : s.lap2;
            if (isIndividual) {
                if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) laps.push(s.lap3 - s.shoot2);
                if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) laps.push(s.lap4 - s.shoot3);
            }
            const lastShootIsMonotonic =
                lastShoot !== undefined &&
                (prevLapBeforeLastShoot === undefined || lastShoot > prevLapBeforeLastShoot);
            if (lastShootIsMonotonic && lastShoot !== undefined) {
                let lastLapTime: number | null = null;
                if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) {
                    lastLapTime = s.finish - lastShoot;
                } else if (lastShoot < 1e12 && totalDuration > lastShoot) {
                    lastLapTime = totalDuration - lastShoot;
                } else if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime) {
                    const absFinish = startVal + race.totalTime;
                    if (absFinish > lastShoot) lastLapTime = absFinish - lastShoot;
                }
                if (lastLapTime && lastLapTime > 2000 && lastLapTime < 600000) {
                    laps.push(lastLapTime);
                }
            }

            const shoots: number[] = [];
            if (s.shoot1 !== undefined && s.lap1 !== undefined && s.shoot1 > s.lap1) shoots.push(s.shoot1 - s.lap1);
            if (s.shoot2 !== undefined && s.lap2 !== undefined && s.shoot2 > s.lap2) shoots.push(s.shoot2 - s.lap2);
            if (isIndividual) {
                if (s.shoot3 !== undefined && s.lap3 !== undefined && s.shoot3 > s.lap3) shoots.push(s.shoot3 - s.lap3);
                if (s.shoot4 !== undefined && s.lap4 !== undefined && s.shoot4 > s.lap4) shoots.push(s.shoot4 - s.lap4);
            }

            let pShots = 0, pHits = 0, sShots = 0, sHits = 0;
            if (isIndividual) {
                if (race.shooting1) { pShots += 5; pHits += 5 - (race.shooting1.errors || 0); }
                if (race.shooting2) { pShots += 5; pHits += 5 - (race.shooting2.errors || 0); }
                if (race.shooting3) { sShots += 5; sHits += 5 - (race.shooting3.errors || 0); }
                if (race.shooting4) { sShots += 5; sHits += 5 - (race.shooting4.errors || 0); }
            } else {
                if (race.shooting1) { pShots += 5; pHits += 5 - (race.shooting1.errors || 0); }
                if (race.shooting2) { sShots += 5; sHits += 5 - (race.shooting2.errors || 0); }
            }

            const totalShots = pShots + sShots;
            const totalHits = pHits + sHits;
            const errors = totalShots - totalHits;

            const skiTime = laps.length >= 2 ? laps.reduce((a, b) => a + b, 0) : null;
            const avgLapTime = laps.length >= 2 ? (skiTime! / laps.length) : null;
            const sprintEquivLapMs = avgLapTime !== null ? avgLapTime / getDisciplineLapFactor(type) : null;
            const shootTime = shoots.length >= 1 ? shoots.reduce((a, b) => a + b, 0) : null;

            // Clean shooting time per visit (subtracting site-calibrated penalty loops when run inside range splits)
            let cleanShootPerVisitMs: number | null = null;
            if (shootTime !== null && shoots.length > 0) {
                const penaltyInsideRange = usesLoops ? errors * locPenRef : 0;
                const cleanTotal = Math.max(shoots.length * 11500, shootTime - penaltyInsideRange);
                cleanShootPerVisitMs = cleanTotal / shoots.length;
            }

            rawRows.push({
                raceId: race.id!,
                eventId: event.id!,
                eventName: event.name,
                competitorId: race.competitorId,
                date: dateObj,
                timestamp: dateObj.getTime(),
                year,
                location,
                type,
                rank,
                participants,
                percentileRank,
                totalTime: race.totalTime!,
                skiTime,
                avgLapTime,
                sprintEquivLapMs,
                shootTime,
                cleanShootPerVisitMs,
                siteCleanShootRefMs: locCleanRef,
                sitePenaltyLoopMs: locPenRef,
                proneAcc: pShots > 0 ? (pHits / pShots) * 100 : null,
                standAcc: sShots > 0 ? (sHits / sShots) * 100 : null,
                totalAcc: totalShots > 0 ? (totalHits / totalShots) * 100 : null,
                errors,
                totalShots,
            });
        });
    }

    // Compute cross-site calibrated baselines (sprint-equivalent laps, recency-aware)
    const locRaceCounts = new Map<string, number>();
    rawRows.forEach(r => locRaceCounts.set(r.location, (locRaceCounts.get(r.location) || 0) + 1));
    const sortedLocs = Array.from(locRaceCounts.keys()).sort((a, b) => (locRaceCounts.get(b) || 0) - (locRaceCounts.get(a) || 0));
    const refSite = sortedLocs[0] || 'Feucherolles';

    const refSiteRecentLaps = rawRows.filter(r => r.location === refSite && r.year >= maxDataYear - 1 && r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!);
    const refSiteAllLaps = rawRows.filter(r => r.location === refSite && r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!);
    const refSiteMedianLap = median(refSiteRecentLaps.length >= 6 ? refSiteRecentLaps : refSiteAllLaps) || 80000;

    const refSiteSprintTotals = rawRows.filter(r => r.location === refSite && r.type === 'sprint' && r.totalTime > 0).map(r => r.totalTime);
    const refSiteMedianSprintTotal = median(refSiteSprintTotals) || 300000;

    // Recent sprint-equiv lap & sprint total per athlete on refSite
    const athleteRefLap = new Map<number, number>();
    const athleteRefTotal = new Map<number, number>();
    const athleteIds = Array.from(new Set(rawRows.map(r => r.competitorId)));
    for (const cid of athleteIds) {
        const cRecentLaps = rawRows.filter(r => r.competitorId === cid && r.location === refSite && r.year >= maxDataYear - 1 && r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!);
        const cAllLaps = rawRows.filter(r => r.competitorId === cid && r.location === refSite && r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!);
        const useLaps = cRecentLaps.length > 0 ? cRecentLaps : cAllLaps;
        if (useLaps.length > 0) athleteRefLap.set(cid, mean(useLaps));

        const cTots = rawRows.filter(r => r.competitorId === cid && r.location === refSite && r.type === 'sprint').map(r => r.totalTime);
        if (cTots.length > 0) athleteRefTotal.set(cid, mean(cTots));
    }

    const siteLapBaseline = new Map<string, number>();
    const siteTypeTotalBaseline = new Map<string, number>();

    for (const loc of sortedLocs) {
        if (loc === refSite) {
            siteLapBaseline.set(loc, refSiteMedianLap);
        } else {
            const ratios: number[] = [];
            for (const cid of athleteIds) {
                const refL = athleteRefLap.get(cid);
                if (!refL) continue;
                const locLaps = rawRows.filter(r => r.competitorId === cid && r.location === loc && r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!);
                if (locLaps.length > 0) ratios.push(mean(locLaps) / refL);
            }
            const locAllLaps = rawRows.filter(r => r.location === loc && r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!);
            const calibrated = ratios.length > 0
                ? refSiteMedianLap * median(ratios)
                : (median(locAllLaps) || refSiteMedianLap);
            siteLapBaseline.set(loc, calibrated);
        }
    }

    const locTypes = Array.from(new Set(rawRows.map(r => `${r.location}___${r.type}`)));
    for (const lt of locTypes) {
        const [loc, type] = lt.split('___');
        if (loc === refSite && type === 'sprint') {
            siteTypeTotalBaseline.set(lt, refSiteMedianSprintTotal);
        } else {
            const ratios: number[] = [];
            for (const cid of athleteIds) {
                const refT = athleteRefTotal.get(cid);
                if (!refT) continue;
                const ltTots = rawRows.filter(r => r.competitorId === cid && r.location === loc && r.type === type && r.totalTime > 0).map(r => r.totalTime);
                if (ltTots.length > 0) ratios.push(mean(ltTots) / refT);
            }
            const ltAllTotals = rawRows.filter(r => r.location === loc && r.type === type && r.totalTime > 0).map(r => r.totalTime);
            const calibrated = ratios.length > 0
                ? refSiteMedianSprintTotal * median(ratios)
                : (median(ltAllTotals) || refSiteMedianSprintTotal);
            siteTypeTotalBaseline.set(lt, calibrated);
        }
    }

    const enriched: EnrichedRace[] = rawRows.map(row => {
        const baseLap = siteLapBaseline.get(row.location) || 80000;
        const baseTotal = siteTypeTotalBaseline.get(`${row.location}___${row.type}`) || 300000;

        const skiPaceIndex = row.sprintEquivLapMs && row.sprintEquivLapMs > 0 ? (baseLap / row.sprintEquivLapMs) * 100 : null;
        const totalPaceIndex = row.totalTime > 0 ? (baseTotal / row.totalTime) * 100 : null;

        return {
            ...row,
            skiPaceIndex,
            totalPaceIndex,
        };
    });

    return enriched.sort((a, b) => a.timestamp - b.timestamp);
}

export function computeAiAnalysis(
    competitors: Competitor[],
    events: BiathlonEvent[],
    races: Race[]
): AiAnalysisBundle {
    const enriched = buildEnrichedRaces(events, races);
    const allYears = Array.from(new Set(enriched.map(r => r.year))).sort((a, b) => b - a);
    const maxYear = allYears[0] || new Date().getFullYear();

    const locCounts = new Map<string, number>();
    const typeSet = new Set<string>();
    enriched.forEach(r => {
        locCounts.set(r.location, (locCounts.get(r.location) || 0) + 1);
        typeSet.add(r.type);
    });
    const availableLocations = Array.from(locCounts.keys()).sort((a, b) => (locCounts.get(b) || 0) - (locCounts.get(a) || 0));
    const typeOrder = ['sprint', 'pursuit', 'individual'];
    const availableTypes = Array.from(typeSet).sort((a, b) => {
        const ia = typeOrder.indexOf(a);
        const ib = typeOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const allProfiles: AthleteAiProfile[] = [];

    for (const comp of competitors) {
        if (comp.id === undefined) continue;
        if (isExcludedFromAi(comp.name)) continue;
        const compRaces = enriched
            .filter(r => r.competitorId === comp.id)
            .sort((a, b) => a.timestamp - b.timestamp);

        if (compRaces.length === 0) continue;

        const years = Array.from(new Set(compRaces.map(r => r.year))).sort((a, b) => a - b);
        const distinctYears = years.length;
        const lastYear = years[years.length - 1];
        const isRecentlyActive = lastYear >= maxYear - 1;
        const isEligible = compRaces.length >= 3 && distinctYears >= 2 && isRecentlyActive;

        const wins = compRaces.filter(r => r.rank === 1).length;
        const podiums = compRaces.filter(r => r.rank <= 3).length;
        const winRate = (wins / compRaces.length) * 100;
        const podiumRate = (podiums / compRaces.length) * 100;

        // Split into early vs recent window for objective trend analysis
        const n = compRaces.length;
        const recentCount = Math.max(2, Math.min(5, Math.ceil(n * 0.35)));
        const recentSlice = compRaces.slice(n - recentCount);
        const earlySlice = n > recentCount ? compRaces.slice(0, n - recentCount) : compRaces.slice(0, Math.max(1, Math.floor(n / 2)));

        // Exponential recency weights
        const weightedRaces = compRaces.map((r, idx) => {
            const indexWeight = Math.pow(1.25, idx - (n - 1));
            const yearGap = Math.max(0, maxYear - r.year);
            const yearWeight = Math.pow(0.82, yearGap);
            return { race: r, weight: indexWeight * (0.45 + 0.55 * yearWeight) };
        });

        // Percentiles
        const careerPercentile = mean(compRaces.map(r => r.percentileRank));
        const earlyPercentile = mean(earlySlice.map(r => r.percentileRank));
        const recentPercentile = mean(recentSlice.map(r => r.percentileRank));
        const weightedPercentile = weightedMean(weightedRaces.map(w => ({ value: w.race.percentileRank, weight: w.weight })));
        const percentileDelta = recentPercentile - earlyPercentile;

        // Total Pace Index vs Site+Type baseline
        const paceRaces = compRaces.filter(r => r.totalPaceIndex !== null);
        const earlyPace = earlySlice.filter(r => r.totalPaceIndex !== null);
        const recentPace = recentSlice.filter(r => r.totalPaceIndex !== null);
        const careerTotalPaceIndex = paceRaces.length > 0 ? mean(paceRaces.map(r => r.totalPaceIndex!)) : 100;
        const earlyTotalPaceIndex = earlyPace.length > 0 ? mean(earlyPace.map(r => r.totalPaceIndex!)) : careerTotalPaceIndex;
        const recentTotalPaceIndex = recentPace.length > 0 ? mean(recentPace.map(r => r.totalPaceIndex!)) : careerTotalPaceIndex;
        const weightedTotalPaceIndex = weightedRaces.some(w => w.race.totalPaceIndex !== null)
            ? weightedMean(weightedRaces.filter(w => w.race.totalPaceIndex !== null).map(w => ({ value: w.race.totalPaceIndex!, weight: w.weight })))
            : 100;
        const totalPaceDelta = recentTotalPaceIndex - earlyTotalPaceIndex;

        // Shooting
        const shootRaces = compRaces.filter(r => r.totalAcc !== null);
        const earlyShoot = earlySlice.filter(r => r.totalAcc !== null);
        const recentShoot = recentSlice.filter(r => r.totalAcc !== null);

        const careerShootingAcc = mean(shootRaces.map(r => r.totalAcc!));
        const earlyShootingAcc = earlyShoot.length > 0 ? mean(earlyShoot.map(r => r.totalAcc!)) : careerShootingAcc;
        const recentShootingAcc = recentShoot.length > 0 ? mean(recentShoot.map(r => r.totalAcc!)) : careerShootingAcc;
        const weightedShootingAcc = weightedMean(
            weightedRaces.filter(w => w.race.totalAcc !== null).map(w => ({ value: w.race.totalAcc!, weight: w.weight }))
        );
        const shootingDelta = recentShootingAcc - earlyShootingAcc;

        const careerProneAcc = mean(compRaces.filter(r => r.proneAcc !== null).map(r => r.proneAcc!));
        const earlyProneAcc = mean(earlySlice.filter(r => r.proneAcc !== null).map(r => r.proneAcc!));
        const recentProneAcc = mean(recentSlice.filter(r => r.proneAcc !== null).map(r => r.proneAcc!));
        const proneDelta = (recentProneAcc || careerProneAcc) - (earlyProneAcc || careerProneAcc);

        const careerStandAcc = mean(compRaces.filter(r => r.standAcc !== null).map(r => r.standAcc!));
        const earlyStandAcc = mean(earlySlice.filter(r => r.standAcc !== null).map(r => r.standAcc!));
        const recentStandAcc = mean(recentSlice.filter(r => r.standAcc !== null).map(r => r.standAcc!));
        const standDelta = (recentStandAcc || careerStandAcc) - (earlyStandAcc || careerStandAcc);

        // Ski speed index (vs fixed site baseline!)
        const skiRaces = compRaces.filter(r => r.skiPaceIndex !== null);
        const earlySki = earlySlice.filter(r => r.skiPaceIndex !== null);
        const recentSki = recentSlice.filter(r => r.skiPaceIndex !== null);

        const careerSkiIndex = skiRaces.length > 0 ? mean(skiRaces.map(r => r.skiPaceIndex!)) : 100;
        const earlySkiIndex = earlySki.length > 0 ? mean(earlySki.map(r => r.skiPaceIndex!)) : careerSkiIndex;
        const recentSkiIndex = recentSki.length > 0 ? mean(recentSki.map(r => r.skiPaceIndex!)) : careerSkiIndex;
        const weightedSkiIndex = weightedRaces.some(w => w.race.skiPaceIndex !== null)
            ? weightedMean(weightedRaces.filter(w => w.race.skiPaceIndex !== null).map(w => ({ value: w.race.skiPaceIndex!, weight: w.weight })))
            : 100;
        const skiDelta = recentSkiIndex - earlySkiIndex;

        // Clean shooting duration per visit + site-independent relative shooting speed ratio
        const cleanShootAll = compRaces.filter(r => r.cleanShootPerVisitMs !== null).map(r => r.cleanShootPerVisitMs!);
        const cleanShootEarly = earlySlice.filter(r => r.cleanShootPerVisitMs !== null).map(r => r.cleanShootPerVisitMs!);
        const cleanShootRecent = recentSlice.filter(r => r.cleanShootPerVisitMs !== null).map(r => r.cleanShootPerVisitMs!);
        const avgCleanShootMs = cleanShootAll.length > 0 ? mean(cleanShootAll) : 20000;
        const recentCleanShootMs = cleanShootRecent.length > 0 ? mean(cleanShootRecent) : avgCleanShootMs;
        const weightedShootRatioItems = weightedRaces
            .filter(w => w.race.cleanShootPerVisitMs !== null && w.race.siteCleanShootRefMs > 0)
            .map(w => ({ value: w.race.cleanShootPerVisitMs! / w.race.siteCleanShootRefMs, weight: w.weight }));
        const cleanShootSpeedRatio = weightedShootRatioItems.length > 0
            ? clamp(weightedMean(weightedShootRatioItems), 0.75, 1.32)
            : 1.0;
        const shootSpeedDeltaMs = cleanShootEarly.length > 0 && cleanShootRecent.length > 0
            ? recentCleanShootMs - mean(cleanShootEarly)
            : 0;

        // Consistency (combination of total pace stability & shooting stability)
        const paceStd = stdDev(paceRaces.map(r => r.totalPaceIndex!));
        const consistencyScore = clamp(Math.round(100 - paceStd * 2.4), 20, 98);

        // Normalize pace indices to 0..100 scale (site median 100 -> ~60, 120 -> ~98, 80 -> ~22)
        const skiNormCareer = clamp((careerSkiIndex - 70) * 2.0, 5, 100);
        const skiNormWeighted = clamp((weightedSkiIndex - 70) * 2.0, 5, 100);
        const totalPaceNormCareer = clamp((careerTotalPaceIndex - 70) * 2.0, 5, 100);
        const totalPaceNormWeighted = clamp((weightedTotalPaceIndex - 70) * 2.0, 5, 100);

        const careerPowerRating = Math.round(
            clamp(
                totalPaceNormCareer * 0.35 +
                careerPercentile * 0.25 +
                skiNormCareer * 0.20 +
                careerShootingAcc * 0.20,
                0,
                100
            )
        );

        // Activity multiplier for "Forme du moment"
        const recencyFactor = lastYear === maxYear
            ? 1.0
            : lastYear === maxYear - 1
                ? 0.96
                : Math.max(0.72, 1 - (maxYear - lastYear) * 0.07);

        const rawFormScore =
            totalPaceNormWeighted * 0.36 +
            weightedPercentile * 0.24 +
            skiNormWeighted * 0.20 +
            weightedShootingAcc * 0.20;

        const formScore = Math.round(clamp(rawFormScore * recencyFactor, 0, 100));

        // Objective Progression Score (based on clock speed vs site baseline + shooting accuracy!)
        const overallTrendScore = Number(
            (totalPaceDelta * 1.3 + skiDelta * 1.1 + shootingDelta * 0.55).toFixed(1)
        );

        let trendStatus: TrendStatus = 'stable';
        if (overallTrendScore >= 6) trendStatus = 'surging';
        else if (overallTrendScore >= 2) trendStatus = 'rising';
        else if (overallTrendScore <= -3.5) trendStatus = 'declining';

        // Archetype classification
        let archetype = 'Polyvalent';
        let archetypeEmoji = '⚡';
        if (careerPowerRating >= 78 && winRate >= 25) {
            archetype = 'Patron du Circuit';
            archetypeEmoji = '👑';
        } else if (careerShootingAcc >= 75 && careerShootingAcc - skiNormCareer > 6) {
            archetype = 'Sniper d\'Élite';
            archetypeEmoji = '🎯';
        } else if (careerSkiIndex >= 108 && skiNormCareer - careerShootingAcc > 6) {
            archetype = 'Fusée sur Skis';
            archetypeEmoji = '🚀';
        } else if (consistencyScore >= 82 && compRaces.length >= 5) {
            archetype = 'Métronome';
            archetypeEmoji = '⏱️';
        } else if (trendStatus === 'surging') {
            archetype = 'Étoile Montante';
            archetypeEmoji = '📈';
        } else if (podiumRate >= 35) {
            archetype = 'Chasseur de Podiums';
            archetypeEmoji = '🏅';
        }

        // Natural-language AI summary
        const summaryParts: string[] = [];
        if (trendStatus === 'surging') {
            summaryParts.push('Forte montée en puissance sur ses dernières courses');
        } else if (trendStatus === 'rising') {
            summaryParts.push('Progression régulière par rapport à ses débuts');
        } else if (trendStatus === 'declining') {
            summaryParts.push('Légère baisse de régime par rapport à son pic historique');
        } else {
            summaryParts.push('Rendement très constant au fil des saisons');
        }

        if (shootingDelta >= 5) {
            summaryParts.push(`belle progression au tir (+${shootingDelta.toFixed(1)}%)`);
        } else if (shootingDelta <= -5) {
            summaryParts.push(`précision tir en recul (${shootingDelta.toFixed(1)}%)`);
        } else if (recentShootingAcc >= 75) {
            summaryParts.push(`très solide au pas de tir (${recentShootingAcc.toFixed(0)}%)`);
        }

        if (skiDelta >= 2.5) {
            summaryParts.push(`vitesse ski en hausse (+${skiDelta.toFixed(1)}%)`);
        } else if (skiDelta <= -2.5) {
            summaryParts.push(`vitesse ski en baisse (${skiDelta.toFixed(1)}%)`);
        } else if (recentSkiIndex >= 107) {
            summaryParts.push(`très rapide sur les skis`);
        }

        const aiSummary = summaryParts.join(' • ') + '.';

        // Location breakdown (discipline-normalized sprint-equiv laps + recency-weighted shooting)
        const byLocation: AthleteAiProfile['byLocation'] = {};
        const locs = Array.from(new Set(compRaces.map(r => r.location)));
        for (const loc of locs) {
            const locRaces = compRaces.filter(r => r.location === loc);
            const locLaps = locRaces.filter(r => r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!);
            const locRawLaps = locRaces.filter(r => r.avgLapTime !== null).map(r => r.avgLapTime!);

            // Strong recency weighting on this site (recent 2025/2026 races dominate over 2021)
            const locWeighted = locRaces.map((r, idx) => {
                const idxW = Math.pow(1.45, idx - (locRaces.length - 1));
                const yrW = Math.pow(0.72, Math.max(0, maxYear - r.year));
                return { race: r, weight: idxW * (0.25 + 0.75 * yrW) };
            });

            const locRecentLapsWeighted = locWeighted
                .filter(w => w.race.sprintEquivLapMs !== null)
                .map(w => ({ value: w.race.sprintEquivLapMs!, weight: w.weight }));
            const locRecentCleanShoots = locWeighted
                .filter(w => w.race.cleanShootPerVisitMs !== null)
                .map(w => ({ value: w.race.cleanShootPerVisitMs!, weight: w.weight }));
            const locAccWeighted = locWeighted
                .filter(w => w.race.totalAcc !== null)
                .map(w => ({ value: w.race.totalAcc!, weight: w.weight }));

            byLocation[loc] = {
                races: locRaces.length,
                avgLapMs: locLaps.length > 0 ? mean(locLaps) : null,
                bestLapMs: locRawLaps.length > 0 ? Math.min(...locRawLaps) : null,
                recentAvgLapMs: locRecentLapsWeighted.length > 0 ? weightedMean(locRecentLapsWeighted) : null,
                avgCleanShootMs: locRecentCleanShoots.length > 0 ? weightedMean(locRecentCleanShoots) : null,
                avgTotalMs: mean(locRaces.map(r => r.totalTime)),
                bestTotalMs: Math.min(...locRaces.map(r => r.totalTime)),
                shootingAcc: locAccWeighted.length > 0 ? weightedMean(locAccWeighted) : careerShootingAcc,
                avgPercentile: mean(locRaces.map(r => r.percentileRank)),
                wins: locRaces.filter(r => r.rank === 1).length,
            };
        }

        const recentHistory = compRaces.slice(-6).map(r => ({
            year: r.year,
            eventName: r.eventName,
            location: r.location,
            type: r.type,
            rank: r.rank,
            participants: r.participants,
            percentile: Math.round(r.percentileRank),
            shootingAcc: r.totalAcc !== null ? Math.round(r.totalAcc) : null,
            skiPaceIndex: r.skiPaceIndex !== null ? Number(r.skiPaceIndex.toFixed(1)) : null,
            totalTime: r.totalTime,
        }));

        allProfiles.push({
            id: comp.id,
            name: comp.name,
            firstName: getFirstName(comp.name),
            totalRaces: compRaces.length,
            distinctYears,
            years,
            lastYear,
            isRecentlyActive,
            isEligible,
            formScore,
            careerPowerRating,
            consistencyScore,
            careerPercentile,
            recentPercentile,
            percentileDelta,
            careerTotalPaceIndex,
            recentTotalPaceIndex,
            totalPaceDelta,
            careerShootingAcc,
            recentShootingAcc,
            shootingDelta,
            careerProneAcc,
            recentProneAcc,
            proneDelta,
            careerStandAcc,
            recentStandAcc,
            standDelta,
            careerSkiIndex,
            recentSkiIndex,
            skiDelta,
            avgCleanShootMs,
            recentCleanShootMs,
            cleanShootSpeedRatio,
            shootSpeedDeltaMs,
            winRate,
            podiumRate,
            wins,
            podiums,
            overallTrendScore,
            trendStatus,
            archetype,
            archetypeEmoji,
            aiSummary,
            byLocation,
            recentHistory,
        });
    }

    const multiYearProfiles = allProfiles.filter(p => p.totalRaces >= 3 && p.distinctYears >= 2);
    const activeMultiYear = multiYearProfiles.filter(p => p.isRecentlyActive);
    const eligibleProfiles = activeMultiYear.length >= 3 ? activeMultiYear : multiYearProfiles;

    const inFormRanking = [...eligibleProfiles].sort((a, b) => {
        if (b.formScore !== a.formScore) return b.formScore - a.formScore;
        return b.careerPowerRating - a.careerPowerRating;
    });

    const topProgressionsOverall = [...eligibleProfiles]
        .filter(p => p.overallTrendScore > 0)
        .sort((a, b) => b.overallTrendScore - a.overallTrendScore);

    const topProgressionsShooting = [...eligibleProfiles]
        .filter(p => p.shootingDelta > 0)
        .sort((a, b) => b.shootingDelta - a.shootingDelta);

    const topProgressionsSki = [...eligibleProfiles]
        .filter(p => p.skiDelta > 0)
        .sort((a, b) => b.skiDelta - a.skiDelta);

    const regressions = [...eligibleProfiles]
        .filter(p => p.overallTrendScore < 0 || p.shootingDelta < -3 || p.skiDelta < -2)
        .sort((a, b) => a.overallTrendScore - b.overallTrendScore);

    const mostConsistent = [...eligibleProfiles]
        .filter(p => p.totalRaces >= 4)
        .sort((a, b) => b.consistencyScore - a.consistencyScore);

    const sitePredictions: SiteSpeedPrediction[] = availableLocations.map(loc => {
        const locRaces = enriched.filter(r => r.location === loc);
        const locEventsCount = new Set(locRaces.map(r => r.eventId)).size;

        const discCounts = new Map<string, number>();
        locRaces.forEach(r => discCounts.set(r.type, (discCounts.get(r.type) || 0) + 1));
        const dominantType = Array.from(discCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'sprint';

        const siteMedianLap = (() => {
            const calibrated = locRaces
                .filter(r => r.sprintEquivLapMs !== null && r.skiPaceIndex !== null && r.skiPaceIndex > 0)
                .map(r => r.sprintEquivLapMs! * (r.skiPaceIndex! / 100));
            return median(calibrated) || median(locRaces.filter(r => r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!)) || 80000;
        })();

        const fastestSkiers = eligibleProfiles.map(p => {
            const locData = p.byLocation[loc];
            const extrapolated = siteMedianLap / (Math.max(70, p.recentSkiIndex) / 100);
            let predictedLapMs: number;
            let confidence: 'Élevée' | 'Moyenne' | 'Extrapolée' = 'Extrapolée';

            if (locData && locData.recentAvgLapMs && locData.races >= 3) {
                predictedLapMs = locData.recentAvgLapMs * 0.82 + extrapolated * 0.18;
                confidence = 'Élevée';
            } else if (locData && locData.recentAvgLapMs) {
                const w = locData.races >= 2 ? 0.68 : 0.52;
                predictedLapMs = locData.recentAvgLapMs * w + extrapolated * (1 - w);
                confidence = 'Moyenne';
            } else {
                predictedLapMs = extrapolated;
                confidence = 'Extrapolée';
            }

            return {
                competitorId: p.id,
                firstName: p.firstName,
                predictedLapMs,
                bestRecordedLapMs: locData?.bestLapMs ?? null,
                skiDelta: p.skiDelta,
                siteRaces: locData?.races || 0,
                confidence,
            };
        }).sort((a, b) => a.predictedLapMs - b.predictedLapMs);

        const racePreds = predictRaceOutcome(
            eligibleProfiles,
            enriched,
            loc,
            dominantType,
            eligibleProfiles.map(p => p.id)
        );

        const fastestOverall = racePreds.slice(0, 6).map(rp => {
            const prof = eligibleProfiles.find(p => p.id === rp.competitorId)!;
            return {
                competitorId: rp.competitorId,
                firstName: rp.firstName,
                predictedTotalMs: rp.predictedTotalMs,
                winProb: rp.winProb,
                shootingAcc: prof.byLocation[loc]?.shootingAcc ?? prof.recentShootingAcc,
                siteRaces: rp.siteRacesCount,
            };
        });

        const bestShootersOnSite = eligibleProfiles.map(p => {
            const locData = p.byLocation[loc];
            const predictedAcc = locData && locData.races >= 2
                ? locData.shootingAcc * 0.55 + p.recentShootingAcc * 0.45
                : p.recentShootingAcc * 0.7 + p.careerShootingAcc * 0.3;

            return {
                competitorId: p.id,
                firstName: p.firstName,
                predictedAcc,
                shootingDelta: p.shootingDelta,
                siteRaces: locData?.races || 0,
            };
        }).sort((a, b) => b.predictedAcc - a.predictedAcc);

        return {
            location: loc,
            eventsCount: locEventsCount,
            dominantType,
            fastestSkiers,
            fastestOverall,
            bestShootersOnSite,
        };
    });

    const activeEligible = eligibleProfiles.filter(p => p.isRecentlyActive);
    const hottestPool = activeEligible.length >= 3 ? activeEligible : eligibleProfiles;

    return {
        allProfiles,
        eligibleProfiles,
        inFormRanking,
        topProgressionsOverall,
        topProgressionsShooting,
        topProgressionsSki,
        regressions,
        mostConsistent,
        sitePredictions,
        availableLocations,
        availableTypes,
        maxYear,
        highlights: {
            hottestAthlete: [...hottestPool].sort((a, b) => b.formScore - a.formScore)[0] || null,
            biggestProgression: topProgressionsOverall[0] || null,
            shootingImprover: topProgressionsShooting[0] || null,
            skiImprover: topProgressionsSki[0] || null,
            metronome: mostConsistent[0] || null,
            watchAlert: regressions[0] || null,
        },
    };
}

/**
 * Monte Carlo Race Simulator (2,000 runs) for a specific Location + Discipline + Start List
 */
export function predictRaceOutcome(
    profiles: AthleteAiProfile[],
    enrichedRaces: EnrichedRace[],
    location: string,
    type: string,
    participantIds: number[]
): RacePredictionItem[] {
    const selected = profiles.filter(p => participantIds.includes(p.id) && !isExcludedFromAi(p.name));
    if (selected.length === 0) return [];

    const isIndividual = type === 'individual';
    const lapCount = isIndividual ? 5 : 3;
    const shootCount = isIndividual ? 4 : 2;
    const totalShots = shootCount * 5;

    const siteRaces = enrichedRaces.filter(r => r.location === location);
    const refPool = siteRaces.length > 0 ? siteRaces : enrichedRaces;

    const calibratedRefLaps = refPool
        .filter(r => r.sprintEquivLapMs !== null && r.skiPaceIndex !== null && r.skiPaceIndex > 0)
        .map(r => r.sprintEquivLapMs! * (r.skiPaceIndex! / 100));
    const refMedianLap = median(calibratedRefLaps) || median(refPool.filter(r => r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!)) || 80000;

    // Site-calibrated clean shooting visit time & penalty cost per miss
    const siteCleanShootRef = siteRaces.length > 0 ? siteRaces[siteRaces.length - 1].siteCleanShootRefMs : 19500;
    const sitePenaltyLoopMs = siteRaces.length > 0 ? siteRaces[siteRaces.length - 1].sitePenaltyLoopMs : DEFAULT_PENALTY_LOOP_MS;
    const penaltyPerMissMs = isIndividual ? INDIVIDUAL_MISS_PENALTY_MS : sitePenaltyLoopMs;
    const discLapFactor = getDisciplineLapFactor(type);

    const models = selected.map(p => {
        const locData = p.byLocation[location];
        const siteRacesCount = locData?.races || 0;
        const extrapolatedSprintLap = refMedianLap / (Math.max(70, p.recentSkiIndex) / 100);

        let expectedSprintLapMs: number;
        let confidence: 'Élevée' | 'Moyenne' | 'Extrapolée' = 'Extrapolée';

        if (locData && locData.recentAvgLapMs && siteRacesCount >= 3) {
            expectedSprintLapMs = locData.recentAvgLapMs * 0.85 + extrapolatedSprintLap * 0.15;
            confidence = 'Élevée';
        } else if (locData && locData.recentAvgLapMs) {
            const siteWeight = siteRacesCount >= 2 ? 0.68 : 0.55;
            expectedSprintLapMs = locData.recentAvgLapMs * siteWeight + extrapolatedSprintLap * (1 - siteWeight);
            confidence = 'Moyenne';
        } else {
            expectedSprintLapMs = extrapolatedSprintLap;
            confidence = 'Extrapolée';
        }

        const expectedLapMs = expectedSprintLapMs * discLapFactor;

        // Site-calibrated clean shooting visit duration (never imports Feucherolles 17s into Meribel 28s!)
        const extrapolatedSiteCleanShoot = siteCleanShootRef * p.cleanShootSpeedRatio;
        const expectedCleanShootPerVisit = locData && locData.avgCleanShootMs
            ? (siteRacesCount >= 3
                ? locData.avgCleanShootMs * 0.80 + extrapolatedSiteCleanShoot * 0.20
                : locData.avgCleanShootMs * 0.55 + extrapolatedSiteCleanShoot * 0.45)
            : extrapolatedSiteCleanShoot;

        const siteAcc = locData?.shootingAcc;
        const baseProne = clamp((p.recentProneAcc * 0.70 + p.careerProneAcc * 0.30) || p.recentShootingAcc, 20, 98);
        const baseStand = clamp((p.recentStandAcc * 0.70 + p.careerStandAcc * 0.30) || p.recentShootingAcc, 20, 98);
        const siteAdj = siteAcc !== undefined && siteRacesCount >= 2 ? (siteAcc - p.careerShootingAcc) * 0.20 : 0;

        const proneProb = clamp((baseProne + siteAdj) / 100, 0.2, 0.98);
        const standProb = clamp((baseStand + siteAdj) / 100, 0.2, 0.98);

        const lapStdMs = expectedLapMs * (0.032 + (100 - p.consistencyScore) * 0.0006);
        const shootStdMs = expectedCleanShootPerVisit * 0.10;

        const expectedSkiMs = expectedLapMs * lapCount;
        const expectedCleanRangeMs = expectedCleanShootPerVisit * shootCount;
        const expectedErrors = isIndividual
            ? 10 * (1 - proneProb) + 10 * (1 - standProb)
            : 5 * (1 - proneProb) + 5 * (1 - standProb);
        const expectedTotalMs = expectedSkiMs + expectedCleanRangeMs + expectedErrors * penaltyPerMissMs;

        return {
            profile: p,
            expectedLapMs,
            lapStdMs,
            expectedCleanShootPerVisit,
            shootStdMs,
            proneProb,
            standProb,
            expectedSkiMs,
            expectedCleanRangeMs,
            expectedErrors,
            expectedTotalMs,
            confidence,
            siteRacesCount,
        };
    });

    const SIMULATIONS = 2000;
    const seedStr = `${location}-${type}-${participantIds.slice().sort((a, b) => a - b).join(',')}`;
    let seed = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
        seed ^= seedStr.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
    }
    const rng = createRng(seed);

    const winsCount = new Array(models.length).fill(0);
    const podiumsCount = new Array(models.length).fill(0);
    const totalMsSum = new Array(models.length).fill(0);

    for (let sim = 0; sim < SIMULATIONS; sim++) {
        const simTimes: { idx: number; time: number }[] = [];

        for (let i = 0; i < models.length; i++) {
            const m = models[i];
            const skiDraw = Math.max(
                m.expectedSkiMs * 0.78,
                m.expectedSkiMs + gaussianRandom(rng) * m.lapStdMs * Math.sqrt(lapCount)
            );
            const rangeDraw = Math.max(
                m.expectedCleanRangeMs * 0.65,
                m.expectedCleanRangeMs + gaussianRandom(rng) * m.shootStdMs * Math.sqrt(shootCount)
            );

            let misses = 0;
            const proneShots = isIndividual ? 10 : 5;
            const standShots = isIndividual ? 10 : 5;
            for (let s = 0; s < proneShots; s++) {
                if (rng() > m.proneProb) misses++;
            }
            for (let s = 0; s < standShots; s++) {
                if (rng() > m.standProb) misses++;
            }

            const total = skiDraw + rangeDraw + misses * penaltyPerMissMs;
            totalMsSum[i] += total;
            simTimes.push({ idx: i, time: total });
        }

        simTimes.sort((a, b) => a.time - b.time);
        winsCount[simTimes[0].idx]++;
        for (let p = 0; p < Math.min(3, simTimes.length); p++) {
            podiumsCount[simTimes[p].idx]++;
        }
    }

    const results: RacePredictionItem[] = models.map((m, i) => {
        const winProb = Number(((winsCount[i] / SIMULATIONS) * 100).toFixed(1));
        const podiumProb = Number(((podiumsCount[i] / SIMULATIONS) * 100).toFixed(1));

        let verdict = 'Outsider';
        if (winProb >= 35) verdict = 'Grand Favori';
        else if (winProb >= 18) verdict = 'Prétendant sérieux';
        else if (podiumProb >= 40) verdict = 'Candidat au podium';
        else if (podiumProb >= 18) verdict = 'Surprise possible';

        return {
            competitorId: m.profile.id,
            firstName: m.profile.firstName,
            winProb,
            podiumProb,
            predictedTotalMs: Math.round(totalMsSum[i] / SIMULATIONS),
            predictedSkiMs: Math.round(m.expectedSkiMs),
            predictedRangeMs: Math.round(m.expectedCleanRangeMs + m.expectedErrors * penaltyPerMissMs),
            predictedErrors: Number(m.expectedErrors.toFixed(1)),
            totalShots,
            confidence: m.confidence,
            verdict,
            formScore: m.profile.formScore,
            siteRacesCount: m.siteRacesCount,
        };
    });

    return results.sort((a, b) => b.winProb - a.winProb || b.podiumProb - a.podiumProb || a.predictedTotalMs - b.predictedTotalMs);
}

export function predictDuel(
    a: AthleteAiProfile,
    b: AthleteAiProfile,
    enrichedRaces: EnrichedRace[],
    location: string,
    type: string
): DuelPrediction {
    const preds = predictRaceOutcome([a, b], enrichedRaces, location, type, [a.id, b.id]);
    const predA = preds.find(p => p.competitorId === a.id)!;
    const predB = preds.find(p => p.competitorId === b.id)!;

    const skiDiffSec = Number((Math.abs(predA.predictedSkiMs - predB.predictedSkiMs) / 1000).toFixed(1));
    const skiWinnerId = predA.predictedSkiMs <= predB.predictedSkiMs ? a.id : b.id;

    const shootDiffPct = Number(Math.abs(a.recentShootingAcc - b.recentShootingAcc).toFixed(1));
    const shootWinnerId = a.recentShootingAcc >= b.recentShootingAcc ? a.id : b.id;

    const formDiffPts = Math.abs(a.formScore - b.formScore);
    const formWinnerId = a.formScore >= b.formScore ? a.id : b.id;

    let xFactor = '';
    if (skiWinnerId !== shootWinnerId) {
        const skier = skiWinnerId === a.id ? a.firstName : b.firstName;
        const shooter = shootWinnerId === a.id ? a.firstName : b.firstName;
        xFactor = `Opposition de styles : ${skier} a l'avantage sur les skis (${skiDiffSec}s), mais ${shooter} peut faire basculer la course au tir (+${shootDiffPct}%).`;
    } else if (Math.abs(predA.winProb - predB.winProb) <= 12) {
        xFactor = `Duel ultra-serré ! Tout devrait se jouer sur le dernier tir debout et la gestion des tours de pénalité.`;
    } else {
        const fav = predA.winProb >= predB.winProb ? a.firstName : b.firstName;
        xFactor = `${fav} domine à la fois en rythme de ski et en efficacité au tir sur ce profil de course.`;
    }

    return {
        a,
        b,
        location,
        type,
        aWinProb: predA.winProb,
        bWinProb: predB.winProb,
        aPredictedTotalMs: predA.predictedTotalMs,
        bPredictedTotalMs: predB.predictedTotalMs,
        aPredictedErrors: predA.predictedErrors,
        bPredictedErrors: predB.predictedErrors,
        skiAdvantage: { winnerId: skiWinnerId, diffSec: skiDiffSec },
        shootAdvantage: { winnerId: shootWinnerId, diffPct: shootDiffPct },
        formAdvantage: { winnerId: formWinnerId, diffPts: formDiffPts },
        xFactor,
    };
}

const AI_CACHE_KEY = 'biathlon_ai_cache_v3';

export interface CachedAiResult {
    signature: string;
    computedAt: number;
    fromCache: boolean;
    enrichedRaces: EnrichedRace[];
    analysis: AiAnalysisBundle;
}

/**
 * Deterministic fingerprint of all competitors, events, and race results.
 * Changes if and only if events, races, results, or competitors change.
 */
export function computeDataSignature(
    competitors: Competitor[],
    events: BiathlonEvent[],
    races: Race[]
): string {
    const compPart = competitors
        .map(c => `${c.id}:${c.name}`)
        .sort()
        .join('|');

    const evPart = events
        .map(e => `${e.id}:${new Date(e.date).getTime()}:${e.type || 'sprint'}:${e.level}:${e.location || 'Feucherolles'}`)
        .sort()
        .join('|');

    const racePart = races
        .filter(r => r.totalTime || r.rank)
        .map(r => `${r.id}:${r.eventId}:${r.competitorId}:${r.totalTime || 0}:${r.rank || 0}:${r.shooting1?.errors || 0},${r.shooting2?.errors || 0},${r.shooting3?.errors || 0},${r.shooting4?.errors || 0}:${r.splits?.lap1 || 0}:${r.splits?.finish || 0}`)
        .sort()
        .join('|');

    const payload = `v1#${competitors.length}#${events.length}#${races.length}#${compPart}#${evPart}#${racePart}`;

    // FNV-1a 32-bit hash + length for near-zero collision risk
    let hash = 2166136261;
    for (let i = 0; i < payload.length; i++) {
        hash ^= payload.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return `${(hash >>> 0).toString(36)}-${events.length}-${races.length}`;
}

/**
 * Returns cached AI predictions if the database signature matches.
 * Only recomputes when new events/results have been added or modified.
 */
export function getCachedAiAnalysis(
    competitors: Competitor[],
    events: BiathlonEvent[],
    races: Race[]
): CachedAiResult {
    const signature = computeDataSignature(competitors, events, races);

    try {
        const raw = localStorage.getItem(AI_CACHE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.signature === signature && parsed.analysis && Array.isArray(parsed.enrichedRaces)) {
                const revivedEnriched: EnrichedRace[] = parsed.enrichedRaces.map((r: EnrichedRace) => ({
                    ...r,
                    date: new Date(r.timestamp),
                }));
                return {
                    signature,
                    computedAt: parsed.computedAt || Date.now(),
                    fromCache: true,
                    enrichedRaces: revivedEnriched,
                    analysis: parsed.analysis as AiAnalysisBundle,
                };
            }
        }
    } catch {
        // Ignore corrupt/unreadable cache and recompute cleanly
    }

    const enrichedRaces = buildEnrichedRaces(events, races);
    const analysis = computeAiAnalysis(competitors, events, races);
    const computedAt = Date.now();

    try {
        localStorage.setItem(
            AI_CACHE_KEY,
            JSON.stringify({
                signature,
                computedAt,
                enrichedRaces,
                analysis,
            })
        );
    } catch {
        // Ignore storage quota errors gracefully
    }

    return {
        signature,
        computedAt,
        fromCache: false,
        enrichedRaces,
        analysis,
    };
}

