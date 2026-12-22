import { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    X,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Trophy,
    MapPin,
    Sparkles,
    RefreshCw,
    ExternalLink,
} from 'lucide-react';
import clsx from 'clsx';
import type { BiathlonEvent, Competitor, Race } from '../db/db';
import { getFirstName } from '../utils/formatName';
import { computeBibCarries } from '../utils/bibs';
import { computeEventRecordBadges } from '../utils/eventRecords';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    relay: 'Relais',
};

function formatMs(ms: number | null | undefined): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '-';
    return new Date(ms).toISOString().slice(14, 21);
}

interface WorldCupTimelineModalProps {
    isOpen: boolean;
    competitors: Competitor[];
    allEvents: BiathlonEvent[];
    allRaces: Race[];
    onClose: () => void;
}

export const WorldCupTimelineModal = ({
    isOpen,
    competitors,
    allEvents,
    allRaces,
    onClose,
}: WorldCupTimelineModalProps) => {
    const navigate = useNavigate();
    const scrollRef = useRef<HTMLDivElement>(null);

    const compMap = useMemo(
        () => new Map(competitors.map(c => [c.id!, getFirstName(c.name)])),
        [competitors]
    );
    const getName = (cid: number) => compMap.get(cid) || `#${cid}`;

    const bibData = useMemo(() => computeBibCarries(allEvents, allRaces), [allEvents, allRaces]);

    const years = useMemo(
        () => Array.from(bibData.bySeason.keys()).sort((a, b) => b - a),
        [bibData]
    );

    const [selectedYear, setSelectedYear] = useState<number | null>(null);
    const effectiveYear = selectedYear !== null && years.includes(selectedYear) ? selectedYear : (years[0] ?? null);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const stages = useMemo(() => {
        if (!effectiveYear) return [];
        const season = bibData.bySeason.get(effectiveYear);
        if (!season) return [];

        const evMap = new Map(allEvents.map(e => [e.id!, e]));
        let prevYellowKey = '';
        const prevVioletByLoc = new Map<string, string>();
        const prevRedByKey = new Map<string, string>();

        return season.events.map((bibEv, idx) => {
            const fullEvent = evMap.get(bibEv.eventId);
            const evRaces = allRaces
                .filter(r => r.eventId === bibEv.eventId && (r.totalTime || r.rank))
                .sort((a, b) =>
                    bibEv.discipline === 'relay'
                        ? (a.rank || 99) - (b.rank || 99)
                        : (a.totalTime || 0) - (b.totalTime || 0)
                );

            const podium = evRaces.slice(0, 3).map((r, rIdx) => {
                const isInd = bibEv.discipline === 'individual';
                const totalShots = isInd ? 20 : 10;
                const errs = isInd
                    ? (r.shooting1?.errors || 0) + (r.shooting2?.errors || 0) + (r.shooting3?.errors || 0) + (r.shooting4?.errors || 0)
                    : (r.shooting1?.errors || 0) + (r.shooting2?.errors || 0);
                return {
                    rank: rIdx + 1,
                    cid: r.competitorId,
                    name: getName(r.competitorId),
                    time: r.totalTime,
                    hits: totalShots - errs,
                    totalShots,
                };
            });

            // Detect bib handovers (changes from previous stage where bib was worn)
            const curYellowKey = [...bibEv.yellowWearers].sort().join(',');
            const yellowChanged = curYellowKey !== '' && prevYellowKey !== '' && curYellowKey !== prevYellowKey;
            if (curYellowKey !== '') prevYellowKey = curYellowKey;

            const curVioletKey = [...bibEv.violetWearers].sort().join(',');
            const prevV = prevVioletByLoc.get(bibEv.location) || '';
            const violetChanged = curVioletKey !== '' && prevV !== '' && curVioletKey !== prevV;
            if (curVioletKey !== '') prevVioletByLoc.set(bibEv.location, curVioletKey);

            const ldKey = `${bibEv.location}___${bibEv.discipline}`;
            const curRedKey = [...bibEv.redWearers].sort().join(',');
            const prevR = prevRedByKey.get(ldKey) || '';
            const redChanged = curRedKey !== '' && prevR !== '' && curRedKey !== prevR;
            if (curRedKey !== '') prevRedByKey.set(ldKey, curRedKey);

            // Detect site & year records set on this event
            let siteRecordsCount = 0;
            let yearRecordsCount = 0;
            const recordHighlights: string[] = [];

            if (fullEvent && fullEvent.type !== 'relay') {
                const badges = computeEventRecordBadges(fullEvent, allEvents, allRaces);
                siteRecordsCount = badges.summaryCounts.siteRecords;
                yearRecordsCount = badges.summaryCounts.yearRecords;
                const seen = new Set<string>();
                const collectFromMap = (m: Map<number, { kind: string; label: string }[]>) => {
                    m.forEach((tags, raceId) => {
                        const raceObj = evRaces.find(r => r.id === raceId);
                        const athlete = raceObj ? getName(raceObj.competitorId) : '';
                        tags.forEach(t => {
                            if (t.kind === 'site') {
                                const lbl = `🏆 ${athlete} (${t.label.replace('🏆 ', '')})`;
                                if (!seen.has(lbl)) {
                                    seen.add(lbl);
                                    recordHighlights.push(lbl);
                                }
                            }
                        });
                    });
                };
                collectFromMap(badges.totalByRaceId);
                collectFromMap(badges.skiByRaceId);
                collectFromMap(badges.bestLapByRaceId);
            }

            return {
                stepNumber: idx + 1,
                bibEv,
                level: fullEvent?.level ?? 1,
                podium,
                yellowChanged,
                violetChanged,
                redChanged,
                siteRecordsCount,
                yearRecordsCount,
                recordHighlights: recordHighlights.slice(0, 3),
            };
        });
    }, [effectiveYear, bibData, allEvents, allRaces, compMap]);

    if (!isOpen) return null;

    const scrollTimeline = (dir: -1 | 1) => {
        if (!scrollRef.current) return;
        scrollRef.current.scrollBy({ left: dir * 380, behavior: 'smooth' });
    };

    const totalHandovers = stages.reduce(
        (acc, s) => acc + (s.yellowChanged ? 1 : 0) + (s.violetChanged ? 1 : 0) + (s.redChanged ? 1 : 0),
        0
    );
    const totalSiteRecs = stages.reduce((acc, s) => acc + s.siteRecordsCount, 0);

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/90 backdrop-blur-xl"
            onClick={onClose}
        >
            <div
                onClick={e => e.stopPropagation()}
                className="w-full max-w-6xl max-h-[92vh] rounded-3xl border border-white/15 bg-slate-900/95 shadow-2xl flex flex-col overflow-hidden"
            >
                {/* Header */}
                <div className="p-5 sm:p-6 border-b border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-gradient-to-r from-amber-500/10 via-slate-900 to-cyan-500/10">
                    <div className="flex items-start sm:items-center gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-yellow-400/25 to-amber-600/20 border border-yellow-400/40 flex items-center justify-center text-yellow-300 shrink-0">
                            <Calendar className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-yellow-500/20 text-yellow-300 border border-yellow-400/35">
                                    Timeline Coupe du Monde
                                </span>
                                <span className="text-xs text-slate-400">
                                    {stages.length} étape{stages.length > 1 ? 's' : ''} · {totalHandovers} passation{totalHandovers > 1 ? 's' : ''} de dossards · {totalSiteRecs} record{totalSiteRecs > 1 ? 's' : ''} de site
                                </span>
                            </div>
                            <h2 className="text-2xl sm:text-3xl font-black text-white mt-0.5">
                                Frise Chronologique · Saison {effectiveYear}
                            </h2>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        <div className="flex items-center gap-1 bg-slate-950/75 p-1 rounded-xl border border-white/10">
                            {years.map(yr => (
                                <button
                                    key={yr}
                                    type="button"
                                    onClick={() => setSelectedYear(yr)}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer',
                                        effectiveYear === yr
                                            ? 'bg-gradient-to-r from-amber-500 to-yellow-500 text-slate-950 shadow'
                                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                                    )}
                                >
                                    {yr}
                                </button>
                            ))}
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
                            title="Fermer"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Horizontal Scroll Controls */}
                <div className="px-5 py-2.5 border-b border-white/5 flex items-center justify-between bg-slate-950/50 text-xs text-slate-400">
                    <span>Faites défiler horizontalement pour revivre la saison étape par étape →</span>
                    <div className="flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => scrollTimeline(-1)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white cursor-pointer"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => scrollTimeline(1)}
                            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-white cursor-pointer"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Horizontal Timeline Track */}
                <div
                    ref={scrollRef}
                    className="flex-1 overflow-x-auto overflow-y-auto p-6 sm:p-8"
                >
                    {stages.length === 0 ? (
                        <div className="text-center py-16 text-slate-500 italic">
                            Aucune étape disputée sur cette saison.
                        </div>
                    ) : (
                        <div className="relative flex items-stretch gap-5 min-w-max pb-4">
                            {/* Continuous Connecting Horizontal Track Line */}
                            <div className="pointer-events-none absolute top-[21px] left-6 right-6 h-0.5 bg-gradient-to-r from-yellow-400/60 via-violet-400/50 to-cyan-400/60" />

                            {stages.map(st => {
                                const winner = st.podium[0];
                                const hasHandover = st.yellowChanged || st.violetChanged || st.redChanged;

                                return (
                                    <div key={st.bibEv.eventId} className="w-[310px] shrink-0 flex flex-col">
                                        {/* Top Timeline Node */}
                                        <div className="flex items-center gap-2.5 mb-4 relative z-10">
                                            <div
                                                className={clsx(
                                                    'w-11 h-11 rounded-2xl flex items-center justify-center font-mono font-black text-sm border-2 shadow-lg shrink-0',
                                                    st.siteRecordsCount > 0
                                                        ? 'bg-yellow-400 text-slate-950 border-yellow-200 shadow-yellow-500/30'
                                                        : hasHandover
                                                            ? 'bg-violet-500 text-white border-violet-300 shadow-violet-500/30'
                                                            : 'bg-slate-900 text-cyan-300 border-cyan-400/50'
                                                )}
                                            >
                                                E{st.stepNumber}
                                            </div>
                                            <div>
                                                <div className="text-xs font-black text-white">
                                                    {st.bibEv.date.toLocaleDateString('fr-FR', {
                                                        day: 'numeric',
                                                        month: 'short',
                                                        year: 'numeric',
                                                    })}
                                                </div>
                                                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                                                    <MapPin className="w-3 h-3 text-cyan-400" />
                                                    <span>{st.bibEv.location}</span>
                                                    <span>·</span>
                                                    <span>{DISCIPLINE_LABELS[st.bibEv.discipline] || st.bibEv.discipline}</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Stage Card */}
                                        <div
                                            onClick={() => {
                                                onClose();
                                                navigate(`/events/${st.bibEv.eventId}`);
                                            }}
                                            className="flex-1 p-5 rounded-3xl border border-white/10 hover:border-cyan-400/45 bg-slate-950/75 hover:bg-slate-900/90 transition-all cursor-pointer flex flex-col justify-between gap-4 group shadow-xl"
                                        >
                                            <div className="space-y-3">
                                                {/* Title + Level */}
                                                <div className="flex items-start justify-between gap-2">
                                                    <h3 className="font-black text-base text-white group-hover:text-cyan-300 transition-colors leading-snug">
                                                        {st.bibEv.eventName}
                                                    </h3>
                                                    <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-cyan-300 shrink-0 mt-1" />
                                                </div>

                                                {/* Winner + Mini Podium */}
                                                {winner && (
                                                    <div className="p-3 rounded-2xl bg-yellow-500/10 border border-yellow-500/25 space-y-1.5">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-[10px] font-black uppercase tracking-wider text-yellow-400 flex items-center gap-1">
                                                                <Trophy className="w-3 h-3" /> Vainqueur
                                                            </span>
                                                            <span className="font-mono text-xs font-black text-emerald-300">
                                                                {formatMs(winner.time)}
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-lg font-black text-white">{winner.name}</span>
                                                            <span className="text-xs font-mono text-slate-300">
                                                                🎯 {winner.hits}/{winner.totalShots}
                                                            </span>
                                                        </div>
                                                        {st.podium.length > 1 && (
                                                            <div className="pt-1.5 border-t border-white/10 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                                                                {st.podium.slice(1).map(p => (
                                                                    <span key={p.cid}>
                                                                        {p.rank === 2 ? '🥈' : '🥉'} <strong className="text-slate-200">{p.name}</strong>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                {/* Bibs Carried & Handover Badges */}
                                                <div className="space-y-1.5">
                                                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                                                        Dossards au départ
                                                    </div>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {st.bibEv.yellowWearers.length > 0 && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-yellow-500/15 border border-yellow-500/35 text-yellow-300 text-[11px] font-bold">
                                                                🟡 {st.bibEv.yellowWearers.map(getName).join(', ')}
                                                            </span>
                                                        )}
                                                        {st.bibEv.violetWearers.length > 0 && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-violet-500/15 border border-violet-500/35 text-violet-300 text-[11px] font-bold">
                                                                🟣 {st.bibEv.violetWearers.map(getName).join(', ')}
                                                            </span>
                                                        )}
                                                        {st.bibEv.redWearers.length > 0 && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[11px] font-bold">
                                                                🔴 {st.bibEv.redWearers.map(getName).join(', ')}
                                                            </span>
                                                        )}
                                                        {st.bibEv.yellowWearers.length === 0 &&
                                                            st.bibEv.violetWearers.length === 0 &&
                                                            st.bibEv.redWearers.length === 0 && (
                                                                <span className="text-[11px] text-slate-600 italic">Ouverture / aucun dossard porté</span>
                                                            )}
                                                    </div>

                                                    {hasHandover && (
                                                        <div className="flex flex-wrap gap-1 pt-1">
                                                            {st.yellowChanged && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-yellow-400 text-slate-950 text-[10px] font-black">
                                                                    <RefreshCw className="w-2.5 h-2.5" /> Nouveau Jaune !
                                                                </span>
                                                            )}
                                                            {st.violetChanged && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500 text-white text-[10px] font-black">
                                                                    <RefreshCw className="w-2.5 h-2.5" /> Nouveau Violet !
                                                                </span>
                                                            )}
                                                            {st.redChanged && (
                                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-black">
                                                                    <RefreshCw className="w-2.5 h-2.5" /> Nouveau Rouge !
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Records Broken Footer */}
                                            {(st.recordHighlights.length > 0 || st.yearRecordsCount > 0) && (
                                                <div className="pt-2.5 border-t border-white/10 space-y-1">
                                                    {st.recordHighlights.map((rec, i) => (
                                                        <div key={i} className="text-[11px] font-bold text-amber-300 truncate">
                                                            {rec}
                                                        </div>
                                                    ))}
                                                    {st.recordHighlights.length === 0 && st.yearRecordsCount > 0 && (
                                                        <div className="text-[11px] font-semibold text-cyan-300 flex items-center gap-1">
                                                            <Sparkles className="w-3 h-3" /> {st.yearRecordsCount} record{st.yearRecordsCount > 1 ? 's' : ''} de l'année
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
