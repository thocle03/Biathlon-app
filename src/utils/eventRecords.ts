import type { BiathlonEvent, Race } from '../db/db';
import { isIndividualLike } from './raceRules';

export interface RecordTag {
    kind: 'site' | 'year' | 'pb';
    label: string;
    shortLabel: string;
    title: string;
}

export interface EventRecordBadges {
    eventYear: number;
    totalByRaceId: Map<number, RecordTag[]>;
    bestLapByRaceId: Map<number, RecordTag[]>;
    lapByKey: Map<string, RecordTag[]>; // `${raceId}:${lapNum}`
    skiByRaceId: Map<number, RecordTag[]>;
    summaryCounts: {
        siteRecords: number;
        yearRecords: number;
        pbs: number;
    };
}

function getDuration(end: number | undefined, start: number): number | null {
    if (end === undefined) return null;
    const isEndTs = end > 1e12;
    const isStartTs = start > 1e12;
    const diff = isEndTs === isStartTs ? end - start : end;
    return diff > 0 ? diff : null;
}

function extractLaps(race: Race, isIndividual: boolean): { num: number; time: number }[] {
    const s = race.splits || {};
    const startVal = s.start || 0;
    const finishVal = s.finish || race.totalTime || 0;
    const totalDuration = getDuration(finishVal, startVal) || race.totalTime || 0;

    const laps: { num: number; time: number }[] = [];
    const l1 = getDuration(s.lap1, startVal);
    if (l1 && l1 > 2000 && l1 < 600000) laps.push({ num: 1, time: l1 });
    if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) {
        const d = s.lap2 - s.shoot1;
        if (d > 2000 && d < 600000) laps.push({ num: 2, time: d });
    }
    if (isIndividual) {
        if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) {
            const d = s.lap3 - s.shoot2;
            if (d > 2000 && d < 600000) laps.push({ num: 3, time: d });
        }
        if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) {
            const d = s.lap4 - s.shoot3;
            if (d > 2000 && d < 600000) laps.push({ num: 4, time: d });
        }
    }
    const lastShoot = isIndividual ? s.shoot4 : s.shoot2;
    const lastLapNum = isIndividual ? 5 : 3;
    if (lastShoot !== undefined) {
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
            laps.push({ num: lastLapNum, time: lastLapTime });
        }
    }
    return laps;
}

/**
 * Computes automatic Record badges (🏆 Record du Site, 📅 Record <Année>, ⚡ Record Perso PB)
 * for every race, lap, and ski total in a given event, scoped to the same (location, discipline).
 */
