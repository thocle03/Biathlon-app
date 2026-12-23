import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import clsx from 'clsx';
import {
    Trophy,
    Sparkles,
    Crown,
    Medal,
    Target,
    Zap,
    MapPin,
    Calendar,
    ChevronRight,
    X,
    Timer,
    Mountain,
    Waves,
    Trees,
} from 'lucide-react';
import type { BiathlonEvent, Race } from '../db/db';
import type { CompetitorGlobeStats, GlobeAward } from '../utils/globes';
import type { CompetitorBibSummary } from '../utils/bibs';
import { getFirstName } from '../utils/formatName';
import {
    CrystalGlobeSvg,
    LocationVictoryTrophySvg,
    PodiumMedalSvg,
    SpecialTrophySvg,
    type CrystalGlobeVariant,
} from './TrophyArtworks';
import { GlobeConquestModal } from '../pages/CrystalGlobes';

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

interface ActiveSiteRecordItem {
    id: string;
    kind: 'course' | 'ski' | 'lap';
    label: string;
    location: string;
    discipline: string;
    timeMs: number;
    eventId: number;
    eventName: string;
    year: number;
}

const DISC_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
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

function getLocationMeta(loc: string) {
    const low = (loc || '').toLowerCase();
    if (low.includes('meribel') || low.includes('méribel')) {
        return {
            subtitle: 'Sommet Alpin · Montagne & Altitude',
            accent: 'text-sky-300',
            border: 'border-sky-400/30',
            shelfGlow: 'from-sky-400/35 via-cyan-300/20 to-transparent',
            badgeBg: 'bg-sky-500/15 border-sky-400/35 text-sky-200',
            Icon: Mountain,
        };
    }
    if (low.includes('home')) {
        return {
            subtitle: 'Côte & Dunes · Mer & Vent',
            accent: 'text-teal-300',
            border: 'border-teal-400/30',
            shelfGlow: 'from-teal-400/35 via-amber-300/20 to-transparent',
            badgeBg: 'bg-teal-500/15 border-teal-400/35 text-teal-200',
            Icon: Waves,
        };
    }
    return {
        subtitle: 'Plaine & Forêt · Terre Historique',
        accent: 'text-amber-300',
        border: 'border-amber-400/30',
        shelfGlow: 'from-amber-400/35 via-emerald-300/20 to-transparent',
        badgeBg: 'bg-amber-500/15 border-amber-400/35 text-amber-200',
        Icon: Trees,
    };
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
    const [siteFilter, setSiteFilter] = useState<string>('all');
    const [medalFilter, setMedalFilter] = useState<'all' | 1 | 2 | 3>('all');
    const [inspectedGlobe, setInspectedGlobe] = useState<GlobeAward | null>(null);
    const [inspectedVictory, setInspectedVictory] = useState<VictoryTrophyItem | null>(null);

    const {
        victories,
        medals,
        cleanShoots,
        activeRecords,
        locations,
    } = useMemo(() => {
        const victoriesList: VictoryTrophyItem[] = [];
        const medalsList: PodiumMedalItem[] = [];
        const cleanList: CleanShootItem[] = [];
        const locSet = new Set<string>();

        // Track best all-time records per (location, discipline)
        const bestCourse = new Map<string, { time: number; compId: number; eventId: number; eventName: string; year: number; loc: string; disc: string }>();
        const bestSki = new Map<string, { time: number; compId: number; eventId: number; eventName: string; year: number; loc: string; disc: string }>();
        const bestLap = new Map<string, { time: number; compId: number; eventId: number; eventName: string; year: number; loc: string; disc: string }>();

        for (const ev of allEvents) {
            if (ev.id === undefined) continue;
            const loc = ev.location || 'Feucherolles';
            const disc = ev.type || 'sprint';
            const isRelay = disc === 'relay';
            const isIndiv = disc === 'individual';
            const totalShots = isIndiv ? 20 : 10;
            const expectedLaps = isIndiv ? 5 : 3;
            const evDate = new Date(ev.date);
            const yr = evDate.getFullYear();

            const evRaces = allRaces
                .filter(r => r.eventId === ev.id && r.totalTime && r.totalTime > 0)
                .sort((a, b) => (a.totalTime || 0) - (b.totalTime || 0));

            if (evRaces.length === 0) continue;

            evRaces.forEach((r, idx) => {
                const rank = isRelay && r.rank ? r.rank : idx + 1;

                // Track global active site records (non-relay)
                if (!isRelay && r.totalTime && r.totalTime > 0) {
                    const key = `${loc}___${disc}`;
                    const curC = bestCourse.get(key);
                    if (!curC || r.totalTime < curC.time) {
                        bestCourse.set(key, { time: r.totalTime, compId: r.competitorId, eventId: ev.id!, eventName: ev.name, year: yr, loc, disc });
                    }
                    const laps = extractRaceLaps(r, isIndiv);
                    if (laps.length === expectedLaps) {
                        const skiTot = laps.reduce((a, b) => a + b, 0);
                        const curS = bestSki.get(key);
                        if (!curS || skiTot < curS.time) {
                            bestSki.set(key, { time: skiTot, compId: r.competitorId, eventId: ev.id!, eventName: ev.name, year: yr, loc, disc });
                        }
                    }
                    if (laps.length > 0) {
                        const fastest = Math.min(...laps);
                        const curL = bestLap.get(loc);
                        if (!curL || fastest < curL.time) {
                            bestLap.set(loc, { time: fastest, compId: r.competitorId, eventId: ev.id!, eventName: ev.name, year: yr, loc, disc });
                        }
                    }
                }

                if (r.competitorId !== compId) return;
                locSet.add(loc);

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

        const recordsList: ActiveSiteRecordItem[] = [];
        for (const [k, rec] of bestCourse) {
            if (rec.compId === compId) {
                recordsList.push({
                    id: `course-${k}`,
                    kind: 'course',
                    label: `Record ${DISC_LABELS[rec.disc] || rec.disc}`,
                    location: rec.loc,
                    discipline: rec.disc,
                    timeMs: rec.time,
                    eventId: rec.eventId,
                    eventName: rec.eventName,
                    year: rec.year,
                });
            }
        }
        for (const [k, rec] of bestSki) {
            if (rec.compId === compId) {
                recordsList.push({
                    id: `ski-${k}`,
                    kind: 'ski',
                    label: `Record Ski (${DISC_LABELS[rec.disc] || rec.disc})`,
                    location: rec.loc,
                    discipline: rec.disc,
                    timeMs: rec.time,
                    eventId: rec.eventId,
                    eventName: rec.eventName,
                    year: rec.year,
                });
            }
        }
        for (const [loc, rec] of bestLap) {
            if (rec.compId === compId) {
                recordsList.push({
                    id: `lap-${loc}`,
                    kind: 'lap',
                    label: `Record du Tour`,
                    location: loc,
                    discipline: rec.disc,
                    timeMs: rec.time,
                    eventId: rec.eventId,
                    eventName: rec.eventName,
                    year: rec.year,
                });
            }
        }

        victoriesList.sort((a, b) => b.date.getTime() - a.date.getTime());
        medalsList.sort((a, b) => a.rank - b.rank || b.date.getTime() - a.date.getTime());
        cleanList.sort((a, b) => b.totalShots - a.totalShots || b.date.getTime() - a.date.getTime());

        return {
            victories: victoriesList,
            medals: medalsList,
            cleanShoots: cleanList,
            activeRecords: recordsList,
            locations: Array.from(locSet).sort(),
        };
    }, [compId, allEvents, allRaces]);

    const wonGlobes = useMemo(() => {
        const list = globeStats?.wonGlobes || [];
        return [...list].sort((a, b) => {
            if (a.type !== b.type) return a.type === 'gros' ? -1 : 1;
            return b.year - a.year;
        });
    }, [globeStats]);

    const filteredVictories = useMemo(
        () => (siteFilter === 'all' ? victories : victories.filter(v => v.location === siteFilter)),
        [victories, siteFilter]
    );

    const victoriesByLocation = useMemo(() => {
        const map = new Map<string, VictoryTrophyItem[]>();
        for (const v of filteredVictories) {
            const arr = map.get(v.location) || [];
            arr.push(v);
            map.set(v.location, arr);
        }
        return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length);
    }, [filteredVictories]);

    const filteredMedals = useMemo(() => {
        return medals
            .filter(m => siteFilter === 'all' || m.location === siteFilter)
            .filter(m => medalFilter === 'all' || m.rank === medalFilter);
    }, [medals, siteFilter, medalFilter]);

    const goldCount = medals.filter(m => m.rank === 1).length;
    const silverCount = medals.filter(m => m.rank === 2).length;
    const bronzeCount = medals.filter(m => m.rank === 3).length;

    const totalPieces =
        wonGlobes.length +
        victories.length +
        medals.length +
        cleanShoots.length +
        activeRecords.length +
        (bibTotals?.yellowBibRaces ? 1 : 0) +
        (bibTotals?.violetBibRaces ? 1 : 0) +
        (bibTotals?.totalRedBibRaces ? 1 : 0);

    return (
        <div className="space-y-8">
            {/* Museum Cabinet Hero */}
            <div className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-slate-950 via-amber-950/25 to-slate-900 p-6 sm:p-8 shadow-2xl">
                <div className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-[28rem] h-44 rounded-full bg-amber-400/15 blur-3xl" />
                <div className="pointer-events-none absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />

                <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-xs font-black uppercase tracking-wider mb-2.5">
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Salle des Trophées Personnelle</span>
                        </div>
                        <h2 className="text-2xl sm:text-3xl font-black text-white">
                            Vitrine à Trophées de <span className="text-amber-300">{getFirstName(competitorName)}</span>
                        </h2>
                        <p className="text-slate-400 text-xs sm:text-sm mt-1">
                            Chaque globe, coupe de victoire sculptée selon le lieu, médaille de podium, cible sans-faute et record absolu exposé sur étagères lumineuses.
                        </p>
                    </div>

                    {/* Site Filter */}
                    {locations.length > 1 && (
                        <div className="flex flex-wrap items-center gap-1.5 bg-slate-950/75 p-1.5 rounded-2xl border border-white/10 self-start">
                            <button
                                type="button"
                                onClick={() => setSiteFilter('all')}
                                className={clsx(
                                    'px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer',
                                    siteFilter === 'all'
                                        ? 'bg-amber-400 text-slate-950 font-black'
                                        : 'text-slate-400 hover:text-white'
                                )}
                            >
                                Tous les sites
                            </button>
                            {locations.map(loc => (
                                <button
                                    key={loc}
                                    type="button"
                                    onClick={() => setSiteFilter(loc)}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer',
                                        siteFilter === loc
                                            ? 'bg-amber-400 text-slate-950 font-black'
                                            : 'text-slate-400 hover:text-white'
                                    )}
                                >
                                    {loc}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Cabinet Inventory Counters */}
                <div className="relative z-10 grid grid-cols-2 sm:grid-cols-5 gap-3 mt-6 pt-5 border-t border-white/10">
                    <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/25 text-center">
                        <div className="text-[10px] uppercase font-bold text-amber-300/80">Globes</div>
                        <div className="text-2xl font-black font-mono text-amber-300 mt-0.5">{wonGlobes.length}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-yellow-500/10 border border-yellow-400/25 text-center">
                        <div className="text-[10px] uppercase font-bold text-yellow-300/80">Coupes (Victoires)</div>
                        <div className="text-2xl font-black font-mono text-yellow-300 mt-0.5">{victories.length}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-200/10 border border-white/15 text-center">
                        <div className="text-[10px] uppercase font-bold text-slate-300">Médailles</div>
                        <div className="text-xl font-black font-mono text-white mt-0.5">
                            <span className="text-yellow-300">{goldCount}</span>
                            <span className="text-slate-500 mx-0.5">/</span>
                            <span className="text-slate-200">{silverCount}</span>
                            <span className="text-slate-500 mx-0.5">/</span>
                            <span className="text-amber-500">{bronzeCount}</span>
                        </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-400/25 text-center">
                        <div className="text-[10px] uppercase font-bold text-emerald-300/80">Cibles Sans-Faute</div>
                        <div className="text-2xl font-black font-mono text-emerald-300 mt-0.5">{cleanShoots.length}</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-400/25 text-center col-span-2 sm:col-span-1">
                        <div className="text-[10px] uppercase font-bold text-cyan-300/80">Records Actifs</div>
                        <div className="text-2xl font-black font-mono text-cyan-300 mt-0.5">{activeRecords.length}</div>
                    </div>
                </div>
            </div>

            {totalPieces === 0 && (
                <div className="glass-panel p-14 rounded-3xl border border-white/10 text-center space-y-3">
                    <Trophy className="w-14 h-14 text-slate-600 mx-auto opacity-50" />
                    <h3 className="text-xl font-black text-slate-300">Vitrine encore vierge</h3>
                    <p className="text-sm text-slate-500 max-w-md mx-auto">
                        Le premier podium, la première victoire ou le premier sans-faute de {getFirstName(competitorName)} illuminera cette salle des trophées !
                    </p>
                </div>
            )}

            {/* =================================================================
             * ÉTAGÈRE 1 : GLOBES DE CRISTAL
             * ===============================================================*/}
            {wonGlobes.length > 0 && (
                <section className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-b from-slate-900/95 via-slate-950 to-slate-950 p-6 sm:p-7 shadow-2xl">
                    <div className="pointer-events-none absolute top-0 inset-x-0 h-1 bg-gradient-to-r from-transparent via-amber-400/60 to-transparent" />
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-6">
                        <div className="flex items-center gap-2.5">
                            <Crown className="w-5 h-5 text-amber-400" />
                            <h3 className="text-lg sm:text-xl font-black text-white">
                                Étagère Prestige — Globes de Cristal ({wonGlobes.length})
                            </h3>
                        </div>
                        <span className="text-[11px] text-amber-300/80 font-semibold">
                            Clique sur un globe pour voir le détail de la conquête
                        </span>
                    </div>

                    <div className="flex flex-wrap items-end justify-center sm:justify-start gap-5 pb-4">
                        {wonGlobes.map(g => {
                            const variant: CrystalGlobeVariant =
                                g.type === 'gros'
                                    ? 'gros'
                                    : g.category === 'location'
                                        ? 'location'
                                        : 'discipline';
                            const isBig = g.type === 'gros';

                            return (
                                <button
                                    key={g.id}
                                    type="button"
                                    onClick={() => setInspectedGlobe(g)}
                                    className={clsx(
                                        'group flex flex-col items-center p-3.5 rounded-2xl border transition-all duration-300 hover:-translate-y-2 cursor-pointer',
                                        isBig
                                            ? 'bg-amber-500/10 border-amber-400/40 hover:border-amber-300 hover:shadow-xl hover:shadow-amber-500/20 w-[148px]'
                                            : variant === 'location'
                                                ? 'bg-violet-500/10 border-violet-400/30 hover:border-violet-300 w-[132px]'
                                                : 'bg-rose-500/10 border-rose-400/30 hover:border-rose-300 w-[132px]'
                                    )}
                                >
                                    <div className="transition-transform duration-300 group-hover:scale-110">
                                        <CrystalGlobeSvg variant={variant} year={g.year} size={isBig ? 94 : 74} />
                                    </div>
                                    <div className="mt-2 text-center">
                                        <div
                                            className={clsx(
                                                'text-[10px] font-black uppercase tracking-wider',
                                                isBig ? 'text-amber-300' : variant === 'location' ? 'text-violet-300' : 'text-rose-300'
                                            )}
                                        >
                                            {isBig ? 'Gros Globe' : g.category === 'location' ? g.location : DISC_LABELS[g.discipline || ''] || g.discipline}
                                        </div>
                                        <div className="text-[11px] font-bold text-slate-300 truncate max-w-[116px]">
                                            {isBig ? `Mondial ${g.year}` : g.category === 'discipline' ? `${g.location} ${g.year}` : `Général ${g.year}`}
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                    {/* Illuminated Glass Shelf Bar */}
                    <div className="h-2.5 rounded-full bg-gradient-to-r from-amber-500/10 via-amber-300/40 to-amber-500/10 border border-amber-300/30 shadow-[0_6px_24px_rgba(250,204,21,0.22)]" />
                </section>
            )}

            {/* =================================================================
             * ÉTAGÈRE 2 : COUPES DE VICTOIRES SCULPTÉES PAR LIEU
             * ===============================================================*/}
            {victoriesByLocation.length > 0 && (
                <section className="space-y-5">
                    <div className="flex items-center gap-2.5">
                        <Trophy className="w-5 h-5 text-yellow-400" />
                        <div>
                            <h3 className="text-lg sm:text-xl font-black text-white">
                                Coupes de Victoires par Site ({filteredVictories.length})
                            </h3>
                            <p className="text-xs text-slate-400">
                                Chaque trophée reflète l&apos;identité du lieu (Montagne à Méribel, Vague &amp; Soleil au Home, Lauriers Royaux à Feucherolles).
                            </p>
                        </div>
                    </div>

                    <div className="space-y-5">
                        {victoriesByLocation.map(([loc, items]) => {
                            const meta = getLocationMeta(loc);
                            const LocIcon = meta.Icon;

                            return (
                                <div
                                    key={loc}
                                    className={clsx(
                                        'rounded-3xl border bg-gradient-to-b from-slate-900/90 via-slate-950/95 to-slate-950 p-5 sm:p-6 shadow-xl',
                                        meta.border
                                    )}
                                >
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
                                        <div className="flex items-center gap-2.5">
                                            <span className={clsx('p-2 rounded-xl border', meta.badgeBg)}>
                                                <LocIcon className="w-4 h-4" />
                                            </span>
                                            <div>
                                                <div className={clsx('font-black text-base sm:text-lg', meta.accent)}>
                                                    {loc} — {items.length} coupe{items.length > 1 ? 's' : ''}
                                                </div>
                                                <div className="text-[11px] text-slate-400">{meta.subtitle}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-400">
                                            <span className="w-2 h-2 rounded-full bg-sky-400" /> Sprint
                                            <span className="w-2 h-2 rounded-full bg-yellow-400 ml-1.5" /> Individuel
                                            <span className="w-2 h-2 rounded-full bg-purple-400 ml-1.5" /> Poursuite
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 pb-4">
                                        {items.map(v => (
                                            <button
                                                key={v.raceId}
                                                type="button"
                                                onClick={() => setInspectedVictory(v)}
                                                className="group p-3 rounded-2xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 hover:border-amber-300/50 flex flex-col items-center text-center transition-all hover:-translate-y-1.5 cursor-pointer"
                                            >
                                                <div className="transition-transform duration-300 group-hover:scale-110">
                                                    <LocationVictoryTrophySvg
                                                        location={v.location}
                                                        discipline={v.discipline}
                                                        size={68}
                                                    />
                                                </div>
                                                <div className="mt-1.5 text-[11px] font-black text-white truncate w-full group-hover:text-amber-300">
                                                    {v.year} · {DISC_LABELS[v.discipline] || v.discipline}
                                                </div>
                                                <div className="text-[10px] font-mono text-slate-400">
                                                    {formatClock(v.totalTime)}
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                    <div className={clsx('h-2 rounded-full bg-gradient-to-r border border-white/10', meta.shelfGlow)} />
                                </div>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* =================================================================
             * ÉTAGÈRE 3 : MÉDAILLES DE PODIUMS (OR · ARGENT · BRONZE)
             * ===============================================================*/}
            {medals.length > 0 && (
                <section className="rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900/90 to-slate-950 p-6 shadow-xl space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                            <Medal className="w-5 h-5 text-yellow-300" />
                            <div>
                                <h3 className="text-lg sm:text-xl font-black text-white">
                                    Tableau des Médailles ({filteredMedals.length})
                                </h3>
                                <p className="text-xs text-slate-400">
                                    Rubans aux couleurs du site (Émeraude Feucherolles · Glacier Méribel · Turquoise Le Home). Clique pour ouvrir la course.
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-white/10 text-xs">
                            {([
                                { id: 'all', label: `Toutes (${medals.length})` },
                                { id: 1, label: `🥇 ${goldCount}` },
                                { id: 2, label: `🥈 ${silverCount}` },
                                { id: 3, label: `🥉 ${bronzeCount}` },
                            ] as const).map(f => (
                                <button
                                    key={String(f.id)}
                                    type="button"
                                    onClick={() => setMedalFilter(f.id)}
                                    className={clsx(
                                        'px-2.5 py-1 rounded-lg font-bold transition-all cursor-pointer',
                                        medalFilter === f.id
                                            ? 'bg-white/15 text-white'
                                            : 'text-slate-400 hover:text-white'
                                    )}
                                >
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-3 pb-3">
                        {filteredMedals.map(m => (
                            <button
                                key={m.raceId}
                                type="button"
                                onClick={() => navigate(`/events/${m.eventId}`)}
                                title={`${m.eventName} (${m.location} · ${m.date.toLocaleDateString('fr-FR')}) — #${m.rank} en ${formatClock(m.totalTime)}`}
                                className="group p-2.5 rounded-2xl bg-white/[0.025] hover:bg-white/[0.08] border border-white/5 hover:border-white/25 flex flex-col items-center w-[98px] transition-all hover:-translate-y-1 cursor-pointer"
                            >
                                <div className="transition-transform duration-300 group-hover:scale-110">
                                    <PodiumMedalSvg rank={m.rank} location={m.location} size={50} />
                                </div>
                                <div className="text-[10px] font-black text-white mt-1 truncate w-full text-center">
                                    {m.location}
                                </div>
                                <div className="text-[9px] font-mono text-slate-400">
                                    {m.year} · {formatClock(m.totalTime)}
                                </div>
                            </button>
                        ))}
                    </div>
                    <div className="h-1.5 rounded-full bg-gradient-to-r from-yellow-400/20 via-slate-300/30 to-amber-700/20" />
                </section>
            )}

            {/* =================================================================
             * ÉTAGÈRE 4 : DISTINCTIONS SPÉCIALES (CIBLES D'OR, RECORDS & DOSSARDS)
             * ===============================================================*/}
            {(cleanShoots.length > 0 || activeRecords.length > 0 || (bibTotals && (bibTotals.yellowBibRaces > 0 || bibTotals.violetBibRaces > 0 || bibTotals.totalRedBibRaces > 0))) && (
                <section className="rounded-3xl border border-cyan-500/25 bg-gradient-to-b from-slate-900/90 via-slate-950 to-slate-950 p-6 shadow-xl space-y-6">
                    <div className="flex items-center gap-2.5">
                        <Zap className="w-5 h-5 text-cyan-400" />
                        <div>
                            <h3 className="text-lg sm:text-xl font-black text-white">
                                Distinctions Spéciales, Sans-Faute &amp; Records Actifs
                            </h3>
                            <p className="text-xs text-slate-400">
                                Plaques Cible d&apos;Or (10/10 &amp; 20/20), Chronos Records absolus détenus actuellement et Dossards Distinctifs encadrés.
                            </p>
                        </div>
                    </div>

                    {/* Framed Distinctive Bibs */}
                    {bibTotals && (bibTotals.yellowBibRaces > 0 || bibTotals.violetBibRaces > 0 || bibTotals.totalRedBibRaces > 0) && (
                        <div className="space-y-2.5">
                            <div className="text-xs font-black uppercase tracking-wider text-slate-400">
                                Dossards Distinctifs Encadrés
                            </div>
                            <div className="flex flex-wrap gap-4">
                                {bibTotals.yellowBibRaces > 0 && (
                                    <div className="p-3.5 rounded-2xl bg-yellow-500/10 border border-yellow-400/35 flex items-center gap-3.5">
                                        <SpecialTrophySvg kind="bib_yellow" label={`${bibTotals.yellowBibRaces}×`} size={62} />
                                        <div>
                                            <div className="text-xs font-black uppercase text-yellow-300">Dossard Jaune</div>
                                            <div className="text-lg font-black text-white font-mono">{bibTotals.yellowBibRaces} course{bibTotals.yellowBibRaces > 1 ? 's' : ''}</div>
                                            <div className="text-[11px] text-slate-400">Leader du Général Mondial</div>
                                        </div>
                                    </div>
                                )}
                                {bibTotals.violetBibRaces > 0 && (
                                    <div className="p-3.5 rounded-2xl bg-violet-500/10 border border-violet-400/35 flex items-center gap-3.5">
                                        <SpecialTrophySvg kind="bib_violet" label={`${bibTotals.violetBibRaces}×`} size={62} />
                                        <div>
                                            <div className="text-xs font-black uppercase text-violet-300">Dossard Violet</div>
                                            <div className="text-lg font-black text-white font-mono">{bibTotals.violetBibRaces} course{bibTotals.violetBibRaces > 1 ? 's' : ''}</div>
                                            <div className="text-[11px] text-slate-400">Leader Général d&apos;un Site</div>
                                        </div>
                                    </div>
                                )}
                                {bibTotals.totalRedBibRaces > 0 && (
                                    <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-400/35 flex items-center gap-3.5">
                                        <SpecialTrophySvg kind="bib_red" label={`${bibTotals.totalRedBibRaces}×`} size={62} />
                                        <div>
                                            <div className="text-xs font-black uppercase text-rose-300">Dossard Rouge</div>
                                            <div className="text-lg font-black text-white font-mono">{bibTotals.totalRedBibRaces} course{bibTotals.totalRedBibRaces > 1 ? 's' : ''}</div>
                                            <div className="text-[11px] text-slate-400">Leader de Spécialité</div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {/* Active All-Time Site Records */}
                    {activeRecords.length > 0 && (
                        <div className="space-y-2.5">
                            <div className="text-xs font-black uppercase tracking-wider text-cyan-300 flex items-center gap-1.5">
                                <Timer className="w-3.5 h-3.5" />
                                <span>Chronos Records Absolus Actuellement Détenus ({activeRecords.length})</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {activeRecords.map(rec => (
                                    <button
                                        key={rec.id}
                                        type="button"
                                        onClick={() => navigate(`/events/${rec.eventId}`)}
                                        className="p-3.5 rounded-2xl bg-cyan-500/10 hover:bg-cyan-500/15 border border-cyan-400/30 flex items-center gap-3.5 text-left transition-all hover:-translate-y-0.5 cursor-pointer group"
                                    >
                                        <SpecialTrophySvg kind="site_record" label={rec.kind === 'lap' ? 'TOUR' : rec.kind === 'ski' ? 'SKI' : 'SITE'} size={60} />
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300 truncate">
                                                {rec.label} · {rec.location}
                                            </div>
                                            <div className="text-xl font-black font-mono text-white group-hover:text-cyan-200">
                                                {formatClock(rec.timeMs)}
                                            </div>
                                            <div className="text-[10px] text-slate-400 truncate">
                                                {rec.eventName} ({rec.year})
                                            </div>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Golden Clean-Shoot Plaques */}
                    {cleanShoots.length > 0 && (
                        <div className="space-y-2.5">
                            <div className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                                <Target className="w-3.5 h-3.5" />
                                <span>Plaques Cible d&apos;Or — Sans-Faute ({cleanShoots.length})</span>
                            </div>
                            <div className="flex flex-wrap gap-3">
                                {cleanShoots.map(cs => (
                                    <button
                                        key={cs.raceId}
                                        type="button"
                                        onClick={() => navigate(`/events/${cs.eventId}`)}
                                        className="group p-3 rounded-2xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/30 flex flex-col items-center w-[132px] transition-all hover:-translate-y-1 cursor-pointer"
                                    >
                                        <div className="transition-transform group-hover:scale-105">
                                            <SpecialTrophySvg
                                                kind="clean_shoot"
                                                label={`${cs.totalShots}/${cs.totalShots}`}
                                                size={86}
                                            />
                                        </div>
                                        <div className="text-[11px] font-black text-white mt-1 truncate w-full text-center">
                                            {cs.location} {cs.year}
                                        </div>
                                        <div className="text-[10px] font-mono text-amber-200/80">
                                            #{cs.rank} · {formatClock(cs.totalTime)}
                                        </div>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </section>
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

            {/* Victory Trophy Inspector Modal */}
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
                                <div className="drop-shadow-[0_0_24px_rgba(250,204,21,0.35)]">
                                    <LocationVictoryTrophySvg
                                        location={inspectedVictory.location}
                                        discipline={inspectedVictory.discipline}
                                        size={112}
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
        </div>
    );
};
