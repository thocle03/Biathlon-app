import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import clsx from 'clsx';
import {
    Trophy,
    MapPin,
    Calendar,
    ChevronRight,
    X,
} from 'lucide-react';
import { db, type BiathlonEvent, type Race } from '../db/db';
import type { CompetitorGlobeStats, GlobeAward, GrosGlobePodiumAward } from '../utils/globes';
import type { CompetitorBibSummary } from '../utils/bibs';
import { getFirstName } from '../utils/formatName';
import { isIndividualLike } from '../utils/raceRules';
import {
    LocationVictoryTrophySvg,
    PrestigeBiathlonBibSvg,
    SiteRecordTrophySvg,
    SpecialTrophySvg,
    StandingPodiumMedalSvg,
} from './TrophyArtworks';
import type { ShowcaseRecordItem } from './CrystalGlobeShowcaseCabinet';
import {
    UnifiedTrophyShowcaseCabinet,
    type InspectedBibKind,
} from './UnifiedTrophyShowcaseCabinet';
import { GlobeConquestModal, GrosGlobePodiumModal } from '../pages/CrystalGlobes';

interface CompetitorTrophyRoomProps {
    compId: number;
    competitorName: string;
    allEvents: BiathlonEvent[];
    allRaces: Race[];
    globeStats?: CompetitorGlobeStats | null;
    bibTotals?: CompetitorBibSummary | null;
    navigate: (path: string) => void;
}

interface VictoryTrophyItem {
    raceId: number;
    eventId: number;
    eventName: string;
    date: Date;
    year: number;
    location: string;
    discipline: string;
    totalTime: number;
    marginMs: number | null; // margin over 2nd place
    errors: number;
    totalShots: number;
    participants: number;
}

interface PodiumMedalItem {
    raceId: number;
    eventId: number;
    eventName: string;
    date: Date;
    year: number;
    location: string;
    discipline: string;
    rank: 1 | 2 | 3;
    totalTime: number;
    errors: number;
    totalShots: number;
}

interface CleanShootItem {
    raceId: number;
    eventId: number;
    eventName: string;
    date: Date;
    year: number;
    location: string;
    discipline: string;
    totalShots: number;
    rank: number;
    totalTime: number;
}

type HistoricalRecordItem = ShowcaseRecordItem;

const DISC_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    short_sprint: 'Sprint Court',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    short_individual: 'Individuel Court',
    relay: 'Relais',
};

