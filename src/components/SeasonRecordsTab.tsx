import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Calendar,
    Snowflake,
    Timer,
    Zap,
    Crosshair,
    Target,
    Trophy,
    MapPin,
    BarChart3,
    Crown,
    CheckCircle2,
    Flame,
    Users,
} from 'lucide-react';
import clsx from 'clsx';
import type { BiathlonEvent, Competitor, Race } from '../db/db';
import { getFirstName } from '../utils/formatName';
import { getShootingPosture, getShootingStageLabel, isIndividualLike } from '../utils/raceRules';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    short_sprint: 'Sprint Court',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    short_individual: 'Individuel Court',
    relay: 'Relais',
};

const DISCIPLINE_ORDER = ['sprint', 'short_sprint', 'pursuit', 'individual', 'short_individual'];

function getDuration(end: number | undefined, start: number): number | null {
    if (end === undefined) return null;
    const isEndTs = end > 1000000000000;
    const isStartTs = start > 1000000000000;
    const diff = isEndTs === isStartTs ? end - start : end;
    return diff > 0 ? diff : null;
}

function formatMs(ms: number | null | undefined): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '-';
    return new Date(ms).toISOString().slice(14, 21);
}

interface ChronoEntry {
    time: number;
    competitorId: number;
    firstName: string;
    eventId: number;
    eventName: string;
    location: string;
    discipline: string;
    date: Date;
    raceId: number;
    extra?: string;
    isAllTimeRecord?: boolean;
}

interface ShootSpeedEntry {
    durationMs: number;
    competitorId: number;
    firstName: string;
    shootLabel: string;
    posture: 'prone' | 'stand';
    eventId: number;
    eventName: string;
    location: string;
    date: Date;
    raceId: number;
    isAllTimeRecord?: boolean;
}

interface AccuracyEntry {
    competitorId: number;
    firstName: string;
    hits: number;
    shots: number;
    pct: number;
    racesCount: number;
    cleanStages: number;
}

interface CourseBucket {
    location: string;
    discipline: string;
    bestTotals: ChronoEntry[];
    bestSkiTotals: ChronoEntry[];
    bestLaps: ChronoEntry[];
}

interface SeasonRecordBundle {
    year: number;
    eventsCount: number;
    racesCount: number;
    locationsCount: number;
    allTimeRecordsBrokenCount: number;
    courseBuckets: CourseBucket[];
    bestLapsByLocation: { location: string; laps: ChronoEntry[] }[];
    fastestProne: ShootSpeedEntry[];
    fastestStand: ShootSpeedEntry[];
    topTotalAcc: AccuracyEntry[];
    topProneAcc: AccuracyEntry[];
    topStandAcc: AccuracyEntry[];
    topWins: { competitorId: number; firstName: string; wins: number; races: number } | null;
    topPerfects: { competitorId: number; firstName: string; perfects: number } | null;
    closestFinish: {
        gapMs: number;
        winnerName: string;
        secondName: string;
        eventId: number;
        eventName: string;
        location: string;
    } | null;
    largestEvent: {
        count: number;
        eventId: number;
        eventName: string;
        location: string;
    } | null;
}

interface SeasonRecordsTabProps {
    competitors: Competitor[];
    allEvents: BiathlonEvent[];
    allRaces: Race[];
    selectedLocation: string;
}

