import type { Competitor, BiathlonEvent, Race } from '../db/db';
import { getFirstName } from './formatName';
import { getShootingPosture, isIndividualLike, isMeribelLocation, isShortTrackType, isStandingOnlyEvent } from './raceRules';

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
    usesPenaltyLoops: boolean;
    rank: number;
    participants: number;
    percentileRank: number; // 0..100 (Hazen midpoint formula, fair for small fields)
    totalTime: number; // ms
    skiTime: number | null; // ms
    avgLapTime: number | null; // ms (raw average lap)
    sprintEquivLapMs: number | null; // ms normalized to sprint pace via empirical site+discipline factor
    trackNormLapMs: number | null; // ms adjusted for same-day track/weather conditions
    eventTrackFactor: number; // <1.0 = fast day, >1.0 = slow/muddy day
    lapFade: number | null; // lastLap / lap1 (>1 = slows down, <1 = negative split)
    shootTime: number | null; // ms (raw range + penalty loop in sprint/pursuit)
    cleanShootPerVisitMs: number | null; // ms per shooting visit excluding penalty loops
    siteCleanShootRefMs: number; // empirical clean 5/5 shoot duration for this location
    sitePenaltyLoopMs: number; // empirical penalty loop cost per error for this location
    siteDiscLapFactor: number; // empirical discipline lap factor for (location, type)
    siteProneDiff: number; // empirical site shooting difficulty delta (prone, percentage points)
    siteStandDiff: number; // empirical site shooting difficulty delta (stand, percentage points)
    pShots: number;
    pHits: number;
    sShots: number;
    sHits: number;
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
    isEligible: boolean; // >= 3 races & >= 2 distinct years & recently active

    // Core ratings (0..100)
    formScore: number; // Current form (non-Méribel when available; deduced from Méribel peers if Méribel-only)
    formSource: 'standard' | 'meribel_fallback';
    meribelIndex: number | null; // Dedicated Méribel-only AI Index (0..100), null if 0 Méribel races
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

    // Multi-horizon Bayesian skill estimates (used by Race Predictor, Odds & Virtual Tournament)
    skillSkiIndex: number; // era-aware, outlier-protected, capped-weight ski pace index
    skiStdPct: number; // empirical shrunk race-to-race ski standard deviation
    skillProneAcc: number; // Bayesian multi-horizon prone accuracy (0..100)
    skillStandAcc: number; // Bayesian multi-horizon stand accuracy (0..100)
    enduranceFade: number; // shrunk lastLap/lap1 ratio (lower = better endurance on 5-lap Indiv)
    fieldMedianFade: number;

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
        recentRaces: number;
        avgLapMs: number | null;
        bestLapMs: number | null;
        recentAvgLapMs: number | null;
        siteSkiAffinity: number; // athlete skiPaceIndex on this site minus general skillSkiIndex
        avgCleanShootMs: number | null;
        avgTotalMs: number;
        bestTotalMs: number;
        shootingAcc: number;
        proneAcc: number | null;
        standAcc: number | null;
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
    cleanShootProb: number; // 0..100 (exact Beta-Binomial 10/10 or 20/20 probability!)
    predictedTotalMs: number;
    predictedSkiMs: number;
    predictedCleanRangeMs: number;
    predictedRangeMs: number; // clean range + expected penalties
    predictedErrors: number;
    predictedProneAcc: number; // 0..100 site+discipline calibrated
    predictedStandAcc: number; // 0..100 site+discipline calibrated
    predictedShootingAcc: number; // 0..100 overall expected accuracy on this race
    skiStdPct: number; // calibrated ski variance for unified tournament sims
    penaltyPerMissMs: number; // calibrated penalty cost per miss for this site+discipline
    h2hWinRate: number | null; // 0..100 direct H2H win rate vs selected start list (null if 0 duels)
    h2hMatches: number;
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
    aPredictedShootingAcc: number;
    bPredictedShootingAcc: number;
    h2hRecord: { aWins: number; bWins: number; total: number };
    skiAdvantage: { winnerId: number; diffSec: number };
    shootAdvantage: { winnerId: number; diffPct: number };
    formAdvantage: { winnerId: number; diffPts: number };
    xFactor: string;
}

export interface MeribelAiProfile {
    id: number;
    name: string;
    firstName: string;
    meribelIndex: number; // 0..100 special Méribel AI index (used for Méribel rankings & Relay Balancer)
    racesCount: number;
    distinctYears: number;
    years: number[];
    lastYear: number;
    wins: number;
    podiums: number;
    avgPercentile: number;
    skiIndex: number; // 100 = Méribel median
    standAcc: number; // 0..100 (100% standing at Méribel)
    trendDelta: number;
    trendStatus: TrendStatus;
    summary: string;
}

export interface AiAnalysisBundle {
    allProfiles: AthleteAiProfile[];
    eligibleProfiles: AthleteAiProfile[];
    inFormRanking: AthleteAiProfile[];
    meribelRanking: MeribelAiProfile[];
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

const DEFAULT_PENALTY_LOOP_MS = 9500; // Fallback per missed target in sprint/pursuit
const INDIVIDUAL_MISS_PENALTY_MS = 15000; // Real Individual penalty rule (+15s per miss)

// Calibrated shooting stage overdispersion (matches 456 empirical 5-shot stages)
export const STAGE_SHOOT_SIGMA = 0.85;
export const RACE_WIND_SIGMA = 0.24;
export const JENSEN_LOGIT_SCALE = Math.sqrt(
    1 + (Math.PI / 8) * (STAGE_SHOOT_SIGMA * STAGE_SHOOT_SIGMA + RACE_WIND_SIGMA * RACE_WIND_SIGMA)
);

// Competitors explicitly excluded from ALL AI predictions/rankings regardless of theme
const EXCLUDED_AI_FIRST_NAMES = new Set(['mathis']);

export function isExcludedFromAi(name: string | undefined): boolean {
    if (!name) return false;
    return EXCLUDED_AI_FIRST_NAMES.has(getFirstName(name).trim().toLowerCase());
}

function getPriorDisciplineLapFactor(type: string): number {
    if (type === 'short_sprint') return 0.68;
    if (type === 'short_individual') return 0.72;
    if (type === 'individual') return 1.015;
    if (type === 'pursuit') return 1.04;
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

/**
 * Weighted mean with a strict single-race share cap so ONE lucky or bad race
 * can never hijack a multi-race athlete's speed, shooting, or betting odds.
 */
function cappedWeightedMean(items: { value: number; weight: number }[], maxShare = 0.34): number {
    if (items.length === 0) return 0;
    if (items.length <= 2) return weightedMean(items);

    const effMax = Math.max(maxShare, 1 / items.length + 0.05);
    let weights = items.map(it => Math.max(0, it.weight));

    for (let iter = 0; iter < 5; iter++) {
        const sum = weights.reduce((a, b) => a + b, 0);
        if (sum <= 0) return mean(items.map(it => it.value));
        const cap = sum * effMax;
        let changed = false;
        weights = weights.map(w => {
            if (w > cap) {
                changed = true;
                return cap;
            }
            return w;
        });
        if (!changed) break;
    }

    let sumW = 0;
    let sumV = 0;
    for (let i = 0; i < items.length; i++) {
        sumV += items[i].value * weights[i];
        sumW += weights[i];
    }
    return sumW > 0 ? sumV / sumW : 0;
}

function clamp(val: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, val));
}

export function logitProb(p: number): number {
    const c = clamp(p, 0.02, 0.98);
    return Math.log(c / (1 - c));
}

