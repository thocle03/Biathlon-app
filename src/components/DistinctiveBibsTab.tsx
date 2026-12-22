import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Crown,
    MapPin,
    Zap,
    Flame,
    Sparkles,
    Calendar,
    ChevronDown,
    ChevronUp,
    Ghost,
    Percent,
    Layers,
    Award,
} from 'lucide-react';
import clsx from 'clsx';
import type { BiathlonEvent, Competitor, Race } from '../db/db';
import { computeBibCarries, type CompetitorBibSummary, type EventBibRecord } from '../utils/bibs';
import { getFirstName } from '../utils/formatName';
import { AnimatedNumber } from './AnimatedNumber';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

interface DistinctiveBibsTabProps {
    competitors: Competitor[];
    allEvents: BiathlonEvent[];
    allRaces: Race[];
}

export const DistinctiveBibsTab = ({ competitors, allEvents, allRaces }: DistinctiveBibsTabProps) => {
    const navigate = useNavigate();

    const compMap = useMemo(() => {
        const m = new Map<number, Competitor>();
        competitors.forEach(c => {
            if (c.id !== undefined) m.set(c.id, c);
        });
        return m;
    }, [competitors]);

    const getName = (cid: number) => getFirstName(compMap.get(cid)?.name) || `#${cid}`;

    const bibData = useMemo(() => computeBibCarries(allEvents, allRaces), [allEvents, allRaces]);

    const availableYears = useMemo(
        () => Array.from(bibData.bySeason.keys()).sort((a, b) => b - a),
        [bibData]
    );

    const [selectedYear, setSelectedYear] = useState<number | 'all'>('all');
    const [expandedTimelineYears, setExpandedTimelineYears] = useState<Record<number, boolean>>({});

    const displayYears = selectedYear === 'all'
        ? availableYears
        : availableYears.filter(y => y === selectedYear);

    const toggleTimeline = (year: number) => {
        setExpandedTimelineYears(prev => ({ ...prev, [year]: !prev[year] }));
    };

    const isTimelineOpen = (year: number) => {
        if (selectedYear !== 'all') return expandedTimelineYears[year] ?? true;
        return expandedTimelineYears[year] ?? false;
    };

    // Period-scoped KPI totals
    const periodSummary = useMemo(() => {
        let yellowTotal = 0;
        let violetTotal = 0;
        let redTotal = 0;
        let tripleTotal = 0;
        let vacantTotal = 0;
        const compCombined = new Map<number, number>();

        displayYears.forEach(yr => {
            const season = bibData.bySeason.get(yr);
            if (!season) return;
            vacantTotal += season.vacantCounts.yellow + season.vacantCounts.violet + season.vacantCounts.red;
            season.byCompetitor.forEach((s, cid) => {
                yellowTotal += s.yellowBibRaces;
                violetTotal += s.violetBibRaces;
                redTotal += s.totalRedBibRaces;
                tripleTotal += s.tripleBibRaces;
                compCombined.set(cid, (compCombined.get(cid) || 0) + s.totalBibCarries);
            });
        });

        let topHolder: { cid: number; total: number } | null = null;
        compCombined.forEach((total, cid) => {
            if (total > 0 && (!topHolder || total > topHolder.total)) {
                topHolder = { cid, total };
            }
        });

        return {
            yellowTotal,
            violetTotal,
            redTotal,
            totalCarries: yellowTotal + violetTotal + redTotal,
            tripleTotal,
            vacantTotal,
            topHolder: topHolder as { cid: number; total: number } | null,
        };
    }, [bibData, displayYears]);

    // All-time rankings per jersey
    const allTimeList: CompetitorBibSummary[] = useMemo(
        () => Array.from(bibData.totalsByCompetitor.values()),
        [bibData]
    );

    const yellowRanking = useMemo(
        () =>
            allTimeList
                .filter(s => s.yellowBibRaces > 0)
                .sort((a, b) => b.yellowBibRaces - a.yellowBibRaces || b.maxYellowStreak - a.maxYellowStreak),
        [allTimeList]
    );

    const violetRanking = useMemo(
        () =>
            allTimeList
                .filter(s => s.violetBibRaces > 0)
                .sort((a, b) => b.violetBibRaces - a.violetBibRaces || b.maxVioletStreak - a.maxVioletStreak),
        [allTimeList]
    );

    const redRanking = useMemo(
        () =>
            allTimeList
                .filter(s => s.totalRedBibRaces > 0)
                .sort((a, b) => b.totalRedBibRaces - a.totalRedBibRaces || b.maxRedStreak - a.maxRedStreak),
        [allTimeList]
    );

    // Extra stats: Streaks, Triple Crowns, Carry Rate %, Site Kings, Discipline Kings, Absences
    const extraStats = useMemo(() => {
        const bestYellowStreak = [...allTimeList]
            .filter(s => s.maxYellowStreak > 0)
            .sort((a, b) => b.maxYellowStreak - a.maxYellowStreak || b.yellowBibRaces - a.yellowBibRaces)[0] || null;
        const bestVioletStreak = [...allTimeList]
            .filter(s => s.maxVioletStreak > 0)
            .sort((a, b) => b.maxVioletStreak - a.maxVioletStreak || b.violetBibRaces - a.violetBibRaces)[0] || null;
        const bestRedStreak = [...allTimeList]
            .filter(s => s.maxRedStreak > 0)
            .sort((a, b) => b.maxRedStreak - a.maxRedStreak || b.totalRedBibRaces - a.totalRedBibRaces)[0] || null;

        const multiBibRanking = [...allTimeList]
            .filter(s => s.tripleBibRaces > 0 || s.doubleBibRaces > 0)
            .sort((a, b) => b.tripleBibRaces - a.tripleBibRaces || b.doubleBibRaces - a.doubleBibRaces || b.totalBibCarries - a.totalBibCarries)
            .slice(0, 6);

        const carryRateRanking = [...allTimeList]
            .filter(s => s.totalRacesParticipated >= 5 && s.anyBibRaces > 0)
            .map(s => ({
                ...s,
                rate: (s.anyBibRaces / s.totalRacesParticipated) * 100,
            }))
            .sort((a, b) => b.rate - a.rate || b.anyBibRaces - a.anyBibRaces)
            .slice(0, 6);

        // Site Kings (Violet Bib per location)
        const locMap = new Map<string, { cid: number; count: number }[]>();
        allTimeList.forEach(s => {
            Object.entries(s.violetBibByLocation).forEach(([loc, cnt]) => {
                if (cnt <= 0) return;
                const list = locMap.get(loc) || [];
                list.push({ cid: s.competitorId, count: cnt });
                locMap.set(loc, list);
            });
        });
        const siteKings = Array.from(locMap.entries())
            .map(([loc, list]) => {
                list.sort((a, b) => b.count - a.count);
                return { loc, top: list.slice(0, 3) };
            })
            .sort((a, b) => (b.top[0]?.count || 0) - (a.top[0]?.count || 0));

        // Discipline Kings (Red Bib per discipline)
        const discMap = new Map<string, { cid: number; count: number }[]>();
        allTimeList.forEach(s => {
            Object.entries(s.redBibByDiscipline).forEach(([disc, cnt]) => {
                if (cnt <= 0) return;
                const list = discMap.get(disc) || [];
                list.push({ cid: s.competitorId, count: cnt });
                discMap.set(disc, list);
            });
        });
        const disciplineKings = Array.from(discMap.entries())
            .map(([disc, list]) => {
                list.sort((a, b) => b.count - a.count);
                return { disc, top: list.slice(0, 3) };
            })
            .sort((a, b) => (b.top[0]?.count || 0) - (a.top[0]?.count || 0));

        // Absent as leader top list
        const absentRanking = [...allTimeList]
            .map(s => ({
                cid: s.competitorId,
                yellow: s.absentAsLeader.yellow,
                violet: s.absentAsLeader.violet,
                red: s.absentAsLeader.red,
                total: s.absentAsLeader.yellow + s.absentAsLeader.violet + s.absentAsLeader.red,
            }))
            .filter(x => x.total > 0)
            .sort((a, b) => b.total - a.total)
            .slice(0, 5);

        return {
            bestYellowStreak,
            bestVioletStreak,
            bestRedStreak,
            multiBibRanking,
            carryRateRanking,
            siteKings,
            disciplineKings,
            absentRanking,
        };
    }, [allTimeList]);

    const renderBibCell = (
        wearers: number[],
        absentLeaders: number[],
        hadLeader: boolean,
        color: 'yellow' | 'violet' | 'red',
        ev: EventBibRecord
    ) => {
        if (wearers.length > 0) {
            const pillStyle =
                color === 'yellow'
                    ? 'bg-yellow-500/20 text-yellow-300 border-yellow-500/40 hover:bg-yellow-500/30'
                    : color === 'violet'
                        ? 'bg-violet-500/20 text-violet-300 border-violet-500/40 hover:bg-violet-500/30'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/40 hover:bg-rose-500/30';

            return (
                <div className="flex flex-wrap items-center gap-1.5">
                    {wearers.map(cid => {
                        const detail = ev.wearerDetails.find(w => w.competitorId === cid);
                        const isOverridden = detail && detail.primaryBib !== color;
                        return (
                            <button
                                key={cid}
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/competitors/${cid}?tab=palmares`);
                                }}
                                title={
                                    isOverridden
                                        ? `${getName(cid)} cumule plusieurs dossards (priorité ${detail.primaryBib === 'yellow' ? 'Jaune' : 'Violet'})`
                                        : `Ouvrir la fiche de ${getName(cid)}`
                                }
                                className={clsx(
                                    'inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors',
                                    pillStyle
                                )}
                            >
                                <span>{getName(cid)}</span>
                                {detail && detail.bibs.length >= 2 && (
                                    <span className="text-[10px] opacity-85" title="Cumul de dossards sur cette course">
                                        {detail.bibs.map(b => (b === 'yellow' ? '🟡' : b === 'violet' ? '🟣' : '🔴')).join('')}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>
            );
        }

        if (hadLeader && absentLeaders.length > 0) {
            return (
                <span
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-800/80 border border-white/10 text-[11px] text-slate-400 italic"
                    title="Leader absent sur cette course : dossard non porté"
                >
                    <Ghost className="w-3 h-3 text-slate-500 shrink-0" />
                    <span>Absent ({absentLeaders.map(getName).join(', ')})</span>
                </span>
            );
        }

        return <span className="text-[11px] text-slate-600 italic">— (1ère course)</span>;
    };

    return (
        <div className="space-y-10">
            {/* Hierarchy & Rules Legend */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-5 rounded-2xl border border-yellow-500/35 bg-gradient-to-br from-yellow-500/15 via-slate-900/80 to-slate-950/90 flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-yellow-500/20 border border-yellow-400/40 flex items-center justify-center text-2xl shrink-0">
                        🟡
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-black uppercase tracking-wider text-yellow-300">Dossard Jaune</span>
                            <span className="px-1.5 py-0.5 rounded bg-yellow-500/20 text-[10px] font-black text-yellow-200">PRIORITÉ #1</span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                            Leader du <strong className="text-white">Classement Général Mondial</strong> de la saison (tous lieux & disciplines).
                        </p>
                    </div>
                </div>

                <div className="p-5 rounded-2xl border border-violet-500/35 bg-gradient-to-br from-violet-500/15 via-slate-900/80 to-slate-950/90 flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-2xl shrink-0">
                        🟣
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-black uppercase tracking-wider text-violet-300">Dossard Violet</span>
                            <span className="px-1.5 py-0.5 rounded bg-violet-500/20 text-[10px] font-black text-violet-200">PRIORITÉ #2</span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                            Leader du <strong className="text-white">Classement Général du Lieu</strong> (toutes disciplines sur ce site).
                        </p>
                    </div>
                </div>

                <div className="p-5 rounded-2xl border border-rose-500/35 bg-gradient-to-br from-rose-500/15 via-slate-900/80 to-slate-950/90 flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-rose-500/20 border border-rose-400/40 flex items-center justify-center text-2xl shrink-0">
                        🔴
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-black uppercase tracking-wider text-rose-300">Dossard Rouge</span>
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-[10px] font-black text-rose-200">PRIORITÉ #3</span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                            Leader de la <strong className="text-white">Discipline du Lieu</strong> (ex. Sprint à Feucherolles, Poursuite à Méribel).
                        </p>
                    </div>
                </div>
            </div>

            <div className="px-4 py-3 rounded-2xl bg-white/[0.03] border border-white/10 text-xs text-slate-400 flex flex-wrap items-center justify-between gap-3">
                <span>
                    💡 <strong className="text-slate-200">Règle de cumul & présence :</strong> Un dossard n'est comptabilisé que si l'athlète prend le départ. En cas de cumul (ex. Jaune + Violet + Rouge), le Jaune prime à l'affichage (puis Violet, puis Rouge), mais <strong className="text-white">chaque dossard détenu est crédité</strong>. Si le leader est absent, le dossard reste vacant.
                </span>
            </div>

            {/* Season Filter Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-2.5">
                    <Calendar className="w-5 h-5 text-violet-400" />
                    <h2 className="text-xl font-black text-white">Bilan par Saison</h2>
                </div>
                <div className="flex items-center gap-1.5 bg-slate-900/80 p-1.5 rounded-2xl border border-white/10 overflow-x-auto max-w-full">
                    <button
                        type="button"
                        onClick={() => setSelectedYear('all')}
                        className={clsx(
                            'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap',
                            selectedYear === 'all'
                                ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow-lg shadow-violet-500/20'
                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                        )}
                    >
                        Toutes ({availableYears.length})
                    </button>
                    {availableYears.map(year => (
                        <button
                            key={year}
                            type="button"
                            onClick={() => setSelectedYear(year)}
                            className={clsx(
                                'px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap',
                                selectedYear === year
                                    ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white shadow-lg shadow-violet-500/20'
                                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                            )}
                        >
                            {year}
                        </button>
                    ))}
                </div>
            </div>

            {/* 4 Animated KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-5 rounded-2xl border border-white/10 bg-slate-900/65">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Dossards Portés</div>
                    <div className="text-3xl font-black font-mono text-white mt-1">
                        <AnimatedNumber value={periodSummary.totalCarries} />
                    </div>
                    <div className="flex items-center gap-2.5 mt-2 text-xs font-mono font-bold">
                        <span className="text-yellow-300">🟡 {periodSummary.yellowTotal}</span>
                        <span className="text-violet-300">🟣 {periodSummary.violetTotal}</span>
                        <span className="text-rose-300">🔴 {periodSummary.redTotal}</span>
                    </div>
                </div>

                <div className="p-5 rounded-2xl border border-amber-500/25 bg-gradient-to-br from-amber-500/10 to-slate-900/70">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">Triples Couronnes</div>
                    <div className="text-3xl font-black font-mono text-amber-300 mt-1">
                        <AnimatedNumber value={periodSummary.tripleTotal} />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-2">Courses en 🟡🟣🔴 simultanément</div>
                </div>

                <div className="p-5 rounded-2xl border border-slate-500/25 bg-slate-900/65">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Dossards Vacants</div>
                    <div className="text-3xl font-black font-mono text-slate-200 mt-1">
                        <AnimatedNumber value={periodSummary.vacantTotal} />
                    </div>
                    <div className="text-[11px] text-slate-400 mt-2">Leader absent au départ</div>
                </div>

                <div
                    onClick={() => periodSummary.topHolder && navigate(`/competitors/${periodSummary.topHolder.cid}?tab=palmares`)}
                    className={clsx(
                        'p-5 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-500/15 to-slate-900/70',
                        periodSummary.topHolder && 'cursor-pointer hover:border-violet-400/50 transition-all'
                    )}
                >
                    <div className="text-[11px] font-bold uppercase tracking-wider text-violet-300">Plus Porteur</div>
                    <div className="text-2xl font-black text-white mt-1 truncate">
                        {periodSummary.topHolder ? getName(periodSummary.topHolder.cid) : '—'}
                    </div>
                    <div className="text-[11px] text-violet-200/80 font-mono font-bold mt-2">
                        {periodSummary.topHolder ? `${periodSummary.topHolder.total} portages cumulés` : 'Aucune donnée'}
                    </div>
                </div>
            </div>

            {/* Season-by-Season Cards */}
            <div className="space-y-6">
                {displayYears.map(year => {
                    const season = bibData.bySeason.get(year);
                    if (!season) return null;

                    const seasonAthletes = Array.from(season.byCompetitor.values())
                        .filter(s => s.totalBibCarries > 0)
                        .sort(
                            (a, b) =>
                                b.yellowBibRaces - a.yellowBibRaces ||
                                b.violetBibRaces - a.violetBibRaces ||
                                b.totalRedBibRaces - a.totalRedBibRaces ||
                                b.totalBibCarries - a.totalBibCarries
                        );

                    const open = isTimelineOpen(year);
                    const totalVacantSeason =
                        season.vacantCounts.yellow + season.vacantCounts.violet + season.vacantCounts.red;

                    return (
                        <div
                            key={year}
                            className="glass-panel rounded-3xl border border-white/10 bg-slate-900/55 overflow-hidden"
                        >
                            {/* Season Header */}
                            <div className="p-5 sm:p-6 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/[0.02]">
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className="text-3xl sm:text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-yellow-300 via-violet-300 to-rose-400">
                                        Saison {year}
                                    </span>
                                    <span className="px-3 py-1 rounded-full text-xs font-bold bg-white/10 text-slate-300 border border-white/10">
                                        {season.events.length} épreuve{season.events.length > 1 ? 's' : ''}
                                    </span>
                                    {totalVacantSeason > 0 && (
                                        <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-800 text-slate-400 border border-white/10 inline-flex items-center gap-1">
                                            <Ghost className="w-3 h-3" /> {totalVacantSeason} vacant{totalVacantSeason > 1 ? 's' : ''}
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    onClick={() => toggleTimeline(year)}
                                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 transition-colors self-start sm:self-auto"
                                >
                                    <span>{open ? 'Masquer le détail course par course' : `Voir les ${season.events.length} courses`}</span>
                                    {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                </button>
                            </div>

                            {/* Season Summary Table */}
                            {seasonAthletes.length === 0 ? (
                                <div className="p-6 text-center text-sm text-slate-500 italic">
                                    Aucun dossard distinctif porté sur cette saison.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-white/[0.03] text-slate-400 text-[11px] uppercase font-bold tracking-wider">
                                            <tr>
                                                <th className="p-3.5 w-12 text-center">#</th>
                                                <th className="p-3.5">Athlète</th>
                                                <th className="p-3.5 text-center text-yellow-300">🟡 Jaune</th>
                                                <th className="p-3.5 text-left text-violet-300">🟣 Violet (Lieux)</th>
                                                <th className="p-3.5 text-left text-rose-300">🔴 Rouge (Disciplines)</th>
                                                <th className="p-3.5 text-center text-amber-300">Cumul</th>
                                                <th className="p-3.5 text-right text-white">Total</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-white/5">
                                            {seasonAthletes.map((s, idx) => (
                                                <tr
                                                    key={s.competitorId}
                                                    onClick={() => navigate(`/competitors/${s.competitorId}?tab=palmares`)}
                                                    className="hover:bg-white/[0.07] transition-colors cursor-pointer group"
                                                >
                                                    <td className="p-3.5 text-center font-black text-slate-500">
                                                        {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                                                    </td>
                                                    <td className="p-3.5">
                                                        <div className="font-bold text-white group-hover:text-yellow-300 transition-colors">
                                                            {getName(s.competitorId)}
                                                        </div>
                                                        <div className="text-[11px] text-slate-500">
                                                            {s.anyBibRaces}/{s.totalRacesParticipated} courses en dossard
                                                        </div>
                                                    </td>
                                                    <td className="p-3.5 text-center">
                                                        {s.yellowBibRaces > 0 ? (
                                                            <span className="inline-flex items-center justify-center min-w-[2rem] px-2 py-1 rounded-lg bg-yellow-500/20 text-yellow-300 border border-yellow-500/40 font-mono font-black text-xs">
                                                                {s.yellowBibRaces}
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-600">—</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3.5">
                                                        {s.violetBibRaces > 0 ? (
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                <span className="px-2 py-0.5 rounded-lg bg-violet-500/20 text-violet-300 border border-violet-500/40 font-mono font-black text-xs">
                                                                    {s.violetBibRaces}
                                                                </span>
                                                                {Object.entries(s.violetBibByLocation).map(([loc, cnt]) => (
                                                                    <span
                                                                        key={loc}
                                                                        className="px-1.5 py-0.5 rounded bg-violet-500/10 text-violet-200/80 text-[11px] font-medium"
                                                                    >
                                                                        {loc} {cnt}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-600">—</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3.5">
                                                        {s.totalRedBibRaces > 0 ? (
                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                <span className="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono font-black text-xs">
                                                                    {s.totalRedBibRaces}
                                                                </span>
                                                                {Object.entries(s.redBibByDiscipline).map(([disc, cnt]) => (
                                                                    <span
                                                                        key={disc}
                                                                        className="px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-200/80 text-[11px] font-medium"
                                                                    >
                                                                        {DISCIPLINE_LABELS[disc] || disc} {cnt}
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        ) : (
                                                            <span className="text-slate-600">—</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3.5 text-center font-mono text-xs">
                                                        {s.tripleBibRaces > 0 ? (
                                                            <span
                                                                title={`${s.tripleBibRaces} course(s) avec les 3 dossards en même temps`}
                                                                className="px-2 py-0.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 font-bold whitespace-nowrap"
                                                            >
                                                                👑 ×{s.tripleBibRaces}
                                                            </span>
                                                        ) : s.doubleBibRaces > 0 ? (
                                                            <span
                                                                title={`${s.doubleBibRaces} course(s) avec 2 dossards simultanés`}
                                                                className="px-2 py-0.5 rounded-lg bg-white/10 text-slate-300 font-bold whitespace-nowrap"
                                                            >
                                                                2× ({s.doubleBibRaces})
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-600">—</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3.5 text-right font-mono font-black text-base text-white">
                                                        {s.totalBibCarries}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}

                            {/* Race-by-Race Chronological Timeline */}
                            {open && season.events.length > 0 && (
                                <div className="border-t border-white/10 bg-slate-950/50">
                                    <div className="px-5 py-3 border-b border-white/5 flex items-center justify-between">
                                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                                            Journal Chronologique — Porteurs au départ de chaque course ({year})
                                        </span>
                                        <span className="text-[11px] text-slate-500">Cliquez sur une course pour l'ouvrir</span>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-xs">
                                            <thead className="bg-white/[0.02] text-slate-500 uppercase font-bold tracking-wider">
                                                <tr>
                                                    <th className="px-4 py-2.5">Épreuve</th>
                                                    <th className="px-4 py-2.5 text-yellow-400">🟡 Dossard Jaune</th>
                                                    <th className="px-4 py-2.5 text-violet-400">🟣 Dossard Violet</th>
                                                    <th className="px-4 py-2.5 text-rose-400">🔴 Dossard Rouge</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5">
                                                {season.events.map(ev => (
                                                    <tr
                                                        key={ev.eventId}
                                                        onClick={() => navigate(`/events/${ev.eventId}`)}
                                                        className="hover:bg-white/[0.05] transition-colors cursor-pointer"
                                                    >
                                                        <td className="px-4 py-3">
                                                            <div className="font-bold text-white hover:text-cyan-300 transition-colors">
                                                                {ev.eventName}
                                                            </div>
                                                            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                                                                <span>{ev.date.toLocaleDateString('fr-FR')}</span>
                                                                <span>•</span>
                                                                <span className="text-violet-300/80">{ev.location}</span>
                                                                <span>•</span>
                                                                <span className="text-rose-300/80">{DISCIPLINE_LABELS[ev.discipline] || ev.discipline}</span>
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            {renderBibCell(ev.yellowWearers, ev.yellowAbsentLeaders, ev.yellowHadLeader, 'yellow', ev)}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            {renderBibCell(ev.violetWearers, ev.violetAbsentLeaders, ev.violetHadLeader, 'violet', ev)}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            {renderBibCell(ev.redWearers, ev.redAbsentLeaders, ev.redHadLeader, 'red', ev)}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* ALL-TIME LEADERBOARDS BY JERSEY */}
            <div className="space-y-5 pt-4 border-t border-white/10">
                <div className="flex items-center gap-3">
                    <Crown className="w-6 h-6 text-yellow-400" />
                    <div>
                        <h2 className="text-2xl font-black text-white">Classements Historiques par Maillot</h2>
                        <p className="text-xs text-slate-400">
                            Qui a porté chaque dossard distinctif le plus de fois depuis le début (toutes saisons confondues).
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Yellow All-Time */}
                    <div className="rounded-3xl border border-yellow-500/35 bg-gradient-to-b from-yellow-500/10 via-slate-900/80 to-slate-950/90 overflow-hidden">
                        <div className="p-5 border-b border-yellow-500/20 flex items-center justify-between">
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider text-yellow-400">🟡 Dossard Jaune</div>
                                <div className="text-lg font-black text-white mt-0.5">Rois du Général</div>
                            </div>
                            <span className="text-2xl">👑</span>
                        </div>
                        <div className="divide-y divide-white/5">
                            {yellowRanking.length === 0 ? (
                                <div className="p-6 text-center text-xs text-slate-500 italic">Aucun porteur enregistré</div>
                            ) : (
                                yellowRanking.map((s, idx) => {
                                    const pct = s.totalRacesParticipated > 0 ? Math.round((s.yellowBibRaces / s.totalRacesParticipated) * 100) : 0;
                                    return (
                                        <div
                                            key={s.competitorId}
                                            onClick={() => navigate(`/competitors/${s.competitorId}?tab=palmares`)}
                                            className="px-5 py-3.5 flex items-center justify-between hover:bg-white/[0.06] transition-colors cursor-pointer group"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="w-7 text-center font-black text-sm text-slate-400">
                                                    {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                                                </span>
                                                <div className="min-w-0">
                                                    <div className="font-bold text-white group-hover:text-yellow-300 truncate">
                                                        {getName(s.competitorId)}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500">
                                                        {pct}% de ses courses · série max {s.maxYellowStreak}
                                                    </div>
                                                </div>
                                            </div>
                                            <div className="text-right shrink-0">
                                                <span className="font-mono font-black text-lg text-yellow-300">{s.yellowBibRaces}</span>
                                                <span className="text-[10px] text-slate-500 block uppercase">courses</span>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>

                    {/* Violet All-Time */}
                    <div className="rounded-3xl border border-violet-500/35 bg-gradient-to-b from-violet-500/10 via-slate-900/80 to-slate-950/90 overflow-hidden">
                        <div className="p-5 border-b border-violet-500/20 flex items-center justify-between">
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider text-violet-400">🟣 Dossard Violet</div>
                                <div className="text-lg font-black text-white mt-0.5">Maîtres des Lieux</div>
                            </div>
                            <MapPin className="w-6 h-6 text-violet-400" />
                        </div>
                        <div className="divide-y divide-white/5">
                            {violetRanking.length === 0 ? (
                                <div className="p-6 text-center text-xs text-slate-500 italic">Aucun porteur enregistré</div>
                            ) : (
                                violetRanking.map((s, idx) => (
                                    <div
                                        key={s.competitorId}
                                        onClick={() => navigate(`/competitors/${s.competitorId}?tab=palmares`)}
                                        className="px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-white/[0.06] transition-colors cursor-pointer group"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="w-7 text-center font-black text-sm text-slate-400 shrink-0">
                                                {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="font-bold text-white group-hover:text-violet-300 truncate">
                                                    {getName(s.competitorId)}
                                                </div>
                                                <div className="flex flex-wrap gap-1 mt-0.5">
                                                    {Object.entries(s.violetBibByLocation).map(([loc, cnt]) => (
                                                        <span key={loc} className="text-[10px] px-1.5 py-0.2 rounded bg-violet-500/15 text-violet-200/80">
                                                            {loc} {cnt}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <span className="font-mono font-black text-lg text-violet-300">{s.violetBibRaces}</span>
                                            <span className="text-[10px] text-slate-500 block uppercase">courses</span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Red All-Time */}
                    <div className="rounded-3xl border border-rose-500/35 bg-gradient-to-b from-rose-500/10 via-slate-900/80 to-slate-950/90 overflow-hidden">
                        <div className="p-5 border-b border-rose-500/20 flex items-center justify-between">
                            <div>
                                <div className="text-xs font-black uppercase tracking-wider text-rose-400">🔴 Dossard Rouge</div>
                                <div className="text-lg font-black text-white mt-0.5">Spécialistes</div>
                            </div>
                            <Zap className="w-6 h-6 text-rose-400" />
                        </div>
                        <div className="divide-y divide-white/5">
                            {redRanking.length === 0 ? (
                                <div className="p-6 text-center text-xs text-slate-500 italic">Aucun porteur enregistré</div>
                            ) : (
                                redRanking.map((s, idx) => (
                                    <div
                                        key={s.competitorId}
                                        onClick={() => navigate(`/competitors/${s.competitorId}?tab=palmares`)}
                                        className="px-5 py-3.5 flex items-center justify-between gap-2 hover:bg-white/[0.06] transition-colors cursor-pointer group"
                                    >
                                        <div className="flex items-center gap-3 min-w-0">
                                            <span className="w-7 text-center font-black text-sm text-slate-400 shrink-0">
                                                {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="font-bold text-white group-hover:text-rose-300 truncate">
                                                    {getName(s.competitorId)}
                                                </div>
                                                <div className="flex flex-wrap gap-1 mt-0.5">
                                                    {Object.entries(s.redBibByDiscipline).map(([disc, cnt]) => (
                                                        <span key={disc} className="text-[10px] px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-200/80">
                                                            {DISCIPLINE_LABELS[disc] || disc} {cnt}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <span className="font-mono font-black text-lg text-rose-300">{s.totalRedBibRaces}</span>
                                            <span className="text-[10px] text-slate-500 block uppercase">courses</span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ADVANCED RECORDS & FUN STATS */}
            <div className="space-y-5 pt-4 border-t border-white/10">
                <div className="flex items-center gap-3">
                    <Sparkles className="w-6 h-6 text-fuchsia-400" />
                    <div>
                        <h2 className="text-2xl font-black text-white">Records & Stats Insolites des Dossards</h2>
                        <p className="text-xs text-slate-400">
                            Séries consécutives, Triples Couronnes, taux de domination, rois par site/discipline et absences.
                        </p>
                    </div>
                </div>

                {/* Row 1: Longest Streaks + Triple Crown + Carry Rate */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Longest Streaks */}
                    <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 space-y-4">
                        <div className="flex items-center gap-2 text-orange-400 font-black text-sm uppercase tracking-wider">
                            <Flame className="w-4 h-4" />
                            <span>Plus Longues Séries</span>
                        </div>
                        <div className="space-y-3">
                            {[
                                {
                                    label: 'Série en Jaune',
                                    emoji: '🟡',
                                    item: extraStats.bestYellowStreak,
                                    val: extraStats.bestYellowStreak?.maxYellowStreak || 0,
                                    cls: 'border-yellow-500/30 bg-yellow-500/10 text-yellow-300',
                                },
                                {
                                    label: 'Série en Violet (sur un lieu)',
                                    emoji: '🟣',
                                    item: extraStats.bestVioletStreak,
                                    val: extraStats.bestVioletStreak?.maxVioletStreak || 0,
                                    cls: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
                                },
                                {
                                    label: 'Série en Rouge (spécialité)',
                                    emoji: '🔴',
                                    item: extraStats.bestRedStreak,
                                    val: extraStats.bestRedStreak?.maxRedStreak || 0,
                                    cls: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
                                },
                            ].map(st => (
                                <div
                                    key={st.label}
                                    onClick={() => st.item && navigate(`/competitors/${st.item.competitorId}?tab=palmares`)}
                                    className={clsx(
                                        'p-3.5 rounded-2xl border flex items-center justify-between transition-all',
                                        st.cls,
                                        st.item && 'cursor-pointer hover:scale-[1.01]'
                                    )}
                                >
                                    <div>
                                        <div className="text-[11px] font-bold opacity-85">{st.emoji} {st.label}</div>
                                        <div className="text-base font-black text-white mt-0.5">
                                            {st.item ? getName(st.item.competitorId) : '—'}
                                        </div>
                                    </div>
                                    <div className="text-right font-mono">
                                        <div className="text-2xl font-black">{st.val}</div>
                                        <div className="text-[10px] opacity-75 uppercase">d'affilée</div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Triple Crown / Multi-bib Kings */}
                    <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 space-y-4">
                        <div className="flex items-center gap-2 text-amber-400 font-black text-sm uppercase tracking-wider">
                            <Layers className="w-4 h-4" />
                            <span>Rois du Cumul (🟡🟣🔴)</span>
                        </div>
                        <p className="text-[11px] text-slate-400 -mt-2">
                            Courses disputées en détenant simultanément 3 dossards (Triple Couronne) ou 2+ dossards.
                        </p>
                        <div className="space-y-2">
                            {extraStats.multiBibRanking.length === 0 ? (
                                <div className="text-xs text-slate-500 italic py-4 text-center">Aucun cumul enregistré</div>
                            ) : (
                                extraStats.multiBibRanking.map((s, idx) => (
                                    <div
                                        key={s.competitorId}
                                        onClick={() => navigate(`/competitors/${s.competitorId}?tab=palmares`)}
                                        className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/5 flex items-center justify-between cursor-pointer transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <span className="text-xs font-black text-slate-500 w-5">#{idx + 1}</span>
                                            <span className="font-bold text-white text-sm">{getName(s.competitorId)}</span>
                                        </div>
                                        <div className="flex items-center gap-2 font-mono text-xs">
                                            {s.tripleBibRaces > 0 && (
                                                <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 font-black">
                                                    👑 {s.tripleBibRaces}× triple
                                                </span>
                                            )}
                                            <span className="text-slate-400 font-bold">{s.doubleBibRaces}× (2+)</span>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    {/* Best Carry Rate % */}
                    <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 space-y-4">
                        <div className="flex items-center gap-2 text-cyan-400 font-black text-sm uppercase tracking-wider">
                            <Percent className="w-4 h-4" />
                            <span>Taux de Domination</span>
                        </div>
                        <p className="text-[11px] text-slate-400 -mt-2">
                            % de courses disputées avec au moins un dossard distinctif (min. 5 départs).
                        </p>
                        <div className="space-y-2.5">
                            {extraStats.carryRateRanking.length === 0 ? (
                                <div className="text-xs text-slate-500 italic py-4 text-center">Pas encore assez de courses</div>
                            ) : (
                                extraStats.carryRateRanking.map(s => (
                                    <div
                                        key={s.competitorId}
                                        onClick={() => navigate(`/competitors/${s.competitorId}?tab=palmares`)}
                                        className="space-y-1 cursor-pointer group"
                                    >
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-bold text-white group-hover:text-cyan-300 transition-colors">
                                                {getName(s.competitorId)}
                                            </span>
                                            <span className="font-mono font-black text-cyan-300">
                                                {s.rate.toFixed(0)}%{' '}
                                                <span className="text-slate-500 font-normal">({s.anyBibRaces}/{s.totalRacesParticipated})</span>
                                            </span>
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-violet-400 to-yellow-400"
                                                style={{ width: `${Math.min(100, s.rate)}%` }}
                                            />
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>

                {/* Row 2: Site Kings (Violet) + Discipline Kings (Red) + Vacant / Absences */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* Site Kings */}
                    <div className="p-6 rounded-3xl border border-violet-500/20 bg-slate-900/60 space-y-4">
                        <div className="flex items-center gap-2 text-violet-400 font-black text-sm uppercase tracking-wider">
                            <MapPin className="w-4 h-4" />
                            <span>Rois par Lieu (🟣 Violet)</span>
                        </div>
                        <div className="space-y-3">
                            {extraStats.siteKings.map(({ loc, top }) => (
                                <div key={loc} className="p-3.5 rounded-2xl bg-violet-500/10 border border-violet-500/20 space-y-2">
                                    <div className="text-xs font-black uppercase tracking-wider text-violet-300">{loc}</div>
                                    <div className="space-y-1">
                                        {top.map((t, i) => (
                                            <div
                                                key={t.cid}
                                                onClick={() => navigate(`/competitors/${t.cid}?tab=palmares`)}
                                                className="flex items-center justify-between text-xs cursor-pointer hover:text-violet-200"
                                            >
                                                <span className="font-bold text-white">
                                                    {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {getName(t.cid)}
                                                </span>
                                                <span className="font-mono font-black text-violet-300">{t.count}×</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Discipline Kings */}
                    <div className="p-6 rounded-3xl border border-rose-500/20 bg-slate-900/60 space-y-4">
                        <div className="flex items-center gap-2 text-rose-400 font-black text-sm uppercase tracking-wider">
                            <Award className="w-4 h-4" />
                            <span>Rois par Discipline (🔴 Rouge)</span>
                        </div>
                        <div className="space-y-3">
                            {extraStats.disciplineKings.map(({ disc, top }) => (
                                <div key={disc} className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 space-y-2">
                                    <div className="text-xs font-black uppercase tracking-wider text-rose-300">
                                        {DISCIPLINE_LABELS[disc] || disc}
                                    </div>
                                    <div className="space-y-1">
                                        {top.map((t, i) => (
                                            <div
                                                key={t.cid}
                                                onClick={() => navigate(`/competitors/${t.cid}?tab=palmares`)}
                                                className="flex items-center justify-between text-xs cursor-pointer hover:text-rose-200"
                                            >
                                                <span className="font-bold text-white">
                                                    {i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} {getName(t.cid)}
                                                </span>
                                                <span className="font-mono font-black text-rose-300">{t.count}×</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Vacant Bibs / Absences */}
                    <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/60 space-y-4">
                        <div className="flex items-center gap-2 text-slate-300 font-black text-sm uppercase tracking-wider">
                            <Ghost className="w-4 h-4 text-slate-400" />
                            <span>Dossards Restés au Vestiaire</span>
                        </div>
                        <p className="text-[11px] text-slate-400 -mt-2">
                            Nombre de courses où un dossard n'a pas été porté car son leader était absent.
                        </p>
                        <div className="grid grid-cols-3 gap-2 text-center">
                            <div className="p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/20">
                                <div className="text-xl font-black font-mono text-yellow-300">{bibData.totalVacantCounts.yellow}</div>
                                <div className="text-[10px] font-bold text-yellow-200/70 uppercase">🟡 Jaune</div>
                            </div>
                            <div className="p-3 rounded-xl bg-violet-500/10 border border-violet-500/20">
                                <div className="text-xl font-black font-mono text-violet-300">{bibData.totalVacantCounts.violet}</div>
                                <div className="text-[10px] font-bold text-violet-200/70 uppercase">🟣 Violet</div>
                            </div>
                            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                                <div className="text-xl font-black font-mono text-rose-300">{bibData.totalVacantCounts.red}</div>
                                <div className="text-[10px] font-bold text-rose-200/70 uppercase">🔴 Rouge</div>
                            </div>
                        </div>
                        {extraStats.absentRanking.length > 0 && (
                            <div className="space-y-1.5 pt-2 border-t border-white/10">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Leaders les plus souvent absents
                                </div>
                                {extraStats.absentRanking.map(a => (
                                    <div
                                        key={a.cid}
                                        onClick={() => navigate(`/competitors/${a.cid}?tab=palmares`)}
                                        className="flex items-center justify-between text-xs py-1 px-2 rounded-lg hover:bg-white/5 cursor-pointer"
                                    >
                                        <span className="font-bold text-slate-200">{getName(a.cid)}</span>
                                        <span className="font-mono text-[11px] text-slate-400">
                                            {a.yellow > 0 && <span className="text-yellow-300 mr-1.5">🟡{a.yellow}</span>}
                                            {a.violet > 0 && <span className="text-violet-300 mr-1.5">🟣{a.violet}</span>}
                                            {a.red > 0 && <span className="text-rose-300">🔴{a.red}</span>}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
