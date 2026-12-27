import { useMemo, useState } from 'react';
import type { BiathlonEvent, Race, ShootingScore } from '../db/db';
import {
    Target,
    Crosshair,
    MapPin,
    Layers,
    TrendingUp,
    TrendingDown,
    Minus,
    AlertTriangle,
    CheckCircle2,
    Calendar,
    Sparkles,
} from 'lucide-react';
import clsx from 'clsx';
import { getShootingPosture, isIndividualLike } from '../utils/raceRules';

interface ShootBucket {
    proneHits: number;
    proneShots: number;
    standHits: number;
    standShots: number;
    races: number;
    cleanRaces: number;
    perfectStages: number;
}

const emptyBucket = (): ShootBucket => ({
    proneHits: 0,
    proneShots: 0,
    standHits: 0,
    standShots: 0,
    races: 0,
    cleanRaces: 0,
    perfectStages: 0,
});

function pct(hits: number, shots: number): number | null {
    if (shots <= 0) return null;
    return (hits / shots) * 100;
}

function isAfterBulletCutoff(dateVal: Date | string): boolean {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return false;
    const y = d.getFullYear();
    const m = d.getMonth() + 1;
    const day = d.getDate();
    if (y > 2026) return true;
    if (y < 2026) return false;
    if (m > 12) return true;
    if (m < 12) return false;
    return day >= 17;
}

const DISC_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    short_sprint: 'Sprint Court',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    short_individual: 'Individuel Court',
};

const DISC_ACCENTS: Record<string, string> = {
    sprint: 'border-blue-500/30 from-blue-950/35 via-slate-900/90 to-slate-900',
    short_sprint: 'border-sky-500/30 from-sky-950/35 via-slate-900/90 to-slate-900',
    pursuit: 'border-purple-500/30 from-purple-950/35 via-slate-900/90 to-slate-900',
    individual: 'border-emerald-500/30 from-emerald-950/35 via-slate-900/90 to-slate-900',
    short_individual: 'border-cyan-500/30 from-cyan-950/35 via-slate-900/90 to-slate-900',
};

function DeltaBadge({ athletePct, avgPct }: { athletePct: number | null; avgPct: number | null }) {
    if (athletePct === null || avgPct === null) return null;
    const diff = athletePct - avgPct;
    const isUp = diff >= 0.5;
    const isDown = diff <= -0.5;
    return (
        <span
            className={clsx(
                'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black border',
                isUp
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : isDown
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                        : 'bg-slate-700/50 text-slate-300 border-white/10'
            )}
            title={`Moyenne générale du circuit : ${avgPct.toFixed(1)}%`}
        >
            {isUp ? (
                <TrendingUp className="w-3 h-3" />
            ) : isDown ? (
                <TrendingDown className="w-3 h-3" />
            ) : (
                <Minus className="w-3 h-3" />
            )}
            <span>
                {diff >= 0 ? '+' : ''}
                {diff.toFixed(1)}% {isUp ? 'au-dessus' : isDown ? 'en dessous' : 'dans la moy.'}
            </span>
        </span>
    );
}

