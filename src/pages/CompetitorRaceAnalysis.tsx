import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Race } from '../db/db';
import {
    ArrowLeft,
    Timer,
    Snowflake,
    Target,
    Trophy,
    MapPin,
    Calendar,
    Zap,
    TrendingUp,
    ExternalLink
} from 'lucide-react';
import clsx from 'clsx';
import { getEventPoints } from '../utils/globes';
import { getFirstName } from '../utils/formatName';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

function formatClock(ms?: number | null): string {
    if (!ms || ms <= 0 || !isFinite(ms)) return '—';
    const totalSeconds = Math.floor(ms / 1000);
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return mins > 0
        ? `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`
        : `${secs}.${tenths}s`;
}

function formatDelta(diffMs: number | null): string {
    if (diffMs === null || !isFinite(diffMs)) return '—';
    const sec = diffMs / 1000;
    if (Math.abs(sec) < 0.05) return '0.0s';
    return `${sec > 0 ? '+' : ''}${sec.toFixed(1)}s`;
}

interface SplitExtraction {
    laps: (number | null)[];
    shoots: (number | null)[];
    checkpoints: { key: string; label: string; cumulativeMs: number | null }[];
    totalSkiMs: number;
    totalShootMs: number;
}

function extractRaceTimeline(race: Race, isIndividual: boolean): SplitExtraction {
    const s = race.splits || {};
    const startVal = s.start || 0;

    const getRel = (val: number | undefined): number | null => {
        if (val === undefined) return null;
        const isValTs = val > 1e12;
        const isStartTs = startVal > 1e12;
        const diff = isValTs === isStartTs ? val - startVal : val;
        return diff > 0 ? diff : null;
    };

    const seg = (a?: number, b?: number): number | null => {
        if (a === undefined || b === undefined) return null;
        const diff = b - a;
        return diff > 0 && diff < 3600000 ? diff : null;
    };

    const finishVal = s.finish || race.totalTime || 0;
    const totalDuration = getRel(finishVal) || race.totalTime || 0;

    const getLastLap = (lastShoot?: number): number | null => {
        if (lastShoot === undefined) return null;
        if (s.finish !== undefined && (s.finish > 1e12) === (lastShoot > 1e12) && s.finish > lastShoot) {
            return s.finish - lastShoot;
        }
        if (lastShoot < 1e12 && totalDuration > lastShoot) {
            return totalDuration - lastShoot;
        }
        if (lastShoot > 1e12 && startVal > 1e12 && race.totalTime) {
            const absFinish = startVal + race.totalTime;
            return absFinish > lastShoot ? absFinish - lastShoot : null;
        }
        return null;
    };

    const l1 = getRel(s.lap1);
    const sh1 = seg(s.lap1, s.shoot1);
    const l2 = seg(s.shoot1, s.lap2);
    const sh2 = seg(s.lap2, s.shoot2);

    if (isIndividual) {
        const l3 = seg(s.shoot2, s.lap3);
        const sh3 = seg(s.lap3, s.shoot3);
        const l4 = seg(s.shoot3, s.lap4);
        const sh4 = seg(s.lap4, s.shoot4);
        const l5 = getLastLap(s.shoot4);

        const laps = [l1, l2, l3, l4, l5];
        const shoots = [sh1, sh2, sh3, sh4];
        const checkpoints = [
            { key: 'lap1', label: 'Tour 1', cumulativeMs: getRel(s.lap1) },
            { key: 'shoot1', label: 'Tir 1', cumulativeMs: getRel(s.shoot1) },
            { key: 'lap2', label: 'Tour 2', cumulativeMs: getRel(s.lap2) },
            { key: 'shoot2', label: 'Tir 2', cumulativeMs: getRel(s.shoot2) },
            { key: 'lap3', label: 'Tour 3', cumulativeMs: getRel(s.lap3) },
            { key: 'shoot3', label: 'Tir 3', cumulativeMs: getRel(s.shoot3) },
            { key: 'lap4', label: 'Tour 4', cumulativeMs: getRel(s.lap4) },
            { key: 'shoot4', label: 'Tir 4', cumulativeMs: getRel(s.shoot4) },
            { key: 'finish', label: 'Arrivée', cumulativeMs: race.totalTime || totalDuration || null },
        ];

        return {
            laps,
            shoots,
            checkpoints,
            totalSkiMs: laps.reduce<number>((a, b) => a + (b || 0), 0),
            totalShootMs: shoots.reduce<number>((a, b) => a + (b || 0), 0),
        };
    }

    const l3 = getLastLap(s.shoot2);
    const laps = [l1, l2, l3];
    const shoots = [sh1, sh2];
    const checkpoints = [
        { key: 'lap1', label: 'Tour 1', cumulativeMs: getRel(s.lap1) },
        { key: 'shoot1', label: 'Tir 1', cumulativeMs: getRel(s.shoot1) },
        { key: 'lap2', label: 'Tour 2', cumulativeMs: getRel(s.lap2) },
        { key: 'shoot2', label: 'Tir 2', cumulativeMs: getRel(s.shoot2) },
        { key: 'finish', label: 'Arrivée', cumulativeMs: race.totalTime || totalDuration || null },
    ];

    return {
        laps,
        shoots,
        checkpoints,
        totalSkiMs: laps.reduce<number>((a, b) => a + (b || 0), 0),
        totalShootMs: shoots.reduce<number>((a, b) => a + (b || 0), 0),
    };
}

