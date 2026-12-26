import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Competitor } from '../db/db';
import { getFirstName } from '../utils/formatName';
import { getCachedAiAnalysis } from '../utils/aiEngine';
import { isMeribelLocation } from '../utils/raceRules';
import {
    Plus,
    Minus,
    X,
    ArrowUp,
    ArrowDown,
    Users,
    Scale,
    Sparkles,
    Mountain,
    Repeat,
    Copy,
    Flag,
} from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';

interface RelayTeamSetupProps {
    competitors: Competitor[];
    team1: number[];
    team2: number[];
    onTeam1Change: (team: number[]) => void;
    onTeam2Change: (team: number[]) => void;
    location?: string;
}

/**
 * Distributes `totalLegs` passages across a team's unique roster without back-to-back runs
 * (when roster.length >= 2) and places the strongest runner on the anchor (final) leg.
 */
function buildLegOrderFromRoster(
    roster: number[],
    totalLegs: number,
    getScore: (id: number) => number,
    customCounts?: Map<number, number>
): number[] {
    if (roster.length === 0 || totalLegs <= 0) return [];
    if (roster.length === 1) return Array.from({ length: totalLegs }, () => roster[0]);

    // Sort ascending by strength so the strongest athlete is favored for the anchor leg
    const sortedAsc = [...roster].sort((a, b) => getScore(a) - getScore(b));

    const remaining = new Map<number, number>();
    if (customCounts) {
        sortedAsc.forEach(id => remaining.set(id, customCounts.get(id) ?? 0));
    } else {
        const base = Math.floor(totalLegs / sortedAsc.length);
        let extra = totalLegs % sortedAsc.length;
        // Assign extra passages starting from middle/strongest athletes evenly
        const extraOrder = [...sortedAsc].reverse();
        sortedAsc.forEach(id => remaining.set(id, base));
        for (let i = 0; i < extra; i++) {
            const target = extraOrder[i % extraOrder.length];
            remaining.set(target, (remaining.get(target) || 0) + 1);
        }
    }

    // Reserve strongest available athlete for the final anchor leg
    const anchor = [...sortedAsc].reverse().find(id => (remaining.get(id) || 0) > 0) ?? sortedAsc[sortedAsc.length - 1];
    remaining.set(anchor, Math.max(0, (remaining.get(anchor) || 0) - 1));

    const order: number[] = [];
    const preAnchorLegs = Math.max(0, totalLegs - 1);
    for (let leg = 0; leg < preAnchorLegs; leg++) {
        const prev = order.length > 0 ? order[order.length - 1] : null;
        // Pick an athlete with remaining > 0, preferring highest remaining count & != prev
        const candidates = sortedAsc
            .filter(id => (remaining.get(id) || 0) > 0)
            .sort((a, b) => {
                const aAvoid = a === prev ? 1 : 0;
                const bAvoid = b === prev ? 1 : 0;
                if (aAvoid !== bAvoid) return aAvoid - bAvoid;
                // Avoid placing anchor right before the final leg if alternatives exist
                if (leg === preAnchorLegs - 1) {
                    const aAnch = a === anchor ? 1 : 0;
                    const bAnch = b === anchor ? 1 : 0;
                    if (aAnch !== bAnch) return aAnch - bAnch;
                }
                const remDiff = (remaining.get(b) || 0) - (remaining.get(a) || 0);
                if (remDiff !== 0) return remDiff;
                return getScore(a) - getScore(b);
            });
        const chosen = candidates[0];
        if (chosen === undefined) break;
        order.push(chosen);
        remaining.set(chosen, (remaining.get(chosen) || 0) - 1);
    }

    if (totalLegs >= 1) order.push(anchor);
    return order;
}

/**
 * Given a team roster & desired totalLegs, returns the passage counts that keep legs balanced
 * while optimizing total team score towards `targetSum` if provided.
 */