export const SeasonRecordsTab = ({
    competitors,
    allEvents,
    allRaces,
    selectedLocation,
}: SeasonRecordsTabProps) => {
    const navigate = useNavigate();

    const { years, bundlesByYear } = useMemo(() => {
        const compMap = new Map(competitors.map(c => [c.id!, c]));
        const filteredEvents = allEvents
            .filter(e => e.id !== undefined && e.type !== 'relay')
            .filter(e => selectedLocation === 'all' || (e.location || 'Feucherolles') === selectedLocation);

        const eventMap = new Map(filteredEvents.map(e => [e.id!, e]));
        const eventIds = new Set(filteredEvents.map(e => e.id!));
        const validRaces = allRaces.filter(r => eventIds.has(r.eventId) && r.totalTime && r.totalTime > 0);

        // First pass: compute global All-Time minimums to highlight seasonal records that are also All-Time records
        const allTimeMinTotal = new Map<string, number>(); // loc___disc -> minMs
        const allTimeMinSki = new Map<string, number>(); // loc___disc -> minMs
        const allTimeMinLapByPair = new Map<string, number>(); // loc___disc -> minMs
        const allTimeMinLapByLoc = new Map<string, number>(); // loc -> minMs
        let allTimeMinProneShoot = Infinity;
        let allTimeMinStandShoot = Infinity;

        // Helper to extract laps & clean shoots from a race
        const extractRaceDetails = (r: Race, ev: BiathlonEvent) => {
            const disc = ev.type || 'sprint';
            const isIndiv = isIndividualLike(disc);
            const s = r.splits || {};
            const startVal = s.start || 0;
            const finishVal = s.finish || r.totalTime || 0;
            const totalDuration = getDuration(finishVal, startVal) || r.totalTime || 0;

            const laps: { num: number; time: number }[] = [];
            const l1 = getDuration(s.lap1, startVal);
            if (l1 && l1 > 2000 && l1 < 600000) laps.push({ num: 1, time: l1 });
            if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) {
                laps.push({ num: 2, time: s.lap2 - s.shoot1 });
            }
            const lastShoot = isIndiv ? s.shoot4 : s.shoot2;
            const lastLapNum = isIndiv ? 5 : 3;
            if (isIndiv) {
                if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) {
                    laps.push({ num: 3, time: s.lap3 - s.shoot2 });
                }
                if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) {
                    laps.push({ num: 4, time: s.lap4 - s.shoot3 });
                }
            }
            if (lastShoot !== undefined) {
                let lastLapTime: number | null = null;
                if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) {
                    lastLapTime = s.finish - lastShoot;
                } else if (lastShoot < 1e12 && totalDuration > lastShoot) {
                    lastLapTime = totalDuration - lastShoot;
                } else if (lastShoot > 1e12 && startVal > 1e12 && r.totalTime) {
                    const absFinish = startVal + r.totalTime;
                    if (absFinish > lastShoot) lastLapTime = absFinish - lastShoot;
                }
                if (lastLapTime && lastLapTime > 2000 && lastLapTime < 600000) {
                    laps.push({ num: lastLapNum, time: lastLapTime });
                }
            }

            const expectedLaps = isIndiv ? 5 : 3;
            const skiTime = laps.length === expectedLaps ? laps.reduce((acc, l) => acc + l.time, 0) : null;

            const stages: { errors: number; label: string; posture: 'prone' | 'stand'; start?: number; end?: number }[] = [];
            const addStage = (n: 1 | 2 | 3 | 4, score?: { errors: number }, start?: number, end?: number) => {
                if (!score) return;
                stages.push({
                    errors: score.errors || 0,
                    label: getShootingStageLabel(ev, n),
                    posture: getShootingPosture(ev, n),
                    start,
                    end,
                });
            };
            if (isIndiv) {
                addStage(1, r.shooting1, s.lap1, s.shoot1);
                addStage(2, r.shooting2, s.lap2, s.shoot2);
                addStage(3, r.shooting3, s.lap3, s.shoot3);
                addStage(4, r.shooting4, s.lap4, s.shoot4);
            } else {
                addStage(1, r.shooting1, s.lap1, s.shoot1);
                addStage(2, r.shooting2, s.lap2, s.shoot2);
            }

            return { laps, skiTime, stages, expectedLaps };
        };

        const extractedCache = new Map<number, ReturnType<typeof extractRaceDetails>>();
        for (const r of validRaces) {
            const ev = eventMap.get(r.eventId);
            if (!ev || r.id === undefined) continue;
            const loc = ev.location || 'Feucherolles';
            const disc = ev.type || 'sprint';
            const pairKey = `${loc}___${disc}`;
            const det = extractRaceDetails(r, ev);
            extractedCache.set(r.id, det);

            if (r.totalTime && r.totalTime > 0) {
                if (!allTimeMinTotal.has(pairKey) || r.totalTime < allTimeMinTotal.get(pairKey)!) {
                    allTimeMinTotal.set(pairKey, r.totalTime);
                }
            }
            if (det.skiTime !== null) {
                if (!allTimeMinSki.has(pairKey) || det.skiTime < allTimeMinSki.get(pairKey)!) {
                    allTimeMinSki.set(pairKey, det.skiTime);
                }
            }
            for (const l of det.laps) {
                if (!allTimeMinLapByPair.has(pairKey) || l.time < allTimeMinLapByPair.get(pairKey)!) {
                    allTimeMinLapByPair.set(pairKey, l.time);
                }
                if (!allTimeMinLapByLoc.has(loc) || l.time < allTimeMinLapByLoc.get(loc)!) {
                    allTimeMinLapByLoc.set(loc, l.time);
                }
            }
            for (const st of det.stages) {
                if (st.errors === 0 && st.start !== undefined && st.end !== undefined && st.end > st.start) {
                    const dur = st.end - st.start;
                    if (dur >= 5000 && dur <= 120000) {
                        if (st.posture === 'prone' && dur < allTimeMinProneShoot) allTimeMinProneShoot = dur;
                        if (st.posture === 'stand' && dur < allTimeMinStandShoot) allTimeMinStandShoot = dur;
                    }
                }
            }
        }

        // Group events by year
        const yearsSet = new Set<number>();
        validRaces.forEach(r => {
            const ev = eventMap.get(r.eventId);
            if (ev) {
                const y = new Date(ev.date).getFullYear();
                if (!isNaN(y)) yearsSet.add(y);
            }
        });
        const sortedYears = Array.from(yearsSet).sort((a, b) => b - a);

        const bundles = new Map<number, SeasonRecordBundle>();

        for (const year of sortedYears) {
            const yearEvents = filteredEvents.filter(e => new Date(e.date).getFullYear() === year);
            const yearEventIds = new Set(yearEvents.map(e => e.id!));
            const yearRaces = validRaces.filter(r => yearEventIds.has(r.eventId));

            const pairBuckets = new Map<string, CourseBucket>();
            const locLapsMap = new Map<string, ChronoEntry[]>();
            const fastestProne: ShootSpeedEntry[] = [];
            const fastestStand: ShootSpeedEntry[] = [];

            // Per-competitor season accuracy, wins, perfect races
            const compAccMap = new Map<
                number,
                {
                    pHits: number;
                    pShots: number;
                    sHits: number;
                    sShots: number;
                    cleanProne: number;
                    cleanStand: number;
                    perfectRaces: number;
                    racesCount: number;
                    wins: number;
                }
            >();
            const ensureAcc = (cid: number) => {
                let e = compAccMap.get(cid);
                if (!e) {
                    e = { pHits: 0, pShots: 0, sHits: 0, sShots: 0, cleanProne: 0, cleanStand: 0, perfectRaces: 0, racesCount: 0, wins: 0 };
                    compAccMap.set(cid, e);
                }
                return e;
            };

            let closestFinish: SeasonRecordBundle['closestFinish'] = null;
            let largestEvent: SeasonRecordBundle['largestEvent'] = null;
            const locationsInYear = new Set<string>();

            // Wins & event margins
            for (const ev of yearEvents) {
                const evRaces = yearRaces
                    .filter(r => r.eventId === ev.id)
                    .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));
                if (evRaces.length === 0) continue;

                const loc = ev.location || 'Feucherolles';
                locationsInYear.add(loc);

                if (!largestEvent || evRaces.length > largestEvent.count) {
                    largestEvent = {
                        count: evRaces.length,
                        eventId: ev.id!,
                        eventName: ev.name,
                        location: loc,
                    };
                }

                ensureAcc(evRaces[0].competitorId).wins += 1;

                if (evRaces.length >= 2 && evRaces[0].totalTime && evRaces[1].totalTime) {
                    const gapMs = evRaces[1].totalTime - evRaces[0].totalTime;
                    if (gapMs >= 0 && (!closestFinish || gapMs < closestFinish.gapMs)) {
                        closestFinish = {
                            gapMs,
                            winnerName: getFirstName(compMap.get(evRaces[0].competitorId)?.name),
                            secondName: getFirstName(compMap.get(evRaces[1].competitorId)?.name),
                            eventId: ev.id!,
                            eventName: ev.name,
                            location: loc,
                        };
                    }
                }
            }

            // Race-level chronos, ski, laps, shooting
            for (const r of yearRaces) {
                const ev = eventMap.get(r.eventId);
                const comp = compMap.get(r.competitorId);
                if (!ev || !comp || r.id === undefined) continue;

                const det = extractedCache.get(r.id);
                if (!det) continue;

                const loc = ev.location || 'Feucherolles';
                const disc = ev.type || 'sprint';
                const pairKey = `${loc}___${disc}`;
                const firstName = getFirstName(comp.name);
                const evDate = new Date(ev.date);

                if (!pairBuckets.has(pairKey)) {
                    pairBuckets.set(pairKey, {
                        location: loc,
                        discipline: disc,
                        bestTotals: [],
                        bestSkiTotals: [],
                        bestLaps: [],
                    });
                }
                const bucket = pairBuckets.get(pairKey)!;
                const acc = ensureAcc(comp.id!);
                acc.racesCount += 1;

                const totalErrors = det.stages.reduce((sum, st) => sum + st.errors, 0);
                if (det.stages.length >= 2 && totalErrors === 0) {
                    acc.perfectRaces += 1;
                }

                if (r.totalTime && r.totalTime > 0) {
                    bucket.bestTotals.push({
                        time: r.totalTime,
                        competitorId: comp.id!,
                        firstName,
                        eventId: ev.id!,
                        eventName: ev.name,
                        location: loc,
                        discipline: disc,
                        date: evDate,
                        raceId: r.id,
                        extra: `${totalErrors} fte${totalErrors > 1 ? 's' : ''}`,
                        isAllTimeRecord: r.totalTime === allTimeMinTotal.get(pairKey),
                    });
                }

                if (det.skiTime !== null) {
                    bucket.bestSkiTotals.push({
                        time: det.skiTime,
                        competitorId: comp.id!,
                        firstName,
                        eventId: ev.id!,
                        eventName: ev.name,
                        location: loc,
                        discipline: disc,
                        date: evDate,
                        raceId: r.id,
                        extra: `${det.expectedLaps} tours`,
                        isAllTimeRecord: det.skiTime === allTimeMinSki.get(pairKey),
                    });
                }

                for (const l of det.laps) {
                    const lapEntry: ChronoEntry = {
                        time: l.time,
                        competitorId: comp.id!,
                        firstName,
                        eventId: ev.id!,
                        eventName: ev.name,
                        location: loc,
                        discipline: disc,
                        date: evDate,
                        raceId: r.id,
                        extra: `Tour ${l.num}`,
                        isAllTimeRecord: l.time === allTimeMinLapByPair.get(pairKey),
                    };
                    bucket.bestLaps.push(lapEntry);

                    const locLaps = locLapsMap.get(loc) || [];
                    locLaps.push({
                        ...lapEntry,
                        extra: `Tour ${l.num} · ${DISCIPLINE_LABELS[disc] || disc}`,
                        isAllTimeRecord: l.time === allTimeMinLapByLoc.get(loc),
                    });
                    locLapsMap.set(loc, locLaps);
                }

                for (const st of det.stages) {
                    if (st.posture === 'prone') {
                        acc.pShots += 5;
                        acc.pHits += 5 - st.errors;
                        if (st.errors === 0) acc.cleanProne += 1;
                    } else {
                        acc.sShots += 5;
                        acc.sHits += 5 - st.errors;
                        if (st.errors === 0) acc.cleanStand += 1;
                    }

                    if (st.errors === 0 && st.start !== undefined && st.end !== undefined && st.end > st.start) {
                        const dur = st.end - st.start;
                        if (dur >= 5000 && dur <= 120000) {
                            const entry: ShootSpeedEntry = {
                                durationMs: dur,
                                competitorId: comp.id!,
                                firstName,
                                shootLabel: st.label,
                                posture: st.posture,
                                eventId: ev.id!,
                                eventName: ev.name,
                                location: loc,
                                date: evDate,
                                raceId: r.id,
                                isAllTimeRecord:
                                    st.posture === 'prone'
                                        ? dur === allTimeMinProneShoot
                                        : dur === allTimeMinStandShoot,
                            };
                            if (st.posture === 'prone') fastestProne.push(entry);
                            else fastestStand.push(entry);
                        }
                    }
                }
            }

            const courseBuckets = Array.from(pairBuckets.values())
                .map(b => ({
                    ...b,
                    bestTotals: b.bestTotals.sort((a, c) => a.time - c.time).slice(0, 3),
                    bestSkiTotals: b.bestSkiTotals.sort((a, c) => a.time - c.time).slice(0, 3),
                    bestLaps: b.bestLaps.sort((a, c) => a.time - c.time).slice(0, 3),
                }))
                .sort((a, b) => {
                    const locCmp = a.location.localeCompare(b.location);
                    if (locCmp !== 0) return locCmp;
                    return DISCIPLINE_ORDER.indexOf(a.discipline) - DISCIPLINE_ORDER.indexOf(b.discipline);
                });

            const bestLapsByLocation = Array.from(locLapsMap.entries())
                .map(([location, laps]) => ({
                    location,
                    laps: laps.sort((a, b) => a.time - b.time).slice(0, 3),
                }))
                .sort((a, b) => b.laps.length - a.laps.length || a.location.localeCompare(b.location));

            fastestProne.sort((a, b) => a.durationMs - b.durationMs);
            fastestStand.sort((a, b) => a.durationMs - b.durationMs);

            // Accuracy rankings (min 10 shots total, min 5 shots per posture, prefer >= 15/10 when pool allows)
            const allAccEntries = Array.from(compAccMap.entries()).map(([cid, a]) => ({
                competitorId: cid,
                firstName: getFirstName(compMap.get(cid)?.name),
                ...a,
                totalShots: a.pShots + a.sShots,
                totalHits: a.pHits + a.sHits,
            }));

            const minTotalThreshold = allAccEntries.filter(x => x.totalShots >= 20).length >= 3 ? 20 : 10;
            const minPostureThreshold = allAccEntries.filter(x => x.pShots >= 10).length >= 3 ? 10 : 5;

            const topTotalAcc: AccuracyEntry[] = allAccEntries
                .filter(x => x.totalShots >= minTotalThreshold)
                .map(x => ({
                    competitorId: x.competitorId,
                    firstName: x.firstName,
                    hits: x.totalHits,
                    shots: x.totalShots,
                    pct: (x.totalHits / x.totalShots) * 100,
                    racesCount: x.racesCount,
                    cleanStages: x.cleanProne + x.cleanStand,
                }))
                .sort((a, b) => b.pct - a.pct || b.hits - a.hits)
                .slice(0, 5);

            const topProneAcc: AccuracyEntry[] = allAccEntries
                .filter(x => x.pShots >= minPostureThreshold)
                .map(x => ({
                    competitorId: x.competitorId,
                    firstName: x.firstName,
                    hits: x.pHits,
                    shots: x.pShots,
                    pct: (x.pHits / x.pShots) * 100,
                    racesCount: x.racesCount,
                    cleanStages: x.cleanProne,
                }))
                .sort((a, b) => b.pct - a.pct || b.hits - a.hits)
                .slice(0, 5);

            const topStandAcc: AccuracyEntry[] = allAccEntries
                .filter(x => x.sShots >= minPostureThreshold)
                .map(x => ({
                    competitorId: x.competitorId,
                    firstName: x.firstName,
                    hits: x.sHits,
                    shots: x.sShots,
                    pct: (x.sHits / x.sShots) * 100,
                    racesCount: x.racesCount,
                    cleanStages: x.cleanStand,
                }))
                .sort((a, b) => b.pct - a.pct || b.hits - a.hits)
                .slice(0, 5);

            const topWinsEntry = [...allAccEntries]
                .filter(x => x.wins > 0)
                .sort((a, b) => b.wins - a.wins || a.racesCount - b.racesCount)[0];
            const topPerfectsEntry = [...allAccEntries]
                .filter(x => x.perfectRaces > 0)
                .sort((a, b) => b.perfectRaces - a.perfectRaces || b.totalHits - a.totalHits)[0];

            // Count how many absolute all-time records were set in this season
            let allTimeRecordsBrokenCount = 0;
            courseBuckets.forEach(b => {
                if (b.bestTotals[0]?.isAllTimeRecord) allTimeRecordsBrokenCount += 1;
                if (b.bestSkiTotals[0]?.isAllTimeRecord) allTimeRecordsBrokenCount += 1;
                if (b.bestLaps[0]?.isAllTimeRecord) allTimeRecordsBrokenCount += 1;
            });
            if (fastestProne[0]?.isAllTimeRecord) allTimeRecordsBrokenCount += 1;
            if (fastestStand[0]?.isAllTimeRecord) allTimeRecordsBrokenCount += 1;

            bundles.set(year, {
                year,
                eventsCount: yearEvents.filter(ev => yearRaces.some(r => r.eventId === ev.id)).length,
                racesCount: yearRaces.length,
                locationsCount: locationsInYear.size,
                allTimeRecordsBrokenCount,
                courseBuckets,
                bestLapsByLocation,
                fastestProne: fastestProne.slice(0, 5),
                fastestStand: fastestStand.slice(0, 5),
                topTotalAcc,
                topProneAcc,
                topStandAcc,
                topWins: topWinsEntry
                    ? { competitorId: topWinsEntry.competitorId, firstName: topWinsEntry.firstName, wins: topWinsEntry.wins, races: topWinsEntry.racesCount }
                    : null,
                topPerfects: topPerfectsEntry
                    ? { competitorId: topPerfectsEntry.competitorId, firstName: topPerfectsEntry.firstName, perfects: topPerfectsEntry.perfectRaces }
                    : null,
                closestFinish,
                largestEvent,
            });
        }

        return { years: sortedYears, bundlesByYear: bundles };
    }, [competitors, allEvents, allRaces, selectedLocation]);

    const [selectedYear, setSelectedYear] = useState<number | 'all' | null>(null);

    const effectiveYear: number | 'all' =
        selectedYear === null
            ? (years[0] ?? 'all')
            : selectedYear === 'all' || years.includes(selectedYear)
                ? selectedYear
                : (years[0] ?? 'all');

    const displayYears = effectiveYear === 'all' ? years : years.filter(y => y === effectiveYear);

    if (years.length === 0) {
        return (
            <div className="glass-panel p-12 rounded-3xl text-center border border-white/10 text-slate-400">
                Aucune course enregistrée pour calculer les records par saison.
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {/* Season Selector Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900/70 p-4 rounded-2xl border border-white/10">
                <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-amber-300">
                        <Calendar className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-base sm:text-lg font-black text-white">Records Saisonniers Complets</h2>
                        <p className="text-xs text-slate-400">
                            Chronos par parcours, temps ski, tours les plus rapides par lieu, vitesse et précision au tir.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                    {years.map(yr => (
                        <button
                            key={yr}
                            type="button"
                            onClick={() => setSelectedYear(yr)}
                            className={clsx(
                                'px-3.5 py-2 rounded-xl text-xs font-black transition-all',
                                effectiveYear === yr
                                    ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-lg shadow-amber-500/20'
                                    : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/5'
                            )}
                        >
                            {yr}
                        </button>
                    ))}
                    <button
                        type="button"
                        onClick={() => setSelectedYear('all')}
                        className={clsx(
                            'px-3.5 py-2 rounded-xl text-xs font-black transition-all',
                            effectiveYear === 'all'
                                ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow-lg shadow-amber-500/20'
                                : 'bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white border border-white/5'
                        )}
                    >
                        Toutes ({years.length})
                    </button>
                </div>
            </div>

            {/* Season Bundles */}
            {displayYears.map(yr => {
                const b = bundlesByYear.get(yr);
                if (!b) return null;

                return (
                    <div key={yr} className="space-y-6 pb-8 border-b border-white/10 last:border-b-0">
                        {/* Season Banner Header */}
                        <div className="p-5 sm:p-6 rounded-3xl border border-amber-500/25 bg-gradient-to-r from-amber-500/15 via-slate-900/85 to-cyan-500/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div>
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <span className="text-3xl sm:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-amber-200 via-yellow-400 to-amber-500">
                                        Saison {b.year}
                                    </span>
                                    {b.allTimeRecordsBrokenCount > 0 && (
                                        <span className="px-3 py-1 rounded-full text-[11px] font-black bg-yellow-500/20 text-yellow-300 border border-yellow-400/40">
                                            🏆 {b.allTimeRecordsBrokenCount} record{b.allTimeRecordsBrokenCount > 1 ? 's' : ''} absolu{b.allTimeRecordsBrokenCount > 1 ? 's' : ''} toujours debout
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-400 mt-1">
                                    {selectedLocation === 'all' ? `${b.locationsCount} site${b.locationsCount > 1 ? 's' : ''}` : selectedLocation} · {b.eventsCount} épreuve{b.eventsCount > 1 ? 's' : ''} · {b.racesCount} départs chronométrés
                                </p>
                            </div>

                            {/* Quick Season Highlights */}
                            <div className="flex flex-wrap gap-2">
                                {b.topWins && (
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/competitors/${b.topWins!.competitorId}`)}
                                        className="px-3 py-2 rounded-xl bg-yellow-500/15 border border-yellow-500/30 text-left hover:bg-yellow-500/25 transition-colors"
                                    >
                                        <div className="text-[10px] uppercase font-bold text-yellow-300 flex items-center gap-1">
                                            <Crown className="w-3 h-3" /> Victoires
                                        </div>
                                        <div className="text-xs font-black text-white">
                                            {b.topWins.firstName} <span className="text-yellow-300 font-mono">({b.topWins.wins})</span>
                                        </div>
                                    </button>
                                )}
                                {b.topPerfects && (
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/competitors/${b.topPerfects!.competitorId}`)}
                                        className="px-3 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-left hover:bg-emerald-500/25 transition-colors"
                                    >
                                        <div className="text-[10px] uppercase font-bold text-emerald-300 flex items-center gap-1">
                                            <CheckCircle2 className="w-3 h-3" /> Sans-Faute
                                        </div>
                                        <div className="text-xs font-black text-white">
                                            {b.topPerfects.firstName} <span className="text-emerald-300 font-mono">({b.topPerfects.perfects})</span>
                                        </div>
                                    </button>
                                )}
                                {b.closestFinish && (
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/events/${b.closestFinish!.eventId}`)}
                                        className="px-3 py-2 rounded-xl bg-orange-500/15 border border-orange-500/30 text-left hover:bg-orange-500/25 transition-colors"
                                    >
                                        <div className="text-[10px] uppercase font-bold text-orange-300 flex items-center gap-1">
                                            <Flame className="w-3 h-3" /> Finish le + serré
                                        </div>
                                        <div className="text-xs font-black text-white">
                                            {b.closestFinish.winnerName}/{b.closestFinish.secondName}{' '}
                                            <span className="text-orange-300 font-mono">+{(b.closestFinish.gapMs / 1000).toFixed(1)}s</span>
                                        </div>
                                    </button>
                                )}
                                {b.largestEvent && (
                                    <button
                                        type="button"
                                        onClick={() => navigate(`/events/${b.largestEvent!.eventId}`)}
                                        className="px-3 py-2 rounded-xl bg-blue-500/15 border border-blue-500/30 text-left hover:bg-blue-500/25 transition-colors"
                                    >
                                        <div className="text-[10px] uppercase font-bold text-blue-300 flex items-center gap-1">
                                            <Users className="w-3 h-3" /> Affluence
                                        </div>
                                        <div className="text-xs font-black text-white">
                                            {b.largestEvent.count} partants <span className="text-blue-300">({b.largestEvent.location})</span>
                                        </div>
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* 1. RECORDS PAR PARCOURS (Lieu × Discipline): Chrono Final · Temps Ski · Meilleur Tour */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-cyan-300">
                                <Timer className="w-4 h-4" />
                                <span>1. Records de Parcours & Ski ({b.year})</span>
                            </div>

                            <div className="space-y-4">
                                {b.courseBuckets.map(bucket => (
                                    <div
                                        key={`${b.year}-${bucket.location}-${bucket.discipline}`}
                                        className="glass-panel p-5 rounded-3xl border border-white/10 bg-slate-900/55 space-y-4"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                                            <div className="flex items-center gap-2.5">
                                                <span className="px-3 py-1 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-cyan-300 font-black text-xs inline-flex items-center gap-1">
                                                    <MapPin className="w-3.5 h-3.5" />
                                                    {bucket.location}
                                                </span>
                                                <h3 className="text-lg font-black text-white">
                                                    {DISCIPLINE_LABELS[bucket.discipline] || bucket.discipline}
                                                </h3>
                                            </div>
                                            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                                Saison {b.year}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                                            <MiniChronoBox
                                                title="Record du Parcours (Final)"
                                                icon={<Trophy className="w-4 h-4 text-emerald-400" />}
                                                accent="emerald"
                                                items={bucket.bestTotals}
                                                navigate={navigate}
                                            />
                                            <MiniChronoBox
                                                title="Record Temps Ski (Hors Tir)"
                                                icon={<Zap className="w-4 h-4 text-purple-400" />}
                                                accent="purple"
                                                items={bucket.bestSkiTotals}
                                                navigate={navigate}
                                            />
                                            <MiniChronoBox
                                                title="Record du Tour"
                                                icon={<Snowflake className="w-4 h-4 text-cyan-400" />}
                                                accent="cyan"
                                                items={bucket.bestLaps}
                                                navigate={navigate}
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* 2. RECORDS DU TOUR LE PLUS RAPIDE PAR LIEU (toutes disciplines confondues) */}
                        {b.bestLapsByLocation.length > 0 && (
                            <div className="space-y-4">
                                <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-sky-300">
                                    <Snowflake className="w-4 h-4" />
                                    <span>2. Tours les Plus Rapides par Lieu ({b.year} · Toutes disciplines)</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    {b.bestLapsByLocation.map(({ location, laps }) => (
                                        <MiniChronoBox
                                            key={`${b.year}-loclap-${location}`}
                                            title={`Tour Record — ${location}`}
                                            icon={<MapPin className="w-4 h-4 text-sky-400" />}
                                            accent="cyan"
                                            items={laps}
                                            navigate={navigate}
                                        />
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* 3. RECORDS DE VITESSE DE TIR (5/5 Couché & Debout) */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-amber-300">
                                <Crosshair className="w-4 h-4" />
                                <span>3. Records de Vitesse de Tir 5/5 ({b.year})</span>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                                <ShootSpeedBox
                                    title="Vitesse Tir Couché (5/5)"
                                    accent="cyan"
                                    items={b.fastestProne}
                                    navigate={navigate}
                                />
                                <ShootSpeedBox
                                    title="Vitesse Tir Debout (5/5)"
                                    accent="amber"
                                    items={b.fastestStand}
                                    navigate={navigate}
                                />
                            </div>
                        </div>

                        {/* 4. RECORDS DE PRÉCISION DE LA SAISON (Totale · Couché · Debout) */}
                        <div className="space-y-4">
                            <div className="flex items-center gap-2 text-sm font-black uppercase tracking-wider text-emerald-300">
                                <Target className="w-4 h-4" />
                                <span>4. Records de Précision au Tir ({b.year})</span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                <AccuracyBox
                                    title="Précision Totale"
                                    accent="emerald"
                                    items={b.topTotalAcc}
                                    navigate={navigate}
                                />
                                <AccuracyBox
                                    title="Précision Couché"
                                    accent="cyan"
                                    items={b.topProneAcc}
                                    navigate={navigate}
                                />
                                <AccuracyBox
                                    title="Précision Debout"
                                    accent="amber"
                                    items={b.topStandAcc}
                                    navigate={navigate}
                                />
                            </div>
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

const MiniChronoBox = ({
    title,
    icon,
    accent,
    items,
    navigate,
}: {
    title: string;
    icon: React.ReactNode;
    accent: 'emerald' | 'purple' | 'cyan';
    items: ChronoEntry[];
    navigate: (path: string) => void;
}) => {
    const valColor =
        accent === 'emerald' ? 'text-emerald-300' : accent === 'purple' ? 'text-purple-300' : 'text-cyan-300';
    const borderCls =
        accent === 'emerald'
            ? 'border-emerald-500/20 bg-emerald-500/[0.04]'
            : accent === 'purple'
                ? 'border-purple-500/20 bg-purple-500/[0.04]'
                : 'border-cyan-500/20 bg-cyan-500/[0.04]';

    return (
        <div className={clsx('p-4 rounded-2xl border space-y-2.5', borderCls)}>
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-slate-200">
                {icon}
                <span>{title}</span>
            </div>
            {items.length === 0 ? (
                <div className="text-xs text-slate-500 italic py-3 text-center">Chronos non disponibles</div>
            ) : (
                <div className="space-y-2">
                    {items.map((item, idx) => (
                        <div
                            key={`${item.raceId}-${item.extra}-${idx}`}
                            onClick={() => navigate(`/competitors/${item.competitorId}`)}
                            className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-black/30 hover:bg-white/10 border border-white/5 cursor-pointer transition-colors group"
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span
                                    className={clsx(
                                        'w-6 h-6 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0',
                                        idx === 0
                                            ? 'bg-yellow-500 text-slate-950'
                                            : idx === 1
                                                ? 'bg-slate-300 text-slate-950'
                                                : 'bg-amber-700 text-white'
                                    )}
                                >
                                    {idx + 1}
                                </span>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-bold text-sm text-white group-hover:text-yellow-300 transition-colors truncate">
                                            {item.firstName}
                                        </span>
                                        {item.isAllTimeRecord && (
                                            <span
                                                title="Record absolu historique du site !"
                                                className="px-1.5 py-[1px] rounded bg-yellow-500/20 border border-yellow-400/50 text-[9px] font-black text-yellow-300"
                                            >
                                                🏆 ABSOLU
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-[10px] text-slate-400 truncate">
                                        {item.eventName} {item.extra ? `· ${item.extra}` : ''}
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                                <span className={clsx('font-mono font-black text-sm', valColor)}>
                                    {formatMs(item.time)}
                                </span>
                                <button
                                    type="button"
                                    title="Analyse de la course"
                                    onClick={e => {
                                        e.stopPropagation();
                                        navigate(`/competitors/${item.competitorId}/analysis/${item.raceId}`);
                                    }}
                                    className="p-1 rounded-md bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-colors"
                                >
                                    <BarChart3 className="w-3 h-3" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const ShootSpeedBox = ({
    title,
    accent,
    items,
    navigate,
}: {
    title: string;
    accent: 'cyan' | 'amber';
    items: ShootSpeedEntry[];
    navigate: (path: string) => void;
}) => (
    <div
        className={clsx(
            'p-5 rounded-3xl border bg-slate-900/60 space-y-3',
            accent === 'cyan' ? 'border-cyan-500/25' : 'border-amber-500/25'
        )}
    >
        <div className="flex items-center justify-between">
            <h3 className={clsx('text-sm font-black uppercase tracking-wider', accent === 'cyan' ? 'text-cyan-300' : 'text-amber-300')}>
                🎯 {title}
            </h3>
            <span className="text-[10px] font-bold text-slate-500 uppercase">Sans faute uniquement</span>
        </div>

        {items.length === 0 ? (
            <div className="text-xs text-slate-500 italic py-6 text-center">Aucun 5/5 chronométré sur cette saison.</div>
        ) : (
            <div className="space-y-2">
                {items.map((s, idx) => (
                    <div
                        key={`${s.raceId}-${s.shootLabel}-${idx}`}
                        onClick={() => navigate(`/competitors/${s.competitorId}`)}
                        className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-white/[0.04] hover:bg-white/10 border border-white/5 cursor-pointer transition-colors group"
                    >
                        <div className="flex items-center gap-3 min-w-0">
                            <span
                                className={clsx(
                                    'w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shrink-0',
                                    idx === 0
                                        ? 'bg-yellow-500 text-slate-950'
                                        : idx === 1
                                            ? 'bg-slate-300 text-slate-950'
                                            : idx === 2
                                                ? 'bg-amber-700 text-white'
                                                : 'bg-white/10 text-slate-300'
                                )}
                            >
                                {idx + 1}
                            </span>
                            <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-sm text-white group-hover:text-yellow-300 transition-colors">
                                        {s.firstName}
                                    </span>
                                    <span className="text-[10px] font-black text-emerald-400">5/5</span>
                                    {s.isAllTimeRecord && (
                                        <span className="px-1.5 py-[1px] rounded bg-yellow-500/20 border border-yellow-400/50 text-[9px] font-black text-yellow-300">
                                            🏆 ABSOLU
                                        </span>
                                    )}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate">
                                    {s.shootLabel} · {s.eventName} ({s.location})
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <span className={clsx('font-mono font-black text-base', accent === 'cyan' ? 'text-cyan-300' : 'text-amber-300')}>
                                {formatMs(s.durationMs)}
                            </span>
                            <button
                                type="button"
                                title="Voir l'analyse de course"
                                onClick={e => {
                                    e.stopPropagation();
                                    navigate(`/competitors/${s.competitorId}/analysis/${s.raceId}`);
                                }}
                                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-colors"
                            >
                                <BarChart3 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        )}
    </div>
);

const AccuracyBox = ({
    title,
    accent,
    items,
    navigate,
}: {
    title: string;
    accent: 'emerald' | 'cyan' | 'amber';
    items: AccuracyEntry[];
    navigate: (path: string) => void;
}) => {
    const colorCls =
        accent === 'emerald'
            ? { border: 'border-emerald-500/25', head: 'text-emerald-300', bar: 'from-emerald-400 to-teal-500' }
            : accent === 'cyan'
                ? { border: 'border-cyan-500/25', head: 'text-cyan-300', bar: 'from-cyan-400 to-blue-500' }
                : { border: 'border-amber-500/25', head: 'text-amber-300', bar: 'from-amber-400 to-orange-500' };

    return (
        <div className={clsx('p-5 rounded-3xl border bg-slate-900/60 space-y-3', colorCls.border)}>
            <div className={clsx('text-sm font-black uppercase tracking-wider', colorCls.head)}>{title}</div>
            {items.length === 0 ? (
                <div className="text-xs text-slate-500 italic py-5 text-center">Pas assez de tirs sur cette saison</div>
            ) : (
                <div className="space-y-3">
                    {items.map((item, idx) => (
                        <div
                            key={item.competitorId}
                            onClick={() => navigate(`/competitors/${item.competitorId}?tab=shooting`)}
                            className="space-y-1 cursor-pointer group"
                        >
                            <div className="flex items-center justify-between text-xs">
                                <span className="flex items-center gap-2 font-bold text-white group-hover:text-yellow-300 transition-colors">
                                    <span className="text-[11px] font-black text-slate-500 w-5">
                                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                                    </span>
                                    <span>{item.firstName}</span>
                                </span>
                                <span className={clsx('font-mono font-black text-sm', colorCls.head)}>
                                    {item.pct.toFixed(1)}%
                                </span>
                            </div>
                            <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                                <div
                                    className={clsx('h-full rounded-full bg-gradient-to-r', colorCls.bar)}
                                    style={{ width: `${Math.min(100, item.pct)}%` }}
                                />
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>{item.hits}/{item.shots} cibles</span>
                                <span>{item.cleanStages} × 5/5</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