function ComparisonBar({
    label,
    athletePct,
    avgPct,
    hits,
    shots,
    barColor,
}: {
    label: string;
    athletePct: number | null;
    avgPct: number | null;
    hits: number;
    shots: number;
    barColor: string;
}) {
    if (athletePct === null) {
        return (
            <div className="space-y-1 opacity-50">
                <div className="flex justify-between text-xs text-slate-400">
                    <span>{label}</span>
                    <span>—</span>
                </div>
            </div>
        );
    }
    const diff = avgPct !== null ? athletePct - avgPct : null;

    return (
        <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-300">{label}</span>
                <div className="flex items-center gap-2 font-mono">
                    <span className="text-white font-black">{athletePct.toFixed(1)}%</span>
                    <span className="text-slate-500">({hits}/{shots})</span>
                    {diff !== null && (
                        <span
                            className={clsx(
                                'text-[11px] font-bold',
                                diff >= 0.5 ? 'text-emerald-400' : diff <= -0.5 ? 'text-rose-400' : 'text-slate-400'
                            )}
                        >
                            {diff >= 0 ? '+' : ''}
                            {diff.toFixed(1)}%
                        </span>
                    )}
                </div>
            </div>

            <div className="relative h-2.5 rounded-full bg-slate-800/90 overflow-visible">
                <div
                    className={clsx('h-full rounded-full bg-gradient-to-r transition-all duration-500', barColor)}
                    style={{ width: `${Math.min(100, Math.max(2, athletePct))}%` }}
                />
                {avgPct !== null && (
                    <div
                        className="absolute top-1/2 -translate-y-1/2 w-[2.5px] h-4 bg-white rounded-full shadow-[0_0_6px_rgba(255,255,255,0.9)]"
                        style={{ left: `${Math.min(99, Math.max(1, avgPct))}%` }}
                        title={`Moyenne générale : ${avgPct.toFixed(1)}%`}
                    />
                )}
            </div>
            {avgPct !== null && (
                <div className="text-[10px] text-slate-500 text-right font-mono">
                    Moyenne générale : <span className="text-slate-300 font-bold">{avgPct.toFixed(1)}%</span>
                </div>
            )}
        </div>
    );
}