export function sigmoidProb(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

/**
 * Era-aware year weights:
 * - Physical ski fitness evolves over multi-year gaps (2025-2026 carries high weight; 2021-2022 acts as stabilizer)
 * - Shooting technique persists longer across years
 */
function skiYearWeight(yearGap: number): number {
    if (yearGap <= 0) return 1.0;
    if (yearGap === 1) return 0.90;
    return Math.max(0.20, Math.pow(0.65, yearGap));
}

function shootYearWeight(yearGap: number): number {
    if (yearGap <= 0) return 1.0;
    if (yearGap === 1) return 0.92;
    return Math.max(0.32, Math.pow(0.80, yearGap));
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

/**
 * Draw a realistic 5-shot stage hit probability using Jensen-corrected Logit-Normal
 * overdispersion (matches empirical 5/5 & blow-up distributions with zero mean bias).
 */
export function drawStageHitProb(baseProb: number, rng: () => number, windShock = 0): number {
    const mu = logitProb(baseProb) * JENSEN_LOGIT_SCALE;
    return clamp(sigmoidProb(mu + windShock + gaussianRandom(rng) * STAGE_SHOOT_SIGMA), 0.08, 0.99);
}

export function buildEnrichedRaces(events: BiathlonEvent[], races: Race[]): EnrichedRace[] {
    const nonRelayEvents = events.filter(e => e.type !== 'relay');

    // Pass 0: Measure empirical clean 5/5 shoot duration & penalty loop cost per site
    const maxDataYear =
        nonRelayEvents.reduce((mx, e) => Math.max(mx, new Date(e.date).getFullYear()), 0) ||
        new Date().getFullYear();
    const cleanStagesByLoc = new Map<string, { dur: number; year: number }[]>();
    const dirtyStagesByLoc = new Map<string, { dur: number; errors: number; year: number }[]>();

    for (const event of nonRelayEvents) {
        const loc = event.location || 'Feucherolles';
        const isIndiv = isIndividualLike(event.type);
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
            .filter(v => v >= 3500 && v <= 20000);
        const penMed = perErr.length >= 2 ? clamp(median(perErr), 7000, 14500) : DEFAULT_PENALTY_LOOP_MS;
        sitePenaltyLoopRef.set(loc, penMed);
    }

    type RawRow = Omit<
        EnrichedRace,
        | 'sprintEquivLapMs'
        | 'trackNormLapMs'
        | 'eventTrackFactor'
        | 'siteDiscLapFactor'
        | 'siteProneDiff'
        | 'siteStandDiff'
        | 'skiPaceIndex'
        | 'totalPaceIndex'
    >;

    const rawRows: RawRow[] = [];

    for (const event of nonRelayEvents) {
        const evRaces = races
            .filter(r => r.eventId === event.id && r.totalTime && r.totalTime > 0)
            .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

        if (evRaces.length === 0) continue;

        const isIndividual = isIndividualLike(event.type);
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
            const addStageShoot = (stNum: 1 | 2 | 3 | 4, sh?: { errors: number }) => {
                if (!sh) return;
                const hits = Math.max(0, 5 - (sh.errors || 0));
                if (getShootingPosture(event, stNum) === 'prone') {
                    pShots += 5;
                    pHits += hits;
                } else {
                    sShots += 5;
                    sHits += hits;
                }
            };
            addStageShoot(1, race.shooting1);
            addStageShoot(2, race.shooting2);
            if (isIndividual) {
                addStageShoot(3, race.shooting3);
                addStageShoot(4, race.shooting4);
            }

            const totalShots = pShots + sShots;
            const totalHits = pHits + sHits;
            const errors = totalShots - totalHits;

            const expectedLaps = isIndividual ? 5 : 3;
            const hasCompleteLaps = laps.length === expectedLaps;
            const avgLapTime = laps.length >= 2 ? mean(laps) : null;
            const skiTime = hasCompleteLaps
                ? laps.reduce((a, b) => a + b, 0)
                : avgLapTime !== null
                    ? avgLapTime * expectedLaps
                    : null;
            const lapFade = hasCompleteLaps && laps[0] > 0 ? laps[laps.length - 1] / laps[0] : null;
            const shootTime = shoots.length >= 1 ? shoots.reduce((a, b) => a + b, 0) : null;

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
                usesPenaltyLoops: usesLoops,
                rank,
                participants,
                percentileRank,
                totalTime: race.totalTime!,
                skiTime,
                avgLapTime,
                lapFade,
                shootTime,
                cleanShootPerVisitMs,
                siteCleanShootRefMs: locCleanRef,
                sitePenaltyLoopMs: locPenRef,
                pShots,
                pHits,
                sShots,
                sHits,
                proneAcc: pShots > 0 ? (pHits / pShots) * 100 : null,
                standAcc: sShots > 0 ? (sHits / sShots) * 100 : null,
                totalAcc: totalShots > 0 ? (totalHits / totalShots) * 100 : null,
                errors,
                totalShots,
            });
        });
    }

    // Pass 1: Empirical (location, discipline) lap factor paired within ±1 year
    const allLocs = Array.from(new Set(rawRows.map(r => r.location)));
    const athleteIds = Array.from(new Set(rawRows.map(r => r.competitorId)));
    const siteDiscLapFactorMap = new Map<string, number>();

    for (const loc of allLocs) {
        siteDiscLapFactorMap.set(`${loc}___sprint`, 1.0);
        for (const t of ['short_sprint', 'pursuit', 'individual', 'short_individual']) {
            const prior = getPriorDisciplineLapFactor(t);
            const pairRatios: number[] = [];
            for (const cid of athleteIds) {
                let dtRows = rawRows.filter(
                    r => r.competitorId === cid && r.location === loc && r.type === t && r.avgLapTime !== null
                );
                if (isIndividualLike(t)) {
                    const standardRows = dtRows.filter(r => !r.usesPenaltyLoops);
                    if (standardRows.length > 0) dtRows = standardRows;
                }
                if (dtRows.length === 0) continue;
                const dtYear = median(dtRows.map(r => r.year));
                const nearSprints = rawRows
                    .filter(
                        r =>
                            r.competitorId === cid &&
                            r.location === loc &&
                            r.type === 'sprint' &&
                            r.avgLapTime !== null &&
                            Math.abs(r.year - dtYear) <= 1
                    )
                    .map(r => r.avgLapTime!);
                const allSprints =
                    nearSprints.length > 0
                        ? nearSprints
                        : rawRows
                            .filter(r => r.competitorId === cid && r.location === loc && r.type === 'sprint' && r.avgLapTime !== null)
                            .map(r => r.avgLapTime!);
                if (allSprints.length > 0) {
                    pairRatios.push(median(dtRows.map(r => r.avgLapTime!)) / median(allSprints));
                }
            }
            if (pairRatios.length > 0) {
                const emp = median(pairRatios);
                const w = pairRatios.length / (pairRatios.length + (isShortTrackType(t) ? 1.0 : 2.5));
                const minClamp = isShortTrackType(t) ? 0.30 : 0.97;
                siteDiscLapFactorMap.set(`${loc}___${t}`, clamp(emp * w + prior * (1 - w), minClamp, 1.14));
            } else {
                siteDiscLapFactorMap.set(`${loc}___${t}`, prior);
            }
        }
    }

    const withSprintEquiv = rawRows.map(r => {
        const factor = siteDiscLapFactorMap.get(`${r.location}___${r.type}`) ?? getPriorDisciplineLapFactor(r.type);
        return {
            ...r,
            siteDiscLapFactor: factor,
            sprintEquivLapMs: r.avgLapTime !== null ? r.avgLapTime / factor : null,
        };
    });

    // Pass 2: Cross-site lap & total baselines anchored on current era (maxDataYear - 1 .. maxDataYear)
    const locRaceCounts = new Map<string, number>();
    withSprintEquiv.forEach(r => locRaceCounts.set(r.location, (locRaceCounts.get(r.location) || 0) + 1));
    const sortedLocs = Array.from(locRaceCounts.keys()).sort((a, b) => (locRaceCounts.get(b) || 0) - (locRaceCounts.get(a) || 0));
    const refSite = sortedLocs[0] || 'Feucherolles';

    const refSiteRecentLaps = withSprintEquiv
        .filter(r => r.location === refSite && r.year >= maxDataYear - 1 && r.sprintEquivLapMs !== null)
        .map(r => r.sprintEquivLapMs!);
    const refSiteAllLaps = withSprintEquiv
        .filter(r => r.location === refSite && r.sprintEquivLapMs !== null)
        .map(r => r.sprintEquivLapMs!);
    const refSiteMedianLap = median(refSiteRecentLaps.length >= 6 ? refSiteRecentLaps : refSiteAllLaps) || 80000;

    const refSiteRecentTotals = withSprintEquiv
        .filter(r => r.location === refSite && r.type === 'sprint' && r.year >= maxDataYear - 1 && r.totalTime > 0)
        .map(r => r.totalTime);
    const refSiteAllTotals = withSprintEquiv
        .filter(r => r.location === refSite && r.type === 'sprint' && r.totalTime > 0)
        .map(r => r.totalTime);
    const refSiteMedianSprintTotal = median(refSiteRecentTotals.length >= 6 ? refSiteRecentTotals : refSiteAllTotals) || 300000;

    const athleteRefLap = new Map<number, number>();
    const athleteRefTotal = new Map<number, number>();
    for (const cid of athleteIds) {
        const cRecentLaps = withSprintEquiv
            .filter(r => r.competitorId === cid && r.location === refSite && r.year >= maxDataYear - 1 && r.sprintEquivLapMs !== null)
            .map(r => r.sprintEquivLapMs!);
        const cAllLaps = withSprintEquiv
            .filter(r => r.competitorId === cid && r.location === refSite && r.sprintEquivLapMs !== null)
            .map(r => r.sprintEquivLapMs!);
        const useLaps = cRecentLaps.length >= 2 ? cRecentLaps : cAllLaps;
        if (useLaps.length > 0) athleteRefLap.set(cid, median(useLaps));

        const cTots = withSprintEquiv
            .filter(r => r.competitorId === cid && r.location === refSite && r.type === 'sprint')
            .map(r => r.totalTime);
        if (cTots.length > 0) athleteRefTotal.set(cid, median(cTots));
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
                const locLaps = withSprintEquiv
                    .filter(r => r.competitorId === cid && r.location === loc && r.sprintEquivLapMs !== null)
                    .map(r => r.sprintEquivLapMs!);
                if (locLaps.length > 0) ratios.push(median(locLaps) / refL);
            }
            const locAllLaps = withSprintEquiv
                .filter(r => r.location === loc && r.sprintEquivLapMs !== null)
                .map(r => r.sprintEquivLapMs!);
            const calibrated = ratios.length > 0
                ? refSiteMedianLap * median(ratios)
                : (median(locAllLaps) || refSiteMedianLap);
            siteLapBaseline.set(loc, calibrated);
        }
    }

    const locTypes = Array.from(new Set(withSprintEquiv.map(r => `${r.location}___${r.type}`)));
    for (const lt of locTypes) {
        const [loc, type] = lt.split('___');
        if (loc === refSite && type === 'sprint') {
            siteTypeTotalBaseline.set(lt, refSiteMedianSprintTotal);
        } else {
            const ratios: number[] = [];
            for (const cid of athleteIds) {
                const refT = athleteRefTotal.get(cid);
                if (!refT) continue;
                const ltTots = withSprintEquiv
                    .filter(r => r.competitorId === cid && r.location === loc && r.type === type && r.totalTime > 0)
                    .map(r => r.totalTime);
                if (ltTots.length > 0) ratios.push(median(ltTots) / refT);
            }
            const ltAllTotals = withSprintEquiv
                .filter(r => r.location === loc && r.type === type && r.totalTime > 0)
                .map(r => r.totalTime);
            const calibrated = ratios.length > 0
                ? refSiteMedianSprintTotal * median(ratios)
                : (median(ltAllTotals) || refSiteMedianSprintTotal);
            siteTypeTotalBaseline.set(lt, calibrated);
        }
    }

    // Pass 3: Same-day Event Track Condition Normalization (smooths extreme fast/muddy days)
    const athRecentSiteLap = new Map<string, number>();
    for (const cid of athleteIds) {
        for (const loc of allLocs) {
            const lr = withSprintEquiv.filter(r => r.competitorId === cid && r.location === loc && r.sprintEquivLapMs !== null);
            if (lr.length >= 2) {
                const rec = lr.filter(r => r.year >= maxDataYear - 1);
                const pool = rec.length >= 2 ? rec : lr;
                athRecentSiteLap.set(`${cid}___${loc}`, median(pool.map(r => r.sprintEquivLapMs!)));
            }
        }
    }

    const eventTrackFactorMap = new Map<number, number>();
    const allEventIds = Array.from(new Set(withSprintEquiv.map(r => r.eventId)));
    for (const eid of allEventIds) {
        const evRows = withSprintEquiv.filter(r => r.eventId === eid && r.sprintEquivLapMs !== null);
        const ratios: number[] = [];
        for (const r of evRows) {
            const base = athRecentSiteLap.get(`${r.competitorId}___${r.location}`);
            if (base) ratios.push(r.sprintEquivLapMs! / base);
        }
        if (ratios.length >= 3) {
            const rawF = median(ratios);
            const w = 0.55 * (ratios.length / (ratios.length + 3.0));
            eventTrackFactorMap.set(eid, clamp(1 + (rawF - 1) * w, 0.92, 1.08));
        } else {
            eventTrackFactorMap.set(eid, 1.0);
        }
    }

    // Pass 4: Site shooting difficulty (relative to refSite, Bayesian-shrunk so small samples stay realistic)
    const siteShootDiffMap = new Map<string, { proneDelta: number; standDelta: number }>();
    for (const loc of sortedLocs) {
        if (loc === refSite) {
            siteShootDiffMap.set(loc, { proneDelta: 0, standDelta: 0 });
            continue;
        }
        const pairProne: number[] = [];
        const pairStand: number[] = [];
        for (const cid of athleteIds) {
            const rp = withSprintEquiv.filter(r => r.competitorId === cid && r.location === refSite && r.proneAcc !== null).map(r => r.proneAcc!);
            const lp = withSprintEquiv.filter(r => r.competitorId === cid && r.location === loc && r.proneAcc !== null).map(r => r.proneAcc!);
            if (rp.length > 0 && lp.length > 0) pairProne.push(mean(lp) - mean(rp));

            const rs = withSprintEquiv.filter(r => r.competitorId === cid && r.location === refSite && r.standAcc !== null).map(r => r.standAcc!);
            const ls = withSprintEquiv.filter(r => r.competitorId === cid && r.location === loc && r.standAcc !== null).map(r => r.standAcc!);
            if (rs.length > 0 && ls.length > 0) pairStand.push(mean(ls) - mean(rs));
        }
        const locRacesN = withSprintEquiv.filter(r => r.location === loc).length;
        const w = (locRacesN / (locRacesN + 12)) * 0.55;
        siteShootDiffMap.set(loc, {
            proneDelta: clamp((pairProne.length > 0 ? mean(pairProne) : 0) * w, -4.5, 4.5),
            standDelta: clamp((pairStand.length > 0 ? mean(pairStand) : 0) * w, -5.5, 5.5),
        });
    }

    const enriched: EnrichedRace[] = withSprintEquiv.map(row => {
        const tf = eventTrackFactorMap.get(row.eventId) ?? 1.0;
        const trackNormLapMs = row.sprintEquivLapMs !== null ? row.sprintEquivLapMs / tf : null;
        const baseLap = siteLapBaseline.get(row.location) || 80000;
        const baseTotal = siteTypeTotalBaseline.get(`${row.location}___${row.type}`) || 300000;
        const sDiff = siteShootDiffMap.get(row.location) || { proneDelta: 0, standDelta: 0 };

        const skiPaceIndex = trackNormLapMs && trackNormLapMs > 0 ? (baseLap / trackNormLapMs) * 100 : null;
        const totalPaceIndex = row.totalTime > 0 ? (baseTotal / row.totalTime) * 100 : null;

        return {
            ...row,
            eventTrackFactor: tf,
            trackNormLapMs,
            siteProneDiff: sDiff.proneDelta,
            siteStandDiff: sDiff.standDelta,
            skiPaceIndex,
            totalPaceIndex,
        };
    });

    return enriched.sort((a, b) => a.timestamp - b.timestamp);
}

