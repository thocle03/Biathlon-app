import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Competitor } from '../db/db';
import { getFirstName } from '../utils/formatName';
import { getCachedAiAnalysis } from '../utils/aiEngine';
import { Plus, X, ArrowUp, ArrowDown, Users, Scale, Sparkles } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';

interface RelayTeamSetupProps {
    competitors: Competitor[];
    team1: number[];
    team2: number[];
    onTeam1Change: (team: number[]) => void;
    onTeam2Change: (team: number[]) => void;
}

export const RelayTeamSetup = ({ competitors, team1, team2, onTeam1Change, onTeam2Change }: RelayTeamSetupProps) => {
    const [selectedForTeam1, setSelectedForTeam1] = useState<number | ''>('');
    const [selectedForTeam2, setSelectedForTeam2] = useState<number | ''>('');
    const [poolIds, setPoolIds] = useState<number[]>([]);

    const allEvents = useLiveQuery(() => db.events.toArray());
    const allRaces = useLiveQuery(() => db.races.toArray());

    // Compute AI rating (0..100) for every competitor to power optimal team balancing
    const ratingMap = useMemo(() => {
        const m = new Map<number, number>();
        if (!allEvents || !allRaces || competitors.length === 0) return m;
        const ai = getCachedAiAnalysis(competitors, allEvents, allRaces).analysis;
        ai.allProfiles.forEach(p => {
            // Blend form & career power for realistic relay speed prediction
            const score = p.formScore * 0.55 + p.careerPowerRating * 0.45;
            m.set(p.id, Math.round(score));
        });
        return m;
    }, [competitors, allEvents, allRaces]);

    const getScore = (id: number) => ratingMap.get(id) ?? 50;

    const addToTeam1 = () => {
        if (selectedForTeam1) {
            onTeam1Change([...team1, selectedForTeam1]);
            setSelectedForTeam1('');
        }
    };

    const addToTeam2 = () => {
        if (selectedForTeam2) {
            onTeam2Change([...team2, selectedForTeam2]);
            setSelectedForTeam2('');
        }
    };

    const removeFromTeam1 = (index: number) => onTeam1Change(team1.filter((_, i) => i !== index));
    const removeFromTeam2 = (index: number) => onTeam2Change(team2.filter((_, i) => i !== index));

    const moveUp1 = (index: number) => {
        if (index === 0) return;
        const next = [...team1];
        [next[index - 1], next[index]] = [next[index], next[index - 1]];
        onTeam1Change(next);
    };
    const moveDown1 = (index: number) => {
        if (index === team1.length - 1) return;
        const next = [...team1];
        [next[index], next[index + 1]] = [next[index + 1], next[index]];
        onTeam1Change(next);
    };
    const moveUp2 = (index: number) => {
        if (index === 0) return;
        const next = [...team2];
        [next[index - 1], next[index]] = [next[index], next[index - 1]];
        onTeam2Change(next);
    };
    const moveDown2 = (index: number) => {
        if (index === team2.length - 1) return;
        const next = [...team2];
        [next[index], next[index + 1]] = [next[index + 1], next[index]];
        onTeam2Change(next);
    };

    const togglePool = (id: number) => {
        setPoolIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
    };

    const handleAutoBalance = () => {
        // Use selected pool if >= 2, otherwise rebalance existing runners in team1 + team2
        const sourceIds = poolIds.length >= 2 ? [...poolIds] : [...team1, ...team2];
        if (sourceIds.length < 2) {
            toast.error('Sélectionnez au moins 2 coureurs pour équilibrer les équipes');
            return;
        }
        if (sourceIds.length % 2 !== 0) {
            toast.error(`Sélectionnez un nombre pair de coureurs (actuellement ${sourceIds.length})`);
            return;
        }

        const n = sourceIds.length;
        const half = n / 2;
        const items = sourceIds.map(id => ({ id, score: getScore(id) }));

        let bestT1: number[] = [];
        let bestT2: number[] = [];
        let bestDiff = Infinity;

        if (n <= 14) {
            // Exact optimal partition search (fixing item 0 in Team 1 removes mirror duplicates)
            const totalSum = items.reduce((a, b) => a + b.score, 0);
            const choose = (startIdx: number, chosen: number[], sum: number) => {
                if (chosen.length === half) {
                    const diff = Math.abs(sum - (totalSum - sum));
                    if (diff < bestDiff) {
                        bestDiff = diff;
                        const chosenSet = new Set(chosen);
                        bestT1 = chosen.map(i => items[i].id);
                        bestT2 = items.filter((_, i) => !chosenSet.has(i)).map(x => x.id);
                    }
                    return;
                }
                for (let i = startIdx; i < n; i++) {
                    chosen.push(i);
                    choose(i + 1, chosen, sum + items[i].score);
                    chosen.pop();
                }
            };
            choose(1, [0], items[0].score);
        } else {
            // Greedy snake draft for large relays
            const sorted = [...items].sort((a, b) => b.score - a.score);
            let s1 = 0, s2 = 0;
            sorted.forEach(item => {
                if ((bestT1.length < half && s1 <= s2) || bestT2.length >= half) {
                    bestT1.push(item.id);
                    s1 += item.score;
                } else {
                    bestT2.push(item.id);
                    s2 += item.score;
                }
            });
        }

        // Order each team from weakest to strongest anchor (best runner finishes!)
        bestT1.sort((a, b) => getScore(a) - getScore(b));
        bestT2.sort((a, b) => getScore(a) - getScore(b));

        onTeam1Change(bestT1);
        onTeam2Change(bestT2);
        toast.success('Équipes équilibrées automatiquement par l\'IA !');
    };

    const getCompetitorName = (id: number) =>
        getFirstName(competitors.find(c => c.id === id)?.name) || 'Inconnu';

    const team1Avg = team1.length > 0 ? Math.round(team1.reduce((a, id) => a + getScore(id), 0) / team1.length) : 0;
    const team2Avg = team2.length > 0 ? Math.round(team2.reduce((a, id) => a + getScore(id), 0) / team2.length) : 0;
    const balanceGap = Math.abs(team1Avg - team2Avg);
    const estGapSec = (balanceGap * 0.45 * Math.max(1, team1.length)).toFixed(1);

    return (
        <div className="space-y-6">
            {/* AI Auto-Balancer Panel */}
            <div className="glass-panel p-5 rounded-2xl border border-violet-500/30 bg-gradient-to-br from-violet-950/35 via-slate-900/80 to-slate-900/60 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-violet-500/20 border border-violet-400/40 flex items-center justify-center text-violet-300">
                            <Scale className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-base font-black text-white flex items-center gap-2">
                                <span>Équilibreur Automatique IA</span>
                                <Sparkles className="w-4 h-4 text-violet-400" />
                            </h3>
                            <p className="text-xs text-slate-400">
                                Sélectionnez les participants ci-dessous (nombre pair) puis cliquez pour créer 2 équipes les plus serrées possible
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleAutoBalance}
                        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 hover:from-violet-500 hover:to-indigo-400 text-white font-bold text-xs shadow-lg shadow-violet-600/25 transition-all hover:scale-[1.02] shrink-0"
                    >
                        <Scale className="w-4 h-4" />
                        <span>Équilibrer ({poolIds.length >= 2 ? poolIds.length : team1.length + team2.length} coureurs)</span>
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
                                    'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5',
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

            {/* Balance Prediction Banner when both teams have runners */}
            {team1.length > 0 && team2.length > 0 && team1.length === team2.length && (
                <div className="p-4 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-4 font-bold">
                        <span className="text-blue-300">Équipe 1 : <strong className="font-mono text-white">{team1Avg}</strong>/100</span>
                        <span className="text-slate-500">vs</span>
                        <span className="text-emerald-300">Équipe 2 : <strong className="font-mono text-white">{team2Avg}</strong>/100</span>
                    </div>
                    <span className={clsx(
                        'px-3 py-1 rounded-full font-black border',
                        balanceGap <= 3
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                            : balanceGap <= 8
                                ? 'bg-amber-500/20 text-amber-300 border-amber-400/40'
                                : 'bg-rose-500/20 text-rose-300 border-rose-400/40'
                    )}>
                        {balanceGap <= 3 ? '⚖️ Ultra équilibré' : balanceGap <= 8 ? 'Équilibré' : 'Déséquilibré'} · Écart estimé ~{estGapSec}s
                    </span>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Team 1 */}
                <div className="glass-panel p-6 rounded-2xl border-t-4 border-t-blue-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Users className="w-5 h-5 text-blue-500" />
                            <h4 className="text-lg font-bold">Équipe 1</h4>
                            <span className="text-sm text-slate-400">({team1.length})</span>
                        </div>
                        {team1.length > 0 && (
                            <span className="text-xs font-mono font-bold text-blue-300 bg-blue-500/15 px-2.5 py-0.5 rounded-lg">
                                Niv. moy. {team1Avg}
                            </span>
                        )}
                    </div>

                    <div className="flex gap-2 mb-4">
                        <select
                            value={selectedForTeam1}
                            onChange={e => setSelectedForTeam1(Number(e.target.value) || '')}
                            className="flex-1 px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-sm"
                        >
                            <option value="">Ajouter manuellement un coureur</option>
                            {competitors.map(c => (
                                <option key={c.id} value={c.id}>{getFirstName(c.name)} (IA {getScore(c.id!)})</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            onClick={addToTeam1}
                            disabled={!selectedForTeam1}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-2">
                        {team1.length === 0 ? (
                            <div className="text-center text-slate-500 text-sm py-8">Aucun coureur ajouté</div>
                        ) : (
                            team1.map((competitorId, index) => (
                                <div key={index} className="flex items-center gap-2 p-3 bg-white/5 rounded-lg">
                                    <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center text-xs font-bold">
                                        {index + 1}
                                    </span>
                                    <span className="flex-1 font-medium">{getCompetitorName(competitorId)}</span>
                                    <span className="text-[11px] font-mono text-slate-400 mr-1">{getScore(competitorId)}</span>
                                    <button type="button" onClick={() => moveUp1(index)} disabled={index === 0} className="p-1 hover:bg-white/10 disabled:opacity-30 rounded"><ArrowUp className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => moveDown1(index)} disabled={index === team1.length - 1} className="p-1 hover:bg-white/10 disabled:opacity-30 rounded"><ArrowDown className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => removeFromTeam1(index)} className="p-1 hover:bg-red-500/20 text-red-500 rounded"><X className="w-4 h-4" /></button>
                                </div>
                            ))
                        )}
                    </div>
                </div>

                {/* Team 2 */}
                <div className="glass-panel p-6 rounded-2xl border-t-4 border-t-emerald-500">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <Users className="w-5 h-5 text-emerald-500" />
                            <h4 className="text-lg font-bold">Équipe 2</h4>
                            <span className="text-sm text-slate-400">({team2.length})</span>
                        </div>
                        {team2.length > 0 && (
                            <span className="text-xs font-mono font-bold text-emerald-300 bg-emerald-500/15 px-2.5 py-0.5 rounded-lg">
                                Niv. moy. {team2Avg}
                            </span>
                        )}
                    </div>

                    <div className="flex gap-2 mb-4">
                        <select
                            value={selectedForTeam2}
                            onChange={e => setSelectedForTeam2(Number(e.target.value) || '')}
                            className="flex-1 px-3 py-2 bg-slate-800 border border-white/10 rounded-lg text-sm"
                        >
                            <option value="">Ajouter manuellement un coureur</option>
                            {competitors.map(c => (
                                <option key={c.id} value={c.id}>{getFirstName(c.name)} (IA {getScore(c.id!)})</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            onClick={addToTeam2}
                            disabled={!selectedForTeam2}
                            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 text-white rounded-lg transition-colors"
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="space-y-2">
                        {team2.length === 0 ? (
                            <div className="text-center text-slate-500 text-sm py-8">Aucun coureur ajouté</div>
                        ) : (
                            team2.map((competitorId, index) => (
                                <div key={index} className="flex items-center gap-2 p-3 bg-white/5 rounded-lg">
                                    <span className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-xs font-bold">
                                        {index + 1}
                                    </span>
                                    <span className="flex-1 font-medium">{getCompetitorName(competitorId)}</span>
                                    <span className="text-[11px] font-mono text-slate-400 mr-1">{getScore(competitorId)}</span>
                                    <button type="button" onClick={() => moveUp2(index)} disabled={index === 0} className="p-1 hover:bg-white/10 disabled:opacity-30 rounded"><ArrowUp className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => moveDown2(index)} disabled={index === team2.length - 1} className="p-1 hover:bg-white/10 disabled:opacity-30 rounded"><ArrowDown className="w-4 h-4" /></button>
                                    <button type="button" onClick={() => removeFromTeam2(index)} className="p-1 hover:bg-red-500/20 text-red-500 rounded"><X className="w-4 h-4" /></button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>

            {team1.length !== team2.length && team1.length > 0 && team2.length > 0 && (
                <div className="glass-panel p-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30">
                    <p className="text-yellow-500 text-sm text-center">
                        ⚠️ Les deux équipes doivent avoir le même nombre de passages ({team1.length} vs {team2.length})
                    </p>
                </div>
            )}
        </div>
    );
};