export const CompetitorShootingAnalysis = ({
    compId,
    competitorName,
    allEvents,
    allRaces,
}: {
    compId: number;
    competitorName: string;
    allEvents: BiathlonEvent[];
    allRaces: Race[];
}) => {
    const [bulletStance, setBulletStance] = useState<'all' | 'prone' | 'stand'>('all');

    const analysis = useMemo(() => {
        const eventMap = new Map<number, BiathlonEvent>();
        allEvents.forEach(ev => {
            if (ev.id !== undefined) eventMap.set(ev.id, ev);
        });

        const athleteGlobal = emptyBucket();
        const circuitGlobal = emptyBucket();

        const athleteByLoc = new Map<string, ShootBucket>();
        const circuitByLoc = new Map<string, ShootBucket>();

        const athleteByDisc = new Map<string, ShootBucket>();
        const circuitByDisc = new Map<string, ShootBucket>();

        const athleteByYear = new Map<number, ShootBucket>();

        // Bullet-by-bullet stats (strictly >= 17/12/2026 AND targets array of length 5)
        const bulletStats = {
            all: Array.from({ length: 5 }, () => ({ hits: 0, shots: 0 })),
            prone: Array.from({ length: 5 }, () => ({ hits: 0, shots: 0 })),
            stand: Array.from({ length: 5 }, () => ({ hits: 0, shots: 0 })),
            racesCount: 0,
            stagesCount: 0,
        };

        const addToBucket = (
            bucket: ShootBucket,
            pHits: number,
            pShots: number,
            sHits: number,
            sShots: number,
            isClean: boolean,
            perfStages: number
        ) => {
            bucket.proneHits += pHits;
            bucket.proneShots += pShots;
            bucket.standHits += sHits;
            bucket.standShots += sShots;
            bucket.races += 1;
            if (isClean) bucket.cleanRaces += 1;
            bucket.perfectStages += perfStages;
        };

        const getMapBucket = <K,>(map: Map<K, ShootBucket>, key: K): ShootBucket => {
            let b = map.get(key);
            if (!b) {
                b = emptyBucket();
                map.set(key, b);
            }
            return b;
        };

        for (const r of allRaces) {
            if (r.totalTime === undefined || r.totalTime <= 0) continue;
            const ev = eventMap.get(r.eventId);
            if (!ev || ev.type === 'relay') continue;

            const isInd = isIndividualLike(ev.type);
            const stages: { score?: ShootingScore; stance: 'prone' | 'stand' }[] = isInd
                ? [
                      { score: r.shooting1, stance: getShootingPosture(ev, 1) },
                      { score: r.shooting2, stance: getShootingPosture(ev, 2) },
                      { score: r.shooting3, stance: getShootingPosture(ev, 3) },
                      { score: r.shooting4, stance: getShootingPosture(ev, 4) },
                  ]
                : [
                      { score: r.shooting1, stance: getShootingPosture(ev, 1) },
                      { score: r.shooting2, stance: getShootingPosture(ev, 2) },
                  ];

            let pHits = 0, pShots = 0, sHits = 0, sShots = 0, errTotal = 0, perfStages = 0;
            stages.forEach(({ score, stance }) => {
                if (!score) return;
                const err = Math.max(0, Math.min(5, score.errors || 0));
                const h = 5 - err;
                errTotal += err;
                if (err === 0) perfStages += 1;
                if (stance === 'prone') {
                    pHits += h;
                    pShots += 5;
                } else {
                    sHits += h;
                    sShots += 5;
                }
            });

            if (pShots + sShots === 0) continue;
            const isClean = errTotal === 0;
            const loc = ev.location || 'Feucherolles';
            const disc = ev.type || 'sprint';
            const year = new Date(ev.date).getFullYear();

            // Always accumulate circuit-wide averages (all athletes, all-time)
            addToBucket(circuitGlobal, pHits, pShots, sHits, sShots, isClean, perfStages);
            addToBucket(getMapBucket(circuitByLoc, loc), pHits, pShots, sHits, sShots, isClean, perfStages);
            addToBucket(getMapBucket(circuitByDisc, disc), pHits, pShots, sHits, sShots, isClean, perfStages);

            // Accumulate this athlete's stats
            if (r.competitorId === compId) {
                addToBucket(athleteGlobal, pHits, pShots, sHits, sShots, isClean, perfStages);
                addToBucket(getMapBucket(athleteByLoc, loc), pHits, pShots, sHits, sShots, isClean, perfStages);
                addToBucket(getMapBucket(athleteByDisc, disc), pHits, pShots, sHits, sShots, isClean, perfStages);
                if (!isNaN(year)) {
                    addToBucket(getMapBucket(athleteByYear, year), pHits, pShots, sHits, sShots, isClean, perfStages);
                }

                // Bullet-by-bullet stats ONLY for events >= 17/12/2026 with exact targets[]
                if (isAfterBulletCutoff(ev.date)) {
                    let countedRace = false;
                    stages.forEach(({ score, stance }) => {
                        if (score?.targets && score.targets.length === 5) {
                            countedRace = true;
                            bulletStats.stagesCount += 1;
                            score.targets.forEach((isHit, idx) => {
                                bulletStats.all[idx].shots += 1;
                                if (isHit) bulletStats.all[idx].hits += 1;
                                bulletStats[stance][idx].shots += 1;
                                if (isHit) bulletStats[stance][idx].hits += 1;
                            });
                        }
                    });
                    if (countedRace) bulletStats.racesCount += 1;
                }
            }
        }

        const locations = Array.from(athleteByLoc.entries())
            .map(([loc, ath]) => ({
                location: loc,
                athlete: ath,
                circuit: circuitByLoc.get(loc) || emptyBucket(),
            }))
            .sort((a, b) => b.athlete.races - a.athlete.races);

        const discOrder = ['sprint', 'short_sprint', 'pursuit', 'individual', 'short_individual'];
        const disciplines = Array.from(athleteByDisc.entries())
            .map(([disc, ath]) => ({
                disc,
                label: DISC_LABELS[disc] || disc,
                athlete: ath,
                circuit: circuitByDisc.get(disc) || emptyBucket(),
            }))
            .sort((a, b) => discOrder.indexOf(a.disc) - discOrder.indexOf(b.disc));

        const years = Array.from(athleteByYear.entries())
            .map(([year, ath]) => ({ year, athlete: ath }))
            .sort((a, b) => b.year - a.year);

        return {
            athleteGlobal,
            circuitGlobal,
            locations,
            disciplines,
            years,
            bulletStats,
        };
    }, [compId, allEvents, allRaces]);

    const athTotalHits = analysis.athleteGlobal.proneHits + analysis.athleteGlobal.standHits;
    const athTotalShots = analysis.athleteGlobal.proneShots + analysis.athleteGlobal.standShots;
    const cirTotalHits = analysis.circuitGlobal.proneHits + analysis.circuitGlobal.standHits;
    const cirTotalShots = analysis.circuitGlobal.proneShots + analysis.circuitGlobal.standShots;

    const athGlobalPct = pct(athTotalHits, athTotalShots);
    const cirGlobalPct = pct(cirTotalHits, cirTotalShots);
    const athPronePct = pct(analysis.athleteGlobal.proneHits, analysis.athleteGlobal.proneShots);
    const cirPronePct = pct(analysis.circuitGlobal.proneHits, analysis.circuitGlobal.proneShots);
    const athStandPct = pct(analysis.athleteGlobal.standHits, analysis.athleteGlobal.standShots);
    const cirStandPct = pct(analysis.circuitGlobal.standHits, analysis.circuitGlobal.standShots);

    // Active bullet array for selected stance
    const activeBullets = analysis.bulletStats[bulletStance];
    const hasBulletData = activeBullets.some(b => b.shots > 0);
    const bulletMetrics = activeBullets.map((b, idx) => {
        const hitPct = b.shots > 0 ? (b.hits / b.shots) * 100 : 0;
        const misses = b.shots - b.hits;
        const missPct = b.shots > 0 ? (misses / b.shots) * 100 : 0;
        return { num: idx + 1, hits: b.hits, misses, shots: b.shots, hitPct, missPct };
    });
    const worstBullet = hasBulletData
        ? [...bulletMetrics].sort((a, b) => a.hitPct - b.hitPct || b.misses - a.misses)[0]
        : null;
    const bestBullet = hasBulletData
        ? [...bulletMetrics].sort((a, b) => b.hitPct - a.hitPct || b.hits - a.hits)[0]
        : null;

    if (athTotalShots === 0) {
        return (
            <div className="glass-panel p-10 rounded-3xl border border-white/10 text-center space-y-3">
                <Target className="w-12 h-12 text-slate-500 mx-auto" />
                <h2 className="text-xl font-black text-white">Aucune statistique de tir disponible</h2>
                <p className="text-sm text-slate-400">
                    Cet athlète n&apos;a pas encore de tirs enregistrés sur des courses individuelles.
                </p>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {/* 1. GLOBAL SHOOTING KPI CARDS (ALL-TIME) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="glass-panel p-5 rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-emerald-950/35 via-slate-900/90 to-slate-900 space-y-2">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-emerald-300">
                        <span className="inline-flex items-center gap-1.5">
                            <Target className="w-4 h-4" /> Tir Global
                        </span>
                        <span className="text-slate-400 font-mono">{athTotalHits}/{athTotalShots}</span>
                    </div>
                    <div className="text-4xl font-black font-mono text-white">
                        {athGlobalPct !== null ? `${athGlobalPct.toFixed(1)}%` : '-'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                        <DeltaBadge athletePct={athGlobalPct} avgPct={cirGlobalPct} />
                    </div>
                    {cirGlobalPct !== null && (
                        <div className="text-[11px] text-slate-400">
                            Moyenne circuit : <span className="font-mono font-bold text-slate-200">{cirGlobalPct.toFixed(1)}%</span>
                        </div>
                    )}
                </div>

                <div className="glass-panel p-5 rounded-3xl border border-teal-500/25 bg-gradient-to-br from-teal-950/35 via-slate-900/90 to-slate-900 space-y-2">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-teal-300">
                        <span>Tir Couché</span>
                        <span className="text-slate-400 font-mono">
                            {analysis.athleteGlobal.proneHits}/{analysis.athleteGlobal.proneShots}
                        </span>
                    </div>
                    <div className="text-4xl font-black font-mono text-white">
                        {athPronePct !== null ? `${athPronePct.toFixed(1)}%` : '-'}
                    </div>
                    <div className="pt-1">
                        <DeltaBadge athletePct={athPronePct} avgPct={cirPronePct} />
                    </div>
                    {cirPronePct !== null && (
                        <div className="text-[11px] text-slate-400">
                            Moyenne couché : <span className="font-mono font-bold text-slate-200">{cirPronePct.toFixed(1)}%</span>
                        </div>
                    )}
                </div>

                <div className="glass-panel p-5 rounded-3xl border border-blue-500/25 bg-gradient-to-br from-blue-950/35 via-slate-900/90 to-slate-900 space-y-2">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-blue-300">
                        <span>Tir Debout</span>
                        <span className="text-slate-400 font-mono">
                            {analysis.athleteGlobal.standHits}/{analysis.athleteGlobal.standShots}
                        </span>
                    </div>
                    <div className="text-4xl font-black font-mono text-white">
                        {athStandPct !== null ? `${athStandPct.toFixed(1)}%` : '-'}
                    </div>
                    <div className="pt-1">
                        <DeltaBadge athletePct={athStandPct} avgPct={cirStandPct} />
                    </div>
                    {cirStandPct !== null && (
                        <div className="text-[11px] text-slate-400">
                            Moyenne debout : <span className="font-mono font-bold text-slate-200">{cirStandPct.toFixed(1)}%</span>
                        </div>
                    )}
                </div>

                <div className="glass-panel p-5 rounded-3xl border border-amber-500/25 bg-gradient-to-br from-amber-950/30 via-slate-900/90 to-slate-900 space-y-2">
                    <div className="flex items-center justify-between text-xs font-black uppercase tracking-wider text-amber-300">
                        <span className="inline-flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4" /> Tirs Parfaits
                        </span>
                        <span className="text-slate-400 font-mono">{analysis.athleteGlobal.races} courses</span>
                    </div>
                    <div className="text-4xl font-black font-mono text-white">
                        {analysis.athleteGlobal.perfectStages}
                        <span className="text-base font-bold text-amber-300 ml-1.5">× 5/5</span>
                    </div>
                    <div className="text-xs text-slate-300 pt-1">
                        <span className="font-black text-emerald-300">{analysis.athleteGlobal.cleanRaces}</span> sans-faute complet{analysis.athleteGlobal.cleanRaces > 1 ? 's' : ''} (0 erreur)
                    </div>
                </div>
            </div>

            {/* 2. BULLET-BY-BULLET ANALYSIS (TARGETS 1 TO 5 — STRICTLY FROM 17/12/2026) */}
            <section className="glass-panel p-6 sm:p-7 rounded-3xl border border-rose-500/25 bg-gradient-to-br from-slate-900/95 via-rose-950/15 to-slate-900 space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-400/35 text-rose-300 text-[11px] font-black uppercase tracking-widest mb-2">
                            <Crosshair className="w-3.5 h-3.5" />
                            <span>Analyse Balle par Balle • Depuis le 17/12/2026</span>
                        </div>
                        <h2 className="text-2xl font-black text-white">
                            Quelle cible {competitorName.split(' ')[0]} rate-t-il le plus ?
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">
                            Calculé uniquement sur les courses enregistrées à partir du 17/12/2026 avec suivi précis des 5 cibles ({analysis.bulletStats.racesCount} course{analysis.bulletStats.racesCount > 1 ? 's' : ''}, {analysis.bulletStats.stagesCount} tapis).
                        </p>
                    </div>

                    <div className="flex bg-slate-950/80 p-1 rounded-xl border border-white/10 w-fit shrink-0">
                        {(
                            [
                                { id: 'all', label: 'Global' },
                                { id: 'prone', label: 'Couché' },
                                { id: 'stand', label: 'Debout' },
                            ] as const
                        ).map(opt => (
                            <button
                                key={opt.id}
                                type="button"
                                onClick={() => setBulletStance(opt.id)}
                                className={clsx(
                                    'px-3.5 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer',
                                    bulletStance === opt.id
                                        ? opt.id === 'prone'
                                            ? 'bg-emerald-500 text-slate-950'
                                            : opt.id === 'stand'
                                                ? 'bg-blue-500 text-white'
                                                : 'bg-white text-slate-950'
                                        : 'text-slate-400 hover:text-white'
                                )}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>
                </div>

                {!hasBulletData ? (
                    <div className="p-6 rounded-2xl bg-slate-950/60 border border-white/10 text-center space-y-2">
                        <Crosshair className="w-9 h-9 text-slate-500 mx-auto" />
                        <div className="font-bold text-slate-200 text-sm">
                            Aucune donnée balle par balle disponible depuis le 17/12/2026
                        </div>
                        <p className="text-xs text-slate-400 max-w-lg mx-auto">
                            Les courses antérieures au 17/12/2026 n&apos;enregistraient pas le numéro exact de la cible ratée. Dès qu&apos;une nouvelle course sera chronométrée ou saisie avec les 5 cibles cliquables, la heatmap des balles 1 à 5 s&apos;affichera automatiquement ici !
                        </p>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {/* 5-Target Visual Biathlon Rack */}
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
                            {bulletMetrics.map(b => {
                                const isWorst = worstBullet && worstBullet.num === b.num && b.misses > 0;
                                const isBest = bestBullet && bestBullet.num === b.num && b.hits > 0;
                                const ringClass =
                                    b.hitPct >= 85
                                        ? 'border-emerald-400 bg-emerald-500/15 text-emerald-200 shadow-[0_0_20px_rgba(52,211,153,0.28)]'
                                        : b.hitPct >= 70
                                            ? 'border-cyan-400 bg-cyan-500/15 text-cyan-200 shadow-[0_0_16px_rgba(34,211,238,0.2)]'
                                            : b.hitPct >= 55
                                                ? 'border-amber-400 bg-amber-500/15 text-amber-200 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
                                                : 'border-rose-500 bg-rose-500/20 text-rose-200 shadow-[0_0_20px_rgba(244,63,94,0.35)]';

                                return (
                                    <div
                                        key={b.num}
                                        className={clsx(
                                            'p-4 rounded-2xl bg-slate-950/70 border flex flex-col items-center text-center gap-3 relative',
                                            isWorst ? 'border-rose-500/60' : isBest ? 'border-emerald-400/50' : 'border-white/10'
                                        )}
                                    >
                                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                                            Cible n°{b.num}
                                        </span>

                                        <div
                                            className={clsx(
                                                'w-20 h-20 rounded-full border-[3px] flex flex-col items-center justify-center',
                                                ringClass
                                            )}
                                        >
                                            <span className="text-xl font-black font-mono text-white">
                                                {b.hitPct.toFixed(0)}%
                                            </span>
                                            <span className="text-[10px] font-bold opacity-85">réussite</span>
                                        </div>

                                        <div className="w-full space-y-1">
                                            <div className="text-xs font-mono">
                                                <span className="text-rose-400 font-black">{b.misses} ratée{b.misses > 1 ? 's' : ''}</span>
                                                <span className="text-slate-500"> / {b.shots}</span>
                                            </div>
                                            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                                                <div
                                                    className="h-full bg-gradient-to-r from-rose-500 to-red-400"
                                                    style={{ width: `${Math.min(100, b.missPct)}%` }}
                                                />
                                            </div>
                                            <div className="text-[10px] text-slate-500 font-mono">
                                                {b.missPct.toFixed(0)}% d&apos;échec
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* Insights: Weakest & Strongest Bullet */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {worstBullet && worstBullet.misses > 0 && (
                                <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3">
                                    <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                                    <div className="text-xs space-y-0.5">
                                        <div className="font-black text-rose-300 uppercase tracking-wider">
                                            Balle la plus ratée : Cible n°{worstBullet.num}
                                        </div>
                                        <p className="text-slate-200">
                                            <strong>{worstBullet.misses} faute{worstBullet.misses > 1 ? 's' : ''}</strong> sur {worstBullet.shots} tir{worstBullet.shots > 1 ? 's' : ''} ({worstBullet.missPct.toFixed(0)}% d&apos;échec).
                                            {worstBullet.num === 5 && ' Attention au fameux syndrome de la 5e balle !'}
                                            {worstBullet.num === 1 && ' La mise en rythme sur la 1re balle est décisive !'}
                                        </p>
                                    </div>
                                </div>
                            )}
                            {bestBullet && (
                                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-3">
                                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                                    <div className="text-xs space-y-0.5">
                                        <div className="font-black text-emerald-300 uppercase tracking-wider">
                                            Balle la plus fiable : Cible n°{bestBullet.num}
                                        </div>
                                        <p className="text-slate-200">
                                            <strong>{bestBullet.hitPct.toFixed(0)}%</strong> de réussite ({bestBullet.hits}/{bestBullet.shots} blanchies).
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </section>

            {/* 3. SHOOTING ACCURACY BY LOCATION (PRONE & STANDING + CIRCUIT AVERAGE COMPARISON, ALL-TIME) */}
            <section className="space-y-4">
                <div className="flex items-center gap-3">
                    <MapPin className="w-6 h-6 text-cyan-400" />
                    <div>
                        <h2 className="text-2xl font-black text-white">Précision par Lieu (Couché & Debout)</h2>
                        <p className="text-xs text-slate-400">
                            Toutes courses confondues · Repère blanc = moyenne générale de tous les athlètes sur ce site
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {analysis.locations.map(({ location, athlete, circuit }) => {
                        const aTotH = athlete.proneHits + athlete.standHits;
                        const aTotS = athlete.proneShots + athlete.standShots;
                        const cTotH = circuit.proneHits + circuit.standHits;
                        const cTotS = circuit.proneShots + circuit.standShots;
                        const aGlob = pct(aTotH, aTotS);
                        const cGlob = pct(cTotH, cTotS);

                        return (
                            <div
                                key={location}
                                className="glass-panel p-5 rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900/90 via-cyan-950/15 to-slate-900 space-y-4"
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <h3 className="text-lg font-black text-white flex items-center gap-1.5">
                                            <MapPin className="w-4 h-4 text-cyan-400" />
                                            <span>{location}</span>
                                        </h3>
                                        <div className="text-xs text-slate-400">
                                            {athlete.races} course{athlete.races > 1 ? 's' : ''} · {aTotH}/{aTotS} cibles
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-2xl font-black font-mono text-white">
                                            {aGlob !== null ? `${aGlob.toFixed(1)}%` : '-'}
                                        </div>
                                        <DeltaBadge athletePct={aGlob} avgPct={cGlob} />
                                    </div>
                                </div>

                                <div className="space-y-3 pt-3 border-t border-white/10">
                                    <ComparisonBar
                                        label="Tir Couché"
                                        athletePct={pct(athlete.proneHits, athlete.proneShots)}
                                        avgPct={pct(circuit.proneHits, circuit.proneShots)}
                                        hits={athlete.proneHits}
                                        shots={athlete.proneShots}
                                        barColor="from-emerald-500 to-teal-400"
                                    />
                                    <ComparisonBar
                                        label="Tir Debout"
                                        athletePct={pct(athlete.standHits, athlete.standShots)}
                                        avgPct={pct(circuit.standHits, circuit.standShots)}
                                        hits={athlete.standHits}
                                        shots={athlete.standShots}
                                        barColor="from-blue-500 to-cyan-400"
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* 4. SHOOTING ACCURACY BY DISCIPLINE (SPRINT / PURSUIT / INDIVIDUAL — PRONE & STANDING, ALL-TIME) */}
            <section className="space-y-4">
                <div className="flex items-center gap-3">
                    <Layers className="w-6 h-6 text-purple-400" />
                    <div>
                        <h2 className="text-2xl font-black text-white">Précision par Type d&apos;Épreuve</h2>
                        <p className="text-xs text-slate-400">
                            Couché & Debout comparés à la moyenne générale de chaque discipline (toutes courses depuis toujours)
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {analysis.disciplines.map(({ disc, label, athlete, circuit }) => {
                        const aTotH = athlete.proneHits + athlete.standHits;
                        const aTotS = athlete.proneShots + athlete.standShots;
                        const cTotH = circuit.proneHits + circuit.standHits;
                        const cTotS = circuit.proneShots + circuit.standShots;
                        const aGlob = pct(aTotH, aTotS);
                        const cGlob = pct(cTotH, cTotS);

                        return (
                            <div
                                key={disc}
                                className={clsx(
                                    'glass-panel p-5 rounded-3xl border bg-gradient-to-br space-y-4',
                                    DISC_ACCENTS[disc] || 'border-white/10 from-slate-900 to-slate-950'
                                )}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <h3 className="text-lg font-black text-white">{label}</h3>
                                        <div className="text-xs text-slate-400">
                                            {athlete.races} course{athlete.races > 1 ? 's' : ''} · {athlete.cleanRaces} sans-faute
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-2xl font-black font-mono text-white">
                                            {aGlob !== null ? `${aGlob.toFixed(1)}%` : '-'}
                                        </div>
                                        <DeltaBadge athletePct={aGlob} avgPct={cGlob} />
                                    </div>
                                </div>

                                <div className="space-y-3 pt-3 border-t border-white/10">
                                    <ComparisonBar
                                        label="Tir Couché"
                                        athletePct={pct(athlete.proneHits, athlete.proneShots)}
                                        avgPct={pct(circuit.proneHits, circuit.proneShots)}
                                        hits={athlete.proneHits}
                                        shots={athlete.proneShots}
                                        barColor="from-emerald-500 to-teal-400"
                                    />
                                    <ComparisonBar
                                        label="Tir Debout"
                                        athletePct={pct(athlete.standHits, athlete.standShots)}
                                        avgPct={pct(circuit.standHits, circuit.standShots)}
                                        hits={athlete.standHits}
                                        shots={athlete.standShots}
                                        barColor="from-blue-500 to-indigo-400"
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* 5. YEAR-BY-YEAR EVOLUTION */}
            {analysis.years.length > 1 && (
                <section className="glass-panel p-6 rounded-3xl border border-white/10 space-y-4">
                    <div className="flex items-center gap-2.5">
                        <Calendar className="w-5 h-5 text-amber-400" />
                        <h3 className="text-lg font-black text-white">Évolution du Tir par Saison</h3>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead className="bg-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                                <tr>
                                    <th className="p-3">Saison</th>
                                    <th className="p-3 text-center">Courses</th>
                                    <th className="p-3 text-right">Global</th>
                                    <th className="p-3 text-right">Couché</th>
                                    <th className="p-3 text-right">Debout</th>
                                    <th className="p-3 text-right">5/5 Parfaits</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 font-mono">
                                {analysis.years.map(({ year, athlete }) => {
                                    const g = pct(athlete.proneHits + athlete.standHits, athlete.proneShots + athlete.standShots);
                                    const pr = pct(athlete.proneHits, athlete.proneShots);
                                    const st = pct(athlete.standHits, athlete.standShots);
                                    return (
                                        <tr key={year} className="hover:bg-white/5">
                                            <td className="p-3 font-black text-white">{year}</td>
                                            <td className="p-3 text-center text-slate-400">{athlete.races}</td>
                                            <td className="p-3 text-right font-black text-white">{g !== null ? `${g.toFixed(1)}%` : '-'}</td>
                                            <td className="p-3 text-right font-bold text-emerald-300">{pr !== null ? `${pr.toFixed(1)}%` : '-'}</td>
                                            <td className="p-3 text-right font-bold text-blue-300">{st !== null ? `${st.toFixed(1)}%` : '-'}</td>
                                            <td className="p-3 text-right font-bold text-amber-300">{athlete.perfectStages}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}
        </div>
    );
};