function formatClock(ms?: number | null): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '—';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}.${tenths}` : `${secs}.${tenths}s`;
}

function extractRaceLaps(race: Race, isIndiv: boolean): number[] {
    const s = race.splits;
    if (!s) return [];
    const startVal = s.start || 0;
    const finishVal = s.finish || race.totalTime || 0;
    const totalDur =
        s.finish !== undefined && (s.finish > 1e12) === (startVal > 1e12)
            ? s.finish - startVal
            : race.totalTime || finishVal;

    const valid = (v: number | null) => (v !== null && v > 15000 && v < 600000 ? v : null);
    const out: number[] = [];

    const l1 = s.lap1 !== undefined && s.lap1 > startVal ? valid(s.lap1 - startVal) : null;
    if (l1) out.push(l1);
    if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) {
        const l2 = valid(s.lap2 - s.shoot1);
        if (l2) out.push(l2);
    }
    if (isIndiv) {
        if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) {
            const l3 = valid(s.lap3 - s.shoot2);
            if (l3) out.push(l3);
        }
        if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) {
            const l4 = valid(s.lap4 - s.shoot3);
            if (l4) out.push(l4);
        }
    }
    const lastShoot = isIndiv ? s.shoot4 : s.shoot2;
    const prevLap = isIndiv ? s.lap4 : s.lap2;
    if (lastShoot !== undefined && (prevLap === undefined || lastShoot > prevLap)) {
        let ll: number | null = null;
        if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) {
            ll = s.finish - lastShoot;
        } else if (lastShoot < 1e12 && totalDur > lastShoot) {
            ll = totalDur - lastShoot;
        } else if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime && startVal + race.totalTime > lastShoot) {
            ll = startVal + race.totalTime - lastShoot;
        }
        const vl = valid(ll);
        if (vl) out.push(vl);
    }
    return out;
}

export const CompetitorTrophyRoom = ({
    compId,
    competitorName,
    allEvents,
    allRaces,
    globeStats,
    bibTotals,
    navigate,
}: CompetitorTrophyRoomProps) => {
    const allCompetitors = useLiveQuery(() => db.competitors.toArray());
    const compNameMap = useMemo(() => {
        const m = new Map<number, string>();
        for (const c of allCompetitors || []) {
            if (c.id !== undefined) m.set(c.id, getFirstName(c.name));
        }
        return m;
    }, [allCompetitors]);

    const [inspectedGlobe, setInspectedGlobe] = useState<GlobeAward | null>(null);
    const [inspectedGrosPodium, setInspectedGrosPodium] = useState<GrosGlobePodiumAward | null>(null);
    const [inspectedVictory, setInspectedVictory] = useState<VictoryTrophyItem | null>(null);
    const [inspectedMedal, setInspectedMedal] = useState<PodiumMedalItem | null>(null);
    const [inspectedRecord, setInspectedRecord] = useState<HistoricalRecordItem | null>(null);
    const [inspectedCleanShoot, setInspectedCleanShoot] = useState<CleanShootItem | null>(null);
    const [inspectedBib, setInspectedBib] = useState<InspectedBibKind | null>(null);

    const {
        victories,
        medals,
        cleanShoots,
        activeRecords,
    } = useMemo(() => {
        const victoriesList: VictoryTrophyItem[] = [];
        const medalsList: PodiumMedalItem[] = [];
        const cleanList: CleanShootItem[] = [];

        // Chronological sweep across ALL events from the very beginning to award EVERY
        // record ever established or broken (still active OR historic former record!)
        const sortedEvents = [...allEvents]
            .filter(e => e.id !== undefined)
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || (a.id! - b.id!));

        const racesByEvent = new Map<number, Race[]>();
        for (const r of allRaces) {
            if (!r.totalTime || r.totalTime <= 0) continue;
            const list = racesByEvent.get(r.eventId) || [];
            list.push(r);
            racesByEvent.set(r.eventId, list);
        }

        interface TrackedRecordEntry {
            item: HistoricalRecordItem;
            holderCompId: number;
        }

        const currentCourseHolder = new Map<string, TrackedRecordEntry[]>();
        const currentSkiHolder = new Map<string, TrackedRecordEntry[]>();
        const currentLapHolder = new Map<string, TrackedRecordEntry[]>();
        const allRecordHistory: TrackedRecordEntry[] = [];
        const EPS = 50; // 50ms tie / strict-beat tolerance

        const registerIfBroken = (
            holderMap: Map<string, TrackedRecordEntry[]>,
            key: string,
            candidates: { compId: number; timeMs: number }[],
            meta: {
                kind: 'course' | 'ski' | 'lap';
                label: string;
                location: string;
                discipline: string;
                eventId: number;
                eventName: string;
                date: Date;
                year: number;
            }
        ) => {
            if (candidates.length === 0) return;
            const bestInEvent = Math.min(...candidates.map(c => c.timeMs));
            const prevEntries = holderMap.get(key);
            const prevBest = prevEntries && prevEntries.length > 0 ? prevEntries[0].item.timeMs : Infinity;

            // Only award when establishing the 1st benchmark OR beating the previous record by > 50ms
            if (prevEntries && bestInEvent >= prevBest - EPS) return;

            const winners = candidates.filter(c => c.timeMs <= bestInEvent + EPS);
            // Deduplicate if same competitor had 2 fast laps in the same race
            const uniqueByComp = new Map<number, number>();
            for (const w of winners) {
                const existing = uniqueByComp.get(w.compId);
                if (existing === undefined || w.timeMs < existing) {
                    uniqueByComp.set(w.compId, w.timeMs);
                }
            }

            const winnerNames = Array.from(uniqueByComp.keys())
                .map(cid => compNameMap.get(cid) || `#${cid}`)
                .join(' / ');

            // Mark previous record holder(s) as historic & link who beat them
            if (prevEntries) {
                for (const p of prevEntries) {
                    p.item.isActive = false;
                    p.item.beatenByTimeMs = bestInEvent;
                    p.item.beatenByHolderName = winnerNames;
                    p.item.beatenYear = meta.year;
                }
            }

            const prevHolderName = prevEntries
                ? Array.from(new Set(prevEntries.map(p => compNameMap.get(p.holderCompId) || `#${p.holderCompId}`))).join(' / ')
                : null;

            const newEntries: TrackedRecordEntry[] = [];
            for (const [cid, tMs] of uniqueByComp.entries()) {
                const entry: TrackedRecordEntry = {
                    holderCompId: cid,
                    item: {
                        id: `${meta.kind}-${key}-${meta.eventId}-${cid}`,
                        kind: meta.kind,
                        label: meta.label,
                        location: meta.location,
                        discipline: meta.discipline,
                        timeMs: tMs,
                        eventId: meta.eventId,
                        eventName: meta.eventName,
                        date: meta.date,
                        year: meta.year,
                        isActive: true,
                        previousTimeMs: prevEntries ? prevBest : null,
                        previousHolderName: prevHolderName,
                        improvementMs: prevEntries ? prevBest - tMs : null,
                        beatenByTimeMs: null,
                        beatenByHolderName: null,
                        beatenYear: null,
                    },
                };
                newEntries.push(entry);
                allRecordHistory.push(entry);
            }
            holderMap.set(key, newEntries);
        };

        for (const ev of sortedEvents) {
            const loc = ev.location || 'Feucherolles';
            const disc = ev.type || 'sprint';
            const isRelay = disc === 'relay';
            const isIndiv = isIndividualLike(disc);
            const totalShots = isIndiv ? 20 : 10;
            const expectedLaps = isIndiv ? 5 : 3;
            const evDate = new Date(ev.date);
            const yr = evDate.getFullYear();

            const evRaces = (racesByEvent.get(ev.id!) || [])
                .slice()
                .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

            if (evRaces.length === 0) continue;

            // Collect record candidates for this event (non-relay)
            if (!isRelay) {
                const key = `${loc}___${disc}`;
                const courseCands: { compId: number; timeMs: number }[] = [];
                const skiCands: { compId: number; timeMs: number }[] = [];
                const lapCands: { compId: number; timeMs: number }[] = [];

                for (const r of evRaces) {
                    if (r.totalTime && r.totalTime > 0) {
                        courseCands.push({ compId: r.competitorId, timeMs: r.totalTime });
                    }
                    const laps = extractRaceLaps(r, isIndiv);
                    if (laps.length === expectedLaps) {
                        skiCands.push({
                            compId: r.competitorId,
                            timeMs: laps.reduce((a, b) => a + b, 0),
                        });
                    }
                    if (laps.length > 0) {
                        lapCands.push({
                            compId: r.competitorId,
                            timeMs: Math.min(...laps),
                        });
                    }
                }

                registerIfBroken(currentCourseHolder, key, courseCands, {
                    kind: 'course',
                    label: `Record ${DISC_LABELS[disc] || disc}`,
                    location: loc,
                    discipline: disc,
                    eventId: ev.id!,
                    eventName: ev.name,
                    date: evDate,
                    year: yr,
                });
                registerIfBroken(currentSkiHolder, key, skiCands, {
                    kind: 'ski',
                    label: `Record Ski (${DISC_LABELS[disc] || disc})`,
                    location: loc,
                    discipline: disc,
                    eventId: ev.id!,
                    eventName: ev.name,
                    date: evDate,
                    year: yr,
                });
                registerIfBroken(currentLapHolder, loc, lapCands, {
                    kind: 'lap',
                    label: 'Record du Tour',
                    location: loc,
                    discipline: disc,
                    eventId: ev.id!,
                    eventName: ev.name,
                    date: evDate,
                    year: yr,
                });
            }

            evRaces.forEach((r, idx) => {
                const rank = isRelay && r.rank ? r.rank : idx + 1;
                if (r.competitorId !== compId) return;

                const errors = isIndiv
                    ? (r.shooting1?.errors || 0) + (r.shooting2?.errors || 0) + (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0)
                    : (r.shooting1?.errors || 0) + (r.shooting2?.errors || 0);

                const hasAllStages = isIndiv
                    ? Boolean(r.shooting1 && r.shooting2 && r.shooting3 && r.shooting4)
                    : Boolean(r.shooting1 && r.shooting2);

                if (rank === 1) {
                    const second = evRaces[1];
                    const marginMs = !isRelay && second?.totalTime && r.totalTime ? second.totalTime - r.totalTime : null;
                    victoriesList.push({
                        raceId: r.id!,
                        eventId: ev.id!,
                        eventName: ev.name,
                        date: evDate,
                        year: yr,
                        location: loc,
                        discipline: disc,
                        totalTime: r.totalTime!,
                        marginMs,
                        errors,
                        totalShots,
                        participants: evRaces.length,
                    });
                }

                if (rank >= 1 && rank <= 3) {
                    medalsList.push({
                        raceId: r.id!,
                        eventId: ev.id!,
                        eventName: ev.name,
                        date: evDate,
                        year: yr,
                        location: loc,
                        discipline: disc,
                        rank: rank as 1 | 2 | 3,
                        totalTime: r.totalTime!,
                        errors,
                        totalShots,
                    });
                }

                if (!isRelay && hasAllStages && errors === 0) {
                    cleanList.push({
                        raceId: r.id!,
                        eventId: ev.id!,
                        eventName: ev.name,
                        date: evDate,
                        year: yr,
                        location: loc,
                        discipline: disc,
                        totalShots,
                        rank,
                        totalTime: r.totalTime!,
                    });
                }
            });
        }

        // All historical + active records achieved by this athlete (active first, then newest)
        const recordsList: HistoricalRecordItem[] = allRecordHistory
            .filter(entry => entry.holderCompId === compId)
            .map(entry => entry.item)
            .sort((a, b) => {
                if (Boolean(a.isActive) !== Boolean(b.isActive)) return a.isActive ? -1 : 1;
                return (b.date?.getTime() || 0) - (a.date?.getTime() || 0);
            });

        victoriesList.sort((a, b) => b.date.getTime() - a.date.getTime());
        medalsList.sort((a, b) => a.rank - b.rank || b.date.getTime() - a.date.getTime());
        cleanList.sort((a, b) => b.totalShots - a.totalShots || b.date.getTime() - a.date.getTime());

        return {
            victories: victoriesList,
            medals: medalsList,
            cleanShoots: cleanList,
            activeRecords: recordsList,
        };
    }, [compId, allEvents, allRaces, compNameMap]);

    const wonGlobes = useMemo(() => {
        const list = globeStats?.wonGlobes || [];
        return [...list].sort((a, b) => {
            if (a.type !== b.type) return a.type === 'gros' ? -1 : 1;
            return b.year - a.year;
        });
    }, [globeStats]);

    const grosGlobePodiums = useMemo(() => {
        const list = globeStats?.grosGlobePodiums || [];
        return [...list].sort((a, b) => a.rank - b.rank || b.year - a.year);
    }, [globeStats]);

    const silverAndBronzeCount = medals.filter(m => m.rank === 2 || m.rank === 3).length;

    const totalPieces =
        wonGlobes.length +
        grosGlobePodiums.length +
        victories.length +
        silverAndBronzeCount +
        cleanShoots.length +
        activeRecords.length +
        (bibTotals?.yellowBibRaces ? 1 : 0) +
        (bibTotals?.violetBibRaces ? 1 : 0) +
        (bibTotals?.totalRedBibRaces ? 1 : 0);

    return (
        <div className="space-y-6">
            {totalPieces === 0 ? (
                <div className="glass-panel p-14 rounded-3xl border border-white/10 text-center space-y-3">
                    <Trophy className="w-14 h-14 text-slate-600 mx-auto opacity-50" />
                    <h3 className="text-xl font-black text-slate-300">
                        Vitrine Trophées {getFirstName(competitorName)} encore vierge
                    </h3>
                    <p className="text-sm text-slate-500 max-w-md mx-auto">
                        Le premier podium, la première victoire ou le premier sans-faute de {getFirstName(competitorName)} illuminera cette salle des trophées !
                    </p>
                </div>
            ) : (
                <UnifiedTrophyShowcaseCabinet
                    athleteName={getFirstName(competitorName)}
                    globes={wonGlobes}
                    grosGlobePodiums={grosGlobePodiums}
                    victories={victories}
                    podiumMedals={medals}
                    activeRecords={activeRecords}
                    cleanShoots={cleanShoots}
                    bibTotals={bibTotals}
                    onInspectGlobe={setInspectedGlobe}
                    onInspectGrosGlobePodium={setInspectedGrosPodium}
                    onInspectVictory={setInspectedVictory}
                    onInspectMedal={setInspectedMedal}
                    onInspectRecord={setInspectedRecord}
                    onInspectCleanShoot={setInspectedCleanShoot}
                    onInspectBib={setInspectedBib}
                />
            )}

            {/* Globe Conquest Inspector Modal */}
            <AnimatePresence>
                {inspectedGlobe && (
                    <GlobeConquestModal
                        globe={inspectedGlobe}
                        onClose={() => setInspectedGlobe(null)}
                        onNavigateAthlete={(id) => {
                            setInspectedGlobe(null);
                            navigate(`/competitors/${id}?tab=trophies`);
                        }}
                        onNavigateEvent={(eventId) => {
                            setInspectedGlobe(null);
                            navigate(`/events/${eventId}`);
                        }}
                    />
                )}
            </AnimatePresence>

            {/* Gros Globe Podium (#2 Argent / #3 Bronze) Inspector Modal */}
            <AnimatePresence>
                {inspectedGrosPodium && (
                    <GrosGlobePodiumModal
                        award={inspectedGrosPodium}
                        onClose={() => setInspectedGrosPodium(null)}
                        onNavigateAthlete={(id) => {
                            setInspectedGrosPodium(null);
                            navigate(`/competitors/${id}?tab=trophies`);
                        }}
                        onNavigateEvent={(eventId) => {
                            setInspectedGrosPodium(null);
                            navigate(`/events/${eventId}`);
                        }}
                    />
                )}
            </AnimatePresence>

            {/* Victory Trophy Inspector Modal (Enlarged 3D View) */}
            <AnimatePresence>
                {inspectedVictory && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setInspectedVictory(null)}
                        className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.92, y: 16 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: 10 }}
                            onClick={e => e.stopPropagation()}
                            className="w-full max-w-md rounded-3xl border border-amber-400/45 bg-gradient-to-b from-slate-900 to-slate-950 p-6 shadow-2xl relative space-y-5"
                        >
                            <button
                                type="button"
                                onClick={() => setInspectedVictory(null)}
                                className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>

                            <div className="flex flex-col items-center text-center pt-2">
                                <div className="drop-shadow-[0_0_28px_rgba(250,204,21,0.38)]">
                                    <LocationVictoryTrophySvg
                                        location={inspectedVictory.location}
                                        discipline={inspectedVictory.discipline}
                                        size={162}
                                    />
                                </div>
                                <span className="mt-2 px-3 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/40">
                                    🥇 Victoire · {DISC_LABELS[inspectedVictory.discipline] || inspectedVictory.discipline}
                                </span>
                                <h3 className="text-xl font-black text-white mt-2">{inspectedVictory.eventName}</h3>
                                <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                                    <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-amber-400" /> {inspectedVictory.location}</span>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-cyan-400" /> {inspectedVictory.date.toLocaleDateString('fr-FR')}</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2.5 text-center">
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Chrono</div>
                                    <div className="text-base font-black font-mono text-amber-300 mt-0.5">{formatClock(inspectedVictory.totalTime)}</div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Tir</div>
                                    <div className="text-base font-black font-mono text-emerald-300 mt-0.5">
                                        {inspectedVictory.totalShots - inspectedVictory.errors}/{inspectedVictory.totalShots}
                                    </div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Avance #2</div>
                                    <div className="text-base font-black font-mono text-cyan-300 mt-0.5">
                                        {inspectedVictory.marginMs !== null ? `+${(inspectedVictory.marginMs / 1000).toFixed(1)}s` : `${inspectedVictory.participants} part.`}
                                    </div>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    const eid = inspectedVictory.eventId;
                                    setInspectedVictory(null);
                                    navigate(`/events/${eid}`);
                                }}
                                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                            >
                                <span>Ouvrir la fiche de cette course</span>
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Podium Medal Inspector Modal (Silver #2 / Bronze #3 Enlarged on 3D Stand) */}
            <AnimatePresence>
                {inspectedMedal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setInspectedMedal(null)}
                        className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.92, y: 16 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: 10 }}
                            onClick={e => e.stopPropagation()}
                            className={clsx(
                                'w-full max-w-md rounded-3xl border bg-gradient-to-b from-slate-900 to-slate-950 p-6 shadow-2xl relative space-y-5',
                                inspectedMedal.rank === 2 ? 'border-slate-300/45' : 'border-amber-600/50'
                            )}
                        >
                            <button
                                type="button"
                                onClick={() => setInspectedMedal(null)}
                                className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>

                            <div className="flex flex-col items-center text-center pt-2">
                                <div
                                    className={clsx(
                                        inspectedMedal.rank === 2
                                            ? 'drop-shadow-[0_0_26px_rgba(226,232,240,0.35)]'
                                            : 'drop-shadow-[0_0_26px_rgba(217,119,6,0.40)]'
                                    )}
                                >
                                    <StandingPodiumMedalSvg
                                        rank={inspectedMedal.rank}
                                        location={inspectedMedal.location}
                                        size={150}
                                    />
                                </div>
                                <span
                                    className={clsx(
                                        'mt-3 px-3 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider border',
                                        inspectedMedal.rank === 2
                                            ? 'bg-slate-200/15 text-slate-100 border-slate-300/40'
                                            : 'bg-amber-700/20 text-amber-300 border-amber-500/40'
                                    )}
                                >
                                    {inspectedMedal.rank === 2 ? "🥈 Médaille d'Argent · 2e place" : '🥉 Médaille de Bronze · 3e place'} · {DISC_LABELS[inspectedMedal.discipline] || inspectedMedal.discipline}
                                </span>
                                <h3 className="text-xl font-black text-white mt-2">{inspectedMedal.eventName}</h3>
                                <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                                    <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-amber-400" /> {inspectedMedal.location}</span>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-cyan-400" /> {inspectedMedal.date.toLocaleDateString('fr-FR')}</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2.5 text-center">
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Classement</div>
                                    <div className="text-base font-black font-mono text-white mt-0.5">#{inspectedMedal.rank}</div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Chrono</div>
                                    <div className="text-base font-black font-mono text-amber-300 mt-0.5">{formatClock(inspectedMedal.totalTime)}</div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Tir</div>
                                    <div className="text-base font-black font-mono text-emerald-300 mt-0.5">
                                        {inspectedMedal.totalShots - inspectedMedal.errors}/{inspectedMedal.totalShots}
                                    </div>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    const eid = inspectedMedal.eventId;
                                    setInspectedMedal(null);
                                    navigate(`/events/${eid}`);
                                }}
                                className="w-full py-3 rounded-2xl bg-gradient-to-r from-slate-200 to-slate-300 hover:from-white hover:to-slate-200 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                            >
                                <span>Ouvrir la fiche de cette course</span>
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Site & Historical Record Inspector Modal */}
            <AnimatePresence>
                {inspectedRecord && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setInspectedRecord(null)}
                        className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.92, y: 16 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: 10 }}
                            onClick={e => e.stopPropagation()}
                            className={clsx(
                                'w-full max-w-md rounded-3xl border bg-gradient-to-b from-slate-900 to-slate-950 p-6 shadow-2xl relative space-y-5',
                                inspectedRecord.isActive ? 'border-amber-400/50' : 'border-cyan-400/45'
                            )}
                        >
                            <button
                                type="button"
                                onClick={() => setInspectedRecord(null)}
                                className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>

                            <div className="flex flex-col items-center text-center pt-2">
                                <div
                                    className={clsx(
                                        inspectedRecord.isActive
                                            ? 'drop-shadow-[0_0_30px_rgba(250,204,21,0.42)]'
                                            : 'drop-shadow-[0_0_26px_rgba(34,211,238,0.36)]'
                                    )}
                                >
                                    <SiteRecordTrophySvg
                                        kind={inspectedRecord.kind}
                                        location={inspectedRecord.location}
                                        discipline={inspectedRecord.discipline}
                                        isActive={inspectedRecord.isActive ?? true}
                                        size={156}
                                    />
                                </div>
                                <span
                                    className={clsx(
                                        'mt-3 px-3 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider border',
                                        inspectedRecord.isActive
                                            ? 'bg-amber-500/20 text-amber-300 border-amber-400/45'
                                            : 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35'
                                    )}
                                >
                                    {inspectedRecord.isActive
                                        ? `⚡ Record Absolu Actif · ${inspectedRecord.location}`
                                        : `📜 Record Historique · ${inspectedRecord.location}`}
                                </span>
                                <h3 className="text-xl font-black text-white mt-2">{inspectedRecord.label}</h3>
                                <div className="text-xs text-slate-400 flex items-center justify-center flex-wrap gap-2 mt-1">
                                    <span className="text-slate-200 font-semibold">{inspectedRecord.eventName}</span>
                                    {inspectedRecord.date && (
                                        <>
                                            <span>•</span>
                                            <span className="inline-flex items-center gap-1">
                                                <Calendar className="w-3.5 h-3.5 text-cyan-400" />
                                                {inspectedRecord.date.toLocaleDateString('fr-FR')}
                                            </span>
                                        </>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2.5 text-center">
                                <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/25">
                                    <div className="text-[10px] uppercase font-bold text-cyan-300/80">Chrono Record</div>
                                    <div className="text-base font-black font-mono text-cyan-200 mt-0.5">{formatClock(inspectedRecord.timeMs)}</div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Site</div>
                                    <div className="text-sm font-black text-white mt-1 truncate">{inspectedRecord.location}</div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Épreuve</div>
                                    <div className="text-sm font-black text-white mt-1 truncate">
                                        {inspectedRecord.kind === 'lap'
                                            ? `Tour (${DISC_LABELS[inspectedRecord.discipline] || inspectedRecord.discipline})`
                                            : DISC_LABELS[inspectedRecord.discipline] || inspectedRecord.discipline}
                                    </div>
                                </div>
                            </div>

                            {/* Historical Record Progression Context */}
                            <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 space-y-2 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-slate-400">Progression :</span>
                                    {inspectedRecord.previousTimeMs && inspectedRecord.improvementMs ? (
                                        <span className="font-bold text-emerald-300 text-right">
                                            -{(inspectedRecord.improvementMs / 1000).toFixed(1)}s sur {formatClock(inspectedRecord.previousTimeMs)}
                                            {inspectedRecord.previousHolderName ? ` (${inspectedRecord.previousHolderName})` : ''}
                                        </span>
                                    ) : (
                                        <span className="font-bold text-amber-300">1er record historique établi</span>
                                    )}
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10">
                                    <span className="text-slate-400">Statut actuel :</span>
                                    {inspectedRecord.isActive ? (
                                        <span className="font-black text-amber-300">🏆 Toujours invaincu aujourd&apos;hui</span>
                                    ) : (
                                        <span className="font-semibold text-slate-300 text-right">
                                            Battu par <span className="text-white font-bold">{inspectedRecord.beatenByHolderName}</span> ({formatClock(inspectedRecord.beatenByTimeMs)} · {inspectedRecord.beatenYear})
                                        </span>
                                    )}
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    const eid = inspectedRecord.eventId;
                                    setInspectedRecord(null);
                                    navigate(`/events/${eid}`);
                                }}
                                className="w-full py-3 rounded-2xl bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                            >
                                <span>Voir la course du record</span>
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Clean Shoot (Cible d'Or Sans-Faute) Inspector Modal */}
            <AnimatePresence>
                {inspectedCleanShoot && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => setInspectedCleanShoot(null)}
                        className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
                    >
                        <motion.div
                            initial={{ opacity: 0, scale: 0.92, y: 16 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.94, y: 10 }}
                            onClick={e => e.stopPropagation()}
                            className="w-full max-w-md rounded-3xl border border-amber-400/45 bg-gradient-to-b from-slate-900 to-slate-950 p-6 shadow-2xl relative space-y-5"
                        >
                            <button
                                type="button"
                                onClick={() => setInspectedCleanShoot(null)}
                                className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>

                            <div className="flex flex-col items-center text-center pt-2">
                                <div className="drop-shadow-[0_0_32px_rgba(250,204,21,0.48)]">
                                    <SpecialTrophySvg
                                        kind="clean_shoot"
                                        label={`${inspectedCleanShoot.totalShots}/${inspectedCleanShoot.totalShots}`}
                                        size={inspectedCleanShoot.totalShots >= 20 ? 174 : 156}
                                    />
                                </div>
                                <span className="mt-3 px-3 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/20 text-amber-300 border border-amber-400/40">
                                    {inspectedCleanShoot.totalShots >= 20
                                        ? `👑 Cible d'Or Suprême · Grand Chelem ${inspectedCleanShoot.totalShots}/${inspectedCleanShoot.totalShots}`
                                        : `🎯 Cible d'Or · Tir Parfait ${inspectedCleanShoot.totalShots}/${inspectedCleanShoot.totalShots}`}
                                </span>
                                <h3 className="text-xl font-black text-white mt-2">{inspectedCleanShoot.eventName}</h3>
                                <div className="text-xs text-slate-400 flex items-center gap-2 mt-1">
                                    <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5 text-amber-400" /> {inspectedCleanShoot.location}</span>
                                    <span>•</span>
                                    <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5 text-cyan-400" /> {inspectedCleanShoot.date.toLocaleDateString('fr-FR')}</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-3 gap-2.5 text-center">
                                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/25">
                                    <div className="text-[10px] uppercase font-bold text-amber-300/80">Précision</div>
                                    <div className="text-base font-black font-mono text-amber-300 mt-0.5">100%</div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Rang Final</div>
                                    <div className="text-base font-black font-mono text-white mt-0.5">#{inspectedCleanShoot.rank}</div>
                                </div>
                                <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                    <div className="text-[10px] uppercase font-bold text-slate-400">Chrono</div>
                                    <div className="text-base font-black font-mono text-emerald-300 mt-0.5">{formatClock(inspectedCleanShoot.totalTime)}</div>
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    const eid = inspectedCleanShoot.eventId;
                                    setInspectedCleanShoot(null);
                                    navigate(`/events/${eid}`);
                                }}
                                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-500 hover:from-amber-300 hover:to-yellow-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer"
                            >
                                <span>Ouvrir la fiche de cette course</span>
                                <ChevronRight className="w-4 h-4" />
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Prestige Framed Distinctive Bib Inspector Modal */}
            <AnimatePresence>
                {inspectedBib && bibTotals && (() => {
                    const isYellow = inspectedBib === 'bib_yellow';
                    const isViolet = inspectedBib === 'bib_violet';
                    const count = isYellow
                        ? bibTotals.yellowBibRaces
                        : isViolet
                            ? bibTotals.violetBibRaces
                            : bibTotals.totalRedBibRaces;
                    const streak = isYellow
                        ? bibTotals.maxYellowStreak
                        : isViolet
                            ? bibTotals.maxVioletStreak
                            : bibTotals.maxRedStreak;
                    const pct =
                        bibTotals.totalRacesParticipated > 0
                            ? Math.round((count / bibTotals.totalRacesParticipated) * 100)
                            : 0;
                    const title = isYellow
                        ? 'Dossard Jaune'
                        : isViolet
                            ? 'Dossard Violet'
                            : 'Dossard Rouge';
                    const desc = isYellow
                        ? 'Porté par le n°1 du Super Classement Général Mondial (toutes disciplines et tous sites confondus).'
                        : isViolet
                            ? 'Porté par le leader du Classement Général d’un site spécifique (Méribel, Le Home ou Feucherolles).'
                            : 'Porté par le leader d’une spécialité (Sprint, Poursuite ou Individuel) sur un parcours donné.';
                    const breakdownEntries = isViolet
                        ? Object.entries(bibTotals.violetBibByLocation || {})
                            .filter(([, n]) => n > 0)
                            .sort((a, b) => b[1] - a[1])
                        : !isYellow
                            ? Object.entries(bibTotals.redBibByDiscipline || {})
                                .filter(([, n]) => n > 0)
                                .sort((a, b) => b[1] - a[1])
                                .map(([d, n]) => [DISC_LABELS[d] || d, n] as [string, number])
                            : [];

                    return (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setInspectedBib(null)}
                            className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
                        >
                            <motion.div
                                initial={{ opacity: 0, scale: 0.92, y: 16 }}
                                animate={{ opacity: 1, scale: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.94, y: 10 }}
                                onClick={e => e.stopPropagation()}
                                className={clsx(
                                    'w-full max-w-md rounded-3xl border bg-gradient-to-b from-slate-900 to-slate-950 p-6 shadow-2xl relative space-y-5',
                                    isYellow
                                        ? 'border-yellow-400/50'
                                        : isViolet
                                            ? 'border-violet-400/50'
                                            : 'border-rose-400/50'
                                )}
                            >
                                <button
                                    type="button"
                                    onClick={() => setInspectedBib(null)}
                                    className="absolute top-4 right-4 p-2 rounded-xl bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>

                                <div className="flex flex-col items-center text-center pt-1">
                                    <div
                                        className={clsx(
                                            isYellow
                                                ? 'drop-shadow-[0_0_28px_rgba(250,204,21,0.40)]'
                                                : isViolet
                                                    ? 'drop-shadow-[0_0_28px_rgba(168,85,247,0.40)]'
                                                    : 'drop-shadow-[0_0_28px_rgba(244,63,94,0.40)]'
                                        )}
                                    >
                                        <PrestigeBiathlonBibSvg
                                            kind={inspectedBib}
                                            countLabel={`${count}×`}
                                            size={168}
                                        />
                                    </div>
                                    <h3
                                        className={clsx(
                                            'text-xl font-black mt-3',
                                            isYellow
                                                ? 'text-yellow-300'
                                                : isViolet
                                                    ? 'text-violet-300'
                                                    : 'text-rose-300'
                                        )}
                                    >
                                        {title}
                                    </h3>
                                    <p className="text-xs text-slate-400 mt-1 max-w-xs leading-relaxed">
                                        {desc}
                                    </p>
                                </div>

                                <div className="grid grid-cols-3 gap-2.5 text-center">
                                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                        <div className="text-[10px] uppercase font-bold text-slate-400">Courses porté</div>
                                        <div className="text-lg font-black font-mono text-white mt-0.5">{count}</div>
                                    </div>
                                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                        <div className="text-[10px] uppercase font-bold text-slate-400">Meilleure série</div>
                                        <div className="text-lg font-black font-mono text-amber-300 mt-0.5">{streak}</div>
                                    </div>
                                    <div className="p-3 rounded-2xl bg-white/5 border border-white/10">
                                        <div className="text-[10px] uppercase font-bold text-slate-400">% Carrière</div>
                                        <div className="text-lg font-black font-mono text-cyan-300 mt-0.5">{pct}%</div>
                                    </div>
                                </div>

                                {isYellow && (bibTotals.doubleBibRaces > 0 || bibTotals.tripleBibRaces > 0) && (
                                    <div className="flex items-center justify-center gap-3 text-[11px] bg-yellow-500/10 border border-yellow-400/25 rounded-2xl px-3.5 py-2.5 text-yellow-200">
                                        {bibTotals.tripleBibRaces > 0 && (
                                            <span className="font-bold">👑 {bibTotals.tripleBibRaces}× Triple Dossard (J+V+R)</span>
                                        )}
                                        {bibTotals.doubleBibRaces > 0 && (
                                            <span className="font-semibold text-yellow-200/80">• {bibTotals.doubleBibRaces}× Multi-Dossard</span>
                                        )}
                                    </div>
                                )}

                                {breakdownEntries.length > 0 && (
                                    <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-3 space-y-1.5">
                                        <div className="text-[10px] uppercase font-black tracking-wider text-slate-400">
                                            Répartition détaillée
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {breakdownEntries.map(([label, n]) => (
                                                <span
                                                    key={label}
                                                    className="px-2.5 py-1 rounded-lg bg-black/50 border border-white/10 text-xs font-bold text-slate-200"
                                                >
                                                    {label} : <span className="font-mono text-white">{n}×</span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={() => {
                                        setInspectedBib(null);
                                        navigate('/globes');
                                    }}
                                    className={clsx(
                                        'w-full py-3 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg cursor-pointer',
                                        isYellow
                                            ? 'bg-gradient-to-r from-yellow-400 to-amber-500 text-slate-950'
                                            : isViolet
                                                ? 'bg-gradient-to-r from-violet-500 to-purple-600 text-white'
                                                : 'bg-gradient-to-r from-rose-500 to-red-600 text-white'
                                    )}
                                >
                                    <span>Ouvrir le Tableau des Globes & Dossards</span>
                                    <ChevronRight className="w-4 h-4" />
                                </button>
                            </motion.div>
                        </motion.div>
                    );
                })()}
            </AnimatePresence>
        </div>
    );
};