function allocateLegCounts(
    roster: number[],
    totalLegs: number,
    getScore: (id: number) => number,
    targetSum?: number
): { counts: Map<number, number>; totalScore: number } {
    const counts = new Map<number, number>();
    if (roster.length === 0) return { counts, totalScore: 0 };

    const base = Math.floor(totalLegs / roster.length);
    const rem = totalLegs % roster.length;
    roster.forEach(id => counts.set(id, base));

    const baseSum = roster.reduce((s, id) => s + getScore(id) * base, 0);
    if (rem === 0) return { counts, totalScore: baseSum };

    // Choose `rem` athletes from `roster` to receive +1 extra passage
    if (targetSum !== undefined && roster.length <= 10) {
        let bestExtraIds: number[] = [];
        let bestDiff = Infinity;
        const choose = (start: number, picked: number[], extraSum: number) => {
            if (picked.length === rem) {
                const diff = Math.abs(baseSum + extraSum - targetSum);
                if (diff < bestDiff) {
                    bestDiff = diff;
                    bestExtraIds = [...picked];
                }
                return;
            }
            for (let i = start; i < roster.length; i++) {
                picked.push(roster[i]);
                choose(i + 1, picked, extraSum + getScore(roster[i]));
                picked.pop();
            }
        };
        choose(0, [], 0);
        bestExtraIds.forEach(id => counts.set(id, (counts.get(id) || 0) + 1));
    } else {
        const sortedDesc = [...roster].sort((a, b) => getScore(b) - getScore(a));
        for (let i = 0; i < rem; i++) {
            const id = sortedDesc[i % sortedDesc.length];
            counts.set(id, (counts.get(id) || 0) + 1);
        }
    }

    let totalScore = 0;
    counts.forEach((c, id) => {
        totalScore += c * getScore(id);
    });
    return { counts, totalScore };
}

