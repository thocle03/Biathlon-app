import {
    db,
    type BiathlonEvent,
    type Competitor,
    type Race,
    type ShootingContest,
    type ShootingMatch,
} from '../db/db';

const EXPORT_SNAPSHOT_KEY = 'biathlon_last_export_snapshot_v1';

export interface ExportSnapshot {
    exportedAt: string;
    competitors: Record<number, string>;
    events: Record<number, string>;
    races: Record<number, string>;
    shootingContests: Record<number, string>;
    shootingMatches: Record<number, string>;
}

export interface DbTablesState {
    competitors: Competitor[];
    events: BiathlonEvent[];
    races: Race[];
    shootingContests: ShootingContest[];
    shootingMatches: ShootingMatch[];
}

export interface EventChangeSummary {
    id: number;
    name: string;
    type: string;
    location: string;
    date: Date;
    raceCount: number;
    addedRaces: number;
    modifiedRaces: number;
    kind: 'new' | 'updated';
}

export interface ContestChangeSummary {
    id: number;
    name: string;
    weapon: 'rifle' | 'pistol';
    date: Date;
    matchCount: number;
    addedMatches: number;
    modifiedMatches: number;
    kind: 'new' | 'updated';
}

export interface ExportDiffSummary {
    hasBaseline: boolean;
    lastExportedAt: string | null;
    hasChanges: boolean;
    totalChangesCount: number;
    totals: {
        competitors: number;
        events: number;
        races: number;
        shootingContests: number;
        shootingMatches: number;
    };
    addedCompetitors: { id: number; name: string }[];
    updatedCompetitors: { id: number; name: string }[];
    removedCompetitorsCount: number;
    eventChanges: EventChangeSummary[];
    removedEventsCount: number;
    addedRacesCount: number;
    modifiedRacesCount: number;
    removedRacesCount: number;
    contestChanges: ContestChangeSummary[];
    removedContestsCount: number;
    addedMatchesCount: number;
    modifiedMatchesCount: number;
    removedMatchesCount: number;
}

function stableHash(value: unknown): string {
    const str = JSON.stringify(value);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return `${str.length}:${(h >>> 0).toString(36)}`;
}

export function buildSnapshotFromState(state: DbTablesState, exportedAt = new Date().toISOString()): ExportSnapshot {
    const competitors: Record<number, string> = {};
    for (const c of state.competitors) {
        if (c.id !== undefined) competitors[c.id] = stableHash({ name: c.name });
    }

    const events: Record<number, string> = {};
    for (const e of state.events) {
        if (e.id !== undefined) {
            events[e.id] = stableHash({
                name: e.name,
                date: new Date(e.date).toISOString(),
                level: e.level,
                status: e.status,
                type: e.type,
                location: e.location || 'Feucherolles',
                usePenaltyLoops: !!e.usePenaltyLoops,
                team1: e.team1 || null,
                team2: e.team2 || null,
            });
        }
    }

    const races: Record<number, string> = {};
    for (const r of state.races) {
        if (r.id !== undefined) races[r.id] = stableHash(r);
    }

    const shootingContests: Record<number, string> = {};
    for (const sc of state.shootingContests) {
        if (sc.id !== undefined) {
            shootingContests[sc.id] = stableHash({
                ...sc,
                date: new Date(sc.date).toISOString(),
            });
        }
    }

    const shootingMatches: Record<number, string> = {};
    for (const sm of state.shootingMatches) {
        if (sm.id !== undefined) shootingMatches[sm.id] = stableHash(sm);
    }

    return {
        exportedAt,
        competitors,
        events,
        races,
        shootingContests,
        shootingMatches,
    };
}

export function readLastExportSnapshot(): ExportSnapshot | null {
    try {
        const raw = localStorage.getItem(EXPORT_SNAPSHOT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !parsed.events || !parsed.races) return null;
        return parsed as ExportSnapshot;
    } catch {
        return null;
    }
}

export function saveLastExportSnapshot(snapshot: ExportSnapshot): void {
    try {
        localStorage.setItem(EXPORT_SNAPSHOT_KEY, JSON.stringify(snapshot));
        window.dispatchEvent(new CustomEvent('biathlon-export-snapshot-updated'));
    } catch {
        // Ignore storage quota errors
    }
}