export function computeAiAnalysis(
    competitors: Competitor[],
    events: BiathlonEvent[],
    races: Race[],
    precomputedEnriched?: EnrichedRace[]
): AiAnalysisBundle {
    const enriched = precomputedEnriched ?? buildEnrichedRaces(events, races);
    const allYears = Array.from(new Set(enriched.map(r => r.year))).sort((a, b) => b - a);
    const maxYear = allYears[0] || new Date().getFullYear();

    const locCounts = new Map<string, number>();
    const typeSet = new Set<string>();
    enriched.forEach(r => {
        locCounts.set(r.location, (locCounts.get(r.location) || 0) + 1);
        typeSet.add(r.type);
    });
    const availableLocations = Array.from(locCounts.keys()).sort((a, b) => (locCounts.get(b) || 0) - (locCounts.get(a) || 0));
    const typeOrder = ['sprint', 'pursuit', 'individual', 'short_individual'];
    const availableTypes = Array.from(typeSet).sort((a, b) => {
        const ia = typeOrder.indexOf(a);
        const ib = typeOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    const nonMeribelEnriched = enriched.filter(r => !isMeribelLocation(r.location));
    const meribelEnriched = enriched.filter(r => isMeribelLocation(r.location));
    const globalProneAcc = mean(nonMeribelEnriched.filter(r => r.proneAcc !== null).map(r => r.proneAcc!)) || 75;
    const globalStandAcc = mean(nonMeribelEnriched.filter(r => r.standAcc !== null).map(r => r.standAcc!)) || 67;
    const meribelGlobalStandAcc = mean(meribelEnriched.filter(r => r.standAcc !== null).map(r => r.standAcc!)) || globalStandAcc;
    const fieldMedianFade = median(nonMeribelEnriched.filter(r => r.lapFade !== null).map(r => r.lapFade!)) || 1.07;

    // =========================================================================
    // DEDICATED MÉRIBEL-ONLY AI INDEX (multi-season trend, 100% standing shoot)
    // =========================================================================
    const meribelMaxYear = meribelEnriched.reduce((mx, r) => Math.max(mx, r.year), 0) || maxYear;
    const meribelIndexByComp = new Map<number, number>();
    const meribelRanking: MeribelAiProfile[] = [];

    for (const comp of competitors) {
        if (comp.id === undefined || isExcludedFromAi(comp.name)) continue;
        const mRaces = meribelEnriched
            .filter(r => r.competitorId === comp.id)
            .sort((a, b) => a.timestamp - b.timestamp);
        if (mRaces.length === 0) continue;

        const mYears = Array.from(new Set(mRaces.map(r => r.year))).sort((a, b) => a - b);
        const mLastYear = mYears[mYears.length - 1];
        const mn = mRaces.length;

        const mWeighted = mRaces.map((r, idx) => {
            const distFromEnd = (mn - 1) - idx;
            const yrGap = Math.max(0, meribelMaxYear - r.year);
            return {
                race: r,
                w: Math.pow(0.88, distFromEnd) * skiYearWeight(yrGap),
                sw: Math.pow(0.90, distFromEnd) * shootYearWeight(yrGap),
            };
        });

        const wPct = cappedWeightedMean(mWeighted.map(x => ({ value: x.race.percentileRank, weight: x.w })), 0.30);
        const skiItems = mWeighted.filter(x => x.race.skiPaceIndex !== null).map(x => ({ value: x.race.skiPaceIndex!, weight: x.w }));
        const rawSki = skiItems.length > 0 ? cappedWeightedMean(skiItems, 0.30) : 98;
        const skiSampleW = skiItems.length / (skiItems.length + 1.2);
        const mSkiIndex = rawSki * skiSampleW + 98 * (1 - skiSampleW);

        const paceItems = mWeighted.filter(x => x.race.totalPaceIndex !== null).map(x => ({ value: x.race.totalPaceIndex!, weight: x.w }));
        const mPaceIndex = paceItems.length > 0 ? cappedWeightedMean(paceItems, 0.30) : 100;

        const mSShots = mRaces.reduce((s, r) => s + r.sShots, 0);
        const mSHits = mRaces.reduce((s, r) => s + r.sHits, 0);
        const standItems = mWeighted.filter(x => x.race.standAcc !== null).map(x => ({ value: x.race.standAcc!, weight: x.sw * Math.max(1, x.race.sShots / 5) }));
        const rawStand = standItems.length > 0 ? cappedWeightedMean(standItems, 0.32) : (mSShots > 0 ? (mSHits / mSShots) * 100 : meribelGlobalStandAcc);
        const mStandAcc = (rawStand * mSShots + meribelGlobalStandAcc * 10) / (mSShots + 10);

        const skiNorm = clamp((mSkiIndex - 70) * 2.0, 10, 100);
        const paceNorm = clamp((mPaceIndex - 70) * 2.0, 10, 100);
        const recencyM = mLastYear >= meribelMaxYear - 1 ? 1.0 : Math.max(0.84, 1 - (meribelMaxYear - mLastYear) * 0.05);
        const rawMeribelIdx = paceNorm * 0.32 + wPct * 0.30 + skiNorm * 0.20 + mStandAcc * 0.18;
        const sampleShrink = mn >= 2 ? 1.0 : 0.85;
        const meribelIndex = Math.round(clamp((rawMeribelIdx * sampleShrink + 55 * (1 - sampleShrink)) * recencyM, 25, 99));

        const earlySliceM = mRaces.slice(0, Math.max(1, Math.floor(mn / 2)));
        const recentSliceM = mRaces.slice(Math.max(0, mn - Math.max(1, Math.ceil(mn / 2))));
        const trendDelta = mn >= 2
            ? Number((mean(recentSliceM.map(r => r.percentileRank)) - mean(earlySliceM.map(r => r.percentileRank))).toFixed(1))
            : 0;
        let trendStatus: TrendStatus = 'stable';
        if (trendDelta >= 12) trendStatus = 'surging';
        else if (trendDelta >= 4) trendStatus = 'rising';
        else if (trendDelta <= -8) trendStatus = 'declining';

        const wins = mRaces.filter(r => r.rank === 1).length;
        const podiums = mRaces.filter(r => r.rank <= 3).length;
        const summary = `${mRaces.length} course${mRaces.length > 1 ? 's' : ''} à Méribel (${mYears.join(', ')}) • Debout ${mStandAcc.toFixed(0)}%${wins > 0 ? ` • ${wins} victoire${wins > 1 ? 's' : ''}` : ''}`;

        meribelIndexByComp.set(comp.id, meribelIndex);
        meribelRanking.push({
            id: comp.id,
            name: comp.name,
            firstName: getFirstName(comp.name),
            meribelIndex,
            racesCount: mRaces.length,
            distinctYears: mYears.length,
            years: mYears,
            lastYear: mLastYear,
            wins,
            podiums,
            avgPercentile: mean(mRaces.map(r => r.percentileRank)),
            skiIndex: Number(mSkiIndex.toFixed(1)),
            standAcc: Number(mStandAcc.toFixed(1)),
            trendDelta,
            trendStatus,
            summary,
        });
    }
    meribelRanking.sort((a, b) => b.meribelIndex - a.meribelIndex || b.wins - a.wins || b.racesCount - a.racesCount);

    const allProfiles: AthleteAiProfile[] = [];

    for (const comp of competitors) {
        if (comp.id === undefined) continue;
        if (isExcludedFromAi(comp.name)) continue;
        const allCompRaces = enriched
            .filter(r => r.competitorId === comp.id)
            .sort((a, b) => a.timestamp - b.timestamp);

        if (allCompRaces.length === 0) continue;

        // STRICT MÉRIBEL ISOLATION FOR GENERAL FORM & PROFILE:
        // If athlete has non-Méribel races, compute form/skills ONLY from non-Méribel races!
        // If athlete ONLY has Méribel races, deduce form from how they performed relative to co-racers in those Méribel races.
        const nonMeribelCompRaces = allCompRaces.filter(r => !isMeribelLocation(r.location));
        const isMeribelFallback = nonMeribelCompRaces.length === 0;
        const compRaces = isMeribelFallback ? allCompRaces : nonMeribelCompRaces;
        const formSource: 'standard' | 'meribel_fallback' = isMeribelFallback ? 'meribel_fallback' : 'standard';

        const years = Array.from(new Set(compRaces.map(r => r.year))).sort((a, b) => a - b);
        const distinctYears = years.length;
        const lastYear = years[years.length - 1];
        const isRecentlyActive = lastYear >= maxYear - 1;
        const isEligible = compRaces.length >= 3 && distinctYears >= 2 && isRecentlyActive;

        const wins = compRaces.filter(r => r.rank === 1).length;
        const podiums = compRaces.filter(r => r.rank <= 3).length;
        const winRate = (wins / compRaces.length) * 100;
        const podiumRate = (podiums / compRaces.length) * 100;

        const n = compRaces.length;
        const recentCount = Math.max(3, Math.min(6, Math.ceil(n * 0.35)));
        const recentSlice = compRaces.slice(Math.max(0, n - recentCount));
        const earlySlice =
            n > recentCount
                ? compRaces.slice(0, n - recentCount)
                : compRaces.slice(0, Math.max(1, Math.floor(n / 2)));

        // Outlier detection baseline (protects against sick/walking races like 2023 outliers)
        const recSkiVals = compRaces.filter(r => r.year >= maxYear - 1 && r.skiPaceIndex !== null).map(r => r.skiPaceIndex!);
        const allSkiVals = compRaces.filter(r => r.skiPaceIndex !== null).map(r => r.skiPaceIndex!);
        const refPersonalSki =
            recSkiVals.length >= 2
                ? median(recSkiVals)
                : allSkiVals.length > 0
                    ? median(allSkiVals)
                    : 95;

        // Multi-horizon smooth weights (era-aware, gentle per-race decay, outlier-protected)
        const weightedRaces = compRaces.map((r, idx) => {
            const distFromEnd = (n - 1) - idx;
            const yearGap = Math.max(0, maxYear - r.year);
            const skiBaseW = Math.pow(0.86, distFromEnd) * skiYearWeight(yearGap);
            const shootBaseW = Math.pow(0.88, distFromEnd) * shootYearWeight(yearGap);

            let skiOutlierFactor = 1.0;
            let winsorizedSki = r.skiPaceIndex;
            if (r.skiPaceIndex !== null && allSkiVals.length >= 4) {
                const relDev = Math.abs(r.skiPaceIndex - refPersonalSki) / refPersonalSki;
                if (relDev > 0.16) {
                    skiOutlierFactor = 0.20;
                    winsorizedSki = clamp(r.skiPaceIndex, refPersonalSki * 0.86, refPersonalSki * 1.14);
                }
            }

            return {
                race: r,
                weight: skiBaseW,
                skiWeight: skiBaseW * skiOutlierFactor,
                shootWeight: shootBaseW,
                winsorizedSki,
            };
        });

        // Percentiles
        const careerPercentile = mean(compRaces.map(r => r.percentileRank));
        const earlyPercentile = mean(earlySlice.map(r => r.percentileRank));
        const recentPercentile = mean(recentSlice.map(r => r.percentileRank));
        const weightedPercentile = cappedWeightedMean(
            weightedRaces.map(w => ({ value: w.race.percentileRank, weight: w.weight })),
            0.28
        );
        const percentileDelta = recentPercentile - earlyPercentile;

        // Total Pace Index vs Site+Type baseline
        const paceRaces = compRaces.filter(r => r.totalPaceIndex !== null);
        const earlyPace = earlySlice.filter(r => r.totalPaceIndex !== null);
        const recentPace = recentSlice.filter(r => r.totalPaceIndex !== null);
        const careerTotalPaceIndex = paceRaces.length > 0 ? mean(paceRaces.map(r => r.totalPaceIndex!)) : 100;
        const earlyTotalPaceIndex = earlyPace.length > 0 ? mean(earlyPace.map(r => r.totalPaceIndex!)) : careerTotalPaceIndex;
        const recentTotalPaceIndex = recentPace.length > 0 ? mean(recentPace.map(r => r.totalPaceIndex!)) : careerTotalPaceIndex;
        const weightedTotalPaceIndex = weightedRaces.some(w => w.race.totalPaceIndex !== null)
            ? cappedWeightedMean(
                weightedRaces
                    .filter(w => w.race.totalPaceIndex !== null)
                    .map(w => ({ value: w.race.totalPaceIndex!, weight: w.skiWeight })),
                0.30
            )
            : 100;
        const totalPaceDelta = recentTotalPaceIndex - earlyTotalPaceIndex;

        // Shooting (career, recent, and Bayesian multi-horizon skill!)
        const totalPShots = compRaces.reduce((s, r) => s + r.pShots, 0);
        const totalPHits = compRaces.reduce((s, r) => s + r.pHits, 0);
        const totalSShots = compRaces.reduce((s, r) => s + r.sShots, 0);
        const totalSHits = compRaces.reduce((s, r) => s + r.sHits, 0);
        const totalAllShots = totalPShots + totalSShots;

        const careerProneAcc = totalPShots > 0 ? (totalPHits / totalPShots) * 100 : globalProneAcc;
        const careerStandAcc = totalSShots > 0 ? (totalSHits / totalSShots) * 100 : globalStandAcc;
        const careerShootingAcc = totalAllShots > 0 ? ((totalPHits + totalSHits) / totalAllShots) * 100 : (globalProneAcc + globalStandAcc) / 2;

        const earlyShoot = earlySlice.filter(r => r.totalAcc !== null);
        const recentShoot = recentSlice.filter(r => r.totalAcc !== null);
        const earlyShootingAcc = earlyShoot.length > 0 ? mean(earlyShoot.map(r => r.totalAcc!)) : careerShootingAcc;
        const recentShootingAcc = recentShoot.length > 0 ? mean(recentShoot.map(r => r.totalAcc!)) : careerShootingAcc;
        const shootingDelta = recentShootingAcc - earlyShootingAcc;

        const earlyProneList = earlySlice.filter(r => r.proneAcc !== null).map(r => r.proneAcc!);
        const recentProneList = recentSlice.filter(r => r.proneAcc !== null).map(r => r.proneAcc!);
        const earlyProneAcc = earlyProneList.length > 0 ? mean(earlyProneList) : careerProneAcc;
        const recentProneAcc = recentProneList.length > 0 ? mean(recentProneList) : careerProneAcc;
        const proneDelta = recentProneAcc - earlyProneAcc;

        const earlyStandList = earlySlice.filter(r => r.standAcc !== null).map(r => r.standAcc!);
        const recentStandList = recentSlice.filter(r => r.standAcc !== null).map(r => r.standAcc!);
        const earlyStandAcc = earlyStandList.length > 0 ? mean(earlyStandList) : careerStandAcc;
        const recentStandAcc = recentStandList.length > 0 ? mean(recentStandList) : careerStandAcc;
        const standDelta = recentStandAcc - earlyStandAcc;

        // Capped era-weighted shooting (prevents 1 bad day from collapsing standing accuracy!)
        const wProne = weightedRaces.some(w => w.race.proneAcc !== null)
            ? cappedWeightedMean(
                weightedRaces
                    .filter(w => w.race.proneAcc !== null)
                    .map(w => ({ value: w.race.proneAcc!, weight: w.shootWeight * Math.max(1, w.race.pShots / 5) })),
                0.32
            )
            : careerProneAcc;
        const wStand = weightedRaces.some(w => w.race.standAcc !== null)
            ? cappedWeightedMean(
                weightedRaces
                    .filter(w => w.race.standAcc !== null)
                    .map(w => ({ value: w.race.standAcc!, weight: w.shootWeight * Math.max(1, w.race.sShots / 5) })),
                0.32
            )
            : careerStandAcc;

        const shortSlice = compRaces.slice(-Math.min(5, Math.max(3, Math.ceil(n * 0.25))));
        const shortProneRaw = shortSlice.some(r => r.proneAcc !== null)
            ? mean(shortSlice.filter(r => r.proneAcc !== null).map(r => r.proneAcc!))
            : wProne;
        const shortStandRaw = shortSlice.some(r => r.standAcc !== null)
            ? mean(shortSlice.filter(r => r.standAcc !== null).map(r => r.standAcc!))
            : wStand;
        const shortProne = clamp(shortProneRaw, wProne - 7, wProne + 7);
        const shortStand = clamp(shortStandRaw, wStand - 7, wStand + 7);

        const rawSkillProne = careerProneAcc * 0.25 + wProne * 0.60 + shortProne * 0.15;
        const rawSkillStand = careerStandAcc * 0.25 + wStand * 0.60 + shortStand * 0.15;

        // Empirical Bayes shrinkage on total shots (protects low-sample friends in BettingOdds!)
        const skillProneAcc = (rawSkillProne * totalPShots + globalProneAcc * 12) / (totalPShots + 12);
        const skillStandAcc = (rawSkillStand * totalSShots + globalStandAcc * 12) / (totalSShots + 12);
        const weightedShootingAcc = (skillProneAcc + skillStandAcc) / 2;

        // Ski speed index (outlier-protected, capped-weight!)
        const skiRaces = compRaces.filter(r => r.skiPaceIndex !== null);
        const earlySki = earlySlice.filter(r => r.skiPaceIndex !== null);
        const recentSki = recentSlice.filter(r => r.skiPaceIndex !== null);

        const careerSkiIndex = skiRaces.length > 0 ? mean(skiRaces.map(r => r.skiPaceIndex!)) : 100;
        const earlySkiIndex = earlySki.length > 0 ? mean(earlySki.map(r => r.skiPaceIndex!)) : careerSkiIndex;
        const recentSkiIndex = recentSki.length > 0 ? mean(recentSki.map(r => r.skiPaceIndex!)) : careerSkiIndex;

        const rawWeightedSki = weightedRaces.some(w => w.winsorizedSki !== null)
            ? cappedWeightedMean(
                weightedRaces
                    .filter(w => w.winsorizedSki !== null)
                    .map(w => ({ value: w.winsorizedSki!, weight: w.skiWeight })),
                0.32
            )
            : 95;
        const skiSampleW = allSkiVals.length / (allSkiVals.length + 1.5);
        const skillSkiIndex = rawWeightedSki * skiSampleW + 95 * (1 - skiSampleW);
        const skiDelta = recentSkiIndex - earlySkiIndex;

        // Empirical race-to-race ski standard deviation (shrunk toward 4.4% prior)
        const recentSkiDevs = weightedRaces
            .filter(w => w.winsorizedSki !== null && w.race.year >= maxYear - 2 && w.skiWeight > 0.15)
            .map(w => (w.winsorizedSki! - skillSkiIndex) / skillSkiIndex);
        const empSkiStd = recentSkiDevs.length >= 4 ? stdDev(recentSkiDevs) : 0.044;
        const skiStdPct = clamp(
            empSkiStd * (recentSkiDevs.length / (recentSkiDevs.length + 5)) + 0.044 * (5 / (recentSkiDevs.length + 5)),
            0.030,
            0.068
        );

        // Endurance / Lap Fade factor
        const fades = compRaces.filter(r => r.lapFade !== null).map(r => r.lapFade!);
        const rawFade = fades.length > 0 ? median(fades) : fieldMedianFade;
        const enduranceFade = rawFade * (fades.length / (fades.length + 5)) + fieldMedianFade * (5 / (fades.length + 5));

        // Clean shooting duration per visit + site-independent relative shooting speed ratio
        const cleanShootAll = compRaces.filter(r => r.cleanShootPerVisitMs !== null).map(r => r.cleanShootPerVisitMs!);
        const cleanShootEarly = earlySlice.filter(r => r.cleanShootPerVisitMs !== null).map(r => r.cleanShootPerVisitMs!);
        const cleanShootRecent = recentSlice.filter(r => r.cleanShootPerVisitMs !== null).map(r => r.cleanShootPerVisitMs!);
        const avgCleanShootMs = cleanShootAll.length > 0 ? mean(cleanShootAll) : 20000;
        const recentCleanShootMs = cleanShootRecent.length > 0 ? mean(cleanShootRecent) : avgCleanShootMs;
        const weightedShootRatioItems = weightedRaces
            .filter(w => w.race.cleanShootPerVisitMs !== null && w.race.siteCleanShootRefMs > 0)
            .map(w => ({ value: w.race.cleanShootPerVisitMs! / w.race.siteCleanShootRefMs, weight: w.shootWeight }));
        const rawCleanRatio = weightedShootRatioItems.length > 0
            ? cappedWeightedMean(weightedShootRatioItems, 0.35)
            : 1.0;
        const cleanShootSpeedRatio = clamp(
            rawCleanRatio * (weightedShootRatioItems.length / (weightedShootRatioItems.length + 2)) +
                1.0 * (2 / (weightedShootRatioItems.length + 2)),
            0.78,
            1.28
        );
        const shootSpeedDeltaMs =
            cleanShootEarly.length > 0 && cleanShootRecent.length > 0
                ? recentCleanShootMs - mean(cleanShootEarly)
                : 0;

        // Consistency (winsorized total pace stability so 1 sick day doesn't permanently brand an athlete erratic)
        const paceValues = paceRaces.map(r => r.totalPaceIndex!);
        const medPace = paceValues.length > 0 ? median(paceValues) : 100;
        const winsorizedPace = paceValues.map(v => clamp(v, medPace * 0.82, medPace * 1.18));
        const paceStd = stdDev(winsorizedPace);
        const consistencyScore = clamp(Math.round(100 - paceStd * 2.3), 25, 98);

        // Normalize pace indices to 0..100 scale
        const skiNormCareer = clamp((careerSkiIndex - 70) * 2.0, 5, 100);
        const skiNormWeighted = clamp((skillSkiIndex - 70) * 2.0, 5, 100);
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

        const recencyFactor =
            lastYear === maxYear
                ? 1.0
                : lastYear === maxYear - 1
                    ? 0.96
                    : Math.max(0.72, 1 - (maxYear - lastYear) * 0.07);

        const rawFormScore = isMeribelFallback
            ? (weightedPercentile * 0.48 + totalPaceNormWeighted * 0.24 + skiNormWeighted * 0.14 + weightedShootingAcc * 0.14)
            : (totalPaceNormWeighted * 0.34 + weightedPercentile * 0.24 + skiNormWeighted * 0.22 + weightedShootingAcc * 0.20);

        const formScore = Math.round(clamp(rawFormScore * recencyFactor, 0, 100));

        // Sample-shrunk progression score
        const trendSampleShrink = n / (n + 2.5);
        const overallTrendScore = Number(
            ((totalPaceDelta * 1.2 + skiDelta * 1.1 + shootingDelta * 0.55) * trendSampleShrink).toFixed(1)
        );

        let trendStatus: TrendStatus = 'stable';
        if (overallTrendScore >= 5.5) trendStatus = 'surging';
        else if (overallTrendScore >= 2.0) trendStatus = 'rising';
        else if (overallTrendScore <= -3.5) trendStatus = 'declining';

        // Archetype classification
        let archetype = 'Polyvalent';
        let archetypeEmoji = '⚡';
        if (careerPowerRating >= 76 && winRate >= 25) {
            archetype = 'Patron du Circuit';
            archetypeEmoji = '👑';
        } else if (skillProneAcc * 0.5 + skillStandAcc * 0.5 >= 78 && weightedShootingAcc - skiNormWeighted > 6) {
            archetype = "Sniper d'Élite";
            archetypeEmoji = '🎯';
        } else if (skillSkiIndex >= 104 && skiNormWeighted - weightedShootingAcc > 6) {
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
        } else if (weightedShootingAcc >= 78) {
            summaryParts.push(`très solide au pas de tir (${weightedShootingAcc.toFixed(0)}%)`);
        }

        if (skiDelta >= 2.5) {
            summaryParts.push(`vitesse ski en hausse (+${skiDelta.toFixed(1)}%)`);
        } else if (skiDelta <= -2.5) {
            summaryParts.push(`vitesse ski en baisse (${skiDelta.toFixed(1)}%)`);
        } else if (skillSkiIndex >= 103) {
            summaryParts.push('très rapide sur les skis');
        }

        const aiSummary = summaryParts.join(' • ') + '.';

        // Location breakdown across ALL sites (so byLocation['Meribel'] is still populated for Méribel predictions!)
        const byLocation: AthleteAiProfile['byLocation'] = {};
        const locs = Array.from(new Set(allCompRaces.map(r => r.location)));
        for (const loc of locs) {
            const locRaces = allCompRaces.filter(r => r.location === loc);
            const locRawLaps = locRaces.filter(r => r.avgLapTime !== null).map(r => r.avgLapTime!);
            const recLocLaps = locRaces
                .filter(r => r.year >= maxYear - 1 && r.trackNormLapMs !== null)
                .map(r => r.trackNormLapMs!);
            const allLocLaps = locRaces.filter(r => r.trackNormLapMs !== null).map(r => r.trackNormLapMs!);
            const locRefMed =
                recLocLaps.length >= 2
                    ? median(recLocLaps)
                    : allLocLaps.length > 0
                        ? median(allLocLaps)
                        : null;

            const locWeighted = locRaces.map((r, idx) => {
                const dist = (locRaces.length - 1) - idx;
                const yrGap = Math.max(0, maxYear - r.year);
                const sw = Math.pow(0.86, dist) * skiYearWeight(yrGap);
                const shw = Math.pow(0.88, dist) * shootYearWeight(yrGap);
                let outW = 1.0;
                let adjLap = r.trackNormLapMs;
                if (adjLap !== null && locRefMed !== null && allLocLaps.length >= 4) {
                    if (Math.abs(adjLap - locRefMed) / locRefMed > 0.16) {
                        outW = 0.20;
                        adjLap = clamp(adjLap, locRefMed * 0.86, locRefMed * 1.14);
                    }
                }
                return { race: r, sw: sw * outW, shw, adjLap };
            });

            const locLapWeighted = locWeighted
                .filter(w => w.adjLap !== null)
                .map(w => ({ value: w.adjLap!, weight: w.sw }));
            const locSkiIdxWeighted = locWeighted
                .filter(w => w.race.skiPaceIndex !== null)
                .map(w => ({ value: w.race.skiPaceIndex!, weight: w.sw }));
            const locCleanWeighted = locWeighted
                .filter(w => w.race.cleanShootPerVisitMs !== null)
                .map(w => ({ value: w.race.cleanShootPerVisitMs!, weight: w.shw }));
            const locProneWeighted = locWeighted
                .filter(w => w.race.proneAcc !== null)
                .map(w => ({ value: w.race.proneAcc!, weight: w.shw }));
            const locStandWeighted = locWeighted
                .filter(w => w.race.standAcc !== null)
                .map(w => ({ value: w.race.standAcc!, weight: w.shw }));
            const locAccWeighted = locWeighted
                .filter(w => w.race.totalAcc !== null)
                .map(w => ({ value: w.race.totalAcc!, weight: w.shw }));

            const locSkiIdx = locSkiIdxWeighted.length > 0 ? cappedWeightedMean(locSkiIdxWeighted, 0.34) : skillSkiIndex;

            byLocation[loc] = {
                races: locRaces.length,
                recentRaces: locRaces.filter(r => r.year >= maxYear - 1).length,
                avgLapMs: allLocLaps.length > 0 ? mean(allLocLaps) : null,
                bestLapMs: locRawLaps.length > 0 ? Math.min(...locRawLaps) : null,
                recentAvgLapMs: locLapWeighted.length > 0 ? cappedWeightedMean(locLapWeighted, 0.34) : null,
                siteSkiAffinity: locSkiIdx - skillSkiIndex,
                avgCleanShootMs: locCleanWeighted.length > 0 ? cappedWeightedMean(locCleanWeighted, 0.38) : null,
                avgTotalMs: mean(locRaces.map(r => r.totalTime)),
                bestTotalMs: Math.min(...locRaces.map(r => r.totalTime)),
                shootingAcc: locAccWeighted.length > 0 ? cappedWeightedMean(locAccWeighted, 0.34) : careerShootingAcc,
                proneAcc: locProneWeighted.length > 0 ? cappedWeightedMean(locProneWeighted, 0.34) : null,
                standAcc: locStandWeighted.length > 0 ? cappedWeightedMean(locStandWeighted, 0.34) : null,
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
            formSource,
            meribelIndex: meribelIndexByComp.get(comp.id) ?? null,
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
            skillSkiIndex,
            skiStdPct,
            skillProneAcc,
            skillStandAcc,
            enduranceFade,
            fieldMedianFade,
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

    // Site predictions aligned 100% with predictRaceOutcome!
    const sitePredictions: SiteSpeedPrediction[] = availableLocations.map(loc => {
        const locRaces = enriched.filter(r => r.location === loc);
        const locEventsCount = new Set(locRaces.map(r => r.eventId)).size;

        const discCounts = new Map<string, number>();
        locRaces.forEach(r => discCounts.set(r.type, (discCounts.get(r.type) || 0) + 1));
        const dominantType = Array.from(discCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || 'sprint';

        const racePreds = predictRaceOutcome(
            isMeribelLocation(loc) ? allProfiles : eligibleProfiles,
            enriched,
            loc,
            dominantType,
            (isMeribelLocation(loc)
                ? allProfiles.filter(p => p.meribelIndex !== null)
                : eligibleProfiles
            ).map(p => p.id)
        );
        const predMap = new Map(racePreds.map(rp => [rp.competitorId, rp]));
        const lapCountDom = isIndividualLike(dominantType) ? 5 : 3;
        const siteProfilesPool = isMeribelLocation(loc)
            ? allProfiles.filter(p => p.meribelIndex !== null)
            : eligibleProfiles;

        const fastestSkiers = siteProfilesPool
            .map(p => {
                const rp = predMap.get(p.id);
                const locData = p.byLocation[loc];
                const predictedLapMs = rp ? Math.round(rp.predictedSkiMs / lapCountDom) : 85000;
                return {
                    competitorId: p.id,
                    firstName: p.firstName,
                    predictedLapMs,
                    bestRecordedLapMs: locData?.bestLapMs ?? null,
                    skiDelta: p.skiDelta,
                    siteRaces: locData?.races || 0,
                    confidence: rp?.confidence || 'Extrapolée',
                };
            })
            .sort((a, b) => a.predictedLapMs - b.predictedLapMs);

        const fastestOverall = racePreds.slice(0, 6).map(rp => ({
            competitorId: rp.competitorId,
            firstName: rp.firstName,
            predictedTotalMs: rp.predictedTotalMs,
            winProb: rp.winProb,
            shootingAcc: rp.predictedShootingAcc,
            siteRaces: rp.siteRacesCount,
        }));

        const bestShootersOnSite = siteProfilesPool
            .map(p => {
                const rp = predMap.get(p.id);
                const locData = p.byLocation[loc];
                return {
                    competitorId: p.id,
                    firstName: p.firstName,
                    predictedAcc: rp?.predictedShootingAcc ?? (p.skillProneAcc + p.skillStandAcc) / 2,
                    shootingDelta: p.shootingDelta,
                    siteRaces: locData?.races || 0,
                };
            })
            .sort((a, b) => b.predictedAcc - a.predictedAcc);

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
        meribelRanking,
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
 * Multi-Factor Monte Carlo Race Simulator (5,000 runs) for a specific Location + Discipline + Start List.
 * Integrates:
 * - Era-aware outlier-protected & single-race-capped ski & shooting baselines
 * - Same-day track/weather normalization
 * - Empirical site+discipline lap factors (Sprint / Pursuit / Individual)
 * - Site-specific ski terrain affinity & shooting difficulty (prone & stand)
 * - Endurance / lap-fade adjustment on 5-lap Individual
 * - Era-weighted direct Head-to-Head (H2H) tiebreaker within the selected field
 * - Jensen-corrected Beta-Binomial (Logit-Normal) stage shooting overdispersion + shared race wind shock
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

    const isIndividual = isIndividualLike(type);
    const isShortTrack = isShortTrackType(type);
    const isMeribel = isMeribelLocation(location);
    const standOnly = isStandingOnlyEvent({ location, type });
    const lapCount = isIndividual ? 5 : 3;
    const shootCount = isIndividual ? 4 : 2;
    const totalShots = shootCount * 5;

    // STRICT MÉRIBEL vs NON-MÉRIBEL ISOLATION FOR PREDICTIONS & ODDS:
    // - Méribel predictions rely EXCLUSIVELY on Méribel races (including previous seasons!).
    // - Non-Méribel predictions EXCLUDE Méribel completely.
    const scopedEnriched = enrichedRaces.filter(r =>
        isMeribel ? isMeribelLocation(r.location) : !isMeribelLocation(r.location)
    );
    const activeEnriched = scopedEnriched.length > 0 ? scopedEnriched : enrichedRaces;

    const maxYear =
        activeEnriched.reduce((m, r) => Math.max(m, r.year), 0) || new Date().getFullYear();

    // For Méribel short-loop formats (Sprint Court & Individuel Court), keep short-loop laps strictly separated from regular long-loop Méribel!
    const siteRacesAll = activeEnriched.filter(r => r.location === location);
    const exactShortRaces = isShortTrack ? siteRacesAll.filter(r => r.type === type) : [];
    const siteRaces = isShortTrack
        ? (exactShortRaces.length > 0 ? exactShortRaces : siteRacesAll.filter(r => isShortTrackType(r.type)))
        : siteRacesAll.filter(r => !isShortTrackType(r.type));
    const refPool = siteRaces.length > 0 ? siteRaces : (siteRacesAll.length > 0 ? siteRacesAll : activeEnriched);

    const calibratedRefLaps = refPool
        .filter(r => r.trackNormLapMs !== null && r.skiPaceIndex !== null && r.skiPaceIndex > 0)
        .map(r => r.trackNormLapMs! * (r.skiPaceIndex! / 100));
    const shortCrossPaceAdj =
        isShortTrack && exactShortRaces.length === 0 && siteRaces.length > 0
            ? (type === 'short_sprint' ? 0.96 : 1.04)
            : 1.0;
    const refMedianLap = isShortTrack && siteRaces.length > 0
        ? ((median(siteRaces.filter(r => r.avgLapTime !== null).map(r => r.avgLapTime!)) || 55000) * shortCrossPaceAdj)
        : (median(calibratedRefLaps) ||
            median(refPool.filter(r => r.sprintEquivLapMs !== null).map(r => r.sprintEquivLapMs!)) ||
            80000);

    // Empirical discipline lap factor for this exact (location, type)
    const siteTypeMatch = siteRacesAll.find(r => r.type === type);
    const discLapFactor = isShortTrack && siteRaces.length > 0
        ? 1.0 // refMedianLap is already directly measured on the short track!
        : (siteTypeMatch?.siteDiscLapFactor ?? getPriorDisciplineLapFactor(type));

    // Site-calibrated clean shooting visit time, penalty loop cost, and site shooting difficulty
    const latestSiteRace = siteRacesAll.length > 0 ? siteRacesAll[siteRacesAll.length - 1] : null;
    const siteCleanShootRef = latestSiteRace?.siteCleanShootRefMs ?? 19500;
    const sitePenaltyLoopMs = latestSiteRace?.sitePenaltyLoopMs ?? DEFAULT_PENALTY_LOOP_MS;
    const penaltyPerMissMs = isIndividual ? INDIVIDUAL_MISS_PENALTY_MS : sitePenaltyLoopMs;
    const siteProneDiff = standOnly ? 0 : (latestSiteRace?.siteProneDiff ?? 0);
    const siteStandDiff = isMeribel ? 0 : (latestSiteRace?.siteStandDiff ?? 0);
    const meribelStandPrior = mean(siteRacesAll.filter(r => r.standAcc !== null).map(r => r.standAcc!)) || 65;

    // Direct Head-to-Head (H2H) strictly within scoped domain (Méribel-only vs Non-Méribel-only!)
    const selectedSet = new Set(selected.map(p => p.id));
    const racesByEvent = new Map<number, EnrichedRace[]>();
    for (const r of activeEnriched) {
        if (!selectedSet.has(r.competitorId)) continue;
        const arr = racesByEvent.get(r.eventId) || [];
        arr.push(r);
        racesByEvent.set(r.eventId, arr);
    }

    const h2hStats = new Map<number, { edge: number; rawWinRate: number | null; matches: number }>();
    for (const p of selected) {
        let wWins = 0;
        let wTot = 0;
        let rawWins = 0;
        let rawMatches = 0;
        for (const [, evR] of racesByEvent) {
            const mine = evR.find(r => r.competitorId === p.id);
            if (!mine) continue;
            const yrW = skiYearWeight(Math.max(0, maxYear - mine.year));
            const locW = mine.location === location ? 1.3 : 1.0;
            for (const opp of evR) {
                if (opp.competitorId === p.id) continue;
                const w = yrW * locW;
                wTot += w;
                rawMatches++;
                if (mine.totalTime < opp.totalTime) {
                    wWins += w;
                    rawWins++;
                } else if (mine.totalTime === opp.totalTime) {
                    wWins += 0.5 * w;
                    rawWins += 0.5;
                }
            }
        }
        const shrunkRate = (wWins + 3.0) / (wTot + 6.0);
        h2hStats.set(p.id, {
            edge: shrunkRate - 0.5,
            rawWinRate: rawMatches > 0 ? Math.round((rawWins / rawMatches) * 100) : null,
            matches: rawMatches,
        });
    }
    const meanH2HEdge = mean(selected.map(p => h2hStats.get(p.id)?.edge ?? 0));

    const models = selected.map(p => {
        const locData = p.byLocation[location];
        const siteRacesCount = locData?.races || 0;
        const recentSiteCount = locData?.recentRaces || 0;
        const effectiveSiteN = recentSiteCount * 1.0 + Math.max(0, siteRacesCount - recentSiteCount) * 0.55;

        // Multi-season Méribel-exclusive estimation when location is Méribel!
        const myMeribelTrackRaces = isMeribel
            ? siteRaces.filter(r => r.competitorId === p.id).sort((a, b) => a.timestamp - b.timestamp)
            : [];
        const myMeribelAllRaces = isMeribel
            ? siteRacesAll.filter(r => r.competitorId === p.id).sort((a, b) => a.timestamp - b.timestamp)
            : [];

        const siteAffinityShrunk = locData ? locData.siteSkiAffinity * (effectiveSiteN / (effectiveSiteN + 2.0)) : 0;
        const effectiveSkiIndex = clamp(p.skillSkiIndex + siteAffinityShrunk, 62, 130);
        const extrapolatedSprintLap = refMedianLap / (effectiveSkiIndex / 100);

        let expectedSprintLapMs = extrapolatedSprintLap;
        let confidence: 'Élevée' | 'Moyenne' | 'Extrapolée' = 'Extrapolée';

        if (isMeribel) {
            const mLapItems = myMeribelTrackRaces
                .map((r, idx) => {
                    const lapVal = isShortTrack
                        ? (r.avgLapTime !== null ? r.avgLapTime * (r.type === type ? 1.0 : shortCrossPaceAdj) : null)
                        : r.trackNormLapMs;
                    if (lapVal === null) return null;
                    const dist = (myMeribelTrackRaces.length - 1) - idx;
                    const yrGap = Math.max(0, maxYear - r.year);
                    return { value: lapVal, weight: Math.pow(0.88, dist) * skiYearWeight(yrGap) };
                })
                .filter((x): x is { value: number; weight: number } => x !== null);

            if (mLapItems.length > 0) {
                const mAvgLap = cappedWeightedMean(mLapItems, 0.30);
                // Strictly Méribel multi-season lap blended lightly with Méribel median prior for 1-race stability
                const mWeight = mLapItems.length / (mLapItems.length + 0.6);
                expectedSprintLapMs = mAvgLap * mWeight + refMedianLap * (1 - mWeight);
                confidence = mLapItems.length >= 2 ? 'Élevée' : 'Moyenne';
            } else if (isShortTrack && myMeribelAllRaces.length > 0) {
                // Athlete raced regular Méribel but not yet short-track -> scale Méribel pace to short track!
                const regIdx = mean(myMeribelAllRaces.filter(r => r.skiPaceIndex !== null).map(r => r.skiPaceIndex!)) || 100;
                expectedSprintLapMs = refMedianLap / (clamp(regIdx, 70, 125) / 100);
                confidence = 'Moyenne';
            } else {
                // Never raced at Méribel -> extrapolate neutrally around Méribel median
                expectedSprintLapMs = refMedianLap / (clamp(96 + (p.skillSkiIndex - 100) * 0.45, 78, 118) / 100);
                confidence = 'Extrapolée';
            }
        } else if (locData && locData.recentAvgLapMs) {
            const siteWeight = effectiveSiteN / (effectiveSiteN + 2.0);
            expectedSprintLapMs = locData.recentAvgLapMs * siteWeight + extrapolatedSprintLap * (1 - siteWeight);
            confidence = siteRacesCount >= 3 || recentSiteCount >= 2 ? 'Élevée' : 'Moyenne';
        } else if (p.totalRaces >= 6) {
            confidence = 'Extrapolée';
        }

        // Endurance / lap-fade adjustment on 5-lap Individual
        const enduranceAdj = isIndividual
            ? clamp(1 + (p.enduranceFade - p.fieldMedianFade) * 0.20, 0.978, 1.022)
            : 1.0;

        // Subtle zero-centered H2H execution tiebreaker (capped ±0.9%, ~±2s on Sprint)
        const h2hInfo = h2hStats.get(p.id) || { edge: 0, rawWinRate: null, matches: 0 };
        const relH2H = h2hInfo.edge - meanH2HEdge;
        const h2hFactor = clamp(1 - relH2H * 0.022, 0.991, 1.009);

        const expectedLapMs = expectedSprintLapMs * discLapFactor * enduranceAdj * h2hFactor;
        const expectedSkiMs = expectedLapMs * lapCount;

        // Site-calibrated clean shooting visit duration
        const extrapolatedSiteCleanShoot = siteCleanShootRef * p.cleanShootSpeedRatio;
        const cleanW = locData?.avgCleanShootMs ? effectiveSiteN / (effectiveSiteN + 1.8) : 0;
        const expectedCleanShootPerVisit = locData?.avgCleanShootMs
            ? locData.avgCleanShootMs * cleanW + extrapolatedSiteCleanShoot * (1 - cleanW)
            : extrapolatedSiteCleanShoot;

        // Bayesian Site + Posture shooting probabilities
        let predPronePct: number;
        let predStandPct: number;

        if (isMeribel) {
            // Méribel: standing accuracy strictly from Méribel multi-season history!
            const mStandItems = myMeribelAllRaces
                .map((r, idx) => {
                    if (r.standAcc === null) return null;
                    const dist = (myMeribelAllRaces.length - 1) - idx;
                    const yrGap = Math.max(0, maxYear - r.year);
                    return { value: r.standAcc, weight: Math.pow(0.90, dist) * shootYearWeight(yrGap) * Math.max(1, r.sShots / 5) };
                })
                .filter((x): x is { value: number; weight: number } => x !== null);
            const mShotsN = myMeribelAllRaces.reduce((s, r) => s + r.sShots, 0);
            const rawMStand = mStandItems.length > 0 ? cappedWeightedMean(mStandItems, 0.30) : meribelStandPrior;
            const shrunkMStand = (rawMStand * mShotsN + meribelStandPrior * 10) / (mShotsN + 10);
            predStandPct = clamp(shrunkMStand, 20, 95);

            if (standOnly) {
                predPronePct = predStandPct; // Sprint / Poursuite / Individuel classique à Méribel: 100% Debout
            } else {
                // Individuel Court à Méribel: C1-D1-C2-D2 (+15s/faute) -> prone from Méribel prone history or standing+6 prior
                const meribelPronePool = siteRacesAll.filter(r => r.proneAcc !== null).map(r => r.proneAcc!);
                const meribelPronePrior = meribelPronePool.length > 0 ? mean(meribelPronePool) : clamp(predStandPct + 6, 35, 92);
                const mProneItems = myMeribelAllRaces
                    .map((r, idx) => {
                        if (r.proneAcc === null) return null;
                        const dist = (myMeribelAllRaces.length - 1) - idx;
                        const yrGap = Math.max(0, maxYear - r.year);
                        return { value: r.proneAcc, weight: Math.pow(0.90, dist) * shootYearWeight(yrGap) * Math.max(1, r.pShots / 5) };
                    })
                    .filter((x): x is { value: number; weight: number } => x !== null);
                const mProneShotsN = myMeribelAllRaces.reduce((s, r) => s + r.pShots, 0);
                const rawMProne = mProneItems.length > 0 ? cappedWeightedMean(mProneItems, 0.30) : meribelPronePrior;
                const shrunkMProne = (rawMProne * mProneShotsN + meribelPronePrior * 10) / (mProneShotsN + 10);
                predPronePct = clamp(shrunkMProne, 25, 96);
            }
        } else {
            const siteProneW = locData?.proneAcc !== null && locData?.proneAcc !== undefined ? effectiveSiteN / (effectiveSiteN + 4.5) : 0;
            const siteStandW = locData?.standAcc !== null && locData?.standAcc !== undefined ? effectiveSiteN / (effectiveSiteN + 4.5) : 0;

            predPronePct = clamp(
                siteProneW > 0
                    ? locData!.proneAcc! * siteProneW + (p.skillProneAcc + siteProneDiff) * (1 - siteProneW)
                    : p.skillProneAcc + siteProneDiff,
                25,
                96
            );
            predStandPct = clamp(
                siteStandW > 0
                    ? locData!.standAcc! * siteStandW + (p.skillStandAcc + siteStandDiff) * (1 - siteStandW)
                    : p.skillStandAcc + siteStandDiff,
                20,
                95
            );
        }

        const proneProb = predPronePct / 100;
        const standProb = predStandPct / 100;

        const expectedCleanRangeMs = expectedCleanShootPerVisit * shootCount;
        const skiStdMs = expectedSkiMs * p.skiStdPct;
        const rangeStdMs = expectedCleanShootPerVisit * 0.10 * Math.sqrt(shootCount);

        return {
            profile: p,
            expectedSkiMs,
            skiStdMs,
            expectedCleanRangeMs,
            rangeStdMs,
            proneProb,
            standProb,
            predPronePct,
            predStandPct,
            confidence,
            siteRacesCount,
            h2hWinRate: h2hInfo.rawWinRate,
            h2hMatches: h2hInfo.matches,
        };
    });

    const SIMULATIONS = 5000;
    const seedStr = `v4-${location}-${type}-${participantIds.slice().sort((a, b) => a - b).join(',')}`;
    let seed = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
        seed ^= seedStr.charCodeAt(i);
        seed = Math.imul(seed, 16777619);
    }
    const rng = createRng(seed);

    const winsCount = new Array<number>(models.length).fill(0);
    const podiumsCount = new Array<number>(models.length).fill(0);
    const cleanCount = new Array<number>(models.length).fill(0);
    const errsSum = new Array<number>(models.length).fill(0);
    const simTotals: number[][] = models.map(() => []);

    for (let sim = 0; sim < SIMULATIONS; sim++) {
        const windShock = gaussianRandom(rng) * RACE_WIND_SIGMA;
        const simTimes: { idx: number; time: number }[] = [];

        for (let i = 0; i < models.length; i++) {
            const m = models[i];
            const skiDraw = Math.max(
                m.expectedSkiMs * 0.78,
                m.expectedSkiMs + gaussianRandom(rng) * m.skiStdMs
            );
            const rangeDraw = Math.max(
                m.expectedCleanRangeMs * 0.68,
                m.expectedCleanRangeMs + gaussianRandom(rng) * m.rangeStdMs
            );

            const stageBaseProbs = standOnly
                ? (isIndividual
                    ? [m.standProb, m.standProb, m.standProb, m.standProb]
                    : [m.standProb, m.standProb])
                : (isIndividual
                    ? [m.proneProb, m.proneProb, m.standProb, m.standProb]
                    : [m.proneProb, m.standProb]);

            let misses = 0;
            for (const baseP of stageBaseProbs) {
                const pStage = drawStageHitProb(baseP, rng, windShock);
                for (let b = 0; b < 5; b++) {
                    if (rng() > pStage) misses++;
                }
            }

            if (misses === 0) cleanCount[i]++;
            errsSum[i] += misses;

            const total = skiDraw + rangeDraw + misses * penaltyPerMissMs;
            simTotals[i].push(total);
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
        const cleanShootProb = Number(((cleanCount[i] / SIMULATIONS) * 100).toFixed(1));
        const avgErrors = errsSum[i] / SIMULATIONS;
        const medTotalMs = Math.round(median(simTotals[i]));
        const predictedShootingAcc = Number(((m.predPronePct + m.predStandPct) / 2).toFixed(1));

        let verdict = 'Outsider';
        if (winProb >= 30) verdict = 'Grand Favori';
        else if (winProb >= 18) verdict = 'Prétendant sérieux';
        else if (podiumProb >= 42) verdict = 'Candidat au podium';
        else if (podiumProb >= 18 || winProb >= 6) verdict = 'Surprise possible';

        return {
            competitorId: m.profile.id,
            firstName: m.profile.firstName,
            winProb,
            podiumProb,
            cleanShootProb,
            predictedTotalMs: medTotalMs,
            predictedSkiMs: Math.round(m.expectedSkiMs),
            predictedCleanRangeMs: Math.round(m.expectedCleanRangeMs),
            predictedRangeMs: Math.round(m.expectedCleanRangeMs + avgErrors * penaltyPerMissMs),
            predictedErrors: Number(avgErrors.toFixed(1)),
            predictedProneAcc: Number(m.predPronePct.toFixed(1)),
            predictedStandAcc: Number(m.predStandPct.toFixed(1)),
            predictedShootingAcc,
            skiStdPct: m.profile.skiStdPct,
            penaltyPerMissMs,
            h2hWinRate: m.h2hWinRate,
            h2hMatches: m.h2hMatches,
            totalShots,
            confidence: m.confidence,
            verdict,
            formScore: m.profile.formScore,
            siteRacesCount: m.siteRacesCount,
        };
    });

    return results.sort(
        (a, b) => b.winProb - a.winProb || b.podiumProb - a.podiumProb || a.predictedTotalMs - b.predictedTotalMs
    );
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

    // Real historical head-to-head record between A and B (scoped Méribel vs Non-Méribel!)
    const targetIsMeribel = isMeribelLocation(location);
    const byEvent = new Map<number, { aTime?: number; bTime?: number }>();
    for (const r of enrichedRaces) {
        if (isMeribelLocation(r.location) !== targetIsMeribel) continue;
        if (r.competitorId !== a.id && r.competitorId !== b.id) continue;
        const entry = byEvent.get(r.eventId) || {};
        if (r.competitorId === a.id) entry.aTime = r.totalTime;
        else entry.bTime = r.totalTime;
        byEvent.set(r.eventId, entry);
    }
    let aWins = 0;
    let bWins = 0;
    for (const entry of byEvent.values()) {
        if (entry.aTime !== undefined && entry.bTime !== undefined) {
            if (entry.aTime < entry.bTime) aWins++;
            else if (entry.bTime < entry.aTime) bWins++;
        }
    }

    const skiDiffSec = Number((Math.abs(predA.predictedSkiMs - predB.predictedSkiMs) / 1000).toFixed(1));
    const skiWinnerId = predA.predictedSkiMs <= predB.predictedSkiMs ? a.id : b.id;

    const shootDiffPct = Number(Math.abs(predA.predictedShootingAcc - predB.predictedShootingAcc).toFixed(1));
    const shootWinnerId = predA.predictedShootingAcc >= predB.predictedShootingAcc ? a.id : b.id;

    const formDiffPts = Math.abs(a.formScore - b.formScore);
    const formWinnerId = a.formScore >= b.formScore ? a.id : b.id;

    const h2hTotal = aWins + bWins;
    const h2hNote = h2hTotal >= 2 ? ` Historique face-à-face : ${a.firstName} ${aWins}–${bWins} ${b.firstName}.` : '';

    let xFactor = '';
    if (skiWinnerId !== shootWinnerId) {
        const skier = skiWinnerId === a.id ? a.firstName : b.firstName;
        const shooter = shootWinnerId === a.id ? a.firstName : b.firstName;
        xFactor = `Opposition de styles sur ${location} : ${skier} a l'avantage sur les skis (-${skiDiffSec}s), mais ${shooter} peut faire basculer la course au tir (+${shootDiffPct}%).${h2hNote}`;
    } else if (Math.abs(predA.winProb - predB.winProb) <= 12) {
        xFactor = `Duel ultra-serré ! Tout devrait se jouer sur le dernier tir debout et la gestion des tours de pénalité.${h2hNote}`;
    } else {
        const fav = predA.winProb >= predB.winProb ? a.firstName : b.firstName;
        xFactor = `${fav} domine à la fois en rythme de ski et en efficacité au tir sur ce profil de course.${h2hNote}`;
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
        aPredictedShootingAcc: predA.predictedShootingAcc,
        bPredictedShootingAcc: predB.predictedShootingAcc,
        h2hRecord: { aWins, bWins, total: h2hTotal },
        skiAdvantage: { winnerId: skiWinnerId, diffSec: skiDiffSec },
        shootAdvantage: { winnerId: shootWinnerId, diffPct: shootDiffPct },
        formAdvantage: { winnerId: formWinnerId, diffPts: formDiffPts },
        xFactor,
    };
}

const AI_CACHE_KEY = 'biathlon_ai_cache_v7';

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
        .map(e => `${e.id}:${new Date(e.date).getTime()}:${e.type || 'sprint'}:${e.level}:${e.location || 'Feucherolles'}:${Boolean((e as BiathlonEvent & { usePenaltyLoops?: boolean }).usePenaltyLoops)}`)
        .sort()
        .join('|');

    const racePart = races
        .filter(r => r.totalTime || r.rank)
        .map(r => `${r.id}:${r.eventId}:${r.competitorId}:${r.totalTime || 0}:${r.rank || 0}:${r.shooting1?.errors || 0},${r.shooting2?.errors || 0},${r.shooting3?.errors || 0},${r.shooting4?.errors || 0}:${r.splits?.lap1 || 0}:${r.splits?.finish || 0}`)
        .sort()
        .join('|');

    const payload = `v7#${competitors.length}#${events.length}#${races.length}#${compPart}#${evPart}#${racePart}`;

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
    const analysis = computeAiAnalysis(competitors, events, races, enrichedRaces);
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
