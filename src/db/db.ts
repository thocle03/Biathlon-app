import Dexie, { type Table } from 'dexie';

export interface Competitor {
    id?: number;
    name: string;
    totalRaces: number;
    podiums: number;
    bestTime?: number; // in seconds
    bestPosition?: number;
}

export type EventStatus = 'active' | 'finished';
export type RaceMode = 'sprint' | 'short_sprint' | 'pursuit' | 'relay' | 'individual' | 'short_individual';

export interface BiathlonEvent {
    id?: number;
    name: string;
    date: Date;
    level: number; // 1-5
    status: EventStatus;
    type: RaceMode; // new field
    startTime?: number; // Master timer start
    // Relay specific
    team1?: number[]; // Array of competitor IDs in passage order
    team2?: number[]; // Array of competitor IDs in passage order
    relayTotalLegs?: number; // Total passages per team
    location?: string; // e.g., 'Feucherolles', 'Meribel', etc.
    usePenaltyLoops?: boolean; // Optional Individual mode: penalty loops run on track instead of +15s/error
}

export interface SplitTimes {
    start?: number; // Start Time
    lap1?: number; // Range 1 Entry
    shoot1?: number; // Range 1 Exit
    lap2?: number; // Range 2 Entry
    shoot2?: number; // Range 2 Exit
    lap3?: number;
    shoot3?: number;
    lap4?: number;
    shoot4?: number;
    finish?: number; // Finish Line
}

export interface ShootingScore {
    errors: number; // 0-5
    /** Per-target hit status [t1..t5]: true = hit (blanchie), false = miss (rouge/faute). Recorded on races >= 2026-12-17. */
    targets?: boolean[];
}

export interface Race {
    id?: number;
    eventId: number;
    competitorId: number;
    opponentId?: number; // For duel
    mode: RaceMode;
    splits: SplitTimes;
    shooting1: ShootingScore; // Prone
    shooting2: ShootingScore; // Standing
    shooting3?: ShootingScore;
    shooting4?: ShootingScore;
    totalTime?: number; // Calculated with penalties
    penaltyCount: number;
    rank?: number;
    points?: number;
    startOffset?: number; // For Pursuit
    // Relay specific
    teamId?: number; // 1 or 2
    passageNumber?: number; // Order in relay
    teamTotalTime?: number; // Cumulative team time
}

// ============================================================================
// STANDALONE SHOOTING CONTESTS (CONCOURS DE TIR — CARABINE & PISTOLET)
// Completely isolated from Biathlon events/races; only shares competitor IDs.
// ============================================================================
export type ShootingWeapon = 'rifle' | 'pistol';
export type ShootingFormat = 'poules_ko' | 'bracket' | 'league' | 'duels' | 'relay';
export type ShootingStage =
    | 'pool'
    | 'round_of_16'
    | 'quarter'
    | 'semi'
    | 'third_place'
    | 'final'
    | 'league'
    | 'duel'
    | 'relay';

export interface ShootingRelayTeam {
    id: number;
    name: string;
    memberIds: number[];
}

export interface ShootingContest {
    id?: number;
    name: string;
    date: Date;
    weapon: ShootingWeapon;
    format: ShootingFormat;
    shotsPerMatch: number; // Multiples of 5 (e.g., 5, 10, 15, 20)
    playersPerMatch: 2 | 3; // 2 (Duels) or 3 (Triels)
    prestige: number; // 0 (Amical, 0pt) to 5 (Suprême)
    status: EventStatus;
    participantIds: number[];
    location?: string;
    poolAssignments?: Record<string, number[]>;
    teams?: ShootingRelayTeam[];
    seedingMode?: 'random' | 'seeded';
    doubleRoundRobin?: boolean; // Aller-retour en poules / championnat
    knockoutWinsRequired?: 1 | 2 | 3; // 1 = 1 manche sèche, 2 = BO3 (2 gagn.), 3 = BO5 (3 gagn.)
    handicapsEnabled?: boolean; // Retard au départ pour équilibrer les écarts de niveau
    handicaps?: Record<number, number>; // competitorId -> delay in seconds (e.g., 2, 3, 5)
    notes?: string;
}

export interface ShootingSeriesScore {
    hits: number; // 0..5 targets cleared
    spares: number; // 0..N spare bullets ("balles de pioche") used
}

export interface ShootingMatchParticipant {
    competitorId: number;
    teamId?: number; // Used in relay format
    series: ShootingSeriesScore[];
    totalHits: number;
    totalSpares: number;
    rank?: number; // 1 = winner, 2 = 2nd, 3 = 3rd
    timeMs?: number; // Optional duration
    legsWon?: number; // Number of legs won in BO3 / BO5 knockout match
    weaponNumber?: 1 | 2 | 3; // Numéro de la carabine / pistolet utilisé (1, 2 ou 3)
}

export interface ShootingMatchLeg {
    legNumber: number;
    winnerId?: number;
    participants: ShootingMatchParticipant[];
}

export interface ShootingMatch {
    id?: number;
    contestId: number;
    stage: ShootingStage;
    roundNumber: number;
    groupName?: string; // e.g., 'Poule A', 'Poule B'
    label?: string; // e.g., 'Quart 1', 'Demi-finale 1', 'Finale'
    status: 'pending' | 'finished';
    participants: ShootingMatchParticipant[];
    winnerId?: number; // competitorId (or teamId for relay)
    nextMatchId?: number;
    nextSlot?: number;
    bestOfWinsRequired?: 1 | 2 | 3; // Optional per-match override for BO3 / BO5
    legs?: ShootingMatchLeg[]; // Individual legs played when bestOfWinsRequired > 1
}

export class BiathlonDB extends Dexie {
    competitors!: Table<Competitor>;
    events!: Table<BiathlonEvent>;
    races!: Table<Race>;
    shootingContests!: Table<ShootingContest>;
    shootingMatches!: Table<ShootingMatch>;

    constructor() {
        super('BiathlonDB');
        this.version(1).stores({
            competitors: '++id, name',
            events: '++id, date, status',
            races: '++id, eventId, competitorId, rank'
        });
        // Version 2: Add type index to events
        this.version(2).stores({
            competitors: '++id, name',
            events: '++id, date, status, type',
            races: '++id, eventId, competitorId, rank'
        });
        // Version 3: Add relay support
        this.version(3).stores({
            competitors: '++id, name',
            events: '++id, date, status, type',
            races: '++id, eventId, competitorId, rank, teamId'
        });
        // Version 4: Add location to events
        this.version(4).stores({
            competitors: '++id, name',
            events: '++id, date, status, type, location',
            races: '++id, eventId, competitorId, rank, teamId'
        }).upgrade(async tx => {
            await tx.table('events').toCollection().modify(event => {
                if (!event.location) {
                    event.location = 'Feucherolles';
                }
            });
        });
        // Version 5: Add standalone Shooting Contests (Concours de Tir) tables
        this.version(5).stores({
            competitors: '++id, name',
            events: '++id, date, status, type, location',
            races: '++id, eventId, competitorId, rank, teamId',
            shootingContests: '++id, date, weapon, format, status, prestige',
            shootingMatches: '++id, contestId, stage, roundNumber, groupName, status'
        });
    }
}

export const db = new BiathlonDB();