export const CompetitorRaceAnalysis = () => {
    const { id, raceId } = useParams();
    const navigate = useNavigate();
    const compId = Number(id);
    const rId = Number(raceId);

    const competitor = useLiveQuery(() => db.competitors.get(compId), [compId]);
    const race = useLiveQuery(() => db.races.get(rId), [rId]);
    const event = useLiveQuery(() => (race ? db.events.get(race.eventId) : undefined), [race]);
    const eventRaces = useLiveQuery(
        () => (race ? db.races.where('eventId').equals(race.eventId).toArray() : []),
        [race]
    );
    const allCompetitors = useLiveQuery(() => db.competitors.toArray());

    const analysis = useMemo(() => {
        if (!race || !event || !eventRaces) return null;

        const isIndividual = (event.type || race.mode) === 'individual';
        const completed = eventRaces
            .filter(r => r.totalTime !== undefined)
            .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

        const rank = completed.findIndex(r => r.id === race.id) + 1;
        const points = rank > 0 ? getEventPoints(event, rank) : 0;

        // Reference competitor: Winner (or 2nd place if this athlete won!)
        const refRace = rank === 1 ? (completed[1] || completed[0]) : completed[0];
        const refCompName = allCompetitors?.find(c => c.id === refRace?.competitorId)?.name;

        const myTimeline = extractRaceTimeline(race, isIndividual);
        const allTimelines = completed.map(r => ({
            race: r,
            tl: extractRaceTimeline(r, isIndividual),
        }));
        const refTimeline = refRace ? extractRaceTimeline(refRace, isIndividual) : null;

        // Ski rank
        const skiSorted = allTimelines
            .filter(x => x.tl.totalSkiMs > 0)
            .sort((a, b) => a.tl.totalSkiMs - b.tl.totalSkiMs);
        const skiRank = skiSorted.findIndex(x => x.race.id === race.id) + 1;

        // Per-lap comparisons
        const lapStats = myTimeline.laps.map((lapMs, idx) => {
            const vals = allTimelines
                .map(x => ({ id: x.race.id, t: x.tl.laps[idx] }))
                .filter((x): x is { id: number | undefined; t: number } => x.t !== null && x.t > 0)
                .sort((a, b) => a.t - b.t);
            const lapRank = vals.findIndex(v => v.id === race.id) + 1;
            const bestLap = vals[0]?.t ?? null;
            const avgLap = vals.length > 0 ? vals.reduce((a, b) => a + b.t, 0) / vals.length : null;
            return {
                lapNum: idx + 1,
                time: lapMs,
                rank: lapRank > 0 ? lapRank : null,
                fieldSize: vals.length,
                diffBest: lapMs !== null && bestLap !== null ? lapMs - bestLap : null,
                diffAvg: lapMs !== null && avgLap !== null ? lapMs - avgLap : null,
            };
        });

        // Per-shoot comparisons
        const shootErrors = isIndividual
            ? [
                race.shooting1?.errors ?? 0,
                race.shooting2?.errors ?? 0,
                race.shooting3?.errors ?? 0,
                race.shooting4?.errors ?? 0,
            ]
            : [race.shooting1?.errors ?? 0, race.shooting2?.errors ?? 0];

        const shootStats = myTimeline.shoots.map((shMs, idx) => {
            const vals = allTimelines
                .map(x => ({ id: x.race.id, t: x.tl.shoots[idx] }))
                .filter((x): x is { id: number | undefined; t: number } => x.t !== null && x.t > 0)
                .sort((a, b) => a.t - b.t);
            const shRank = vals.findIndex(v => v.id === race.id) + 1;
            const avgSh = vals.length > 0 ? vals.reduce((a, b) => a + b.t, 0) / vals.length : null;
            return {
                shootNum: idx + 1,
                type: isIndividual ? (idx < 2 ? 'Couché' : 'Debout') : idx === 0 ? 'Couché' : 'Debout',
                time: shMs,
                errors: shootErrors[idx],
                rank: shRank > 0 ? shRank : null,
                fieldSize: vals.length,
                diffAvg: shMs !== null && avgSh !== null ? shMs - avgSh : null,
            };
        });

        // Cumulative gap chart points vs reference (Winner / 2nd) and vs Field Average
        const gapChartPoints = myTimeline.checkpoints
            .map((cp, idx) => {
                if (cp.cumulativeMs === null) return null;
                const refMs = refTimeline?.checkpoints[idx]?.cumulativeMs ?? null;
                const fieldVals = allTimelines
                    .map(x => x.tl.checkpoints[idx]?.cumulativeMs)
                    .filter((v): v is number => v !== null && v > 0);
                const fieldAvg = fieldVals.length > 0 ? fieldVals.reduce((a, b) => a + b, 0) / fieldVals.length : null;

                return {
                    label: cp.label,
                    myMs: cp.cumulativeMs,
                    gapToRefSec: refMs !== null ? (cp.cumulativeMs - refMs) / 1000 : null,
                    gapToAvgSec: fieldAvg !== null ? (cp.cumulativeMs - fieldAvg) / 1000 : null,
                };
            })
            .filter((x): x is NonNullable<typeof x> => x !== null);

        const totalShots = isIndividual ? 20 : 10;
        const totalErrors = shootErrors.reduce((a, b) => a + b, 0);
        const totalHits = Math.max(0, totalShots - totalErrors);

        const validLaps = lapStats.filter(l => l.time !== null && l.time > 0);
        const fastestLap = validLaps.length > 0
            ? [...validLaps].sort((a, b) => (a.time || Infinity) - (b.time || Infinity))[0]
            : null;

        return {
            isIndividual,
            rank,
            participants: completed.length,
            points,
            gapToWinner: completed[0]?.totalTime && race.totalTime ? race.totalTime - completed[0].totalTime : 0,
            refLabel: rank === 1 ? `vs 2e (${getFirstName(refCompName)})` : `vs Vainqueur (${getFirstName(refCompName)})`,
            myTimeline,
            skiRank: skiRank > 0 ? skiRank : null,
            skiFieldSize: skiSorted.length,
            lapStats,
            shootStats,
            gapChartPoints,
            totalShots,
            totalHits,
            totalErrors,
            shootPct: Math.round((totalHits / totalShots) * 100),
            fastestLap,
        };
    }, [race, event, eventRaces, allCompetitors]);

    if (!competitor || !race || !event || !analysis) return null;

    return (
        <div className="space-y-8 max-w-5xl mx-auto pb-8">
            {/* HERO BANNER */}
            <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/95 via-blue-950/50 to-slate-900/90 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-cyan-500/15 blur-3xl" />

                <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
                    <div className="flex items-start gap-4">
                        <button
                            onClick={() => navigate(-1)}
                            className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors mt-1"
                            title="Retour"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-2">
                                <span className={clsx(
                                    'px-3 py-1 rounded-full text-xs font-black',
                                    analysis.rank === 1
                                        ? 'bg-yellow-500 text-slate-950'
                                        : analysis.rank === 2
                                            ? 'bg-slate-300 text-slate-950'
                                            : analysis.rank === 3
                                                ? 'bg-amber-600 text-white'
                                                : 'bg-white/10 text-white'
                                )}>
                                    {analysis.rank === 1 ? '🥇 1er' : analysis.rank === 2 ? '🥈 2e' : analysis.rank === 3 ? '🥉 3e' : `#${analysis.rank}`}
                                    {' '}/ {analysis.participants}
                                </span>
                                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                    {DISCIPLINE_LABELS[event.type || race.mode] || race.mode}
                                </span>
                                {analysis.points > 0 && (
                                    <span className="px-2.5 py-1 rounded-full text-xs font-black font-mono bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                        +{analysis.points} pts
                                    </span>
                                )}
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-black text-white">
                                {competitor.name}
                            </h1>
                            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-slate-400 mt-1.5">
                                <button
                                    type="button"
                                    onClick={() => navigate(`/events/${event.id}`)}
                                    className="inline-flex items-center gap-1.5 text-cyan-300 hover:text-cyan-200 font-semibold transition-colors"
                                >
                                    <span>{event.name}</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </button>
                                <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-slate-500" />
                                    {event.location || 'Feucherolles'}
                                </span>
                                <span className="inline-flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5 text-slate-500" />
                                    {new Date(event.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}
                                </span>
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={() => navigate(`/competitors/${compId}`)}
                        className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 transition-all self-start md:self-auto"
                    >
                        Fiche de {getFirstName(competitor.name)} →
                    </button>
                </div>
            </section>

            {/* 4 GRADIENT KPI CARDS */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <div className="p-5 rounded-3xl border border-purple-500/35 bg-gradient-to-br from-purple-500/20 via-slate-900/80 to-slate-900/60 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-purple-400">Chrono Final</span>
                        <Timer className="w-5 h-5 text-purple-400" />
                    </div>
                    <div className="my-2.5">
                        <div className="text-3xl font-black font-mono text-white">{formatClock(race.totalTime)}</div>
                        <div className="text-xs font-bold text-slate-300 mt-0.5">Temps Officiel</div>
                    </div>
                    <div className="text-[11px] font-mono">
                        {analysis.rank === 1 ? (
                            <span className="text-emerald-400 font-bold">🏆 Vainqueur de la course</span>
                        ) : (
                            <span className="text-purple-200/80">Écart : +{formatClock(analysis.gapToWinner)}</span>
                        )}
                    </div>
                </div>

                <div className="p-5 rounded-3xl border border-cyan-500/35 bg-gradient-to-br from-cyan-500/20 via-slate-900/80 to-slate-900/60 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-cyan-400">Ski Pur</span>
                        <Snowflake className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div className="my-2.5">
                        <div className="text-3xl font-black font-mono text-cyan-300">
                            {formatClock(analysis.myTimeline.totalSkiMs)}
                        </div>
                        <div className="text-xs font-bold text-slate-300 mt-0.5">Temps sur les Skis</div>
                    </div>
                    <div className="text-[11px] text-cyan-200/80 font-mono">
                        {analysis.skiRank
                            ? `Rang ski : #${analysis.skiRank} / ${analysis.skiFieldSize}`
                            : 'Hors pas de tir'}
                    </div>
                </div>

                <div className="p-5 rounded-3xl border border-emerald-500/35 bg-gradient-to-br from-emerald-500/20 via-slate-900/80 to-slate-900/60 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Pas de Tir</span>
                        <Target className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div className="my-2.5">
                        <div className="text-3xl font-black font-mono text-emerald-300">
                            {analysis.totalHits}/{analysis.totalShots}
                        </div>
                        <div className="text-xs font-bold text-slate-300 mt-0.5">
                            {analysis.shootPct}% ({analysis.totalErrors === 0 ? 'Sans-faute !' : `${analysis.totalErrors} faute${analysis.totalErrors > 1 ? 's' : ''}`})
                        </div>
                    </div>
                    <div className="text-[11px] text-emerald-200/80 font-mono">
                        Temps tir : {formatClock(analysis.myTimeline.totalShootMs)}
                    </div>
                </div>

                <div className="p-5 rounded-3xl border border-amber-500/35 bg-gradient-to-br from-amber-500/20 via-slate-900/80 to-slate-900/60 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-amber-400">Meilleur Tour</span>
                        <Zap className="w-5 h-5 text-amber-400" />
                    </div>
                    <div className="my-2.5">
                        <div className="text-3xl font-black font-mono text-amber-300">
                            {formatClock(analysis.fastestLap?.time)}
                        </div>
                        <div className="text-xs font-bold text-slate-300 mt-0.5">
                            {analysis.fastestLap ? `Tour ${analysis.fastestLap.lapNum}` : 'Non mesuré'}
                        </div>
                    </div>
                    <div className="text-[11px] text-amber-200/80 font-mono">
                        {analysis.fastestLap?.rank
                            ? `Rang du tour : #${analysis.fastestLap.rank} / ${analysis.fastestLap.fieldSize}`
                            : 'Vitesse maximale'}
                    </div>
                </div>
            </section>

            {/* GAP PROGRESSION CHART VS WINNER & FIELD AVG */}
            {analysis.gapChartPoints.length >= 2 && (
                <RaceGapChart
                    points={analysis.gapChartPoints}
                    refLabel={analysis.refLabel}
                />
            )}

            {/* LAP-BY-LAP & SHOOT-BY-SHOOT TIMELINE */}
            <section className="space-y-4">
                <div className="flex items-center gap-3">
                    <Trophy className="w-6 h-6 text-cyan-400" />
                    <div>
                        <h2 className="text-2xl font-black text-white">Chronologie Tour par Tour</h2>
                        <p className="text-xs text-slate-400">
                            Temps intermédiaires, classements par secteur et écarts face au peloton
                        </p>
                    </div>
                </div>

                <div className="space-y-3">
                    {analysis.lapStats.map((lap, idx) => {
                        const shoot = analysis.shootStats[idx];
                        return (
                            <div key={lap.lapNum} className="space-y-3">
                                {/* LAP CARD */}
                                <div className="p-5 rounded-2xl border border-white/10 bg-slate-900/65 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center font-black text-cyan-300 font-mono">
                                            T{lap.lapNum}
                                        </div>
                                        <div>
                                            <div className="font-bold text-white flex items-center gap-2">
                                                <span>Tour {lap.lapNum}</span>
                                                {lap.rank !== null && (
                                                    <span className={clsx(
                                                        'px-2 py-0.5 rounded-lg text-[11px] font-black font-mono',
                                                        lap.rank === 1
                                                            ? 'bg-cyan-500 text-slate-950'
                                                            : lap.rank <= 3
                                                                ? 'bg-cyan-500/20 text-cyan-300'
                                                                : 'bg-white/10 text-slate-300'
                                                    )}>
                                                        {lap.rank === 1 ? '⚡ 1er tour' : `#${lap.rank}/${lap.fieldSize}`}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-slate-400 mt-0.5 flex flex-wrap gap-3 font-mono">
                                                {lap.diffBest !== null && (
                                                    <span>
                                                        vs meilleur :{' '}
                                                        <strong className={lap.diffBest <= 50 ? 'text-emerald-400' : 'text-slate-300'}>
                                                            {lap.diffBest <= 50 ? 'Meilleur' : formatDelta(lap.diffBest)}
                                                        </strong>
                                                    </span>
                                                )}
                                                {lap.diffAvg !== null && (
                                                    <span>
                                                        vs moy. peloton :{' '}
                                                        <strong className={lap.diffAvg <= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                                            {formatDelta(lap.diffAvg)}
                                                        </strong>
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="font-mono text-2xl font-black text-cyan-300 sm:text-right">
                                        {formatClock(lap.time)}
                                    </div>
                                </div>

                                {/* SHOOT CARD (between laps) */}
                                {shoot && (
                                    <div className="flex justify-center">
                                        <div className={clsx(
                                            'w-full sm:w-11/12 px-5 py-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                                            shoot.errors === 0
                                                ? 'border-emerald-500/40 bg-emerald-500/10'
                                                : shoot.type === 'Couché'
                                                    ? 'border-blue-500/30 bg-blue-500/10'
                                                    : 'border-purple-500/30 bg-purple-500/10'
                                        )}>
                                            <div className="flex items-center gap-3">
                                                <span className="text-xs font-black uppercase tracking-wider text-slate-200">
                                                    Tir {shoot.shootNum} ({shoot.type})
                                                </span>
                                                {shoot.rank !== null && (
                                                    <span className="px-2 py-0.5 rounded-lg bg-black/30 text-[11px] font-mono text-slate-300">
                                                        #{shoot.rank}/{shoot.fieldSize}
                                                    </span>
                                                )}
                                                {shoot.diffAvg !== null && (
                                                    <span className={clsx(
                                                        'text-[11px] font-mono font-bold',
                                                        shoot.diffAvg <= 0 ? 'text-emerald-400' : 'text-amber-300'
                                                    )}>
                                                        {formatDelta(shoot.diffAvg)} vs moy.
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center justify-between sm:justify-end gap-5">
                                                <div className="flex items-center gap-1.5">
                                                    {[1, 2, 3, 4, 5].map(i => {
                                                        const hit = i <= 5 - shoot.errors;
                                                        return (
                                                            <div
                                                                key={i}
                                                                className={clsx(
                                                                    'w-4 h-4 rounded-full border transition-all',
                                                                    hit
                                                                        ? 'bg-white border-emerald-400 shadow-[0_0_8px_rgba(255,255,255,0.7)]'
                                                                        : 'bg-slate-950 border-rose-500/80'
                                                                )}
                                                            />
                                                        );
                                                    })}
                                                    <span className={clsx(
                                                        'ml-1.5 font-mono text-xs font-black',
                                                        shoot.errors === 0 ? 'text-emerald-300' : 'text-rose-300'
                                                    )}>
                                                        {5 - shoot.errors}/5
                                                    </span>
                                                </div>

                                                <div className="font-mono text-lg font-black text-white min-w-[68px] text-right">
                                                    {formatClock(shoot.time)}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>
        </div>
    );
};

/* ============================================================================
 * SVG GAP CHART: CUMULATIVE TIME GAP AT EACH CHECKPOINT
 * ==========================================================================*/
const RaceGapChart = ({
    points,
    refLabel,
}: {
    points: { label: string; myMs: number; gapToRefSec: number | null; gapToAvgSec: number | null }[];
    refLabel: string;
}) => {
    const width = 880;
    const height = 250;
    const padL = 56;
    const padR = 28;
    const padT = 24;
    const padB = 38;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    const allVals = points
        .flatMap(p => [p.gapToRefSec, p.gapToAvgSec])
        .filter((v): v is number => v !== null && isFinite(v));

    if (allVals.length === 0) return null;

    const minVal = Math.min(0, ...allVals);
    const maxVal = Math.max(0, ...allVals);
    const pad = Math.max(2, (maxVal - minVal) * 0.15);
    const yMin = Math.floor(minVal - pad);
    const yMax = Math.ceil(maxVal + pad);
    const ySpan = Math.max(1, yMax - yMin);

    // Note: negative gap = AHEAD (faster, better!) -> plot HIGHER on chart so UP = gaining time!
    const getX = (i: number) =>
        points.length === 1 ? padL + plotW / 2 : padL + (i / (points.length - 1)) * plotW;
    const getY = (sec: number) => padT + ((sec - yMin) / ySpan) * plotH;

    const zeroY = getY(0);

    const refPolyline = points
        .map((p, i) => (p.gapToRefSec !== null ? `${getX(i)},${getY(p.gapToRefSec)}` : null))
        .filter(Boolean)
        .join(' ');

    const avgPolyline = points
        .map((p, i) => (p.gapToAvgSec !== null ? `${getX(i)},${getY(p.gapToAvgSec)}` : null))
        .filter(Boolean)
        .join(' ');

    return (
        <section className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 backdrop-blur-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                        <TrendingUp className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-lg sm:text-xl font-black text-white">Courbe d'Écart en Temps Réel</h2>
                        <p className="text-xs text-slate-400">
                            Au-dessus de 0.0s = en avance (plus rapide) · En dessous = en retard
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold">
                        <span className="w-3 h-1 rounded-full bg-amber-400" />
                        {refLabel}
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-cyan-300 font-bold">
                        <span className="w-3 h-1 rounded-full bg-cyan-400" />
                        vs Moy. Peloton
                    </span>
                </div>
            </div>

            <div className="w-full overflow-x-auto">
                <div className="min-w-[560px]">
                    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto select-none">
                        {/* Zero reference line */}
                        <line
                            x1={padL}
                            y1={zeroY}
                            x2={width - padR}
                            y2={zeroY}
                            stroke="rgba(255,255,255,0.28)"
                            strokeWidth="1.5"
                            strokeDasharray="5 4"
                        />
                        <text x={padL - 8} y={zeroY + 4} textAnchor="end" className="fill-slate-300 text-[11px] font-mono font-bold">
                            0.0s
                        </text>

                        {/* Top / Bottom guide labels */}
                        <text x={padL - 8} y={padT + 4} textAnchor="end" className="fill-emerald-400 text-[10px] font-mono">
                            {yMin < 0 ? `${yMin}s` : `+${yMin}s`}
                        </text>
                        <text x={padL - 8} y={padT + plotH} textAnchor="end" className="fill-rose-400 text-[10px] font-mono">
                            +{yMax}s
                        </text>

                        {/* Field Avg Curve */}
                        {avgPolyline && (
                            <polyline
                                fill="none"
                                stroke="#22d3ee"
                                strokeWidth="2.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeDasharray="6 4"
                                points={avgPolyline}
                            />
                        )}

                        {/* Winner / Ref Curve */}
                        {refPolyline && (
                            <polyline
                                fill="none"
                                stroke="#fbbf24"
                                strokeWidth="3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={refPolyline}
                            />
                        )}

                        {/* Dots & Labels */}
                        {points.map((p, i) => {
                            const x = getX(i);
                            return (
                                <g key={p.label}>
                                    <line
                                        x1={x}
                                        y1={padT}
                                        x2={x}
                                        y2={padT + plotH}
                                        stroke="rgba(255,255,255,0.05)"
                                    />
                                    {p.gapToAvgSec !== null && (
                                        <circle
                                            cx={x}
                                            cy={getY(p.gapToAvgSec)}
                                            r="3.5"
                                            fill="#22d3ee"
                                            stroke="#0f172a"
                                            strokeWidth="1.5"
                                        />
                                    )}
                                    {p.gapToRefSec !== null && (
                                        <>
                                            <circle
                                                cx={x}
                                                cy={getY(p.gapToRefSec)}
                                                r="5"
                                                fill="#fbbf24"
                                                stroke="#0f172a"
                                                strokeWidth="2"
                                            />
                                            <text
                                                x={x}
                                                y={getY(p.gapToRefSec) - 9}
                                                textAnchor="middle"
                                                className={clsx(
                                                    'text-[10px] font-mono font-bold',
                                                    p.gapToRefSec <= 0 ? 'fill-emerald-300' : 'fill-amber-200'
                                                )}
                                            >
                                                {p.gapToRefSec > 0 ? `+${p.gapToRefSec.toFixed(1)}s` : `${p.gapToRefSec.toFixed(1)}s`}
                                            </text>
                                        </>
                                    )}
                                    <text
                                        x={x}
                                        y={height - 12}
                                        textAnchor="middle"
                                        className="fill-slate-400 text-[11px] font-bold"
                                    >
                                        {p.label}
                                    </text>
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>
        </section>
    );
};
