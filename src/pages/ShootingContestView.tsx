import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    db,
    type ShootingMatch,
    type ShootingMatchParticipant,
    type ShootingStage,
} from '../db/db';
import {
    SHOOTING_FORMAT_META,
    SHOOTING_WEAPON_META,
    autoRankParticipants,
    buildKnockoutQualifiersFromPools,
    buildShootingWhatsAppRecap,
    computeContestStandings,
    computePoolStandings,
    computeShotAccuracy,
    createDefaultSeries,
    createMatchParticipant,
    generateBracketMatches,
    getPrestigeMeta,
    recomputeParticipantTotals,
} from '../utils/shootingStats';
import { getFirstName } from '../utils/formatName';
import {
    ArrowLeft,
    Trophy,
    Crosshair,
    CheckCircle2,
    Clock,
    Plus,
    Trash2,
    Copy,
    Check,
    Crown,
    Swords,
    X,
    Sparkles,
    RotateCcw,
    Zap,
} from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
// @ts-ignore
import confetti from 'canvas-confetti';

type ViewTab = 'pools' | 'bracket' | 'matches' | 'standings';

export const ShootingContestView = ({ readOnly = false }: { readOnly?: boolean }) => {
    const { id } = useParams();
    const contestId = Number(id);
    const navigate = useNavigate();

    const contest = useLiveQuery(() => db.shootingContests.get(contestId), [contestId]);
    const matches = useLiveQuery(
        () => db.shootingMatches.where('contestId').equals(contestId).sortBy('roundNumber'),
        [contestId]
    );
    const competitors = useLiveQuery(() => db.competitors.toArray());

    const [activeTab, setActiveTab] = useState<ViewTab | null>(null);
    const [editingMatch, setEditingMatch] = useState<ShootingMatch | null>(null);
    const [draftParticipants, setDraftParticipants] = useState<ShootingMatchParticipant[]>([]);
    const [copied, setCopied] = useState(false);

    // Add free match modal
    const [showAddMatch, setShowAddMatch] = useState(false);
    const [newMatchPlayers, setNewMatchPlayers] = useState<number[]>([]);
    const [newMatchLabel, setNewMatchLabel] = useState('');

    const compNameMap = useMemo(() => {
        const m = new Map<number, string>();
        (competitors || []).forEach(c => {
            if (c.id !== undefined) m.set(c.id, getFirstName(c.name) || c.name);
        });
        return m;
    }, [competitors]);

    const koStages: ShootingStage[] = ['round_of_16', 'quarter', 'semi', 'third_place', 'final'];
    const poolMatches = useMemo(() => (matches || []).filter(m => m.stage === 'pool'), [matches]);
    const koMatches = useMemo(() => (matches || []).filter(m => koStages.includes(m.stage)), [matches]);
    const otherMatches = useMemo(
        () => (matches || []).filter(m => m.stage !== 'pool' && !koStages.includes(m.stage)),
        [matches]
    );

    const standings = useMemo(() => {
        if (!contest || !matches) return [];
        return computeContestStandings(contest, matches);
    }, [contest, matches]);

    if (!contest) {
        return (
            <div className="p-8 text-center space-y-4">
                <div className="text-slate-400">Concours introuvable ou en cours de chargement...</div>
                <button
                    type="button"
                    onClick={() => navigate('/shooting')}
                    className="px-4 py-2 rounded-xl bg-white/10 text-white text-sm font-bold"
                >
                    Retour aux Concours de Tir
                </button>
            </div>
        );
    }

    const defaultTab: ViewTab =
        contest.format === 'poules_ko'
            ? koMatches.length > 0 && poolMatches.every(m => m.status === 'finished')
                ? 'bracket'
                : 'pools'
            : contest.format === 'bracket'
                ? 'bracket'
                : 'matches';
    const currentTab = activeTab || defaultTab;

    const wMeta = SHOOTING_WEAPON_META[contest.weapon];
    const fMeta = SHOOTING_FORMAT_META[contest.format];
    const pMeta = getPrestigeMeta(contest.prestige);
    const totalMatches = (matches || []).length;
    const finishedCount = (matches || []).filter(m => m.status === 'finished').length;

    const getName = (cid: number) => compNameMap.get(cid) || 'Inconnu';

    // -------------------------------------------------------------------------
    // MATCH EDITING (PAS DE TIR INTERACTIF)
    // -------------------------------------------------------------------------
    const openMatchModal = (match: ShootingMatch) => {
        if (readOnly) return;
        if (match.participants.length < 2) {
            toast('En attente des qualifiés du tour précédent', { icon: '⏳' });
            return;
        }
        const cloned = match.participants.map(p => ({
            ...p,
            series:
                p.series && p.series.length > 0
                    ? p.series.map(s => ({ ...s }))
                    : createDefaultSeries(contest.shotsPerMatch),
        }));
        const ranked = match.status === 'finished' ? cloned : autoRankParticipants(cloned);
        setDraftParticipants(ranked);
        setEditingMatch(match);
    };

    const updateSeries = (pIdx: number, sIdx: number, patch: Partial<{ hits: number; spares: number }>) => {
        setDraftParticipants(prev => {
            const next = prev.map((p, i) => {
                if (i !== pIdx) return p;
                const series = p.series.map((s, j) => (j === sIdx ? { ...s, ...patch } : s));
                return recomputeParticipantTotals({ ...p, series });
            });
            return autoRankParticipants(next);
        });
    };

    const setManualRank = (pIdx: number, rank: number) => {
        setDraftParticipants(prev => {
            const next = prev.map((p, i) => ({ ...p, rank: i === pIdx ? rank : p.rank }));
            // Ensure unique ranks if swapped
            const targetOldRank = prev[pIdx].rank;
            if (targetOldRank && targetOldRank !== rank) {
                const otherIdx = prev.findIndex((p, i) => i !== pIdx && p.rank === rank);
                if (otherIdx !== -1) next[otherIdx] = { ...next[otherIdx], rank: targetOldRank };
            }
            return next;
        });
    };

    const advanceBracketIfNeeded = async (savedMatch: ShootingMatch, winnerId: number, loserId?: number) => {
        if (!matches) return;
        const stage = savedMatch.stage;
        if (!['round_of_16', 'quarter', 'semi'].includes(stage)) return;

        const sameStage = matches
            .filter(m => m.stage === stage)
            .sort((a, b) => a.roundNumber - b.roundNumber);
        const idxInStage = sameStage.findIndex(m => m.id === savedMatch.id);
        if (idxInStage === -1) return;

        const nextStage: ShootingStage =
            stage === 'round_of_16' ? 'quarter' : stage === 'quarter' ? 'semi' : 'final';
        const nextStageMatches = matches
            .filter(m => m.stage === nextStage)
            .sort((a, b) => a.roundNumber - b.roundNumber);
        const targetMatch = nextStageMatches[Math.floor(idxInStage / 2)];
        const slotIndex = idxInStage % 2;

        const placePlayerInSlot = async (target: ShootingMatch | undefined, slot: number, playerId: number) => {
            if (!target || !target.id) return;
            const current = [...target.participants];
            // Check if player already in target
            if (current.some(p => p.competitorId === playerId)) return;
            if (current.length <= slot) {
                while (current.length < slot) {
                    // Wait for slot 0? Simply push cleanly
                    break;
                }
                current.push(createMatchParticipant(playerId, contest.shotsPerMatch));
            } else {
                current[slot] = createMatchParticipant(playerId, contest.shotsPerMatch);
            }
            await db.shootingMatches.update(target.id, { participants: current });
        };

        await placePlayerInSlot(targetMatch, slotIndex, winnerId);

        // If Semi-final, send loser to Petite Finale (third_place)!
        if (stage === 'semi' && loserId !== undefined) {
            const thirdMatch = matches.find(m => m.stage === 'third_place');
            await placePlayerInSlot(thirdMatch, idxInStage, loserId);
        }
    };

    const handleSaveMatch = async () => {
        if (!editingMatch || !editingMatch.id) return;
        const normalized = draftParticipants.map(recomputeParticipantTotals);

        let winnerId: number | undefined;
        let loserId: number | undefined;

        if (contest.format === 'relay') {
            // Compute best team
            const teamAgg = new Map<number, { hits: number; spares: number }>();
            normalized.forEach(p => {
                if (p.teamId === undefined) return;
                const cur = teamAgg.get(p.teamId) || { hits: 0, spares: 0 };
                cur.hits += p.totalHits;
                cur.spares += p.totalSpares;
                teamAgg.set(p.teamId, cur);
            });
            const sortedTeams = Array.from(teamAgg.entries()).sort((a, b) =>
                b[1].hits !== a[1].hits ? b[1].hits - a[1].hits : a[1].spares - b[1].spares
            );
            winnerId = sortedTeams[0]?.[0];
            const teamRankMap = new Map<number, number>();
            sortedTeams.forEach(([tid], idx) => teamRankMap.set(tid, idx + 1));
            normalized.forEach(p => {
                if (p.teamId !== undefined) p.rank = teamRankMap.get(p.teamId);
            });
        } else {
            const sorted = [...normalized].sort((a, b) => (a.rank || 99) - (b.rank || 99));
            winnerId = sorted[0]?.competitorId;
            loserId = sorted[1]?.competitorId;
        }

        const updatedMatch: ShootingMatch = {
            ...editingMatch,
            status: 'finished',
            participants: normalized,
            winnerId,
        };

        await db.shootingMatches.update(editingMatch.id, {
            status: 'finished',
            participants: normalized,
            winnerId,
        });

        if (winnerId !== undefined) {
            await advanceBracketIfNeeded(updatedMatch, winnerId, loserId);
        }

        if (editingMatch.stage === 'final') {
            await db.shootingContests.update(contestId, { status: 'finished' });
            confetti({ particleCount: 130, spread: 80, origin: { y: 0.55 } });
            toast.success(`🏆 ${winnerId ? getName(winnerId) : ''} remporte le concours !`);
        } else {
            toast.success('Résultat du pas de tir enregistré !', { icon: '🎯' });
        }

        setEditingMatch(null);
    };

    const handleResetMatch = async () => {
        if (!editingMatch || !editingMatch.id) return;
        const resetP = editingMatch.participants.map(p =>
            createMatchParticipant(p.competitorId, contest.shotsPerMatch, p.teamId)
        );
        await db.shootingMatches.update(editingMatch.id, {
            status: 'pending',
            participants: resetP,
            winnerId: undefined,
        });
        toast('Match remis en attente', { icon: '↩️' });
        setEditingMatch(null);
    };

    // -------------------------------------------------------------------------
    // GENERATE KNOCKOUT PHASE FROM POOLS
    // -------------------------------------------------------------------------
    const handleGenerateKO = async () => {
        if (koMatches.length > 0) {
            if (!confirm('Une phase finale existe déjà. La régénérer depuis le classement actuel des poules ?')) return;
            await db.shootingMatches.bulkDelete(koMatches.map(m => m.id!).filter(Boolean));
        }

        const qualifiers = buildKnockoutQualifiersFromPools(contest, poolMatches);
        if (qualifiers.length < 2) {
            toast.error('Pas assez de qualifiés pour générer une phase finale');
            return;
        }

        const startRound = (matches?.length || 0) + 1;
        const generated = generateBracketMatches(contestId, qualifiers, contest.shotsPerMatch, startRound);
        await db.shootingMatches.bulkAdd(generated);
        setActiveTab('bracket');
        toast.success(`Phase finale générée (${qualifiers.length} qualifiés) !`, { icon: '🏆' });
    };

    // -------------------------------------------------------------------------
    // ADD FREE MATCH (2 OR 3 PLAYERS, OR NEW RELAY MANCHE)
    // -------------------------------------------------------------------------
    const handleAddMatch = async () => {
        const nextRound = (matches?.length || 0) + 1;
        if (contest.format === 'relay' && contest.teams) {
            const participants = contest.teams.flatMap(t =>
                t.memberIds.map(cid => createMatchParticipant(cid, contest.shotsPerMatch, t.id))
            );
            await db.shootingMatches.add({
                contestId,
                stage: 'relay',
                roundNumber: nextRound,
                label: `Manche ${otherMatches.length + 1} — Relais Tir`,
                status: 'pending',
                participants,
            });
            toast.success('Nouvelle manche de relais ajoutée !');
            return;
        }

        if (newMatchPlayers.length < 2 || newMatchPlayers.length > 3) {
            toast.error('Choisissez 2 ou 3 tireurs');
            return;
        }
        await db.shootingMatches.add({
            contestId,
            stage: contest.format === 'league' ? 'league' : 'duel',
            roundNumber: nextRound,
            label:
                newMatchLabel.trim() ||
                `${newMatchPlayers.length === 3 ? 'Triel' : 'Duel'} #${otherMatches.length + 1}`,
            status: 'pending',
            participants: newMatchPlayers.map(cid => createMatchParticipant(cid, contest.shotsPerMatch)),
        });
        setShowAddMatch(false);
        setNewMatchPlayers([]);
        setNewMatchLabel('');
        toast.success('Match ajouté !');
    };

    const toggleContestStatus = async () => {
        const next = contest.status === 'finished' ? 'active' : 'finished';
        await db.shootingContests.update(contestId, { status: next });
        if (next === 'finished') {
            confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 } });
            toast.success('Concours clôturé et points validés !', { icon: '🏆' });
        } else {
            toast('Concours rouvert');
        }
    };

    const handleDeleteContest = async () => {
        if (!confirm(`Supprimer définitivement le concours "${contest.name}" et tous ses matchs ?`)) return;
        await db.shootingMatches.where('contestId').equals(contestId).delete();
        await db.shootingContests.delete(contestId);
        toast.success('Concours supprimé');
        navigate('/shooting');
    };

    const handleCopyRecap = async () => {
        const text = buildShootingWhatsAppRecap(contest, standings, compNameMap);
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            toast.success('Bilan copié pour WhatsApp !');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Impossible de copier');
        }
    };

    // -------------------------------------------------------------------------
    // MATCH CARD RENDERER
    // -------------------------------------------------------------------------
    const renderMatchCard = (m: ShootingMatch) => {
        const isDone = m.status === 'finished';
        const isBye = isDone && m.participants.length === 1;

        return (
            <div
                key={m.id}
                onClick={() => openMatchModal(m)}
                className={clsx(
                    'rounded-2xl border p-4 transition-all space-y-2.5',
                    !readOnly && m.participants.length >= 2 && 'cursor-pointer hover:border-amber-400/60 hover:bg-white/[0.06]',
                    isDone
                        ? 'bg-slate-900/80 border-emerald-500/25'
                        : m.stage === 'final'
                            ? 'bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-900 border-amber-400/50'
                            : 'bg-slate-900/60 border-white/10'
                )}
            >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-black uppercase tracking-wider text-slate-400">
                        {m.label || m.groupName || `Match #${m.roundNumber}`}
                    </span>
                    <span
                        className={clsx(
                            'px-2 py-0.5 rounded-full font-bold',
                            isDone ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'
                        )}
                    >
                        {isBye ? 'Exempt' : isDone ? 'Terminé' : readOnly ? 'À venir' : 'Saisir →'}
                    </span>
                </div>

                {m.participants.length === 0 ? (
                    <div className="text-xs text-slate-500 italic py-2">En attente des qualifiés...</div>
                ) : contest.format === 'relay' && contest.teams ? (
                    <div className="space-y-2">
                        {contest.teams.map(team => {
                            const members = m.participants.filter(p => p.teamId === team.id);
                            const totalHits = members.reduce((s, p) => s + p.totalHits, 0);
                            const totalSpares = members.reduce((s, p) => s + p.totalSpares, 0);
                            const isWinner = isDone && m.winnerId === team.id;
                            return (
                                <div
                                    key={team.id}
                                    className={clsx(
                                        'p-2.5 rounded-xl border flex items-center justify-between gap-2 text-sm',
                                        isWinner
                                            ? 'bg-emerald-500/15 border-emerald-400/40 text-white'
                                            : 'bg-white/5 border-white/5 text-slate-300'
                                    )}
                                >
                                    <div>
                                        <div className="font-black flex items-center gap-1.5">
                                            {isWinner && <Crown className="w-3.5 h-3.5 text-yellow-400" />}
                                            <span>{team.name}</span>
                                        </div>
                                        <div className="text-[11px] text-slate-400">
                                            {team.memberIds.map(id => getName(id)).join(' • ')}
                                        </div>
                                    </div>
                                    {isDone && (
                                        <div className="text-right font-mono text-xs">
                                            <div className="font-black text-white">{totalHits} cibles</div>
                                            <div className="text-amber-300">{totalSpares} pioche{totalSpares > 1 ? 's' : ''}</div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <div className="space-y-1.5">
                        {m.participants.map(p => {
                            const isWinner = isDone && (p.rank === 1 || m.winnerId === p.competitorId);
                            const acc = computeShotAccuracy(p.totalHits, p.totalSpares);
                            return (
                                <div
                                    key={p.competitorId}
                                    className={clsx(
                                        'px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-sm border',
                                        isWinner
                                            ? 'bg-emerald-500/15 border-emerald-400/40 text-white font-black'
                                            : 'bg-white/[0.03] border-white/5 text-slate-300 font-semibold'
                                    )}
                                >
                                    <div className="flex items-center gap-2 min-w-0">
                                        {isDone && p.rank && (
                                            <span className="text-xs font-mono text-slate-400 w-5">
                                                {p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : '🥉'}
                                            </span>
                                        )}
                                        <span className="truncate">{getName(p.competitorId)}</span>
                                    </div>

                                    {isDone && !isBye && (
                                        <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                                            <span className="text-emerald-300 font-bold">
                                                {p.totalHits}/{p.series.length * 5}
                                            </span>
                                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">
                                                +{p.totalSpares}p
                                            </span>
                                            <span className="text-slate-400 hidden sm:inline">{acc.toFixed(0)}%</span>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    };

    // Bracket stage columns
    const rawBracketColumns: { stage: ShootingStage; title: string; list: ShootingMatch[] }[] = [
        { stage: 'round_of_16', title: 'Huitièmes', list: koMatches.filter(m => m.stage === 'round_of_16') },
        { stage: 'quarter', title: 'Quarts de finale', list: koMatches.filter(m => m.stage === 'quarter') },
        { stage: 'semi', title: 'Demi-finales', list: koMatches.filter(m => m.stage === 'semi') },
        {
            stage: 'final',
            title: 'Finales',
            list: [
                ...koMatches.filter(m => m.stage === 'final'),
                ...koMatches.filter(m => m.stage === 'third_place'),
            ],
        },
    ];
    const bracketColumns = rawBracketColumns.filter(col => col.list.length > 0);

    return (
        <div className="space-y-7 pb-16">
            {/* Header */}
            <div className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-slate-950 via-stone-900/95 to-amber-950/50 p-6 shadow-2xl">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                        <button
                            type="button"
                            onClick={() => navigate('/shooting')}
                            className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-colors cursor-pointer shrink-0"
                        >
                            <ArrowLeft className="w-5 h-5" />
                        </button>
                        <div>
                            <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                <span className={clsx('px-2.5 py-0.5 rounded-full text-xs font-black border', wMeta.badgeClass)}>
                                    {wMeta.emoji} {wMeta.label}
                                </span>
                                <span className={clsx('px-2.5 py-0.5 rounded-full text-xs font-bold border', fMeta.badgeClass)}>
                                    {fMeta.label}
                                </span>
                                <span className={clsx('px-2.5 py-0.5 rounded-full text-xs font-bold border', pMeta.colorClass)}>
                                    {pMeta.stars} • {pMeta.label}
                                </span>
                                <span
                                    className={clsx(
                                        'px-2.5 py-0.5 rounded-full text-xs font-bold inline-flex items-center gap-1',
                                        contest.status === 'finished'
                                            ? 'bg-emerald-500/15 text-emerald-300'
                                            : 'bg-amber-500/15 text-amber-300'
                                    )}
                                >
                                    {contest.status === 'finished' ? (
                                        <>
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Terminé
                                        </>
                                    ) : (
                                        <>
                                            <Clock className="w-3.5 h-3.5" /> En cours ({finishedCount}/{totalMatches})
                                        </>
                                    )}
                                </span>
                            </div>
                            <h1 className="text-2xl sm:text-3xl font-black text-white">{contest.name}</h1>
                            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1.5">
                                <span>📅 {new Date(contest.date).toLocaleDateString('fr-FR')}</span>
                                {contest.location && <span>📍 {contest.location}</span>}
                                <span>👥 {contest.participantIds.length} tireurs</span>
                                <span>
                                    🎯 {contest.shotsPerMatch} tirs ({Math.round(contest.shotsPerMatch / 5)} séries de 5 + pioches)
                                </span>
                                <span>⚔️ {contest.playersPerMatch} tireurs/série</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {standings.length > 0 && (
                            <button
                                type="button"
                                onClick={handleCopyRecap}
                                className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-amber-300" />}
                                <span>{copied ? 'Copié !' : 'Bilan WhatsApp'}</span>
                            </button>
                        )}
                        {!readOnly && (
                            <>
                                {(contest.format === 'duels' || contest.format === 'league' || contest.format === 'relay') && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (contest.format === 'relay') handleAddMatch();
                                            else setShowAddMatch(true);
                                        }}
                                        className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                        <span>{contest.format === 'relay' ? 'Nouvelle manche' : 'Ajouter un match'}</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={toggleContestStatus}
                                    className={clsx(
                                        'px-3.5 py-2 rounded-xl text-xs font-black border inline-flex items-center gap-1.5 cursor-pointer',
                                        contest.status === 'finished'
                                            ? 'bg-slate-800 border-white/15 text-slate-300 hover:text-white'
                                            : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                                    )}
                                >
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>{contest.status === 'finished' ? 'Rouvrir' : 'Clôturer'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDeleteContest}
                                    className="p-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 cursor-pointer"
                                    title="Supprimer ce concours"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Podium Strip if finished or has leader */}
            {standings.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {standings.slice(0, 3).map((s, idx) => (
                        <div
                            key={`${s.competitorId}-${idx}`}
                            className={clsx(
                                'glass-panel p-4 rounded-2xl border flex items-center justify-between gap-3',
                                idx === 0
                                    ? 'border-yellow-400/50 bg-yellow-500/10'
                                    : idx === 1
                                        ? 'border-slate-400/40 bg-slate-500/10'
                                        : 'border-orange-500/40 bg-orange-500/10'
                            )}
                        >
                            <div className="flex items-center gap-3">
                                <span className="text-2xl">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</span>
                                <div>
                                    <div className="font-black text-white text-lg">
                                        {getName(s.competitorId)}
                                        {s.teamName && <span className="text-xs text-slate-400 ml-1.5">({s.teamName})</span>}
                                    </div>
                                    <div className="text-xs text-slate-400">
                                        {s.stageReached} • {s.wins}V/{s.played} • 🎯 {s.accuracy.toFixed(0)}%
                                    </div>
                                </div>
                            </div>
                            {s.prestigePoints > 0 && (
                                <span className="px-2.5 py-1 rounded-xl bg-yellow-500/20 border border-yellow-400/40 text-yellow-300 font-mono font-black text-xs shrink-0">
                                    +{s.prestigePoints} pts
                                </span>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* Internal Tabs */}
            <div className="flex flex-wrap gap-2">
                {contest.format === 'poules_ko' && (
                    <button
                        type="button"
                        onClick={() => setActiveTab('pools')}
                        className={clsx(
                            'px-4 py-2 rounded-xl text-sm font-bold border cursor-pointer',
                            currentTab === 'pools'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                                : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                        )}
                    >
                        📋 Poules ({poolMatches.filter(m => m.status === 'finished').length}/{poolMatches.length})
                    </button>
                )}
                {(contest.format === 'poules_ko' || contest.format === 'bracket') && (
                    <button
                        type="button"
                        onClick={() => setActiveTab('bracket')}
                        className={clsx(
                            'px-4 py-2 rounded-xl text-sm font-bold border cursor-pointer',
                            currentTab === 'bracket'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                                : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                        )}
                    >
                        🏆 Phase Finale ({koMatches.filter(m => m.status === 'finished').length}/{koMatches.length})
                    </button>
                )}
                {(contest.format === 'league' || contest.format === 'duels' || contest.format === 'relay') && (
                    <button
                        type="button"
                        onClick={() => setActiveTab('matches')}
                        className={clsx(
                            'px-4 py-2 rounded-xl text-sm font-bold border cursor-pointer',
                            currentTab === 'matches'
                                ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                                : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                        )}
                    >
                        ⚔️ Matchs ({otherMatches.filter(m => m.status === 'finished').length}/{otherMatches.length})
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => setActiveTab('standings')}
                    className={clsx(
                        'px-4 py-2 rounded-xl text-sm font-bold border cursor-pointer',
                        currentTab === 'standings'
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                            : 'bg-white/5 text-slate-400 border-white/10 hover:text-white'
                    )}
                >
                    📊 Classement du Concours
                </button>
            </div>

            {/* ================================================================= */}
            {/* POOLS VIEW                                                        */}
            {/* ================================================================= */}
            {currentTab === 'pools' && contest.poolAssignments && (
                <div className="space-y-8">
                    {!readOnly && (
                        <div className="glass-panel p-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="text-sm text-amber-100">
                                <span className="font-black">Phase de Poules :</span> cliquez sur n&apos;importe quel match pour saisir les cibles & balles de pioche. Dès que les poules sont prêtes, générez l&apos;arbre final !
                            </div>
                            <button
                                type="button"
                                onClick={handleGenerateKO}
                                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs inline-flex items-center gap-2 shrink-0 shadow-lg cursor-pointer"
                            >
                                <Sparkles className="w-4 h-4" />
                                <span>{koMatches.length > 0 ? 'Régénérer Phase Finale' : 'Générer Phase Finale 🏆'}</span>
                            </button>
                        </div>
                    )}

                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                        {Object.entries(contest.poolAssignments).map(([groupName, ids]) => {
                            const gMatches = poolMatches.filter(m => m.groupName === groupName);
                            const gStandings = computePoolStandings(ids, gMatches);

                            return (
                                <div key={groupName} className="glass-panel p-5 rounded-3xl border border-white/10 space-y-5">
                                    <div className="flex items-center justify-between">
                                        <h2 className="text-lg font-black text-amber-300">{groupName}</h2>
                                        <span className="text-xs text-slate-400 font-mono">
                                            {gMatches.filter(m => m.status === 'finished').length}/{gMatches.length} joués
                                        </span>
                                    </div>

                                    {/* Pool Table */}
                                    <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/40">
                                        <table className="w-full text-left text-xs">
                                            <thead className="bg-white/5 text-slate-400 uppercase">
                                                <tr>
                                                    <th className="p-2.5">#</th>
                                                    <th className="p-2.5">Tireur</th>
                                                    <th className="p-2.5 text-center">J</th>
                                                    <th className="p-2.5 text-center">V-D</th>
                                                    <th className="p-2.5 text-right">Pts</th>
                                                    <th className="p-2.5 text-right">Préc.</th>
                                                    <th className="p-2.5 text-right">Pioches/s</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5">
                                                {gStandings.map((row, idx) => (
                                                    <tr
                                                        key={row.competitorId}
                                                        className={clsx(idx < 2 && 'bg-emerald-500/[0.06]')}
                                                    >
                                                        <td className="p-2.5 font-mono font-bold text-slate-400">{idx + 1}</td>
                                                        <td className="p-2.5 font-bold text-white">{getName(row.competitorId)}</td>
                                                        <td className="p-2.5 text-center font-mono text-slate-400">{row.played}</td>
                                                        <td className="p-2.5 text-center font-mono">
                                                            <span className="text-emerald-400 font-bold">{row.wins}</span>-
                                                            <span className="text-rose-400">{row.losses}</span>
                                                        </td>
                                                        <td className="p-2.5 text-right font-mono font-black text-amber-300">
                                                            {row.poolPoints}
                                                        </td>
                                                        <td className="p-2.5 text-right font-mono text-emerald-300">
                                                            {row.seriesCount > 0 ? `${row.accuracy.toFixed(0)}%` : '-'}
                                                        </td>
                                                        <td className="p-2.5 text-right font-mono text-slate-300">
                                                            {row.seriesCount > 0 ? row.avgSparesPerSeries.toFixed(1) : '-'}
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* Pool Match Cards */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {gMatches.map(m => renderMatchCard(m))}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* BRACKET VIEW (VISUAL TREE)                                        */}
            {/* ================================================================= */}
            {currentTab === 'bracket' && (
                <div className="space-y-6">
                    {bracketColumns.length === 0 ? (
                        <div className="glass-panel p-10 rounded-3xl border border-white/10 text-center space-y-4">
                            <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
                            <h2 className="text-xl font-black text-white">Phase Finale pas encore générée</h2>
                            <p className="text-sm text-slate-400 max-w-md mx-auto">
                                Terminez vos matchs de poules puis cliquez ci-dessous pour croiser automatiquement les têtes de série en Quarts / Demies / Finale !
                            </p>
                            {!readOnly && (
                                <button
                                    type="button"
                                    onClick={handleGenerateKO}
                                    className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-sm shadow-lg cursor-pointer"
                                >
                                    🏆 Générer la Phase Finale maintenant
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="overflow-x-auto pb-4">
                            <div
                                className="grid gap-6 min-w-[720px]"
                                style={{ gridTemplateColumns: `repeat(${bracketColumns.length}, minmax(240px, 1fr))` }}
                            >
                                {bracketColumns.map(col => (
                                    <div key={col.stage} className="space-y-4">
                                        <div className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-400/30 text-center text-xs font-black uppercase tracking-widest text-amber-300">
                                            {col.title}
                                        </div>
                                        <div className="space-y-4 flex flex-col justify-around h-full">
                                            {col.list.map(m => renderMatchCard(m))}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* ================================================================= */}
            {/* MATCHES VIEW (LEAGUE / DUELS / RELAY)                             */}
            {/* ================================================================= */}
            {currentTab === 'matches' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {otherMatches.map(m => renderMatchCard(m))}
                </div>
            )}

            {/* ================================================================= */}
            {/* CONTEST STANDINGS TABLE                                           */}
            {/* ================================================================= */}
            {currentTab === 'standings' && (
                <div className="glass-panel rounded-3xl border border-white/10 overflow-x-auto">
                    {standings.length === 0 ? (
                        <div className="p-10 text-center text-slate-400 text-sm">
                            Aucun match terminé pour le moment.
                        </div>
                    ) : (
                        <table className="w-full text-left border-collapse text-sm">
                            <thead className="bg-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                                <tr>
                                    <th className="p-4">#</th>
                                    <th className="p-4">Tireur</th>
                                    <th className="p-4">Parcours</th>
                                    <th className="p-4 text-center">V - D</th>
                                    <th className="p-4 text-right">Précision</th>
                                    <th className="p-4 text-right">Pioches/Série</th>
                                    <th className="p-4 text-right">5/5</th>
                                    <th className="p-4 text-right">Pts Prestige</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {standings.map((row, idx) => (
                                    <tr key={`${row.competitorId}-${idx}`} className="hover:bg-white/5">
                                        <td className="p-4 font-mono font-black text-slate-400">
                                            {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`}
                                        </td>
                                        <td className="p-4 font-black text-white">
                                            {getName(row.competitorId)}
                                            {row.teamName && <span className="text-xs text-slate-400 ml-2">({row.teamName})</span>}
                                        </td>
                                        <td className="p-4 text-xs font-bold text-amber-300">{row.stageReached}</td>
                                        <td className="p-4 text-center font-mono">
                                            <span className="text-emerald-400 font-bold">{row.wins}V</span>-
                                            <span className="text-rose-400">{row.losses}D</span>
                                        </td>
                                        <td className="p-4 text-right font-mono font-bold text-emerald-300">
                                            {row.accuracy.toFixed(1)}%
                                        </td>
                                        <td className="p-4 text-right font-mono text-slate-200">
                                            {row.avgSparesPerSeries.toFixed(2)}
                                        </td>
                                        <td className="p-4 text-right font-mono text-cyan-300 font-bold">
                                            {row.perfectSeries}
                                        </td>
                                        <td className="p-4 text-right font-mono font-black text-yellow-300">
                                            {row.prestigePoints > 0 ? `+${row.prestigePoints}` : '0'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}

            {/* ================================================================= */}
            {/* INTERACTIVE SHOOTING RANGE MODAL (BIATHLON-APP ONLY)              */}
            {/* ================================================================= */}
            {!readOnly && editingMatch && (
                <div className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
                    <div className="w-full max-w-4xl bg-slate-900 border border-amber-400/35 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
                        {/* Modal Header */}
                        <div className="p-5 bg-gradient-to-r from-amber-500/20 via-slate-900 to-orange-500/15 border-b border-white/10 flex items-center justify-between gap-3">
                            <div>
                                <div className="text-xs font-black uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                                    <Crosshair className="w-3.5 h-3.5" />
                                    <span>Pas de Tir Interactif • {contest.shotsPerMatch} tirs ({Math.round(contest.shotsPerMatch / 5)} séries de 5)</span>
                                </div>
                                <h2 className="text-xl font-black text-white mt-0.5">
                                    {editingMatch.label || editingMatch.groupName || `Match #${editingMatch.roundNumber}`}
                                </h2>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEditingMatch(null)}
                                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-5 overflow-y-auto space-y-5 flex-1">
                            <div
                                className={clsx(
                                    'grid gap-4',
                                    draftParticipants.length === 2
                                        ? 'grid-cols-1 md:grid-cols-2'
                                        : 'grid-cols-1 md:grid-cols-3'
                                )}
                            >
                                {draftParticipants.map((p, pIdx) => {
                                    const acc = computeShotAccuracy(p.totalHits, p.totalSpares);
                                    const team = contest.teams?.find(t => t.id === p.teamId);

                                    return (
                                        <div
                                            key={`${p.competitorId}-${pIdx}`}
                                            className={clsx(
                                                'p-4 rounded-2xl border space-y-4',
                                                p.rank === 1
                                                    ? 'bg-emerald-500/[0.08] border-emerald-400/40'
                                                    : 'bg-slate-950/60 border-white/10'
                                            )}
                                        >
                                            {/* Shooter Header + Rank Override */}
                                            <div className="flex items-center justify-between gap-2">
                                                <div>
                                                    <div className="font-black text-lg text-white flex items-center gap-2">
                                                        <span>{getName(p.competitorId)}</span>
                                                        {team && (
                                                            <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/20 text-purple-300">
                                                                {team.name}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs font-mono text-slate-400">
                                                        {p.totalHits}/{p.series.length * 5} cibles • {p.totalSpares} pioche{p.totalSpares > 1 ? 's' : ''} • {acc.toFixed(0)}%
                                                    </div>
                                                </div>

                                                {contest.format !== 'relay' && (
                                                    <div className="flex gap-1">
                                                        {Array.from({ length: draftParticipants.length }, (_, rIdx) => rIdx + 1).map(r => (
                                                            <button
                                                                key={r}
                                                                type="button"
                                                                onClick={() => setManualRank(pIdx, r)}
                                                                className={clsx(
                                                                    'w-8 h-8 rounded-lg text-xs font-black border cursor-pointer transition-all',
                                                                    p.rank === r
                                                                        ? r === 1
                                                                            ? 'bg-yellow-400 text-slate-950 border-yellow-300 scale-105'
                                                                            : 'bg-slate-600 text-white border-slate-400'
                                                                        : 'bg-slate-900 text-slate-500 border-white/10 hover:text-white'
                                                                )}
                                                                title={`Définir ${r}e place (départage manuel / mort subite)`}
                                                            >
                                                                {r === 1 ? '🥇' : r === 2 ? '🥈' : '🥉'}
                                                            </button>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            {/* Series of 5 Targets */}
                                            <div className="space-y-3">
                                                {p.series.map((s, sIdx) => (
                                                    <div
                                                        key={sIdx}
                                                        className="p-3 rounded-xl bg-slate-900/90 border border-white/10 space-y-2.5"
                                                    >
                                                        <div className="flex items-center justify-between text-xs">
                                                            <span className="font-bold text-slate-400">
                                                                Série {sIdx + 1} (5 cibles)
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => updateSeries(pIdx, sIdx, { hits: 5, spares: 0 })}
                                                                className={clsx(
                                                                    'px-2 py-0.5 rounded-md text-[10px] font-black inline-flex items-center gap-1 cursor-pointer',
                                                                    s.hits === 5 && s.spares === 0
                                                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                                                        : 'bg-white/5 text-slate-400 hover:text-white'
                                                                )}
                                                            >
                                                                <Zap className="w-3 h-3" /> 5/5 Parfait
                                                            </button>
                                                        </div>

                                                        {/* 5 Clickable Biathlon Targets */}
                                                        <div className="flex items-center justify-between gap-2 px-1">
                                                            {[1, 2, 3, 4, 5].map(targetNum => {
                                                                const cleared = targetNum <= s.hits;
                                                                return (
                                                                    <button
                                                                        key={targetNum}
                                                                        type="button"
                                                                        onClick={() =>
                                                                            updateSeries(pIdx, sIdx, {
                                                                                hits: s.hits === targetNum ? targetNum - 1 : targetNum,
                                                                            })
                                                                        }
                                                                        className={clsx(
                                                                            'w-9 h-9 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer',
                                                                            cleared
                                                                                ? 'bg-white border-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.45)] scale-105'
                                                                                : 'bg-slate-950 border-slate-600 hover:border-slate-400'
                                                                        )}
                                                                        title={`Cible ${targetNum} (${cleared ? 'Blanchie' : 'Noire'})`}
                                                                    >
                                                                        <span
                                                                            className={clsx(
                                                                                'w-3 h-3 rounded-full',
                                                                                cleared ? 'bg-emerald-400' : 'bg-slate-800'
                                                                            )}
                                                                        />
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>

                                                        {/* Spare Bullets ("Balles de pioche") */}
                                                        <div className="flex items-center justify-between gap-2 pt-1">
                                                            <span className="text-[11px] font-bold text-amber-300">
                                                                Balles de pioche :
                                                            </span>
                                                            <div className="flex items-center gap-1">
                                                                {[0, 1, 2, 3].map(sp => (
                                                                    <button
                                                                        key={sp}
                                                                        type="button"
                                                                        onClick={() => updateSeries(pIdx, sIdx, { spares: sp })}
                                                                        className={clsx(
                                                                            'w-7 h-7 rounded-lg text-xs font-mono font-black border cursor-pointer',
                                                                            s.spares === sp
                                                                                ? 'bg-amber-500 text-slate-950 border-amber-300'
                                                                                : 'bg-slate-800 text-slate-400 border-white/10 hover:text-white'
                                                                        )}
                                                                    >
                                                                        {sp}
                                                                    </button>
                                                                ))}
                                                                <button
                                                                    type="button"
                                                                    onClick={() => updateSeries(pIdx, sIdx, { spares: s.spares + 1 })}
                                                                    className="px-2 h-7 rounded-lg text-xs font-mono font-black bg-white/10 hover:bg-white/15 text-amber-200 cursor-pointer"
                                                                    title="Ajouter une pioche (+1)"
                                                                >
                                                                    +
                                                                </button>
                                                                {s.spares > 3 && (
                                                                    <span className="text-xs font-mono font-black text-rose-300 ml-1">
                                                                        ({s.spares})
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 bg-slate-950/70 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                {editingMatch.status === 'finished' && (
                                    <button
                                        type="button"
                                        onClick={handleResetMatch}
                                        className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-400 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" /> Remettre en attente
                                    </button>
                                )}
                            </div>
                            <div className="flex items-center gap-2.5">
                                <button
                                    type="button"
                                    onClick={() => setEditingMatch(null)}
                                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-sm font-bold text-slate-300 cursor-pointer"
                                >
                                    Annuler
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveMatch}
                                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-black text-sm shadow-lg inline-flex items-center gap-2 cursor-pointer"
                                >
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>Valider le match</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* ADD FREE DUEL / TRIEL MODAL                                       */}
            {/* ================================================================= */}
            {!readOnly && showAddMatch && (
                <div className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-lg bg-slate-900 border border-amber-400/35 rounded-3xl p-6 space-y-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-black text-white flex items-center gap-2">
                                <Swords className="w-5 h-5 text-amber-400" />
                                <span>Ajouter un Duel ou Triel (2 ou 3 tireurs)</span>
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowAddMatch(false)}
                                className="p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <input
                            type="text"
                            value={newMatchLabel}
                            onChange={e => setNewMatchLabel(e.target.value)}
                            placeholder="Nom du match (optionnel, ex: Revanche Finale)"
                            className="w-full bg-slate-950 border border-white/15 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-amber-400"
                        />

                        <div className="space-y-2">
                            <div className="text-xs font-bold text-slate-400">
                                Sélectionnez 2 ou 3 tireurs ({newMatchPlayers.length}/3) :
                            </div>
                            <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto">
                                {contest.participantIds.map(cid => {
                                    const active = newMatchPlayers.includes(cid);
                                    return (
                                        <button
                                            key={cid}
                                            type="button"
                                            onClick={() =>
                                                setNewMatchPlayers(prev =>
                                                    prev.includes(cid)
                                                        ? prev.filter(x => x !== cid)
                                                        : prev.length < 3
                                                            ? [...prev, cid]
                                                            : prev
                                                )
                                            }
                                            className={clsx(
                                                'px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer',
                                                active
                                                    ? 'bg-amber-500 text-slate-950 border-amber-300'
                                                    : 'bg-slate-800 text-slate-300 border-white/10 hover:text-white'
                                            )}
                                        >
                                            {getName(cid)}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setShowAddMatch(false)}
                                className="px-4 py-2 rounded-xl bg-white/5 text-sm font-bold text-slate-300 cursor-pointer"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                disabled={newMatchPlayers.length < 2}
                                onClick={handleAddMatch}
                                className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black text-sm cursor-pointer"
                            >
                                Ajouter le match
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