export function computeEventRecordBadges(
    event: BiathlonEvent,
    allEvents: BiathlonEvent[],
    allRaces: Race[]
): EventRecordBadges {
    const eventYear = new Date(event.date).getFullYear();
    const totalByRaceId = new Map<number, RecordTag[]>();
    const bestLapByRaceId = new Map<number, RecordTag[]>();
    const lapByKey = new Map<string, RecordTag[]>();
    const skiByRaceId = new Map<number, RecordTag[]>();
    const summaryCounts = { siteRecords: 0, yearRecords: 0, pbs: 0 };

    if (!event || event.type === 'relay') {
        return { eventYear, totalByRaceId, bestLapByRaceId, lapByKey, skiByRaceId, summaryCounts };
    }

    const loc = event.location || 'Feucherolles';
    const disc = event.type || 'sprint';
    const isIndividual = isIndividualLike(disc);
    const expectedLaps = isIndividual ? 5 : 3;

    const sameSiteEvents = allEvents.filter(
        e => (e.location || 'Feucherolles') === loc && (e.type || 'sprint') === disc && e.type !== 'relay'
    );
    const sameSiteEventById = new Map(sameSiteEvents.map(e => [e.id!, e]));
    const siteRaces = allRaces.filter(r => sameSiteEventById.has(r.eventId) && r.totalTime && r.totalTime > 0);

    // Track all-time bests, eventYear bests, and per-competitor PBs + race counts
    let siteMinTotal = Infinity;
    let yearMinTotal = Infinity;
    let siteMinLap = Infinity;
    let yearMinLap = Infinity;
    let siteMinSki = Infinity;
    let yearMinSki = Infinity;

    const compTotalCount = new Map<number, number>();
    const compMinTotal = new Map<number, number>();
    const compLapRaceCount = new Map<number, number>();
    const compMinLap = new Map<number, number>();
    const compSkiCount = new Map<number, number>();
    const compMinSki = new Map<number, number>();

    const parsedCurrentEventRaces: {
        race: Race;
        laps: { num: number; time: number }[];
        skiTime: number | null;
    }[] = [];

    for (const r of siteRaces) {
        const ev = sameSiteEventById.get(r.eventId)!;
        const yr = new Date(ev.date).getFullYear();
        const cid = r.competitorId;
        const tot = r.totalTime!;

        if (tot < siteMinTotal) siteMinTotal = tot;
        if (yr === eventYear && tot < yearMinTotal) yearMinTotal = tot;
        compTotalCount.set(cid, (compTotalCount.get(cid) || 0) + 1);
        if (tot < (compMinTotal.get(cid) ?? Infinity)) compMinTotal.set(cid, tot);

        const laps = extractLaps(r, isIndividual);
        if (laps.length > 0) {
            compLapRaceCount.set(cid, (compLapRaceCount.get(cid) || 0) + 1);
            for (const l of laps) {
                if (l.time < siteMinLap) siteMinLap = l.time;
                if (yr === eventYear && l.time < yearMinLap) yearMinLap = l.time;
                if (l.time < (compMinLap.get(cid) ?? Infinity)) compMinLap.set(cid, l.time);
            }
        }

        const skiTime = laps.length === expectedLaps ? laps.reduce((acc, l) => acc + l.time, 0) : null;
        if (skiTime !== null) {
            if (skiTime < siteMinSki) siteMinSki = skiTime;
            if (yr === eventYear && skiTime < yearMinSki) yearMinSki = skiTime;
            compSkiCount.set(cid, (compSkiCount.get(cid) || 0) + 1);
            if (skiTime < (compMinSki.get(cid) ?? Infinity)) compMinSki.set(cid, skiTime);
        }

        if (r.eventId === event.id) {
            parsedCurrentEventRaces.push({ race: r, laps, skiTime });
        }
    }

    const EPS = 50; // 50ms tolerance

    const buildTags = (
        val: number,
        siteMin: number,
        yearMin: number,
        compMin: number | undefined,
        compCount: number,
        metricLabel: string
    ): RecordTag[] => {
        const tags: RecordTag[] = [];
        const isSite = siteMin < Infinity && Math.abs(val - siteMin) <= EPS;
        const isYear = yearMin < Infinity && Math.abs(val - yearMin) <= EPS;
        const isPb = compCount >= 2 && compMin !== undefined && Math.abs(val - compMin) <= EPS;

        if (isSite) {
            tags.push({
                kind: 'site',
                label: '🏆 Record Site',
                shortLabel: '🏆 Site',
                title: `Record absolu du site (${loc}) — ${metricLabel}`,
            });
            summaryCounts.siteRecords++;
        } else if (isYear) {
            tags.push({
                kind: 'year',
                label: `📅 Record ${eventYear}`,
                shortLabel: `📅 ${eventYear}`,
                title: `Meilleur temps de l'année ${eventYear} sur ${loc} — ${metricLabel}`,
            });
            summaryCounts.yearRecords++;
        }

        if (isPb && !isSite) {
            tags.push({
                kind: 'pb',
                label: '⚡ PB',
                shortLabel: '⚡ PB',
                title: `Record personnel sur ${loc} — ${metricLabel}`,
            });
            summaryCounts.pbs++;
        }

        return tags;
    };

    for (const item of parsedCurrentEventRaces) {
        const rid = item.race.id!;
        const cid = item.race.competitorId;

        // 1. Final total time badges
        const totTags = buildTags(
            item.race.totalTime!,
            siteMinTotal,
            yearMinTotal,
            compMinTotal.get(cid),
            compTotalCount.get(cid) || 0,
            'Chrono final'
        );
        if (totTags.length > 0) totalByRaceId.set(rid, totTags);

        // 2. Per-lap & best personal lap badges
        let bestLapForRace: { num: number; time: number } | null = null;
        for (const l of item.laps) {
            if (!bestLapForRace || l.time < bestLapForRace.time) bestLapForRace = l;
            const lTags = buildTags(
                l.time,
                siteMinLap,
                yearMinLap,
                compMinLap.get(cid),
                compLapRaceCount.get(cid) || 0,
                `Tour ${l.num}`
            );
            if (lTags.length > 0) lapByKey.set(`${rid}:${l.num}`, lTags);
        }
        if (bestLapForRace) {
            const bestTags = lapByKey.get(`${rid}:${bestLapForRace.num}`);
            if (bestTags && bestTags.length > 0) bestLapByRaceId.set(rid, bestTags);
        }

        // 3. Ski time badges
        if (item.skiTime !== null) {
            const sTags = buildTags(
                item.skiTime,
                siteMinSki,
                yearMinSki,
                compMinSki.get(cid),
                compSkiCount.get(cid) || 0,
                'Temps de ski total'
            );
            if (sTags.length > 0) skiByRaceId.set(rid, sTags);
        }
    }

    return { eventYear, totalByRaceId, bestLapByRaceId, lapByKey, skiByRaceId, summaryCounts };
}