export const RelayTeamSetup = ({
    competitors,
    team1,
    team2,
    onTeam1Change,
    onTeam2Change,
    location,
}: RelayTeamSetupProps) => {
    const [selectedForTeam1, setSelectedForTeam1] = useState<number | ''>('');
    const [selectedForTeam2, setSelectedForTeam2] = useState<number | ''>('');
    const [poolIds, setPoolIds] = useState<number[]>([]);
    const [totalLegs, setTotalLegs] = useState<number>(() => Math.max(2, team1.length || 0, team2.length || 0, 4));

    const isMeribel = isMeribelLocation(location);
    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    // Keep totalLegs synced if parent initializes non-empty teams externally
    useEffect(() => {
        const maxLen = Math.max(team1.length, team2.length);
        if (maxLen > 0 && maxLen !== totalLegs) {
            setTotalLegs(maxLen);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Compute AI rating (0..100) for every competitor — automatically uses Indice IA Spécial Méribel at Méribel!
    const { ratingMap, meribelScoredCount } = useMemo(() => {
        const m = new Map<number, number>();
        let merCount = 0;
        if (!allEvents || !allRaces || competitors.length === 0) {
            return { ratingMap: m, meribelScoredCount: 0 };
        }
        const ai = getCachedAiAnalysis(competitors, allEvents, allRaces).analysis;
        const meribelById = new Map(ai.meribelRanking.map(r => [r.id, r.meribelIndex]));

        ai.allProfiles.forEach(p => {
            if (isMeribel && meribelById.has(p.id)) {
                m.set(p.id, meribelById.get(p.id)!);
                merCount++;
            } else {
                const score = p.formScore * 0.55 + p.careerPowerRating * 0.45;
                m.set(p.id, Math.round(score));
            }
        });
        return { ratingMap: m, meribelScoredCount: merCount };
    }, [competitors, allEvents, allRaces, isMeribel]);

    const getScore = (id: number) => ratingMap.get(id) ?? 50;
    const getCompetitorName = (id: number) =>
        getFirstName(competitors.find(c => c.id === id)?.name) || 'Inconnu';

    const uniqueRoster1 = useMemo(() => Array.from(new Set(team1)), [team1]);
    const uniqueRoster2 = useMemo(() => Array.from(new Set(team2)), [team2]);

    const countPassages = (team: number[]) => {
        const m = new Map<number, number>();
        team.forEach(id => m.set(id, (m.get(id) || 0) + 1));
        return m;
    };
    const counts1 = useMemo(() => countPassages(team1), [team1]);
    const counts2 = useMemo(() => countPassages(team2), [team2]);

    // Resize existing teams when user changes `totalLegs`
    const handleTotalLegsChange = (nextLegs: number) => {
        const clamped = Math.max(1, Math.min(12, nextLegs));
        setTotalLegs(clamped);

        if (team1.length > 0) {
            if (clamped < team1.length) {
                onTeam1Change(team1.slice(0, clamped));
            } else if (clamped > team1.length) {
                const extra: number[] = [];
                for (let i = team1.length; i < clamped; i++) {
                    extra.push(uniqueRoster1[i % uniqueRoster1.length]);
                }
                onTeam1Change([...team1, ...extra]);
            }
        }
        if (team2.length > 0) {
            if (clamped < team2.length) {
                onTeam2Change(team2.slice(0, clamped));
            } else if (clamped > team2.length) {
                const extra: number[] = [];
                for (let i = team2.length; i < clamped; i++) {
                    extra.push(uniqueRoster2[i % uniqueRoster2.length]);
                }
                onTeam2Change([...team2, ...extra]);
            }
        }
    };

    const addPassage = (teamNum: 1 | 2, cid: number) => {
        if (!cid) return;
        if (teamNum === 1) {
            const next = [...team1, cid];
            onTeam1Change(next);
            if (next.length > totalLegs) setTotalLegs(next.length);
            setSelectedForTeam1('');
        } else {
            const next = [...team2, cid];
            onTeam2Change(next);
            if (next.length > totalLegs) setTotalLegs(next.length);
            setSelectedForTeam2('');
        }
    };

    const setLegCompetitor = (teamNum: 1 | 2, idx: number, cid: number) => {
        if (teamNum === 1) {
            const next = [...team1];
            next[idx] = cid;
            onTeam1Change(next);
        } else {
            const next = [...team2];
            next[idx] = cid;
            onTeam2Change(next);
        }
    };

    const removeLeg = (teamNum: 1 | 2, idx: number) => {
        if (teamNum === 1) onTeam1Change(team1.filter((_, i) => i !== idx));
        else onTeam2Change(team2.filter((_, i) => i !== idx));
    };

    const moveLeg = (teamNum: 1 | 2, idx: number, dir: -1 | 1) => {
        const arr = teamNum === 1 ? [...team1] : [...team2];
        const target = idx + dir;
        if (target < 0 || target >= arr.length) return;
        [arr[idx], arr[target]] = [arr[target], arr[idx]];
        if (teamNum === 1) onTeam1Change(arr);
        else onTeam2Change(arr);
    };

    const autoDistributeTeam = (teamNum: 1 | 2) => {
        const roster = teamNum === 1 ? uniqueRoster1 : uniqueRoster2;
        if (roster.length === 0) {
            toast.error(`Ajoutez au moins 1 coureur dans l'Équipe ${teamNum}`);
            return;
        }
        const ordered = buildLegOrderFromRoster(roster, totalLegs, getScore);
        if (teamNum === 1) onTeam1Change(ordered);
        else onTeam2Change(ordered);
        toast.success(`Passages Équipe ${teamNum} répartis sur ${totalLegs} tours !`);
    };

    const togglePool = (id: number) => {
        setPoolIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    };

    const handleAutoBalance = () => {
        const fallbackPool = Array.from(new Set([...team1, ...team2]));
        const sourceIds = poolIds.length >= 2 ? [...poolIds] : fallbackPool;
        if (sourceIds.length < 2) {
            toast.error('Sélectionnez au moins 2 coureurs pour équilibrer les équipes');
            return;
        }

        const n = sourceIds.length;
        const targetLegs = Math.max(totalLegs, Math.ceil(n / 2));
        if (targetLegs !== totalLegs) setTotalLegs(targetLegs);

        const size1 = Math.floor(n / 2); // Supports odd counts too! e.g. 5 athletes -> 2 vs 3!
        const items = sourceIds.map(id => ({ id, score: getScore(id) }));

        let bestT1Roster: number[] = [];
        let bestT2Roster: number[] = [];
        let bestT1Counts: Map<number, number> | undefined;
        let bestT2Counts: Map<number, number> | undefined;
        let bestDiff = Infinity;

        const evaluatePartition = (r1: number[], r2: number[]) => {
            const alloc1 = allocateLegCounts(r1, targetLegs, getScore);
            const alloc2 = allocateLegCounts(r2, targetLegs, getScore, alloc1.totalScore);
            let diff = Math.abs(alloc1.totalScore - alloc2.totalScore);
            let chosen1 = alloc1;
            let chosen2 = alloc2;

            // Also try optimizing r1 against r2's default allocation
            const alloc2Default = allocateLegCounts(r2, targetLegs, getScore);
            const alloc1Opt = allocateLegCounts(r1, targetLegs, getScore, alloc2Default.totalScore);
            const diffAlt = Math.abs(alloc1Opt.totalScore - alloc2Default.totalScore);
            if (diffAlt < diff) {
                diff = diffAlt;
                chosen1 = alloc1Opt;
                chosen2 = alloc2Default;
            }

            if (diff < bestDiff) {
                bestDiff = diff;
                bestT1Roster = r1;
                bestT2Roster = r2;
                bestT1Counts = chosen1.counts;
                bestT2Counts = chosen2.counts;
            }
        };

        if (n <= 12) {
            const startIdx = n % 2 === 0 ? 1 : 0;
            const initialChosen = n % 2 === 0 ? [0] : [];
            const choose = (idx: number, chosen: number[]) => {
                if (chosen.length === size1) {
                    const set = new Set(chosen);
                    const r1 = chosen.map(i => items[i].id);
                    const r2 = items.filter((_, i) => !set.has(i)).map(x => x.id);
                    evaluatePartition(r1, r2);
                    return;
                }
                for (let i = idx; i < n; i++) {
                    chosen.push(i);
                    choose(i + 1, chosen);
                    chosen.pop();
                }
            };
            choose(startIdx, initialChosen);
        } else {
            const sorted = [...items].sort((a, b) => b.score - a.score);
            const r1: number[] = [];
            const r2: number[] = [];
            let s1 = 0;
            let s2 = 0;
            sorted.forEach(item => {
                if ((r1.length < size1 && s1 <= s2) || r2.length >= n - size1) {
                    r1.push(item.id);
                    s1 += item.score;
                } else {
                    r2.push(item.id);
                    s2 += item.score;
                }
            });
            evaluatePartition(r1, r2);
        }

        const legs1 = buildLegOrderFromRoster(bestT1Roster, targetLegs, getScore, bestT1Counts);
        const legs2 = buildLegOrderFromRoster(bestT2Roster, targetLegs, getScore, bestT2Counts);

        onTeam1Change(legs1);
        onTeam2Change(legs2);
        toast.success(
            `Équipes équilibrées (${bestT1Roster.length} vs ${bestT2Roster.length} coureurs sur ${targetLegs} passages) !`
        );
    };

    const team1TotalScore = team1.reduce((a, id) => a + getScore(id), 0);
    const team2TotalScore = team2.reduce((a, id) => a + getScore(id), 0);
    const team1Avg = team1.length > 0 ? Math.round(team1TotalScore / team1.length) : 0;
    const team2Avg = team2.length > 0 ? Math.round(team2TotalScore / team2.length) : 0;
    const balanceGap = Math.abs(team1Avg - team2Avg);
    const estGapSec = (Math.abs(team1TotalScore - team2TotalScore) * 0.45).toFixed(1);

    const renderTeamCard = (teamNum: 1 | 2) => {
        const isT1 = teamNum === 1;
        const legs = isT1 ? team1 : team2;
        const roster = isT1 ? uniqueRoster1 : uniqueRoster2;
        const counts = isT1 ? counts1 : counts2;
        const avg = isT1 ? team1Avg : team2Avg;
        const selectedAdd = isT1 ? selectedForTeam1 : selectedForTeam2;
        const setSelectedAdd = isT1 ? setSelectedForTeam1 : setSelectedForTeam2;

        return (
            <div
                className={clsx(
                    'glass-panel p-5 sm:p-6 rounded-2xl border-t-4 space-y-4',
                    isT1 ? 'border-t-blue-500' : 'border-t-emerald-500'
                )}
            >
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Users className={clsx('w-5 h-5', isT1 ? 'text-blue-400' : 'text-emerald-400')} />
                        <h4 className="text-lg font-black text-white">Équipe {teamNum}</h4>
                        <span className="text-xs font-bold px-2 py-0.5 rounded-md bg-white/10 text-slate-300">
                            {roster.length} coureur{roster.length > 1 ? 's' : ''} · {legs.length} passage{legs.length > 1 ? 's' : ''}
                        </span>
                    </div>
                    {legs.length > 0 && (
                        <span
                            className={clsx(
                                'text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg',
                                isT1 ? 'text-blue-300 bg-blue-500/15' : 'text-emerald-300 bg-emerald-500/15'
                            )}
                        >
                            Moy. {avg}/100
                        </span>
                    )}
                </div>

                {/* Roster summary chips showing how many passages each athlete runs */}
                {roster.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-950/55 border border-white/10">
                        <div className="flex flex-wrap gap-1.5">
                            {roster.map(cid => {
                                const c = counts.get(cid) || 0;
                                return (
                                    <span
                                        key={cid}
                                        className={clsx(
                                            'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border',
                                            isT1
                                                ? 'bg-blue-500/15 text-blue-200 border-blue-400/30'
                                                : 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30'
                                        )}
                                    >
                                        <span>{getCompetitorName(cid)}</span>
                                        <span className="font-mono text-[10px] opacity-85">×{c}</span>
                                    </span>
                                );
                            })}
                        </div>
                        {legs.length !== totalLegs && (
                            <button
                                type="button"
                                onClick={() => autoDistributeTeam(teamNum)}
                                className="text-[11px] font-black px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                                <Repeat className="w-3 h-3" />
                                <span>Ajuster à {totalLegs} passages</span>
                            </button>
                        )}
                    </div>
                )}

                {/* Add a passage manually */}
                <div className="flex gap-2">
                    <select
                        value={selectedAdd}
                        onChange={e => setSelectedAdd(Number(e.target.value) || '')}
                        className="flex-1 px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-sm text-white"
                    >
                        <option value="">Ajouter un passage (coureur libre)</option>
                        {competitors.map(c => (
                            <option key={c.id} value={c.id}>
                                {getFirstName(c.name)} ({isMeribel ? 'Méribel' : 'IA'} {getScore(c.id!)})
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={() => selectedAdd && addPassage(teamNum, selectedAdd)}
                        disabled={!selectedAdd}
                        className={clsx(
                            'px-4 py-2 text-white rounded-lg transition-colors disabled:bg-slate-700 disabled:text-slate-500 cursor-pointer',
                            isT1 ? 'bg-blue-600 hover:bg-blue-500' : 'bg-emerald-600 hover:bg-emerald-500'
                        )}
                        title="Ajouter ce passage"
                    >
                        <Plus className="w-4 h-4" />
                    </button>
                </div>

                {/* Ordered leg-by-leg passages */}
                <div className="space-y-2">
                    {legs.length === 0 ? (
                        <div className="text-center text-slate-500 text-sm py-8 border border-dashed border-white/10 rounded-xl">
                            Aucun passage défini — utilisez l’Équilibreur IA ou ajoutez des coureurs ci-dessus.
                        </div>
                    ) : (
                        legs.map((competitorId, index) => {
                            const isAnchor = index === legs.length - 1 && legs.length > 1;
                            const occNum = legs.slice(0, index + 1).filter(x => x === competitorId).length;
                            const totalOcc = counts.get(competitorId) || 1;
                            return (
                                <div
                                    key={index}
                                    className="flex items-center gap-2 p-2.5 bg-white/5 hover:bg-white/[0.08] rounded-xl border border-white/5 transition-colors"
                                >
                                    <span
                                        className={clsx(
                                            'px-2 h-7 rounded-lg flex items-center justify-center text-[11px] font-black shrink-0',
                                            isAnchor
                                                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                                                : isT1
                                                    ? 'bg-blue-500/20 text-blue-300'
                                                    : 'bg-emerald-500/20 text-emerald-300'
                                        )}
                                        title={isAnchor ? 'Dernier relayeur (Finisseur)' : `Passage ${index + 1}`}
                                    >
                                        {isAnchor ? '🏁' : `P${index + 1}`}
                                    </span>

                                    <select
                                        value={competitorId}
                                        onChange={e => setLegCompetitor(teamNum, index, Number(e.target.value))}
                                        className="flex-1 min-w-0 bg-slate-900/90 border border-white/10 rounded-lg px-2.5 py-1.5 text-sm font-bold text-white focus:outline-none focus:border-cyan-400"
                                    >
                                        {roster.length > 0 && (
                                            <optgroup label={`Effectif Équipe ${teamNum}`}>
                                                {roster.map(rid => (
                                                    <option key={`r-${rid}`} value={rid}>
                                                        {getCompetitorName(rid)} ({getScore(rid)})
                                                    </option>
                                                ))}
                                            </optgroup>
                                        )}
                                        <optgroup label="Tous les concurrents">
                                            {competitors
                                                .filter(c => c.id !== undefined && !roster.includes(c.id))
                                                .map(c => (
                                                    <option key={`a-${c.id}`} value={c.id}>
                                                        {getFirstName(c.name)} ({getScore(c.id!)})
                                                    </option>
                                                ))}
                                        </optgroup>
                                    </select>

                                    {totalOcc > 1 && (
                                        <span
                                            className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300 shrink-0"
                                            title={`Passage n°${occNum} sur ${totalOcc} pour ${getCompetitorName(competitorId)}`}
                                        >
                                            #{occNum}/{totalOcc}
                                        </span>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => addPassage(teamNum, competitorId)}
                                        className="p-1 hover:bg-white/10 text-slate-400 hover:text-cyan-300 rounded cursor-pointer"
                                        title={`Ajouter un passage supplémentaire à ${getCompetitorName(competitorId)}`}
                                    >
                                        <Copy className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => moveLeg(teamNum, index, -1)}
                                        disabled={index === 0}
                                        className="p-1 hover:bg-white/10 disabled:opacity-25 rounded cursor-pointer"
                                    >
                                        <ArrowUp className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => moveLeg(teamNum, index, 1)}
                                        disabled={index === legs.length - 1}
                                        className="p-1 hover:bg-white/10 disabled:opacity-25 rounded cursor-pointer"
                                    >
                                        <ArrowDown className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => removeLeg(teamNum, index)}
                                        className="p-1 hover:bg-red-500/20 text-red-400 rounded cursor-pointer"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            );
                        })
                    )}
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-6">
            {/* Total Passages / Legs Configuration */}
            <div className="glass-panel p-5 rounded-2xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/35 via-slate-900/80 to-slate-900/60 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-start sm:items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300 shrink-0">
                        <Flag className="w-5 h-5" />
                    </div>
                    <div>
                        <h3 className="text-base font-black text-white flex flex-wrap items-center gap-2">
                            <span>Nombre Total de Passages par Équipe</span>
                            {isMeribel && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-cyan-500/20 text-cyan-200 border border-cyan-400/40">
                                    <Mountain className="w-3 h-3" />
                                    Indice IA Spécial Méribel ({meribelScoredCount})
                                </span>
                            )}
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                            Les équipes peuvent avoir un effectif différent (ex. 2 vs 3 coureurs) et un même athlète peut effectuer plusieurs passages.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {[2, 3, 4, 5, 6, 8].map(n => (
                        <button
                            key={n}
                            type="button"
                            onClick={() => handleTotalLegsChange(n)}
                            className={clsx(
                                'px-3 py-1.5 rounded-xl text-xs font-black border transition-all cursor-pointer',
                                totalLegs === n
                                    ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow'
                                    : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                            )}
                        >
                            {n}
                        </button>
                    ))}
                    <div className="inline-flex items-center gap-1 bg-slate-950/70 border border-white/10 rounded-xl p-1 ml-1">
                        <button
                            type="button"
                            onClick={() => handleTotalLegsChange(totalLegs - 1)}
                            disabled={totalLegs <= 1}
                            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 text-white cursor-pointer"
                        >
                            <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2 font-mono font-black text-sm text-cyan-300">{totalLegs}</span>
                        <button
                            type="button"
                            onClick={() => handleTotalLegsChange(totalLegs + 1)}
                            disabled={totalLegs >= 12}
                            className="p-1.5 rounded-lg hover:bg-white/10 disabled:opacity-30 text-white cursor-pointer"
                        >
                            <Plus className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            </div>

            {/* AI Auto-Balancer Panel */}
            <div className="glass-panel p-5 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/35 via-slate-900/80 to-slate-900/60 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300 shrink-0">
                            <Scale className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-base font-black text-white flex items-center gap-2">
                                <span>{isMeribel ? 'Équilibreur IA Spécial Méribel' : 'Équilibreur Automatique IA'}</span>
                                <Sparkles className="w-4 h-4 text-violet-400" />
                            </h3>
                            <p className="text-xs text-slate-400">
                                Sélectionnez les participants (pair ou impair !) : l’IA répartit les effectifs et les {totalLegs} passages pour l’écart le plus serré possible.
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleAutoBalance}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 hover:from-violet-500 hover:to-indigo-400 text-white font-bold text-xs shadow-lg shadow-violet-600/25 transition-all hover:scale-[1.02] shrink-0 cursor-pointer"
                    >
                        <Scale className="w-4 h-4" />
                        <span>
                            Équilibrer ({poolIds.length >= 2 ? poolIds.length : new Set([...team1, ...team2]).size} coureurs · {totalLegs} pass.)
                        </span>
                    </button>
                </div>

                {/* Quick pool selector pills */}
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pt-1">
                    {competitors.map(c => {
                        const cid = c.id!;
                        const active = poolIds.includes(cid);
                        return (
                            <button
                                key={cid}
                                type="button"
                                onClick={() => togglePool(cid)}
                                className={clsx(
                                    'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 cursor-pointer',
                                    active
                                        ? 'bg-violet-500/30 border-violet-400 text-white shadow'
                                        : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                                )}
                            >
                                <span>{getFirstName(c.name)}</span>
                                <span className="text-[10px] font-mono opacity-75">{getScore(cid)}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Balance Prediction Banner when both teams have equal passages */}
            {team1.length > 0 && team2.length > 0 && team1.length === team2.length && (
                <div className="p-4 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex flex-wrap items-center gap-4 font-bold">
                        <span className="text-blue-300">
                            Équipe 1 ({uniqueRoster1.length} c. · {team1.length} pass.) :{' '}
                            <strong className="font-mono text-white">{team1Avg}</strong>/100
                        </span>
                        <span className="text-slate-500">vs</span>
                        <span className="text-emerald-300">
                            Équipe 2 ({uniqueRoster2.length} c. · {team2.length} pass.) :{' '}
                            <strong className="font-mono text-white">{team2Avg}</strong>/100
                        </span>
                    </div>
                    <span
                        className={clsx(
                            'px-3 py-1 rounded-full font-black border',
                            balanceGap <= 3
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                                : balanceGap <= 8
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                                    : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                        )}
                    >
                        {balanceGap <= 3 ? '⚖️ Ultra équilibré' : balanceGap <= 8 ? 'Équilibré' : 'Déséquilibré'} · Écart estimé ~{estGapSec}s
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {renderTeamCard(1)}
                {renderTeamCard(2)}
            </div>

            {team1.length !== team2.length && team1.length > 0 && team2.length > 0 && (
                <div className="glass-panel p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
                    <p className="text-yellow-400 text-sm text-center font-bold">
                        ⚠️ Les deux équipes doivent avoir le même nombre total de passages ({team1.length} vs {team2.length}) — leurs effectifs peuvent être différents !
                    </p>
                </div>
            )}
        </div>
    );
};
