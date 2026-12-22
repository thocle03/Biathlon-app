import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import {
    Trophy,
    Target,
    Medal,
    Snowflake,
    Globe,
    Crown,
    Flame,
    Zap,
    Timer,
    Award,
    MapPin,
    Sparkles,
    Users,
    Crosshair,
    BarChart3,
    CheckCircle2,
    Calendar,
} from 'lucide-react';
import clsx from 'clsx';
import { motion } from 'framer-motion';
import { getFirstName } from '../utils/formatName';
import { computeAllGlobes } from '../utils/globes';
import { SeasonRecordsTab } from '../components/SeasonRecordsTab';
import { WorldCupTimelineModal } from '../components/WorldCupTimelineModal';

type HofTab = 'pantheon' | 'shooting' | 'speed' | 'seasonRecords' | 'streaks' | 'seasons';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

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

export const HallOfFame = () => {
    const navigate = useNavigate();
    const competitors = useLiveQuery(() => db.competitors.toArray());
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    const [activeTab, setActiveTab] = useState<HofTab>('pantheon');
    const [selectedLocation, setSelectedLocation] = useState<string>('all');
    const [timelineOpen, setTimelineOpen] = useState(false);

    const availableLocations = useMemo(() => {
        if (!allEvents) return [];
        const counts = new Map<string, number>();
        allEvents.forEach(e => {
            const loc = e.location || 'Feucherolles';
            counts.set(loc, (counts.get(loc) || 0) + 1);
        });
        return Array.from(counts.keys()).sort((a, b) => (counts.get(b) || 0) - (counts.get(a) || 0));
    }, [allEvents]);

    const globesData = useMemo(() => {
        if (!competitors || !allEvents || !allRaces) return null;
        return computeAllGlobes(competitors, allEvents, allRaces);
    }, [competitors, allEvents, allRaces]);

    const data = useMemo(() => {
        if (!competitors || !allEvents || !allRaces) return null;

        const compMap = new Map(competitors.map(c => [c.id!, c]));
        const filteredEvents = selectedLocation === 'all'
            ? allEvents
            : allEvents.filter(e => (e.location || 'Feucherolles') === selectedLocation);
        const filteredEventMap = new Map(filteredEvents.map(e => [e.id!, e]));
        const filteredEventIds = new Set(filteredEvents.map(e => e.id!));

        const filteredRaces = allRaces.filter(r => filteredEventIds.has(r.eventId) && r.totalTime && r.totalTime > 0);

        // Pre-sort races per event chronologically for ranks, gaps & streaks
        const sortedEvents = [...filteredEvents].sort(
            (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
        );

        const rankByRaceId = new Map<number, number>();
        const participantsByEventId = new Map<number, number>();

        interface FinishMargin {
            eventId: number;
            eventName: string;
            location: string;
            date: Date;
            type: string;
            winnerId: number;
            winnerName: string;
            secondId: number;
            secondName: string;
            gapMs: number;
            winnerTime: number;
        }

        const margins: FinishMargin[] = [];
        let largestField = { count: 0, eventName: '', eventId: 0, date: new Date(), location: '' };

        for (const ev of sortedEvents) {
            if (ev.type === 'relay') continue;
            const evRaces = filteredRaces
                .filter(r => r.eventId === ev.id)
                .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

            participantsByEventId.set(ev.id!, evRaces.length);
            if (evRaces.length > largestField.count) {
                largestField = {
                    count: evRaces.length,
                    eventName: ev.name,
                    eventId: ev.id!,
                    date: new Date(ev.date),
                    location: ev.location || 'Feucherolles',
                };
            }

            evRaces.forEach((r, idx) => {
                rankByRaceId.set(r.id!, idx + 1);
            });

            if (evRaces.length >= 2 && evRaces[0].totalTime && evRaces[1].totalTime) {
                const gapMs = evRaces[1].totalTime - evRaces[0].totalTime;
                if (gapMs >= 0) {
                    margins.push({
                        eventId: ev.id!,
                        eventName: ev.name,
                        location: ev.location || 'Feucherolles',
                        date: new Date(ev.date),
                        type: ev.type || 'sprint',
                        winnerId: evRaces[0].competitorId,
                        winnerName: getFirstName(compMap.get(evRaces[0].competitorId)?.name),
                        secondId: evRaces[1].competitorId,
                        secondName: getFirstName(compMap.get(evRaces[1].competitorId)?.name),
                        gapMs,
                        winnerTime: evRaces[0].totalTime,
                    });
                }
            }
        }

        const closestFinishes = [...margins].sort((a, b) => a.gapMs - b.gapMs).slice(0, 6);
        const biggestBlowouts = [...margins].sort((a, b) => b.gapMs - a.gapMs).slice(0, 6);

        // Per-competitor aggregates + streaks + perfect races + fastest clean shoots
        let totalShotsCircuit = 0;
        let totalPerfectRacesCircuit = 0;

        interface CleanShootRecord {
            competitorId: number;
            firstName: string;
            durationMs: number;
            shootLabel: string;
            posture: 'prone' | 'stand';
            eventName: string;
            location: string;
            raceId: number;
        }
        const fastestCleanProne: CleanShootRecord[] = [];
        const fastestCleanStand: CleanShootRecord[] = [];

        const compStats = competitors.map(c => {
            const cRaces = filteredRaces
                .filter(r => r.competitorId === c.id)
                .sort((a, b) => {
                    const ea = filteredEventMap.get(a.eventId);
                    const eb = filteredEventMap.get(b.eventId);
                    return new Date(ea?.date || 0).getTime() - new Date(eb?.date || 0).getTime();
                });

            let wins = 0;
            let podiums = 0;
            let perfectRaces = 0;
            let cleanProneStages = 0;
            let cleanStandStages = 0;
            let proneStagesCount = 0;
            let standStagesCount = 0;
            let pShots = 0, pHits = 0, sShots = 0, sHits = 0;

            // Streaks
            let curWinStreak = 0, bestWinStreak = 0;
            let curPodiumStreak = 0, bestPodiumStreak = 0;
            let curCleanStageStreak = 0, bestCleanStageStreak = 0;

            const yearsSet = new Set<number>();

            for (const r of cRaces) {
                const ev = filteredEventMap.get(r.eventId);
                if (!ev || ev.type === 'relay') continue;
                yearsSet.add(new Date(ev.date).getFullYear());

                const rank = rankByRaceId.get(r.id!) || 999;
                if (rank === 1) {
                    wins++;
                    curWinStreak++;
                    if (curWinStreak > bestWinStreak) bestWinStreak = curWinStreak;
                } else {
                    curWinStreak = 0;
                }

                if (rank <= 3) {
                    podiums++;
                    curPodiumStreak++;
                    if (curPodiumStreak > bestPodiumStreak) bestPodiumStreak = curPodiumStreak;
                } else {
                    curPodiumStreak = 0;
                }

                const isIndiv = ev.type === 'individual';
                const stages: { errors: number; label: string; posture: 'prone' | 'stand'; start?: number; end?: number }[] = [];
                if (isIndiv) {
                    if (r.shooting1) {
                        pShots += 5; pHits += 5 - (r.shooting1.errors || 0);
                        stages.push({ errors: r.shooting1.errors || 0, label: 'Tir 1 (C)', posture: 'prone', start: r.splits?.lap1, end: r.splits?.shoot1 });
                    }
                    if (r.shooting2) {
                        pShots += 5; pHits += 5 - (r.shooting2.errors || 0);
                        stages.push({ errors: r.shooting2.errors || 0, label: 'Tir 2 (C)', posture: 'prone', start: r.splits?.lap2, end: r.splits?.shoot2 });
                    }
                    if (r.shooting3) {
                        sShots += 5; sHits += 5 - (r.shooting3.errors || 0);
                        stages.push({ errors: r.shooting3.errors || 0, label: 'Tir 3 (D)', posture: 'stand', start: r.splits?.lap3, end: r.splits?.shoot3 });
                    }
                    if (r.shooting4) {
                        sShots += 5; sHits += 5 - (r.shooting4.errors || 0);
                        stages.push({ errors: r.shooting4.errors || 0, label: 'Tir 4 (D)', posture: 'stand', start: r.splits?.lap4, end: r.splits?.shoot4 });
                    }
                } else {
                    if (r.shooting1) {
                        pShots += 5; pHits += 5 - (r.shooting1.errors || 0);
                        stages.push({ errors: r.shooting1.errors || 0, label: 'Couché', posture: 'prone', start: r.splits?.lap1, end: r.splits?.shoot1 });
                    }
                    if (r.shooting2) {
                        sShots += 5; sHits += 5 - (r.shooting2.errors || 0);
                        stages.push({ errors: r.shooting2.errors || 0, label: 'Debout', posture: 'stand', start: r.splits?.lap2, end: r.splits?.shoot2 });
                    }
                }

                const raceTotalErrors = stages.reduce((acc, st) => acc + st.errors, 0);
                if (stages.length >= 2 && raceTotalErrors === 0) {
                    perfectRaces++;
                    totalPerfectRacesCircuit++;
                }

                for (const st of stages) {
                    if (st.posture === 'prone') proneStagesCount++;
                    else standStagesCount++;

                    if (st.errors === 0) {
                        if (st.posture === 'prone') cleanProneStages++;
                        else cleanStandStages++;

                        curCleanStageStreak++;
                        if (curCleanStageStreak > bestCleanStageStreak) bestCleanStageStreak = curCleanStageStreak;

                        if (st.start !== undefined && st.end !== undefined && st.end > st.start) {
                            const dur = st.end - st.start;
                            if (dur >= 5000 && dur <= 120000) {
                                const rec: CleanShootRecord = {
                                    competitorId: c.id!,
                                    firstName: getFirstName(c.name),
                                    durationMs: dur,
                                    shootLabel: st.label,
                                    posture: st.posture,
                                    eventName: ev.name,
                                    location: ev.location || 'Feucherolles',
                                    raceId: r.id!,
                                };
                                if (st.posture === 'prone') fastestCleanProne.push(rec);
                                else fastestCleanStand.push(rec);
                            }
                        }
                    } else {
                        curCleanStageStreak = 0;
                    }
                }
            }

            const totalShots = pShots + sShots;
            totalShotsCircuit += totalShots;
            const racesCount = cRaces.length;

            return {
                id: c.id!,
                firstName: getFirstName(c.name),
                racesCount,
                seasonsCount: yearsSet.size,
                wins,
                podiums,
                winRate: racesCount > 0 ? (wins / racesCount) * 100 : 0,
                podiumRate: racesCount > 0 ? (podiums / racesCount) * 100 : 0,
                perfectRaces,
                cleanProneStages,
                cleanStandStages,
                proneStagesCount,
                standStagesCount,
                pShots,
                pHits,
                sShots,
                sHits,
                totalShots,
                proneAcc: pShots > 0 ? (pHits / pShots) * 100 : 0,
                standAcc: sShots > 0 ? (sHits / sShots) * 100 : 0,
                totalAcc: totalShots > 0 ? ((pHits + sHits) / totalShots) * 100 : 0,
                bestWinStreak,
                bestPodiumStreak,
                bestCleanStageStreak,
            };
        }).filter(s => s.racesCount > 0);

        fastestCleanProne.sort((a, b) => a.durationMs - b.durationMs);
        fastestCleanStand.sort((a, b) => a.durationMs - b.durationMs);

        // Speed & Chrono records grouped by Location + Discipline
        interface SpeedRecord {
            time: number;
            competitorId: number;
            firstName: string;
            eventName: string;
            date: Date;
            raceId: number;
            extra?: string;
        }

        interface SiteDisciplineRecords {
            location: string;
            discipline: string;
            bestLaps: SpeedRecord[];
            bestTotals: SpeedRecord[];
            bestSkiTotals: SpeedRecord[];
        }

        const pairMap = new Map<string, SiteDisciplineRecords>();

        for (const r of filteredRaces) {
            const ev = filteredEventMap.get(r.eventId);
            const comp = compMap.get(r.competitorId);
            if (!ev || !comp || ev.type === 'relay') continue;

            const loc = ev.location || 'Feucherolles';
            const disc = ev.type || 'sprint';
            const key = `${loc}___${disc}`;
            if (!pairMap.has(key)) {
                pairMap.set(key, {
                    location: loc,
                    discipline: disc,
                    bestLaps: [],
                    bestTotals: [],
                    bestSkiTotals: [],
                });
            }
            const bucket = pairMap.get(key)!;
            const firstName = getFirstName(comp.name);
            const evDate = new Date(ev.date);
            const isIndiv = disc === 'individual';

            const errors = isIndiv
                ? (r.shooting1?.errors || 0) + (r.shooting2?.errors || 0) + (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0)
                : (r.shooting1?.errors || 0) + (r.shooting2?.errors || 0);

            if (r.totalTime && r.totalTime > 0) {
                bucket.bestTotals.push({
                    time: r.totalTime,
                    competitorId: comp.id!,
                    firstName,
                    eventName: ev.name,
                    date: evDate,
                    raceId: r.id!,
                    extra: `${errors} fte${errors > 1 ? 's' : ''}`,
                });
            }

            const s = r.splits || {};
            const startVal = s.start || 0;
            const finishVal = s.finish || r.totalTime || 0;
            const totalDuration = getDuration(finishVal, startVal) || r.totalTime || 0;

            const laps: { num: number; time: number }[] = [];
            const l1 = getDuration(s.lap1, startVal);
            if (l1 && l1 > 2000 && l1 < 600000) laps.push({ num: 1, time: l1 });
            if (s.lap2 !== undefined && s.shoot1 !== undefined && s.lap2 > s.shoot1) laps.push({ num: 2, time: s.lap2 - s.shoot1 });
            const lastShoot = isIndiv ? s.shoot4 : s.shoot2;
            const lastLapNum = isIndiv ? 5 : 3;
            if (isIndiv) {
                if (s.lap3 !== undefined && s.shoot2 !== undefined && s.lap3 > s.shoot2) laps.push({ num: 3, time: s.lap3 - s.shoot2 });
                if (s.lap4 !== undefined && s.shoot3 !== undefined && s.lap4 > s.shoot3) laps.push({ num: 4, time: s.lap4 - s.shoot3 });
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

            laps.forEach(l => {
                bucket.bestLaps.push({
                    time: l.time,
                    competitorId: comp.id!,
                    firstName,
                    eventName: ev.name,
                    date: evDate,
                    raceId: r.id!,
                    extra: `Tour ${l.num}`,
                });
            });

            const expectedLaps = isIndiv ? 5 : 3;
            if (laps.length === expectedLaps) {
                const skiSum = laps.reduce((acc, l) => acc + l.time, 0);
                bucket.bestSkiTotals.push({
                    time: skiSum,
                    competitorId: comp.id!,
                    firstName,
                    eventName: ev.name,
                    date: evDate,
                    raceId: r.id!,
                    extra: `${expectedLaps} tours`,
                });
            }
        }

        const speedBuckets = Array.from(pairMap.values())
            .map(b => ({
                ...b,
                bestLaps: b.bestLaps.sort((a, c) => a.time - c.time).slice(0, 6),
                bestTotals: b.bestTotals.sort((a, c) => a.time - c.time).slice(0, 6),
                bestSkiTotals: b.bestSkiTotals.sort((a, c) => a.time - c.time).slice(0, 6),
            }))
            .sort((a, b) => b.bestTotals.length - a.bestTotals.length || a.location.localeCompare(b.location));

        const eligibleShooters = compStats.filter(s => s.totalShots >= 20);
        const eligibleEfficiency = compStats.filter(s => s.racesCount >= 5);

        return {
            totalEventsCount: filteredEvents.length,
            totalRacesCount: filteredRaces.length,
            totalShotsCircuit,
            totalPerfectRacesCircuit,
            largestField,
            topWins: [...compStats].filter(c => c.wins > 0).sort((a, b) => b.wins - a.wins || b.podiums - a.podiums).slice(0, 8),
            topPodiums: [...compStats].filter(c => c.podiums > 0).sort((a, b) => b.podiums - a.podiums || b.wins - a.wins).slice(0, 8),
            topVeterans: [...compStats].sort((a, b) => b.racesCount - a.racesCount || b.seasonsCount - a.seasonsCount).slice(0, 6),
            topWinRate: [...eligibleEfficiency].filter(c => c.wins > 0).sort((a, b) => b.winRate - a.winRate || b.wins - a.wins).slice(0, 6),
            topPodiumRate: [...eligibleEfficiency].filter(c => c.podiums > 0).sort((a, b) => b.podiumRate - a.podiumRate || b.podiums - a.podiums).slice(0, 6),
            topProne: [...eligibleShooters].sort((a, b) => b.proneAcc - a.proneAcc || b.pHits - a.pHits).slice(0, 8),
            topStand: [...eligibleShooters].sort((a, b) => b.standAcc - a.standAcc || b.sHits - a.sHits).slice(0, 8),
            topTotalAcc: [...eligibleShooters].sort((a, b) => b.totalAcc - a.totalAcc || b.totalShots - a.totalShots).slice(0, 8),
            perfectClub: [...compStats].filter(c => c.perfectRaces > 0).sort((a, b) => b.perfectRaces - a.perfectRaces || b.totalAcc - a.totalAcc).slice(0, 8),
            cleanProneClub: [...compStats].filter(c => c.cleanProneStages > 0).sort((a, b) => b.cleanProneStages - a.cleanProneStages || b.proneAcc - a.proneAcc).slice(0, 8),
            cleanStandClub: [...compStats].filter(c => c.cleanStandStages > 0).sort((a, b) => b.cleanStandStages - a.cleanStandStages || b.standAcc - a.standAcc).slice(0, 8),
            fastestCleanProne: fastestCleanProne.slice(0, 8),
            fastestCleanStand: fastestCleanStand.slice(0, 8),
            speedBuckets,
            bestWinStreaks: [...compStats].filter(c => c.bestWinStreak >= 2).sort((a, b) => b.bestWinStreak - a.bestWinStreak || b.wins - a.wins).slice(0, 6),
            bestPodiumStreaks: [...compStats].filter(c => c.bestPodiumStreak >= 2).sort((a, b) => b.bestPodiumStreak - a.bestPodiumStreak || b.podiums - a.podiums).slice(0, 6),
            bestCleanStageStreaks: [...compStats].filter(c => c.bestCleanStageStreak >= 2).sort((a, b) => b.bestCleanStageStreak - a.bestCleanStageStreak || b.totalAcc - a.totalAcc).slice(0, 6),
            closestFinishes,
            biggestBlowouts,
        };
    }, [competitors, allEvents, allRaces, selectedLocation]);

    if (!data || !globesData) return null;

    const tabs: { id: HofTab; label: string; icon: typeof Trophy }[] = [
        { id: 'pantheon', label: 'Panthéon & Podiums', icon: Crown },
        { id: 'shooting', label: 'Pas de Tir & Sans-Faute', icon: Target },
        { id: 'speed', label: 'Vitesse & Chronos', icon: Snowflake },
        { id: 'seasonRecords', label: 'Records par Saison', icon: Calendar },
        { id: 'streaks', label: 'Séries & Exploits', icon: Flame },
        { id: 'seasons', label: 'Champions par Saison', icon: Globe },
    ];

    const pastGrosGlobes = globesData.allGlobes
        .filter(g => g.type === 'gros')
        .sort((a, b) => b.year - a.year);

    return (
        <div className="w-full space-y-8 pb-20">
            {/* Hero Header */}
            <div className="glass-panel p-6 md:p-8 rounded-3xl border border-yellow-500/25 bg-gradient-to-br from-yellow-500/15 via-amber-950/30 to-slate-900/90 relative overflow-hidden">
                <div className="absolute -top-24 -right-24 w-72 h-72 bg-yellow-500/15 rounded-full blur-3xl pointer-events-none" />
                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                    <div className="flex items-start sm:items-center gap-4">
                        <div className="p-4 rounded-2xl bg-gradient-to-br from-yellow-400/25 to-amber-600/20 border border-yellow-500/40 shadow-lg shadow-yellow-500/15 shrink-0">
                            <Trophy className="w-9 h-9 text-yellow-400" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-yellow-500/20 text-yellow-300 border border-yellow-500/30 flex items-center gap-1">
                                    <Sparkles className="w-3 h-3" /> Hall of Fame Officiel
                                </span>
                                <span className="text-xs text-slate-400 font-medium">
                                    {selectedLocation === 'all' ? 'Tous les sites confondus' : `Site : ${selectedLocation}`}
                                </span>
                            </div>
                            <h1 className="text-3xl md:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 via-amber-400 to-yellow-600">
                                Palmarès & Records
                            </h1>
                            <p className="text-slate-300/80 mt-1 text-sm md:text-base">
                                Le panthéon historique du biathlon : records absolus, séries de victoires, sans-faute et exploits chronométriques.
                            </p>
                        </div>
                    </div>

                    {/* Global KPIs */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
                        <KpiBox label="Départs" value={data.totalRacesCount} color="text-white" />
                        <KpiBox label="Épreuves" value={data.totalEventsCount} color="text-cyan-300" />
                        <KpiBox label="Balles Tirées" value={data.totalShotsCircuit} color="text-emerald-300" />
                        <KpiBox label="Sans-Faute" value={data.totalPerfectRacesCircuit} color="text-yellow-400" />
                    </div>
                </div>
            </div>

            {/* Interactive Controls: Location Filter + Section Tabs */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-slate-900/60 p-3 rounded-2xl border border-white/10">
                {/* Tabs */}
                <div className="flex flex-wrap items-center gap-1.5">
                    {tabs.map(t => {
                        const Icon = t.icon;
                        const active = activeTab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setActiveTab(t.id)}
                                className={clsx(
                                    'relative flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer',
                                    active
                                        ? 'text-slate-950'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                                )}
                            >
                                {active && (
                                    <motion.span
                                        layoutId="hof-tab-pill"
                                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 shadow-lg shadow-amber-500/20"
                                    />
                                )}
                                <Icon className="relative z-10 w-4 h-4" />
                                <span className="relative z-10">{t.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* Location filter */}
                {activeTab !== 'seasons' && availableLocations.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pl-0 xl:pl-4 xl:border-l border-white/10">
                        <MapPin className="w-4 h-4 text-cyan-400 mr-1 hidden sm:inline" />
                        <button
                            type="button"
                            onClick={() => setSelectedLocation('all')}
                            className={clsx(
                                'px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                                selectedLocation === 'all'
                                    ? 'bg-cyan-500 text-slate-950 shadow'
                                    : 'bg-white/5 text-slate-400 hover:text-white'
                            )}
                        >
                            Tous
                        </button>
                        {availableLocations.map(loc => (
                            <button
                                key={loc}
                                type="button"
                                onClick={() => setSelectedLocation(loc)}
                                className={clsx(
                                    'px-3 py-1.5 rounded-lg text-xs font-bold transition-all',
                                    selectedLocation === loc
                                        ? 'bg-cyan-500 text-slate-950 shadow'
                                        : 'bg-white/5 text-slate-400 hover:text-white'
                                )}
                            >
                                {loc}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {/* ==================== TAB 1: PANTHEON & PODIUMS ==================== */}
            {activeTab === 'pantheon' && (
                <div className="space-y-8">
                    {/* World Cup Season Timeline CTA Banner */}
                    <div className="p-4 sm:p-5 rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-500/10 via-slate-900/80 to-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                                <Calendar className="w-5 h-5" />
                            </div>
                            <div>
                                <div className="text-sm font-black text-white">Timeline Coupe du Monde — Frise Chronologique</div>
                                <div className="text-xs text-slate-400">
                                    Revivez toute une saison étape par étape : vainqueurs, passations de dossards 🟡🟣🔴 et records battus.
                                </div>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setTimelineOpen(true)}
                            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-blue-500 hover:from-cyan-300 hover:to-blue-400 text-slate-950 font-black text-xs shadow-lg shadow-cyan-500/20 transition-all inline-flex items-center gap-2 shrink-0 self-start sm:self-auto cursor-pointer"
                        >
                            <Calendar className="w-4 h-4" />
                            <span>Ouvrir la Frise de Saison</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        <RecordSection title="Course aux Victoires" subtitle="Plus grand nombre de 1ères places" icon={<Crown className="w-5 h-5 text-yellow-400" />} accent="amber">
                            {data.topWins.map((c, idx) => (
                                <RecordRow
                                    key={c.id}
                                    rank={idx + 1}
                                    name={c.firstName}
                                    value={`${c.wins} victoire${c.wins > 1 ? 's' : ''}`}
                                    subValue={`${c.podiums} podiums • ${c.winRate.toFixed(0)}% de victoires`}
                                    pct={data.topWins[0].wins > 0 ? (c.wins / data.topWins[0].wins) * 100 : 0}
                                    barColor="from-yellow-400 to-amber-500"
                                    onClick={() => navigate(`/competitors/${c.id}`)}
                                />
                            ))}
                        </RecordSection>

                        <RecordSection title="Maîtres du Podium" subtitle="Plus grand nombre de Top 3" icon={<Medal className="w-5 h-5 text-slate-200" />} accent="slate">
                            {data.topPodiums.map((c, idx) => (
                                <RecordRow
                                    key={c.id}
                                    rank={idx + 1}
                                    name={c.firstName}
                                    value={`${c.podiums} podium${c.podiums > 1 ? 's' : ''}`}
                                    subValue={`${c.wins} victoires • ${c.podiumRate.toFixed(0)}% de podiums`}
                                    pct={data.topPodiums[0].podiums > 0 ? (c.podiums / data.topPodiums[0].podiums) * 100 : 0}
                                    barColor="from-cyan-400 to-blue-500"
                                    onClick={() => navigate(`/competitors/${c.id}`)}
                                />
                            ))}
                        </RecordSection>
                    </div>

                    {/* Efficiency & Veterans */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <CompactListCard
                            title="Meilleur % de Victoires"
                            subtitle="Minimum 5 courses"
                            icon={<Zap className="w-4 h-4 text-yellow-400" />}
                            color="amber"
                            rows={data.topWinRate.map(c => ({
                                id: c.id,
                                name: c.firstName,
                                sub: `${c.wins}V / ${c.racesCount} courses`,
                                val: `${c.winRate.toFixed(1)}%`,
                                onClick: () => navigate(`/competitors/${c.id}`),
                            }))}
                        />
                        <CompactListCard
                            title="Meilleur % de Podiums"
                            subtitle="Minimum 5 courses"
                            icon={<Award className="w-4 h-4 text-emerald-400" />}
                            color="emerald"
                            rows={data.topPodiumRate.map(c => ({
                                id: c.id,
                                name: c.firstName,
                                sub: `${c.podiums}P / ${c.racesCount} courses`,
                                val: `${c.podiumRate.toFixed(1)}%`,
                                onClick: () => navigate(`/competitors/${c.id}`),
                            }))}
                        />
                        <CompactListCard
                            title="Les Plus Assidus (Vétérans)"
                            subtitle="Nombre total de départs"
                            icon={<Users className="w-4 h-4 text-blue-400" />}
                            color="blue"
                            rows={data.topVeterans.map(c => ({
                                id: c.id,
                                name: c.firstName,
                                sub: `${c.seasonsCount} saison${c.seasonsCount > 1 ? 's' : ''}`,
                                val: `${c.racesCount} courses`,
                                onClick: () => navigate(`/competitors/${c.id}`),
                            }))}
                        />
                    </div>
                </div>
            )}

            {/* ==================== TAB 2: SHOOTING & PERFECT RACES ==================== */}
            {activeTab === 'shooting' && (
                <div className="space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <ShootingColumn title="Précision Couché" subtitle="Min. 20 tirs" data={data.topProne} type="prone" navigate={navigate} />
                        <ShootingColumn title="Précision Debout" subtitle="Min. 20 tirs" data={data.topStand} type="stand" navigate={navigate} />
                        <ShootingColumn title="Précision Totale" subtitle="Min. 20 tirs" data={data.topTotalAcc} type="total" navigate={navigate} />
                    </div>

                    {/* Row 2: 5/5 Couché · 5/5 Debout · Club des Sans-Faute (Tir Total) */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* 5/5 Couché */}
                        <RecordSection
                            title="Rois du 5/5 — Couché"
                            subtitle="Nombre de passages parfaits (5/5) au tir couché"
                            icon={<Target className="w-5 h-5 text-cyan-400" />}
                            accent="cyan"
                        >
                            {data.cleanProneClub.length > 0 ? data.cleanProneClub.map((c, idx) => {
                                const rate = c.proneStagesCount > 0 ? (c.cleanProneStages / c.proneStagesCount) * 100 : 0;
                                return (
                                    <RecordRow
                                        key={c.id}
                                        rank={idx + 1}
                                        name={c.firstName}
                                        value={`${c.cleanProneStages} × 5/5`}
                                        subValue={`${rate.toFixed(1)}% des passages (${c.cleanProneStages}/${c.proneStagesCount} couchés)`}
                                        pct={(c.cleanProneStages / data.cleanProneClub[0].cleanProneStages) * 100}
                                        barColor="from-cyan-400 to-blue-500"
                                        onClick={() => navigate(`/competitors/${c.id}`)}
                                    />
                                );
                            }) : (
                                <div className="text-center py-8 text-slate-500 italic">Aucun 5/5 couché enregistré pour ce filtre.</div>
                            )}
                        </RecordSection>

                        {/* 5/5 Debout */}
                        <RecordSection
                            title="Rois du 5/5 — Debout"
                            subtitle="Nombre de passages parfaits (5/5) au tir debout"
                            icon={<Target className="w-5 h-5 text-amber-400" />}
                            accent="amber"
                        >
                            {data.cleanStandClub.length > 0 ? data.cleanStandClub.map((c, idx) => {
                                const rate = c.standStagesCount > 0 ? (c.cleanStandStages / c.standStagesCount) * 100 : 0;
                                return (
                                    <RecordRow
                                        key={c.id}
                                        rank={idx + 1}
                                        name={c.firstName}
                                        value={`${c.cleanStandStages} × 5/5`}
                                        subValue={`${rate.toFixed(1)}% des passages (${c.cleanStandStages}/${c.standStagesCount} debout)`}
                                        pct={(c.cleanStandStages / data.cleanStandClub[0].cleanStandStages) * 100}
                                        barColor="from-amber-400 to-orange-500"
                                        onClick={() => navigate(`/competitors/${c.id}`)}
                                    />
                                );
                            }) : (
                                <div className="text-center py-8 text-slate-500 italic">Aucun 5/5 debout enregistré pour ce filtre.</div>
                            )}
                        </RecordSection>

                        {/* Club des Sans-Faute (Total) */}
                        <RecordSection
                            title="Club des Sans-Faute (0 faute)"
                            subtitle="Courses terminées à 100% au tir total (10/10 ou 20/20)"
                            icon={<CheckCircle2 className="w-5 h-5 text-emerald-400" />}
                            accent="emerald"
                        >
                            {data.perfectClub.length > 0 ? data.perfectClub.map((c, idx) => (
                                <RecordRow
                                    key={c.id}
                                    rank={idx + 1}
                                    name={c.firstName}
                                    value={`${c.perfectRaces} sans-faute`}
                                    subValue={`Précision globale : ${c.totalAcc.toFixed(1)}% (${c.racesCount} courses)`}
                                    pct={(c.perfectRaces / data.perfectClub[0].perfectRaces) * 100}
                                    barColor="from-emerald-400 to-teal-500"
                                    onClick={() => navigate(`/competitors/${c.id}`)}
                                />
                            )) : (
                                <div className="text-center py-8 text-slate-500 italic">Aucun sans-faute enregistré pour ce filtre.</div>
                            )}
                        </RecordSection>
                    </div>

                    {/* Row 3: Gâchettes d'Or séparées — Tir Couché & Tir Debout */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        {/* Gâchettes d'Or — Tir Couché */}
                        <RecordSection
                            title="Gâchettes d'Or — Couché (5/5)"
                            subtitle="Passages au tir couché sans aucune faute les plus rapides"
                            icon={<Crosshair className="w-5 h-5 text-cyan-400" />}
                            accent="cyan"
                        >
                            {data.fastestCleanProne.length > 0 ? data.fastestCleanProne.map((s, idx) => (
                                <div
                                    key={`prone-${s.raceId}-${s.shootLabel}-${idx}`}
                                    onClick={() => navigate(`/competitors/${s.competitorId}`)}
                                    className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 cursor-pointer transition-all group"
                                >
                                    <div className="flex items-center gap-3">
                                        <span className={clsx(
                                            'w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm',
                                            idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-700 text-white' : 'bg-white/10 text-slate-300'
                                        )}>
                                            {idx + 1}
                                        </span>
                                        <div>
                                            <div className="font-bold text-white group-hover:text-cyan-300 transition-colors">
                                                {s.firstName} <span className="text-xs font-semibold text-emerald-400 ml-1">5/5</span>
                                            </div>
                                            <div className="text-[11px] text-slate-400">
                                                {s.shootLabel} • {s.eventName} ({s.location})
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono font-black text-cyan-300 text-base">
                                            {formatMs(s.durationMs)}
                                        </span>
                                        <button
                                            type="button"
                                            title="Voir l'analyse de la course"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                navigate(`/competitors/${s.competitorId}/analysis/${s.raceId}`);
                                            }}
                                            className="p-1.5 rounded-lg bg-white/5 hover:bg-cyan-500/20 text-slate-400 hover:text-cyan-300 transition-colors"
                                        >
                                            <BarChart3 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            )) : (
                                <div className="text-center py-8 text-slate-500 italic">Aucun passage 5/5 couché chronométré.</div>
                            )}
                        </RecordSection>

                        {/* Gâchettes d'Or — Tir Debout */}
                        <RecordSection
                            title="Gâchettes d'Or — Debout (5/5)"
                            subtitle="Passages au tir debout sans aucune faute les plus rapides"
                            icon={<Crosshair className="w-5 h-5 text-amber-400" />}
                            accent="amber"
                        >
                            {data.fastestCleanStand.length > 0 ? data.fastestCleanStand.map((s, idx) => (
                                <div
                                    key={`stand-${s.raceId}-${s.shootLabel}-${idx}`}
                                    onClick={() => navigate(`/competitors/${s.competitorId}`)}
                                    className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 cursor-pointer transition-all group"
                                >
                                    <div className="flex items-center gap-3">
                                        <span className={clsx(
                                            'w-8 h-8 rounded-xl flex items-center justify-center font-black text-sm',
                                            idx === 0 ? 'bg-yellow-500 text-slate-950' : idx === 1 ? 'bg-slate-300 text-slate-950' : idx === 2 ? 'bg-amber-700 text-white' : 'bg-white/10 text-slate-300'
                                        )}>
                                            {idx + 1}
                                        </span>
                                        <div>
                                            <div className="font-bold text-white group-hover:text-amber-300 transition-colors">
                                                {s.firstName} <span className="text-xs font-semibold text-emerald-400 ml-1">5/5</span>
                                            </div>
                                            <div className="text-[11px] text-slate-400">
                                                {s.shootLabel} • {s.eventName} ({s.location})
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono font-black text-amber-300 text-base">
                                            {formatMs(s.durationMs)}
                                        </span>
                                        <button
                                            type="button"
                                            title="Voir l'analyse de la course"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                navigate(`/competitors/${s.competitorId}/analysis/${s.raceId}`);
                                            }}
                                            className="p-1.5 rounded-lg bg-white/5 hover:bg-amber-500/20 text-slate-400 hover:text-amber-300 transition-colors"
                                        >
                                            <BarChart3 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            )) : (
                                <div className="text-center py-8 text-slate-500 italic">Aucun passage 5/5 debout chronométré.</div>
                            )}
                        </RecordSection>
                    </div>
                </div>
            )}

            {/* ==================== TAB 3: SPEED & CHRONOS ==================== */}
            {activeTab === 'speed' && (
                <div className="space-y-8">
                    {data.speedBuckets.map(bucket => (
                        <div key={`${bucket.location}-${bucket.discipline}`} className="glass-panel p-6 rounded-3xl border border-white/10 bg-slate-900/50 space-y-5">
                            <div className="flex items-center justify-between pb-3 border-b border-white/10">
                                <div className="flex items-center gap-3">
                                    <span className="px-3 py-1 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-black text-sm">
                                        {bucket.location}
                                    </span>
                                    <h3 className="text-xl font-black text-white">
                                        {DISCIPLINE_LABELS[bucket.discipline] || bucket.discipline}
                                    </h3>
                                </div>
                                <span className="text-xs text-slate-400 font-semibold">Records absolus</span>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                                <SpeedListCard
                                    title="Records du Tour"
                                    icon={<Snowflake className="w-4 h-4 text-cyan-400" />}
                                    color="cyan"
                                    items={bucket.bestLaps}
                                    navigate={navigate}
                                />
                                <SpeedListCard
                                    title="Meilleurs Chronos Finaux"
                                    icon={<Timer className="w-4 h-4 text-emerald-400" />}
                                    color="emerald"
                                    items={bucket.bestTotals}
                                    navigate={navigate}
                                />
                                <SpeedListCard
                                    title="Meilleurs Temps Ski (Hors Tir)"
                                    icon={<Zap className="w-4 h-4 text-purple-400" />}
                                    color="purple"
                                    items={bucket.bestSkiTotals}
                                    navigate={navigate}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ==================== TAB 3B: SEASON RECORDS ==================== */}
            {activeTab === 'seasonRecords' && competitors && allEvents && allRaces && (
                <SeasonRecordsTab
                    competitors={competitors}
                    allEvents={allEvents}
                    allRaces={allRaces}
                    selectedLocation={selectedLocation}
                />
            )}

            {/* ==================== TAB 4: STREAKS & EXPLOITS ==================== */}
            {activeTab === 'streaks' && (
                <div className="space-y-8">
                    {/* 3 Streak Cards */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <CompactListCard
                            title="Séries de Victoires"
                            subtitle="Victoires consécutives disputées"
                            icon={<Flame className="w-4 h-4 text-amber-400" />}
                            color="amber"
                            rows={data.bestWinStreaks.map(c => ({
                                id: c.id,
                                name: c.firstName,
                                sub: `${c.wins} victoires au total`,
                                val: `${c.bestWinStreak} d'affilée`,
                                onClick: () => navigate(`/competitors/${c.id}`),
                            }))}
                        />
                        <CompactListCard
                            title="Séries de Podiums"
                            subtitle="Top 3 consécutifs disputés"
                            icon={<Medal className="w-4 h-4 text-cyan-400" />}
                            color="cyan"
                            rows={data.bestPodiumStreaks.map(c => ({
                                id: c.id,
                                name: c.firstName,
                                sub: `${c.podiums} podiums au total`,
                                val: `${c.bestPodiumStreak} d'affilée`,
                                onClick: () => navigate(`/competitors/${c.id}`),
                            }))}
                        />
                        <CompactListCard
                            title="Séries de Tirs 5/5"
                            subtitle="Passages sans faute consécutifs"
                            icon={<Target className="w-4 h-4 text-emerald-400" />}
                            color="emerald"
                            rows={data.bestCleanStageStreaks.map(c => ({
                                id: c.id,
                                name: c.firstName,
                                sub: `${c.totalAcc.toFixed(1)}% précision`,
                                val: `${c.bestCleanStageStreak} tirs 5/5`,
                                onClick: () => navigate(`/competitors/${c.id}`),
                            }))}
                        />
                    </div>

                    {/* Photo-Finish & Blowouts */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        <RecordSection
                            title="Photo-Finish (Victoires les plus serrées)"
                            subtitle="Plus petits écarts enregistrés entre le 1er et le 2e"
                            icon={<Zap className="w-5 h-5 text-amber-400" />}
                            accent="amber"
                        >
                            {data.closestFinishes.map((m, idx) => (
                                <div
                                    key={`${m.eventId}-close-${idx}`}
                                    onClick={() => navigate(`/events/${m.eventId}`)}
                                    className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 cursor-pointer transition-all"
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 font-black text-xs flex items-center justify-center">
                                            #{idx + 1}
                                        </span>
                                        <div>
                                            <div className="text-sm font-bold text-white">
                                                <span
                                                    onClick={(e) => { e.stopPropagation(); navigate(`/competitors/${m.winnerId}`); }}
                                                    className="text-yellow-400 hover:underline"
                                                >
                                                    {m.winnerName}
                                                </span>
                                                <span className="text-slate-500 mx-1.5">devant</span>
                                                <span
                                                    onClick={(e) => { e.stopPropagation(); navigate(`/competitors/${m.secondId}`); }}
                                                    className="text-slate-200 hover:underline"
                                                >
                                                    {m.secondName}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-slate-400">
                                                {m.eventName} ({m.location}) • {m.date.toLocaleDateString()}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="font-mono font-black text-amber-400 text-base shrink-0">
                                        +{(m.gapMs / 1000).toFixed(2)}s
                                    </span>
                                </div>
                            ))}
                        </RecordSection>

                        <RecordSection
                            title="Plus Grosses Démonstrations"
                            subtitle="Plus grands écarts entre le vainqueur et son dauphin"
                            icon={<Trophy className="w-5 h-5 text-purple-400" />}
                            accent="purple"
                        >
                            {data.biggestBlowouts.map((m, idx) => (
                                <div
                                    key={`${m.eventId}-blow-${idx}`}
                                    onClick={() => navigate(`/events/${m.eventId}`)}
                                    className="flex items-center justify-between p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 cursor-pointer transition-all"
                                >
                                    <div className="flex items-center gap-3">
                                        <span className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-300 font-black text-xs flex items-center justify-center">
                                            #{idx + 1}
                                        </span>
                                        <div>
                                            <div className="text-sm font-bold text-white">
                                                <span
                                                    onClick={(e) => { e.stopPropagation(); navigate(`/competitors/${m.winnerId}`); }}
                                                    className="text-purple-300 hover:underline"
                                                >
                                                    {m.winnerName}
                                                </span>
                                                <span className="text-slate-500 mx-1.5">devant</span>
                                                <span
                                                    onClick={(e) => { e.stopPropagation(); navigate(`/competitors/${m.secondId}`); }}
                                                    className="text-slate-200 hover:underline"
                                                >
                                                    {m.secondName}
                                                </span>
                                            </div>
                                            <div className="text-[11px] text-slate-400">
                                                {m.eventName} ({m.location}) • {m.date.toLocaleDateString()}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="font-mono font-black text-purple-300 text-base shrink-0">
                                        +{(m.gapMs / 1000).toFixed(1)}s
                                    </span>
                                </div>
                            ))}
                        </RecordSection>
                    </div>

                    {/* Largest Attendance Record */}
                    {data.largestField.count > 0 && (
                        <div
                            onClick={() => navigate(`/events/${data.largestField.eventId}`)}
                            className="glass-panel p-6 rounded-3xl border border-blue-500/30 bg-blue-500/5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer hover:bg-blue-500/10 transition-all"
                        >
                            <div className="flex items-center gap-4">
                                <div className="p-3.5 rounded-2xl bg-blue-500/20 text-blue-400">
                                    <Users className="w-6 h-6" />
                                </div>
                                <div>
                                    <div className="text-xs font-black uppercase tracking-wider text-blue-300">Record d'Affluence sur une Course</div>
                                    <div className="text-xl font-black text-white mt-0.5">{data.largestField.eventName}</div>
                                    <div className="text-xs text-slate-400">
                                        {data.largestField.location} • {data.largestField.date.toLocaleDateString()}
                                    </div>
                                </div>
                            </div>
                            <div className="text-3xl font-black font-mono text-blue-400">
                                {data.largestField.count} <span className="text-sm font-bold text-slate-400">participants</span>
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ==================== TAB 5: PAST SEASONS CHAMPIONS ==================== */}
            {activeTab === 'seasons' && (
                <div className="space-y-6">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <h2 className="text-2xl font-black text-white flex items-center gap-3">
                                <Globe className="w-6 h-6 text-yellow-400" />
                                Vainqueurs du Gros Globe (Saisons Closes)
                            </h2>
                            <p className="text-xs text-slate-400 mt-1">
                                Tous lieux et disciplines confondus — cliquez sur un champion pour voir son palmarès.
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => navigate('/globes')}
                            className="px-4 py-2 rounded-xl text-xs font-bold bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 transition-all self-start sm:self-auto"
                        >
                            Ouvrir le Tableau Complet des Globes →
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                        {pastGrosGlobes.flatMap(g =>
                            g.winners.map(w => (
                                <div
                                    key={`${g.id}-${w.id}`}
                                    onClick={() => navigate(`/competitors/${w.id}?tab=palmares`)}
                                    className="glass-panel p-6 rounded-3xl relative overflow-hidden group hover:scale-[1.02] transition-all cursor-pointer border border-yellow-500/35 bg-gradient-to-br from-yellow-500/15 via-slate-900/80 to-slate-950"
                                >
                                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity text-yellow-400">
                                        <Trophy className="w-20 h-20" />
                                    </div>
                                    <div className="flex items-center justify-between mb-3">
                                        <span className="px-3 py-1 rounded-full text-xs font-black bg-yellow-500 text-slate-950">
                                            Saison {g.year}
                                        </span>
                                        {g.isTie && (
                                            <span className="text-[11px] font-bold text-amber-300">🤝 Partagé</span>
                                        )}
                                    </div>
                                    <div className="text-3xl font-black text-white group-hover:text-yellow-400 transition-colors">
                                        {getFirstName(w.name)}
                                    </div>
                                    <div className="text-lg font-mono font-black text-yellow-400 mt-2">
                                        {g.points} <span className="text-xs font-normal text-slate-400">points</span>
                                    </div>
                                </div>
                            ))
                        )}
                        {pastGrosGlobes.length === 0 && (
                            <div className="col-span-full py-12 glass-panel rounded-2xl text-center text-slate-500 italic border border-white/5">
                                Aucune saison complète terminée pour le moment.
                            </div>
                        )}
                    </div>
                </div>
            )}

            <WorldCupTimelineModal
                isOpen={timelineOpen}
                competitors={competitors || []}
                allEvents={allEvents || []}
                allRaces={allRaces || []}
                onClose={() => setTimelineOpen(false)}
            />
        </div>
    );
};

const KpiBox = ({ label, value, color }: { label: string; value: number; color: string }) => (
    <div className="px-4 py-3 rounded-2xl bg-slate-950/60 border border-white/10 text-center">
        <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{label}</div>
        <div className={clsx('text-xl md:text-2xl font-black font-mono mt-0.5', color)}>{value}</div>
    </div>
);

const RecordSection = ({
    title,
    subtitle,
    icon,
    accent,
    children,
}: {
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accent: 'amber' | 'slate' | 'emerald' | 'cyan' | 'purple';
    children: React.ReactNode;
}) => {
    const borderTop = {
        amber: 'border-t-yellow-500',
        slate: 'border-t-slate-300',
        emerald: 'border-t-emerald-500',
        cyan: 'border-t-cyan-400',
        purple: 'border-t-purple-500',
    }[accent];

    return (
        <div className={clsx('glass-panel p-6 rounded-3xl border border-white/10 border-t-4 bg-slate-900/50 space-y-5', borderTop)}>
            <div className="flex items-center gap-3">
                <div className="p-2.5 bg-white/5 rounded-xl border border-white/10">{icon}</div>
                <div>
                    <h3 className="text-xl font-black text-white">{title}</h3>
                    <p className="text-xs text-slate-400">{subtitle}</p>
                </div>
            </div>
            <div className="space-y-2.5">{children}</div>
        </div>
    );
};

const RecordRow = ({
    rank,
    name,
    value,
    subValue,
    pct,
    barColor,
    onClick,
}: {
    rank: number;
    name: string;
    value: string;
    subValue: string;
    pct: number;
    barColor: string;
    onClick: () => void;
}) => (
    <div
        onClick={onClick}
        className="p-3.5 rounded-2xl bg-white/5 hover:bg-white/10 transition-all group border border-white/5 cursor-pointer space-y-2"
    >
        <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
                <div className={clsx(
                    'w-9 h-9 rounded-xl flex items-center justify-center font-black text-sm shrink-0',
                    rank === 1 ? 'bg-yellow-500 text-slate-950' : rank === 2 ? 'bg-slate-300 text-slate-950' : rank === 3 ? 'bg-amber-700 text-white' : 'bg-white/10 text-slate-400'
                )}>
                    {rank}
                </div>
                <div>
                    <div className="font-black text-white group-hover:text-yellow-400 transition-colors text-base">
                        {name}
                    </div>
                    <div className="text-[11px] text-slate-400">{subValue}</div>
                </div>
            </div>
            <div className="text-right font-black text-white text-base md:text-lg shrink-0">
                {value}
            </div>
        </div>
        <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
            <div className={clsx('h-full rounded-full bg-gradient-to-r', barColor)} style={{ width: `${Math.max(5, pct)}%` }} />
        </div>
    </div>
);

const CompactListCard = ({
    title,
    subtitle,
    icon,
    color,
    rows,
}: {
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    color: 'amber' | 'emerald' | 'blue' | 'cyan';
    rows: { id: number; name: string; sub: string; val: string; onClick: () => void }[];
}) => {
    const valCls = {
        amber: 'text-amber-400',
        emerald: 'text-emerald-400',
        blue: 'text-blue-400',
        cyan: 'text-cyan-400',
    }[color];

    const topBorder = {
        amber: 'border-t-amber-500',
        emerald: 'border-t-emerald-500',
        blue: 'border-t-blue-500',
        cyan: 'border-t-cyan-400',
    }[color];

    return (
        <div className={clsx('glass-panel p-5 rounded-3xl border border-white/10 border-t-4 bg-slate-900/50 space-y-4', topBorder)}>
            <div>
                <h4 className="font-black text-white flex items-center gap-2 text-base">
                    {icon}
                    <span>{title}</span>
                </h4>
                <p className="text-[11px] text-slate-400 mt-0.5">{subtitle}</p>
            </div>
            <div className="space-y-2">
                {rows.map((r, idx) => (
                    <div
                        key={r.id}
                        onClick={r.onClick}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                    >
                        <div className="flex items-center gap-2.5">
                            <span className="font-black text-xs text-slate-500 w-4">{idx + 1}</span>
                            <div>
                                <div className="font-bold text-white text-sm">{r.name}</div>
                                <div className="text-[10px] text-slate-400">{r.sub}</div>
                            </div>
                        </div>
                        <span className={clsx('font-mono font-black text-sm', valCls)}>{r.val}</span>
                    </div>
                ))}
                {rows.length === 0 && <div className="text-center py-4 text-xs text-slate-500 italic">Aucune donnée</div>}
            </div>
        </div>
    );
};

const ShootingColumn = ({ title, subtitle, data, type, navigate }: any) => (
    <div className="glass-panel p-5 rounded-3xl border border-white/10 border-t-4 border-t-emerald-500 bg-emerald-500/5 space-y-4">
        <div className="text-center">
            <h4 className="font-black text-white text-lg">{title}</h4>
            <p className="text-[11px] text-slate-400">{subtitle}</p>
        </div>
        <div className="space-y-2">
            {data.map((c: any, idx: number) => {
                const pct = type === 'prone' ? c.proneAcc : type === 'stand' ? c.standAcc : c.totalAcc;
                const hits = type === 'prone' ? c.pHits : type === 'stand' ? c.sHits : c.pHits + c.sHits;
                const shots = type === 'prone' ? c.pShots : type === 'stand' ? c.sShots : c.totalShots;

                return (
                    <div
                        key={c.id}
                        onClick={() => navigate(`/competitors/${c.id}`)}
                        className="p-2.5 rounded-xl bg-slate-900/60 hover:bg-white/10 transition-colors border border-white/5 cursor-pointer space-y-1.5"
                    >
                        <div className="flex items-center justify-between text-sm">
                            <div className="flex items-center gap-2">
                                <span className="text-slate-400 font-black w-4 text-xs">{idx + 1}</span>
                                <span className="font-bold text-white">{c.firstName}</span>
                                <span className="text-[10px] text-slate-500 font-mono">({hits}/{shots})</span>
                            </div>
                            <span className="font-mono font-black text-emerald-400">{pct.toFixed(1)}%</span>
                        </div>
                        <div className="w-full h-1 rounded-full bg-white/5 overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-400" style={{ width: `${pct}%` }} />
                        </div>
                    </div>
                );
            })}
            {data.length === 0 && <div className="text-center py-4 text-xs text-slate-500 italic">Aucune donnée</div>}
        </div>
    </div>
);

const SpeedListCard = ({
    title,
    icon,
    color,
    items,
    navigate,
}: {
    title: string;
    icon: React.ReactNode;
    color: 'cyan' | 'emerald' | 'purple';
    items: { time: number; competitorId: number; firstName: string; eventName: string; date: Date; raceId: number; extra?: string }[];
    navigate: any;
}) => {
    const timeColor = {
        cyan: 'text-cyan-300',
        emerald: 'text-emerald-400',
        purple: 'text-purple-300',
    }[color];

    const bg = {
        cyan: 'bg-cyan-500/5 border-cyan-500/20',
        emerald: 'bg-emerald-500/5 border-emerald-500/20',
        purple: 'bg-purple-500/5 border-purple-500/20',
    }[color];

    return (
        <div className={clsx('p-4 rounded-2xl border space-y-3', bg)}>
            <h4 className="font-bold text-sm text-slate-200 flex items-center gap-2">
                {icon}
                <span>{title}</span>
            </h4>
            <div className="space-y-2 text-xs">
                {items.map((r, idx) => (
                    <div
                        key={`${r.raceId}-${r.extra}-${idx}`}
                        onClick={() => navigate(`/competitors/${r.competitorId}`)}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 hover:bg-white/10 border border-white/5 cursor-pointer transition-colors group"
                    >
                        <div className="flex items-center gap-2 min-w-0">
                            <span className="text-slate-500 font-black w-4 shrink-0">{idx + 1}</span>
                            <div className="min-w-0">
                                <div className="font-bold text-white group-hover:text-cyan-300 transition-colors truncate">
                                    {r.firstName}
                                    {r.extra && <span className="text-[10px] text-slate-400 font-normal ml-1.5">• {r.extra}</span>}
                                </div>
                                <div className="text-[10px] text-slate-500 truncate">
                                    {r.eventName} ({r.date.getFullYear()})
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                            <span className={clsx('font-mono font-black text-sm', timeColor)}>
                                {formatMs(r.time)}
                            </span>
                            <button
                                type="button"
                                title="Analyse de la course"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/competitors/${r.competitorId}/analysis/${r.raceId}`);
                                }}
                                className="p-1 rounded-md bg-white/5 hover:bg-white/15 text-slate-400 hover:text-white transition-colors"
                            >
                                <BarChart3 className="w-3 h-3" />
                            </button>
                        </div>
                    </div>
                ))}
                {items.length === 0 && <div className="text-center py-3 text-slate-500 italic">Aucun record</div>}
            </div>
        </div>
    );
};