export function computeExportDiff(state: DbTablesState, snapshot: ExportSnapshot | null): ExportDiffSummary {
    const currentSnap = buildSnapshotFromState(state);

    const totals = {
        competitors: state.competitors.length,
        events: state.events.length,
        races: state.races.length,
        shootingContests: state.shootingContests.length,
        shootingMatches: state.shootingMatches.length,
    };

    if (!snapshot) {
        return {
            hasBaseline: false,
            lastExportedAt: null,
            hasChanges: totals.events > 0 || totals.races > 0 || totals.shootingContests > 0 || totals.competitors > 0,
            totalChangesCount: totals.events + totals.shootingContests,
            totals,
            addedCompetitors: [],
            updatedCompetitors: [],
            removedCompetitorsCount: 0,
            eventChanges: [],
            removedEventsCount: 0,
            addedRacesCount: 0,
            modifiedRacesCount: 0,
            removedRacesCount: 0,
            contestChanges: [],
            removedContestsCount: 0,
            addedMatchesCount: 0,
            modifiedMatchesCount: 0,
            removedMatchesCount: 0,
        };
    }

    // Competitors diff
    const addedCompetitors: { id: number; name: string }[] = [];
    const updatedCompetitors: { id: number; name: string }[] = [];
    const currentCompIds = new Set<number>();
    for (const c of state.competitors) {
        if (c.id === undefined) continue;
        currentCompIds.add(c.id);
        const prevHash = snapshot.competitors[c.id];
        if (!prevHash) {
            addedCompetitors.push({ id: c.id, name: c.name });
        } else if (prevHash !== currentSnap.competitors[c.id]) {
            updatedCompetitors.push({ id: c.id, name: c.name });
        }
    }
    const removedCompetitorsCount = Object.keys(snapshot.competitors).filter(id => !currentCompIds.has(Number(id))).length;

    // Races diff grouped by eventId
    let addedRacesCount = 0;
    let modifiedRacesCount = 0;
    const racesByEvent = new Map<number, { total: number; added: number; modified: number }>();
    const currentRaceIds = new Set<number>();
    for (const r of state.races) {
        if (r.id === undefined) continue;
        currentRaceIds.add(r.id);
        const bucket = racesByEvent.get(r.eventId) || { total: 0, added: 0, modified: 0 };
        bucket.total++;
        const prevHash = snapshot.races[r.id];
        if (!prevHash) {
            addedRacesCount++;
            bucket.added++;
        } else if (prevHash !== currentSnap.races[r.id]) {
            modifiedRacesCount++;
            bucket.modified++;
        }
        racesByEvent.set(r.eventId, bucket);
    }
    const removedRacesCount = Object.keys(snapshot.races).filter(id => !currentRaceIds.has(Number(id))).length;

    // Events diff
    const eventChanges: EventChangeSummary[] = [];
    const currentEventIds = new Set<number>();
    for (const e of state.events) {
        if (e.id === undefined) continue;
        currentEventIds.add(e.id);
        const prevHash = snapshot.events[e.id];
        const raceBucket = racesByEvent.get(e.id) || { total: 0, added: 0, modified: 0 };
        const isNew = !prevHash;
        const isMetaModified = !isNew && prevHash !== currentSnap.events[e.id];
        if (isNew || isMetaModified || raceBucket.added > 0 || raceBucket.modified > 0) {
            eventChanges.push({
                id: e.id,
                name: e.name,
                type: e.type || 'sprint',
                location: e.location || 'Feucherolles',
                date: new Date(e.date),
                raceCount: raceBucket.total,
                addedRaces: raceBucket.added,
                modifiedRaces: raceBucket.modified,
                kind: isNew ? 'new' : 'updated',
            });
        }
    }
    eventChanges.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'new' ? -1 : 1;
        return b.date.getTime() - a.date.getTime();
    });
    const removedEventsCount = Object.keys(snapshot.events).filter(id => !currentEventIds.has(Number(id))).length;

    // Shooting matches diff grouped by contestId
    let addedMatchesCount = 0;
    let modifiedMatchesCount = 0;
    const matchesByContest = new Map<number, { total: number; added: number; modified: number }>();
    const currentMatchIds = new Set<number>();
    const prevMatchesMap = snapshot.shootingMatches || {};
    for (const m of state.shootingMatches) {
        if (m.id === undefined) continue;
        currentMatchIds.add(m.id);
        const bucket = matchesByContest.get(m.contestId) || { total: 0, added: 0, modified: 0 };
        bucket.total++;
        const prevHash = prevMatchesMap[m.id];
        if (!prevHash) {
            addedMatchesCount++;
            bucket.added++;
        } else if (prevHash !== currentSnap.shootingMatches[m.id]) {
            modifiedMatchesCount++;
            bucket.modified++;
        }
        matchesByContest.set(m.contestId, bucket);
    }
    const removedMatchesCount = Object.keys(prevMatchesMap).filter(id => !currentMatchIds.has(Number(id))).length;

    // Shooting contests diff
    const contestChanges: ContestChangeSummary[] = [];
    const currentContestIds = new Set<number>();
    const prevContestsMap = snapshot.shootingContests || {};
    for (const sc of state.shootingContests) {
        if (sc.id === undefined) continue;
        currentContestIds.add(sc.id);
        const prevHash = prevContestsMap[sc.id];
        const mBucket = matchesByContest.get(sc.id) || { total: 0, added: 0, modified: 0 };
        const isNew = !prevHash;
        const isMetaModified = !isNew && prevHash !== currentSnap.shootingContests[sc.id];
        if (isNew || isMetaModified || mBucket.added > 0 || mBucket.modified > 0) {
            contestChanges.push({
                id: sc.id,
                name: sc.name,
                weapon: sc.weapon,
                date: new Date(sc.date),
                matchCount: mBucket.total,
                addedMatches: mBucket.added,
                modifiedMatches: mBucket.modified,
                kind: isNew ? 'new' : 'updated',
            });
        }
    }
    contestChanges.sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === 'new' ? -1 : 1;
        return b.date.getTime() - a.date.getTime();
    });
    const removedContestsCount = Object.keys(prevContestsMap).filter(id => !currentContestIds.has(Number(id))).length;

    const totalChangesCount =
        eventChanges.length +
        contestChanges.length +
        addedCompetitors.length +
        updatedCompetitors.length +
        removedEventsCount +
        removedContestsCount +
        removedCompetitorsCount +
        (eventChanges.length === 0 ? removedRacesCount : 0) +
        (contestChanges.length === 0 ? removedMatchesCount : 0);

    return {
        hasBaseline: true,
        lastExportedAt: snapshot.exportedAt,
        hasChanges: totalChangesCount > 0 || removedRacesCount > 0 || removedMatchesCount > 0,
        totalChangesCount: Math.max(
            totalChangesCount,
            removedRacesCount > 0 || removedMatchesCount > 0 ? 1 : 0
        ),
        totals,
        addedCompetitors,
        updatedCompetitors,
        removedCompetitorsCount,
        eventChanges,
        removedEventsCount,
        addedRacesCount,
        modifiedRacesCount,
        removedRacesCount,
        contestChanges,
        removedContestsCount,
        addedMatchesCount,
        modifiedMatchesCount,
        removedMatchesCount,
    };
}

/**
 * Triggers a JSON download of the entire BiathlonDB.
 * When `mode === 'initialData'`, downloads directly as `initialData.json` and updates the sync snapshot.
 */
export async function exportDatabaseJson(mode: 'initialData' | 'datedBackup'): Promise<ExportSnapshot> {
    const state: DbTablesState = {
        competitors: await db.competitors.toArray(),
        events: await db.events.toArray(),
        races: await db.races.toArray(),
        shootingContests: await db.shootingContests.toArray(),
        shootingMatches: await db.shootingMatches.toArray(),
    };

    const nowIso = new Date().toISOString();
    const payload = {
        version: 2,
        date: nowIso,
        ...state,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = mode === 'initialData'
        ? 'initialData.json'
        : `biathlon-backup-${nowIso.split('T')[0]}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    const snapshot = buildSnapshotFromState(state, nowIso);
    if (mode === 'initialData') {
        saveLastExportSnapshot(snapshot);
    }
    return snapshot;
}
