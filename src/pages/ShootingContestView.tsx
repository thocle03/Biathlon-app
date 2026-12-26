import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { goBack } from '../utils/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import {
    db,
    type ShootingFormat,
    type ShootingMatch,
    type ShootingMatchLeg,
    type ShootingMatchParticipant,
    type ShootingStage,
    type ShootingWeapon,
} from '../db/db';
import {
    SHOOTING_FORMAT_META,
    SHOOTING_PRESTIGE_LEVELS,
    SHOOTING_WEAPON_META,
    buildGroupMatches,
    buildKnockoutQualifiersFromPools,
    buildShootingWhatsAppRecap,
    computeAutoShootingHandicaps,
    computeContestEloDeltas,
    computeContestStandings,
    computePoolStandings,
    computeShootingGlobalStats,
    createMatchParticipant,
    generateAllPoolMatches,
    generateBracketMatches,
    getMatchRelativeHandicaps,
    getPrestigeEloMultiplier,
    getPrestigeMeta,
} from '../utils/shootingStats';
import { getFirstName } from '../utils/formatName';
import { downloadShootingBracketPng } from '../utils/shootingBracketPng';
import { ShootingStartBeeper } from '../components/ShootingStartBeeper';
import { ShootingTvBroadcast } from '../components/ShootingTvBroadcast';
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
    Settings2,
    Users,
    Pencil,
    Layers,
    Download,
    Maximize2,
    Minimize2,
} from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
// @ts-ignore
import confetti from 'canvas-confetti';

type ViewTab = 'pools' | 'bracket' | 'matches' | 'standings';

const STAGE_LABELS: Record<ShootingStage, string> = {
    pool: 'Poule',
    round_of_16: 'Huitième de finale',
    quarter: 'Quart de finale',
    semi: 'Demi-finale',
    third_place: 'Petite Finale (3e)',
    final: 'GRANDE FINALE',
    league: 'Championnat',
    duel: 'Duel / Triel',
    relay: 'Relais',
};

const toDateInput = (d: Date | string) => {
    const dt = new Date(d);
    if (isNaN(dt.getTime())) return new Date().toISOString().split('T')[0];
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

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
    const allShootingContests = useLiveQuery(() => db.shootingContests.toArray());
    const allShootingMatches = useLiveQuery(() => db.shootingMatches.toArray());

    const [activeTab, setActiveTab] = useState<ViewTab | null>(null);
    const [copied, setCopied] = useState(false);
    const [isTvMode, setIsTvMode] = useState(false);

    useEffect(() => {
        if (!isTvMode) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsTvMode(false);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isTvMode]);

    // Match scoring & structure editing modal
    const [editingMatch, setEditingMatch] = useState<ShootingMatch | null>(null);
    const [draftParticipants, setDraftParticipants] = useState<ShootingMatchParticipant[]>([]);
    const [draftMatchLabel, setDraftMatchLabel] = useState('');
    const [draftMatchStage, setDraftMatchStage] = useState<ShootingStage>('duel');
    const [draftMatchGroup, setDraftMatchGroup] = useState('');
    const [draftBestOfWins, setDraftBestOfWins] = useState<1 | 2 | 3>(1);
    const [draftLegs, setDraftLegs] = useState<ShootingMatchLeg[]>([]);
    const [showMatchRosterEditor, setShowMatchRosterEditor] = useState(false);

    // Add custom match modal (works for pools, KO, league, duels)
    const [showAddMatch, setShowAddMatch] = useState(false);
    const [newMatchPlayers, setNewMatchPlayers] = useState<number[]>([]);
    const [newMatchLabel, setNewMatchLabel] = useState('');
    const [newMatchStage, setNewMatchStage] = useState<ShootingStage>('duel');
    const [newMatchGroup, setNewMatchGroup] = useState('');

    // Edit contest metadata & participants modal
    const [showEditContest, setShowEditContest] = useState(false);
    const [editName, setEditName] = useState('');
    const [editDate, setEditDate] = useState('');
    const [editLocation, setEditLocation] = useState('');
    const [editWeapon, setEditWeapon] = useState<ShootingWeapon>('rifle');
    const [editFormat, setEditFormat] = useState<ShootingFormat>('poules_ko');
    const [editPrestige, setEditPrestige] = useState(2);
    const [editShots, setEditShots] = useState(10);
    const [editPlayersPerMatch, setEditPlayersPerMatch] = useState<2 | 3>(2);
    const [editDoubleRoundRobin, setEditDoubleRoundRobin] = useState(false);
    const [editKnockoutWins, setEditKnockoutWins] = useState<1 | 2 | 3>(1);
    const [editHandicapsEnabled, setEditHandicapsEnabled] = useState(false);
    const [editHandicaps, setEditHandicaps] = useState<Record<number, number>>({});
    const [editParticipantIds, setEditParticipantIds] = useState<number[]>([]);
    const [quickAthleteName, setQuickAthleteName] = useState('');

    // Edit Pools modal
    const [showEditPools, setShowEditPools] = useState(false);
    const [draftPools, setDraftPools] = useState<Record<string, number[]>>({});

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

    const weaponEloMap = useMemo(() => {
        if (!contest) return new Map<number, number>();
        return computeShootingGlobalStats(
            competitors || [],
            allShootingContests || [],
            allShootingMatches || [],
            { weapon: contest.weapon }
        ).eloMap;
    }, [competitors, allShootingContests, allShootingMatches, contest]);

    const contestElo = useMemo(() => {
        return computeContestEloDeltas(contestId, allShootingContests || [], allShootingMatches || []);
    }, [contestId, allShootingContests, allShootingMatches]);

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
    const poolNames = Object.keys(contest.poolAssignments || {});

    const getName = (cid: number) => compNameMap.get(cid) || 'Inconnu';

    // -------------------------------------------------------------------------
    // CONTEST METADATA & PARTICIPANTS EDITOR
    // -------------------------------------------------------------------------
    const openEditContestModal = () => {
        setEditName(contest.name);
        setEditDate(toDateInput(contest.date));
        setEditLocation(contest.location || '');
        setEditWeapon(contest.weapon);
        setEditFormat(contest.format);
        setEditPrestige(contest.prestige);
        setEditShots(contest.shotsPerMatch);
        setEditPlayersPerMatch(contest.playersPerMatch);
        setEditDoubleRoundRobin(Boolean(contest.doubleRoundRobin));
        setEditKnockoutWins(contest.knockoutWinsRequired || 1);
        setEditHandicapsEnabled(Boolean(contest.handicapsEnabled));
        setEditHandicaps({ ...(contest.handicaps || {}) });
        setEditParticipantIds([...contest.participantIds]);
        setQuickAthleteName('');
        setShowEditContest(true);
    };

    const handleQuickAddAthleteInEdit = async () => {
        const trimmed = quickAthleteName.trim();
        if (!trimmed) return;
        const newId = Number(
            await db.competitors.add({
                name: trimmed,
                totalRaces: 0,
                podiums: 0,
            })
        );
        setEditParticipantIds(prev => [...prev, newId]);
        setQuickAthleteName('');
        toast.success(`${getFirstName(trimmed)} ajouté(e) !`);
    };

    const handleSaveContestEdits = async () => {
        if (editParticipantIds.length < 2) {
            toast.error('Il faut au moins 2 participants');
            return;
        }
        // Keep poolAssignments synced with added/removed participants if pools exist
        let nextPools = contest.poolAssignments ? { ...contest.poolAssignments } : undefined;
        if (editFormat === 'poules_ko') {
            if (!nextPools || Object.keys(nextPools).length === 0) {
                nextPools = { 'Poule A': [...editParticipantIds] };
            } else {
                const validSet = new Set(editParticipantIds);
                const assigned = new Set<number>();
                Object.keys(nextPools).forEach(k => {
                    nextPools![k] = nextPools![k].filter(id => validSet.has(id));
                    nextPools![k].forEach(id => assigned.add(id));
                });
                const firstKey = Object.keys(nextPools)[0];
                editParticipantIds.forEach(id => {
                    if (!assigned.has(id)) nextPools![firstKey].push(id);
                });
            }
        }

        const cleanedHandicaps: Record<number, number> | undefined = editHandicapsEnabled
            ? Object.fromEntries(editParticipantIds.map(id => [id, Math.max(0, Math.round(editHandicaps[id] || 0))]))
            : undefined;

        await db.shootingContests.update(contestId, {
            name: editName.trim() || contest.name,
            date: new Date(`${editDate}T12:00:00`),
            location: editLocation.trim() || 'Stand de Tir',
            weapon: editWeapon,
            format: editFormat,
            prestige: editPrestige,
            shotsPerMatch: editShots,
            playersPerMatch: editPlayersPerMatch,
            doubleRoundRobin: editDoubleRoundRobin,
            knockoutWinsRequired: editKnockoutWins,
            handicapsEnabled: editHandicapsEnabled,
            handicaps: cleanedHandicaps,
            participantIds: editParticipantIds,
            poolAssignments: nextPools,
        });

        let extraMsg = '';

        // Auto-update pending pool matches when Aller-Retour / shots / playersPerMatch / participants changed (or if Aller-Retour matches were missing)
        if (editFormat === 'poules_ko' && nextPools) {
            const expectedPoolMatches = generateAllPoolMatches(
                contestId,
                nextPools,
                editShots,
                editPlayersPerMatch,
                editDoubleRoundRobin
            );
            const hasFinishedPools = poolMatches.some(m => m.status === 'finished');
            const poolNeedsSync =
                editDoubleRoundRobin !== Boolean(contest.doubleRoundRobin) ||
                editPlayersPerMatch !== contest.playersPerMatch ||
                editShots !== contest.shotsPerMatch ||
                poolMatches.length !== expectedPoolMatches.length;

            if (poolNeedsSync && !hasFinishedPools) {
                const oldIds = poolMatches.map(m => m.id!).filter(Boolean);
                if (oldIds.length > 0) await db.shootingMatches.bulkDelete(oldIds);
                if (expectedPoolMatches.length > 0) await db.shootingMatches.bulkAdd(expectedPoolMatches);
                extraMsg = editDoubleRoundRobin
                    ? ' • Matchs de poules régénérés en Aller-Retour !'
                    : ' • Matchs de poules mis à jour !';
            } else if (
                hasFinishedPools &&
                editDoubleRoundRobin &&
                poolMatches.length < expectedPoolMatches.length
            ) {
                // Append only the Retour leg without touching finished Aller matches
                const existingMaxRound = Math.max(0, ...(matches || []).map(m => m.roundNumber || 0));
                const retourOnly = expectedPoolMatches
                    .filter(m => (m.label || '').includes('Retour'))
                    .map((m, idx) => ({ ...m, roundNumber: existingMaxRound + idx + 1 }));
                if (retourOnly.length > 0) {
                    await db.shootingMatches.bulkAdd(retourOnly);
                    extraMsg = ` • ${retourOnly.length} matchs Retour ajoutés !`;
                }
            }
        } else if (editFormat === 'league') {
            const leagueMatches = (matches || []).filter(m => m.stage === 'league');
            const expectedLeague = buildGroupMatches(
                contestId,
                editParticipantIds,
                editShots,
                editPlayersPerMatch,
                'league',
                undefined,
                1,
                editDoubleRoundRobin
            );
            const hasFinishedLeague = leagueMatches.some(m => m.status === 'finished');
            const leagueNeedsSync =
                editDoubleRoundRobin !== Boolean(contest.doubleRoundRobin) ||
                editPlayersPerMatch !== contest.playersPerMatch ||
                editShots !== contest.shotsPerMatch ||
                leagueMatches.length !== expectedLeague.length;

            if (leagueNeedsSync && !hasFinishedLeague) {
                const oldIds = leagueMatches.map(m => m.id!).filter(Boolean);
                if (oldIds.length > 0) await db.shootingMatches.bulkDelete(oldIds);
                if (expectedLeague.length > 0) await db.shootingMatches.bulkAdd(expectedLeague);
                extraMsg = editDoubleRoundRobin
                    ? ' • Championnat régénéré en Aller-Retour !'
                    : ' • Matchs du championnat mis à jour !';
            }
        }

        // Sync knockout best-of setting on all pending KO matches
        const pendingKo = koMatches.filter(m => m.status === 'pending' && (m.legs?.length || 0) === 0);
        if (pendingKo.length > 0) {
            await Promise.all(
                pendingKo
                    .filter(m => m.id !== undefined)
                    .map(m => db.shootingMatches.update(m.id!, { bestOfWinsRequired: editKnockoutWins }))
            );
        }

        setShowEditContest(false);
        toast.success(`Paramètres du concours mis à jour${extraMsg}`);
    };

    // -------------------------------------------------------------------------
    // POOLS MANUAL EDITOR
    // -------------------------------------------------------------------------
    const openEditPoolsModal = () => {
        const current = contest.poolAssignments && Object.keys(contest.poolAssignments).length > 0
            ? Object.fromEntries(Object.entries(contest.poolAssignments).map(([k, v]) => [k, [...v]]))
            : { 'Poule A': [...contest.participantIds] };
        setDraftPools(current);
        setShowEditPools(true);
    };

    const movePlayerToPool = (cid: number, targetPool: string) => {
        setDraftPools(prev => {
            const next: Record<string, number[]> = {};
            Object.entries(prev).forEach(([k, arr]) => {
                next[k] = arr.filter(id => id !== cid);
            });
            if (!next[targetPool]) next[targetPool] = [];
            next[targetPool].push(cid);
            return next;
        });
    };

    const addDraftPool = () => {
        const letters = ['Poule A', 'Poule B', 'Poule C', 'Poule D', 'Poule E', 'Poule F'];
        const nextName = letters.find(l => !draftPools[l]) || `Poule ${Object.keys(draftPools).length + 1}`;
        setDraftPools(prev => ({ ...prev, [nextName]: [] }));
    };

    const removeDraftPool = (poolName: string) => {
        const keys = Object.keys(draftPools);
        if (keys.length <= 1) {
            toast.error('Il faut garder au moins une poule');
            return;
        }
        const fallback = keys.find(k => k !== poolName)!;
        setDraftPools(prev => {
            const orphans = prev[poolName] || [];
            const next: Record<string, number[]> = {};
            Object.entries(prev).forEach(([k, arr]) => {
                if (k !== poolName) next[k] = [...arr];
            });
            next[fallback] = [...next[fallback], ...orphans];
            return next;
        });
    };

    const saveDraftPools = async (regenerateMatches: boolean) => {
        // Remove empty pools
        const cleaned: Record<string, number[]> = {};
        Object.entries(draftPools).forEach(([k, arr]) => {
            if (arr.length > 0) cleaned[k] = arr;
        });
        if (Object.keys(cleaned).length === 0) {
            toast.error('Aucune poule avec des joueurs');
            return;
        }

        if (regenerateMatches) {
            const hasFinished = poolMatches.some(m => m.status === 'finished');
            if (
                hasFinished &&
                !confirm('Attention : régénérer les matchs de poules effacera les résultats de poules déjà saisis. Continuer ?')
            ) {
                return;
            }
            const poolIds = poolMatches.map(m => m.id!).filter(Boolean);
            if (poolIds.length > 0) await db.shootingMatches.bulkDelete(poolIds);
            const freshMatches = generateAllPoolMatches(
                contestId,
                cleaned,
                contest.shotsPerMatch,
                contest.playersPerMatch,
                Boolean(contest.doubleRoundRobin)
            );
            if (freshMatches.length > 0) await db.shootingMatches.bulkAdd(freshMatches);
        }

        const allInPools = Array.from(new Set(Object.values(cleaned).flat()));
        await db.shootingContests.update(contestId, {
            poolAssignments: cleaned,
            participantIds: Array.from(new Set([...contest.participantIds, ...allInPools])),
        });

        setShowEditPools(false);
        toast.success(
            regenerateMatches ? 'Poules mises à jour et matchs régénérés !' : 'Composition des poules enregistrée !'
        );
    };

    // -------------------------------------------------------------------------
    // MATCH EDITING (PAS DE TIR SIMPLIFIÉ : VAINQUEUR + CARABINE #1/#2/#3)
    // -------------------------------------------------------------------------
    const openMatchModal = (match: ShootingMatch, startInRosterEditor = false) => {
        if (readOnly) return;
        const isEmptyOrSingle = match.participants.length < 2;
        const winsReq: 1 | 2 | 3 = koStages.includes(match.stage)
            ? (match.bestOfWinsRequired ?? contest.knockoutWinsRequired ?? 1)
            : 1;
        const existingLegs = (match.legs || []).map(l => ({
            ...l,
            participants: l.participants.map(p => ({ ...p, series: [] })),
        }));
        const lastLeg = existingLegs.length > 0 ? existingLegs[existingLegs.length - 1] : null;
        const isStartingNewLeg = winsReq > 1 && match.status !== 'finished';

        const cloned = match.participants.map(p => {
            const lastLegP = lastLeg?.participants.find(lp => lp.competitorId === p.competitorId);
            return {
                ...p,
                series: [],
                totalHits: 0,
                totalSpares: 0,
                weaponNumber: p.weaponNumber ?? lastLegP?.weaponNumber,
                rank: match.status === 'finished' && !isStartingNewLeg ? p.rank : undefined,
            };
        });

        setDraftParticipants(cloned);
        setDraftMatchLabel(match.label || '');
        setDraftMatchStage(match.stage);
        setDraftMatchGroup(match.groupName || '');
        setDraftBestOfWins(winsReq);
        setDraftLegs(existingLegs);
        setShowMatchRosterEditor(startInRosterEditor || isEmptyOrSingle);
        setEditingMatch(match);
    };

    const toggleDraftMatchPlayer = (cid: number) => {
        setDraftParticipants(prev => {
            const exists = prev.some(p => p.competitorId === cid);
            if (exists) {
                return prev.filter(p => p.competitorId !== cid);
            }
            if (contest.format !== 'relay' && prev.length >= 3) {
                toast('Maximum 3 tireurs par match', { icon: 'ℹ️' });
                return prev;
            }
            const added: ShootingMatchParticipant = {
                ...createMatchParticipant(cid, contest.shotsPerMatch),
                series: [],
                totalHits: 0,
                totalSpares: 0,
                rank: undefined,
            };
            return [...prev, added];
        });
    };

    const setParticipantWeaponNumber = (pIdx: number, num: 1 | 2 | 3) => {
        setDraftParticipants(prev => {
            const oldNum = prev[pIdx]?.weaponNumber;
            return prev.map((p, i) => {
                if (i === pIdx) return { ...p, weaponNumber: num };
                // Smart auto-swap if another shooter already holds this gun number
                if (p.weaponNumber === num) return { ...p, weaponNumber: oldNum };
                return p;
            });
        });
    };

    const setManualRank = (pIdx: number, rank: number) => {
        setDraftParticipants(prev => {
            if (prev.length === 2) {
                const otherRank = rank === 1 ? 2 : 1;
                return prev.map((p, i) => ({ ...p, rank: i === pIdx ? rank : otherRank }));
            }

            const targetOldRank = prev[pIdx]?.rank;
            const next = prev.map((p, i) => {
                if (i === pIdx) return { ...p, rank };
                if (p.rank === rank) return { ...p, rank: targetOldRank };
                return p;
            });

            // For 3-player triels: if exactly 2 distinct ranks among {1,2,3} are set, auto-fill the 3rd!
            if (next.length === 3) {
                const assigned = next.filter(p => p.rank === 1 || p.rank === 2 || p.rank === 3);
                const unassignedIdx = next.findIndex(p => !p.rank);
                if (assigned.length === 2 && unassignedIdx !== -1) {
                    const used = new Set(assigned.map(p => p.rank!));
                    const missing = ([1, 2, 3] as const).find(r => !used.has(r));
                    if (missing) {
                        next[unassignedIdx] = { ...next[unassignedIdx], rank: missing };
                    }
                }
            }
            return next;
        });
    };

    const setRelayWinningTeam = (teamId: number) => {
        setDraftParticipants(prev =>
            prev.map(p => ({
                ...p,
                rank: p.teamId === teamId ? 1 : 2,
            }))
        );
    };

    const syncBracketFromDB = async (showToast = false) => {
        const allMatches = await db.shootingMatches.where('contestId').equals(contestId).sortBy('roundNumber');

        const getWinnerAndLoser = (m: ShootingMatch | undefined): { winnerId?: number; loserId?: number } => {
            if (!m || m.status !== 'finished') return {};
            const sorted = [...m.participants].sort((a, b) => (a.rank || 99) - (b.rank || 99));
            const winnerId = m.winnerId ?? sorted[0]?.competitorId;
            const loserId = sorted.find(p => p.competitorId !== winnerId)?.competitorId;
            return { winnerId, loserId };
        };

        const syncTargetFromIds = async (target: ShootingMatch | undefined, expectedIds: number[]) => {
            if (!target || !target.id || target.status === 'finished' || expectedIds.length === 0) return;
            const uniqueIds = Array.from(new Set(expectedIds));
            const nextParticipants = uniqueIds.map(pid => {
                const existing = target.participants.find(p => p.competitorId === pid);
                return existing || createMatchParticipant(pid, contest.shotsPerMatch);
            });
            await db.shootingMatches.update(target.id, { participants: nextParticipants });
        };

        const transitions: [ShootingStage, ShootingStage][] = [
            ['round_of_16', 'quarter'],
            ['quarter', 'semi'],
            ['semi', 'final'],
        ];

        for (const [fromStage, toStage] of transitions) {
            const feeders = allMatches.filter(m => m.stage === fromStage);
            const targets = allMatches.filter(m => m.stage === toStage);
            if (feeders.length === 0 || targets.length === 0) continue;

            const hasExplicitSlots = feeders.some(f => f.nextSlot !== undefined);

            for (let tIdx = 0; tIdx < targets.length; tIdx++) {
                const target = targets[tIdx];
                if (!target || !target.id || target.status === 'finished') continue;

                const myFeeders = hasExplicitSlots
                    ? feeders.filter(f => f.nextSlot === tIdx)
                    : [feeders[tIdx * 2], feeders[tIdx * 2 + 1]].filter((f): f is ShootingMatch => Boolean(f));

                if (myFeeders.length === 0) continue;

                // Preserve any top seeds who got a BYE directly into this target match
                const feederParticipantIds = new Set<number>();
                myFeeders.forEach(f => f.participants.forEach(p => feederParticipantIds.add(p.competitorId)));
                const preservedIds = target.participants
                    .map(p => p.competitorId)
                    .filter(pid => !feederParticipantIds.has(pid));

                const feederWinnerIds = myFeeders
                    .map(f => getWinnerAndLoser(f).winnerId)
                    .filter((x): x is number => x !== undefined);

                const expected = Array.from(new Set([...preservedIds, ...feederWinnerIds]));
                await syncTargetFromIds(target, expected);
            }
        }

        // Petite Finale (3e place) receives losers of the 2 semi-finals
        const semis = allMatches.filter(m => m.stage === 'semi');
        const thirdMatch = allMatches.find(m => m.stage === 'third_place');
        if (semis.length >= 2 && thirdMatch) {
            const l0 = getWinnerAndLoser(semis[0]).loserId;
            const l1 = getWinnerAndLoser(semis[1]).loserId;
            const expectedLosers = [l0, l1].filter((x): x is number => x !== undefined);
            await syncTargetFromIds(thirdMatch, expectedLosers);
        }

        if (showToast) {
            toast.success('Qualifiés de la phase finale synchronisés !', { icon: '🔄' });
        }
    };

    const handleSaveMatchMetaOnly = async () => {
        if (!editingMatch || !editingMatch.id) return;
        await db.shootingMatches.update(editingMatch.id, {
            label: draftMatchLabel.trim() || editingMatch.label,
            stage: draftMatchStage,
            groupName: draftMatchStage === 'pool' ? (draftMatchGroup || poolNames[0] || 'Poule A') : undefined,
            bestOfWinsRequired: koStages.includes(draftMatchStage) ? draftBestOfWins : 1,
            participants: draftParticipants,
        });
        toast.success('Composition du match enregistrée !');
        setShowMatchRosterEditor(false);
    };

    const aggregateMultiLegParticipants = (
        baseParticipants: ShootingMatchParticipant[],
        legs: ShootingMatchLeg[]
    ): ShootingMatchParticipant[] => {
        const legWinsMap = new Map<number, number>();
        const lastGunMap = new Map<number, 1 | 2 | 3>();
        legs.forEach(leg => {
            if (leg.winnerId !== undefined) {
                legWinsMap.set(leg.winnerId, (legWinsMap.get(leg.winnerId) || 0) + 1);
            }
            leg.participants.forEach(lp => {
                if (lp.weaponNumber) lastGunMap.set(lp.competitorId, lp.weaponNumber);
            });
        });

        const merged = baseParticipants.map(bp => ({
            ...bp,
            series: [],
            totalHits: 0,
            totalSpares: 0,
            weaponNumber: lastGunMap.get(bp.competitorId) ?? bp.weaponNumber,
            legsWon: legWinsMap.get(bp.competitorId) || 0,
        }));

        const sorted = [...merged].sort((a, b) => (b.legsWon || 0) - (a.legsWon || 0));
        const rankMap = new Map<number, number>();
        sorted.forEach((p, idx) => rankMap.set(p.competitorId, idx + 1));

        return merged.map(p => ({ ...p, rank: rankMap.get(p.competitorId) || 1 }));
    };

    const handleUndoLastLeg = async () => {
        if (!editingMatch || !editingMatch.id || draftLegs.length === 0) return;
        const remainingLegs = draftLegs.slice(0, -1);
        const aggregated = aggregateMultiLegParticipants(draftParticipants, remainingLegs);
        await db.shootingMatches.update(editingMatch.id, {
            status: 'pending',
            winnerId: undefined,
            legs: remainingLegs,
            participants: aggregated,
        });
        setDraftLegs(remainingLegs);
        setDraftParticipants(
            aggregated.map(p => ({ ...p, series: [], totalHits: 0, totalSpares: 0, rank: undefined }))
        );
        toast('Dernière manche annulée', { icon: '↩️' });
    };

    const handleSaveMatch = async () => {
        if (!editingMatch || !editingMatch.id) return;
        if (draftParticipants.length < 2) {
            toast.error('Sélectionnez au moins 2 tireurs pour valider ce match');
            return;
        }

        if (contest.format !== 'relay') {
            const missingGun = draftParticipants.find(p => !p.weaponNumber);
            if (missingGun) {
                toast.error(
                    `Choisissez le n° de ${contest.weapon === 'pistol' ? 'pistolet' : 'carabine'} (#1, #2 ou #3) pour ${getName(missingGun.competitorId)}`
                );
                return;
            }
            const hasWinner = draftParticipants.some(p => p.rank === 1);
            if (!hasWinner) {
                toast.error('Désignez le vainqueur du match avant de valider');
                return;
            }
            if (draftParticipants.length === 3) {
                const uniqueRanks = new Set(draftParticipants.map(p => p.rank).filter(Boolean));
                if (uniqueRanks.size < 3) {
                    toast.error('Attribuez l’ordre complet (1er, 2e et 3e) pour ce triel');
                    return;
                }
            }
        } else {
            const hasWinningTeam = draftParticipants.some(p => p.rank === 1);
            if (!hasWinningTeam) {
                toast.error('Sélectionnez l’équipe gagnante');
                return;
            }
        }

        const normalizedLeg: ShootingMatchParticipant[] = draftParticipants.map(p => ({
            ...p,
            series: [],
            totalHits: 0,
            totalSpares: 0,
        }));

        const isMultiLeg = koStages.includes(draftMatchStage) && draftBestOfWins > 1 && contest.format !== 'relay';

        // MULTI-LEG KNOCKOUT SERIES (BO3 = 2 wins, BO5 = 3 wins)
        if (isMultiLeg && editingMatch.status !== 'finished') {
            const sortedLeg = [...normalizedLeg].sort((a, b) => (a.rank || 99) - (b.rank || 99));
            const legWinnerId = sortedLeg[0]?.competitorId;
            const newLeg: ShootingMatchLeg = {
                legNumber: draftLegs.length + 1,
                winnerId: legWinnerId,
                participants: normalizedLeg,
            };
            const nextLegs = [...draftLegs, newLeg];
            const aggregatedParticipants = aggregateMultiLegParticipants(draftParticipants, nextLegs);

            const seriesLeader = [...aggregatedParticipants].sort((a, b) => (b.legsWon || 0) - (a.legsWon || 0))[0];
            const isSeriesComplete = Boolean(seriesLeader && (seriesLeader.legsWon || 0) >= draftBestOfWins);
            const finalWinnerId = isSeriesComplete ? seriesLeader.competitorId : undefined;

            await db.shootingMatches.update(editingMatch.id, {
                label: draftMatchLabel.trim() || editingMatch.label,
                stage: draftMatchStage,
                groupName: undefined,
                bestOfWinsRequired: draftBestOfWins,
                legs: nextLegs,
                status: isSeriesComplete ? 'finished' : 'pending',
                participants: aggregatedParticipants,
                winnerId: finalWinnerId,
            });

            if (isSeriesComplete) {
                await syncBracketFromDB(false);
                if (draftMatchStage === 'final') {
                    await db.shootingContests.update(contestId, { status: 'finished' });
                    confetti({ particleCount: 150, spread: 85, origin: { y: 0.55 } });
                    toast.success(`🏆 ${finalWinnerId ? getName(finalWinnerId) : ''} remporte le concours !`);
                } else {
                    const scoreStr = aggregatedParticipants.map(p => p.legsWon || 0).join('-');
                    toast.success(`Match remporté par ${finalWinnerId ? getName(finalWinnerId) : ''} (${scoreStr}) !`, { icon: '🏆' });
                }
                setEditingMatch(null);
            } else {
                const scoreStr = aggregatedParticipants
                    .map(p => `${getName(p.competitorId)} ${p.legsWon || 0}`)
                    .join(' - ');
                toast.success(`Manche ${newLeg.legNumber} gagnée par ${legWinnerId ? getName(legWinnerId) : ''} ! (${scoreStr})`, { icon: '🎯' });
                setDraftLegs(nextLegs);
                setDraftParticipants(
                    aggregatedParticipants.map(p => ({
                        ...p,
                        series: [],
                        totalHits: 0,
                        totalSpares: 0,
                        rank: undefined,
                    }))
                );
            }
            return;
        }

        let winnerId: number | undefined;

        if (contest.format === 'relay') {
            const winningMember = normalizedLeg.find(p => p.rank === 1);
            winnerId = winningMember?.teamId;
        } else {
            const sorted = [...normalizedLeg].sort((a, b) => (a.rank || 99) - (b.rank || 99));
            winnerId = sorted[0]?.competitorId;
        }

        const updatedMatch: ShootingMatch = {
            ...editingMatch,
            label: draftMatchLabel.trim() || editingMatch.label,
            stage: draftMatchStage,
            groupName: draftMatchStage === 'pool' ? (draftMatchGroup || poolNames[0] || 'Poule A') : undefined,
            bestOfWinsRequired: koStages.includes(draftMatchStage) ? draftBestOfWins : 1,
            status: 'finished',
            participants: normalizedLeg,
            winnerId,
        };

        await db.shootingMatches.update(editingMatch.id, {
            label: updatedMatch.label,
            stage: updatedMatch.stage,
            groupName: updatedMatch.groupName,
            bestOfWinsRequired: updatedMatch.bestOfWinsRequired,
            status: 'finished',
            participants: normalizedLeg,
            winnerId,
        });

        // Make sure all match participants are also in contest.participantIds
        const missingIds = normalizedLeg
            .map(p => p.competitorId)
            .filter(cid => !contest.participantIds.includes(cid));
        if (missingIds.length > 0) {
            await db.shootingContests.update(contestId, {
                participantIds: [...contest.participantIds, ...missingIds],
            });
        }

        if (koStages.includes(updatedMatch.stage)) {
            await syncBracketFromDB(false);
        }

        if (updatedMatch.stage === 'final') {
            await db.shootingContests.update(contestId, { status: 'finished' });
            confetti({ particleCount: 130, spread: 80, origin: { y: 0.55 } });
            toast.success(`🏆 ${winnerId ? getName(winnerId) : ''} remporte le concours !`);
        } else {
            toast.success('Résultat du match enregistré !', { icon: '🎯' });
        }

        setEditingMatch(null);
    };

    const handleResetMatch = async () => {
        if (!editingMatch || !editingMatch.id) return;
        const resetP = editingMatch.participants.map(p => ({
            ...createMatchParticipant(p.competitorId, contest.shotsPerMatch, p.teamId),
            legsWon: 0,
        }));
        await db.shootingMatches.update(editingMatch.id, {
            status: 'pending',
            participants: resetP,
            legs: [],
            winnerId: undefined,
        });
        toast('Match remis en attente', { icon: '↩️' });
        setEditingMatch(null);
    };

    const handleDeleteMatch = async () => {
        if (!editingMatch || !editingMatch.id) return;
        if (!confirm(`Supprimer le match "${editingMatch.label || 'ce match'}" ?`)) return;
        await db.shootingMatches.delete(editingMatch.id);
        toast.success('Match supprimé');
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
        const generated = generateBracketMatches(
            contestId,
            qualifiers,
            contest.shotsPerMatch,
            startRound,
            contest.knockoutWinsRequired || 1
        );
        await db.shootingMatches.bulkAdd(generated);
        setActiveTab('bracket');
        toast.success(`Phase finale générée (${qualifiers.length} qualifiés) !`, { icon: '🏆' });
    };

    // -------------------------------------------------------------------------
    // ADD CUSTOM MATCH (POOLS, KO, LEAGUE, DUELS, RELAY)
    // -------------------------------------------------------------------------
    const openAddMatchModal = (presetStage?: ShootingStage, presetGroup?: string) => {
        const st: ShootingStage =
            presetStage ||
            (currentTab === 'pools'
                ? 'pool'
                : currentTab === 'bracket'
                    ? 'quarter'
                    : contest.format === 'league'
                        ? 'league'
                        : 'duel');
        setNewMatchStage(st);
        setNewMatchGroup(presetGroup || poolNames[0] || 'Poule A');
        setNewMatchPlayers([]);
        setNewMatchLabel('');
        setShowAddMatch(true);
    };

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

        const fallbackLabel =
            newMatchStage === 'pool'
                ? `${newMatchGroup || 'Poule A'} • Match manuel`
                : koStages.includes(newMatchStage)
                    ? STAGE_LABELS[newMatchStage]
                    : `${newMatchPlayers.length === 3 ? 'Triel' : 'Duel'} #${(matches?.length || 0) + 1}`;

        await db.shootingMatches.add({
            contestId,
            stage: newMatchStage,
            roundNumber: nextRound,
            groupName: newMatchStage === 'pool' ? newMatchGroup || 'Poule A' : undefined,
            label: newMatchLabel.trim() || fallbackLabel,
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
            toast.success('Concours clôturé et Elo validés !', { icon: '🏆' });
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
        const text = buildShootingWhatsAppRecap(contest, standings, compNameMap, contestElo.byCompetitor);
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
        const winsReq = koStages.includes(m.stage)
            ? (m.bestOfWinsRequired ?? contest.knockoutWinsRequired ?? 1)
            : 1;
        const legsPlayed = m.legs?.length || 0;
        const relHandicaps = getMatchRelativeHandicaps(
            contest,
            m.participants.map(p => p.competitorId)
        );

        return (
            <div
                key={m.id}
                onClick={() => openMatchModal(m)}
                className={clsx(
                    'rounded-2xl border p-4 transition-all space-y-2.5',
                    !readOnly && 'cursor-pointer hover:border-amber-400/60 hover:bg-white/[0.06]',
                    isDone
                        ? 'bg-slate-900/80 border-emerald-500/25'
                        : m.stage === 'final'
                            ? 'bg-gradient-to-br from-amber-500/15 via-slate-900 to-slate-900 border-amber-400/50'
                            : legsPlayed > 0
                                ? 'bg-slate-900/80 border-amber-400/40'
                                : 'bg-slate-900/60 border-white/10'
                )}
            >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-black uppercase tracking-wider text-slate-400 truncate">
                            {m.label || m.groupName || `Match #${m.roundNumber}`}
                        </span>
                        {winsReq > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 border border-rose-400/35 text-rose-300 font-black text-[9px] shrink-0">
                                {winsReq} gagn.
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                        {!readOnly && (
                            <button
                                type="button"
                                onClick={e => {
                                    e.stopPropagation();
                                    openMatchModal(m, true);
                                }}
                                className="p-1 rounded-md bg-white/5 hover:bg-white/15 text-slate-400 hover:text-amber-300 cursor-pointer"
                                title="Modifier les tireurs / infos de ce match"
                            >
                                <Pencil className="w-3 h-3" />
                            </button>
                        )}
                        <span
                            className={clsx(
                                'px-2 py-0.5 rounded-full font-bold',
                                isDone
                                    ? 'bg-emerald-500/15 text-emerald-300'
                                    : legsPlayed > 0
                                        ? 'bg-cyan-500/20 text-cyan-200'
                                        : 'bg-amber-500/15 text-amber-300'
                            )}
                        >
                            {isBye
                                ? 'Exempt'
                                : isDone
                                    ? 'Terminé'
                                    : legsPlayed > 0
                                        ? `Manche ${legsPlayed + 1}`
                                        : readOnly
                                            ? 'À venir'
                                            : 'Saisir →'}
                        </span>
                    </div>
                </div>

                {m.participants.length === 0 ? (
                    <div className="text-xs text-slate-500 italic py-2">
                        {readOnly ? 'En attente des qualifiés...' : 'Cliquez pour choisir les tireurs manuellement'}
                    </div>
                ) : contest.format === 'relay' && contest.teams ? (
                    <div className="space-y-2">
                        {contest.teams.map(team => {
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
                                            {team.memberIds.map(cid => getName(cid)).join(' • ')}
                                        </div>
                                    </div>
                                    {isDone && (
                                        <div className="text-right font-mono text-xs font-black">
                                            {isWinner ? (
                                                <span className="text-emerald-300">🏆 Vainqueur</span>
                                            ) : (
                                                <span className="text-slate-500">Défaite</span>
                                            )}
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
                            const hDelay = relHandicaps[p.competitorId] || 0;
                            const legsWon = p.legsWon || 0;
                            const mDelta = m.id !== undefined ? contestElo.byMatchId.get(m.id)?.[p.competitorId] : undefined;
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
                                        {p.weaponNumber && (
                                            <span
                                                className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-400/30 shrink-0"
                                                title={`${contest.weapon === 'pistol' ? 'Pistolet' : 'Carabine'} n°${p.weaponNumber}`}
                                            >
                                                #{p.weaponNumber}
                                            </span>
                                        )}
                                        {hDelay > 0 && !isDone && (
                                            <span className="text-[10px] font-mono font-black px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-400/35 shrink-0">
                                                +{hDelay}s
                                            </span>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2 font-mono text-xs shrink-0">
                                        {winsReq > 1 && !isBye && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-black/40 border border-white/15 font-black text-amber-300">
                                                {Array.from({ length: winsReq }).map((_, pi) => (
                                                    <span
                                                        key={pi}
                                                        className={clsx(
                                                            'w-1.5 h-1.5 rounded-full',
                                                            pi < legsWon ? 'bg-emerald-400' : 'bg-slate-600'
                                                        )}
                                                    />
                                                ))}
                                                <span className="ml-0.5">{legsWon}</span>
                                            </span>
                                        )}
                                        {mDelta !== undefined && !isBye && (
                                            <span
                                                className={clsx(
                                                    'px-1.5 py-0.5 rounded font-black text-[11px] border',
                                                    mDelta >= 0
                                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                                                        : 'bg-rose-500/15 text-rose-300 border-rose-400/35'
                                                )}
                                            >
                                                {mDelta >= 0 ? `+${mDelta}` : mDelta} Elo
                                            </span>
                                        )}
                                        {isDone && !isBye && mDelta === undefined && winsReq === 1 && (
                                            <span className="text-[11px] font-bold text-slate-400">
                                                {isWinner ? 'Vainqueur' : `${p.rank || 2}e`}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                        {!isDone && m.participants.length === 1 && (
                            <div className="px-3 py-2 rounded-xl border border-dashed border-white/10 text-xs text-slate-500 italic">
                                ⏳ En attente du vainqueur du tour précédent...
                            </div>
                        )}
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

    const allCompetitorsList = [...(competitors || [])]
        .filter(c => c.id !== undefined)
        .sort((a, b) => a.name.localeCompare(b.name));

    return (
        <div className="space-y-7 pb-16">
            {/* FULL BROADCAST TV OVERLAY */}
            {isTvMode && (
                <ShootingTvBroadcast
                    contest={contest}
                    matches={matches || []}
                    standings={standings}
                    eloDeltas={contestElo.byCompetitor}
                    matchEloDeltas={contestElo.byMatchId}
                    getName={getName}
                    readOnly={readOnly}
                    onOpenMatch={m => {
                        setIsTvMode(false);
                        openMatchModal(m);
                    }}
                    onClose={() => setIsTvMode(false)}
                />
            )}

            {/* Header */}
            <div className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-slate-950 via-stone-900/95 to-amber-950/50 p-6 shadow-2xl">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                        <button
                            type="button"
                            onClick={() => goBack(navigate, '/shooting')}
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
                                    🎯 {contest.shotsPerMatch} tirs ({Math.round(contest.shotsPerMatch / 5)} séries de 5)
                                </span>
                                <span>⚔️ {contest.playersPerMatch} tireurs/série</span>
                                <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-400/30 font-mono font-bold">
                                    Elo ×{getPrestigeEloMultiplier(contest.prestige).toFixed(2)}
                                </span>
                                {contest.doubleRoundRobin && (
                                    <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 font-bold">
                                        🔄 Aller-Retour
                                    </span>
                                )}
                                {contest.knockoutWinsRequired && contest.knockoutWinsRequired > 1 && (
                                    <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-400/30 font-bold">
                                        🏆 KO : {contest.knockoutWinsRequired} manches gagn.
                                    </span>
                                )}
                                {contest.handicapsEnabled && (
                                    <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-400/30 font-bold">
                                        ⚖️ Handicaps actifs
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setIsTvMode(v => !v)}
                            title={isTvMode ? 'Quitter le Mode Plein Écran TV (Échap)' : 'Projeter le tableau en Plein Écran TV'}
                            className={clsx(
                                'px-3.5 py-2 rounded-xl text-xs font-black border inline-flex items-center gap-1.5 cursor-pointer transition-all',
                                isTvMode
                                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                                    : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                            )}
                        >
                            {isTvMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4 text-cyan-300" />}
                            <span>{isTvMode ? 'Quitter TV' : 'Mode TV'}</span>
                        </button>
                        {standings.length > 0 && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => {
                                        downloadShootingBracketPng(
                                            contest,
                                            matches || [],
                                            standings,
                                            compNameMap,
                                            contestElo.byCompetitor
                                        );
                                        toast.success('Tableau PNG téléchargé !');
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-xs font-black text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer"
                                    title="Exporter l'arbre final / classement en image PNG partageable"
                                >
                                    <Download className="w-4 h-4 text-cyan-300" />
                                    <span>Tableau PNG</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleCopyRecap}
                                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-amber-300" />}
                                    <span>{copied ? 'Copié !' : 'Bilan WhatsApp'}</span>
                                </button>
                            </>
                        )}
                        {!readOnly && (
                            <>
                                <button
                                    type="button"
                                    onClick={openEditContestModal}
                                    className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                                    title="Modifier les paramètres, participants, date, prestige, format..."
                                >
                                    <Settings2 className="w-4 h-4 text-amber-300" />
                                    <span>Modifier</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (contest.format === 'relay') handleAddMatch();
                                        else openAddMatchModal();
                                    }}
                                    className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>{contest.format === 'relay' ? 'Nouvelle manche' : 'Ajouter un match'}</span>
                                </button>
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

            {/* Podium Strip (with Live / Final Elo Delta) */}
            {standings.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {standings.slice(0, 3).map((s, idx) => {
                        const ed = contestElo.byCompetitor.get(s.competitorId);
                        const ratio = s.played > 0 ? Math.round((s.wins / s.played) * 100) : 0;
                        return (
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
                                <div className="flex items-center gap-3 min-w-0">
                                    <span className="text-2xl">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</span>
                                    <div className="min-w-0">
                                        <div className="font-black text-white text-lg truncate">
                                            {getName(s.competitorId)}
                                            {s.teamName && <span className="text-xs text-slate-400 ml-1.5">({s.teamName})</span>}
                                        </div>
                                        <div className="text-xs text-slate-400">
                                            {s.stageReached} • {s.wins}V-{s.losses}D ({ratio}%)
                                        </div>
                                    </div>
                                </div>
                                {ed && (
                                    <div className="text-right font-mono shrink-0">
                                        <div className="text-sm font-black text-amber-300">Elo {ed.eloAfter}</div>
                                        <span
                                            className={clsx(
                                                'inline-block px-2 py-0.5 rounded-lg text-[11px] font-black border',
                                                ed.delta >= 0
                                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                                    : 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                                            )}
                                        >
                                            {ed.delta >= 0 ? `+${ed.delta}` : ed.delta} Elo
                                        </span>
                                    </div>
                                )}
                            </div>
                        );
                    })}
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
                {(contest.format === 'poules_ko' || contest.format === 'bracket' || koMatches.length > 0) && (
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
                {(contest.format === 'league' || contest.format === 'duels' || contest.format === 'relay' || otherMatches.length > 0) && (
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
            {currentTab === 'pools' && (
                <div className="space-y-8">
                    {!readOnly && (
                        <div className="glass-panel p-4 rounded-2xl border border-amber-400/30 bg-amber-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="text-sm text-amber-100">
                                <span className="font-black">Gestion des Poules :</span> modifiez la répartition des poules, ajoutez des matchs manuels, ou générez la phase finale !
                            </div>
                            <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                    type="button"
                                    onClick={openEditPoolsModal}
                                    className="px-4 py-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-amber-400/40 text-amber-200 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Layers className="w-4 h-4" />
                                    <span>Modifier les poules</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={handleGenerateKO}
                                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs inline-flex items-center gap-2 shadow-lg cursor-pointer"
                                >
                                    <Sparkles className="w-4 h-4" />
                                    <span>{koMatches.length > 0 ? 'Régénérer Phase Finale' : 'Générer Phase Finale 🏆'}</span>
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                        {Object.entries(contest.poolAssignments || {}).map(([groupName, ids]) => {
                            const gMatches = poolMatches.filter(m => m.groupName === groupName);
                            const gStandings = computePoolStandings(ids, gMatches);

                            return (
                                <div key={groupName} className="glass-panel p-5 rounded-3xl border border-white/10 space-y-5">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex items-center gap-3">
                                            <h2 className="text-lg font-black text-amber-300">{groupName}</h2>
                                            <span className="text-xs text-slate-400 font-mono">
                                                {gMatches.filter(m => m.status === 'finished').length}/{gMatches.length} joués
                                            </span>
                                        </div>
                                        {!readOnly && (
                                            <button
                                                type="button"
                                                onClick={() => openAddMatchModal('pool', groupName)}
                                                className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/40 text-xs font-bold text-amber-200 inline-flex items-center gap-1 cursor-pointer"
                                            >
                                                <Plus className="w-3.5 h-3.5" /> Match
                                            </button>
                                        )}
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
                                                    <th className="p-2.5 text-right">Ratio</th>
                                                    <th className="p-2.5 text-right">Elo (±)</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-white/5">
                                                {gStandings.map((row, idx) => {
                                                    const ratio = row.played > 0 ? Math.round((row.wins / row.played) * 100) : 0;
                                                    const ed = contestElo.byCompetitor.get(row.competitorId);
                                                    return (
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
                                                            <td className="p-2.5 text-right font-mono font-bold text-slate-200">
                                                                {row.played > 0 ? `${ratio}%` : '—'}
                                                            </td>
                                                            <td className="p-2.5 text-right font-mono">
                                                                {ed ? (
                                                                    <span className="inline-flex items-center gap-1">
                                                                        <span className="font-bold text-amber-300">{ed.eloAfter}</span>
                                                                        <span
                                                                            className={clsx(
                                                                                'font-black',
                                                                                ed.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                                                            )}
                                                                        >
                                                                            ({ed.delta >= 0 ? `+${ed.delta}` : ed.delta})
                                                                        </span>
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-slate-500">—</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                        <div className="px-3 py-1.5 text-[10px] text-slate-500 border-t border-white/5">
                                            Égalité de victoires : confrontation directe, puis résultat du dernier match.
                                        </div>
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
            {/* BRACKET VIEW (VISUAL TREE + MANUAL KO ADD)                        */}
            {/* ================================================================= */}
            {currentTab === 'bracket' && (
                <div className="space-y-6">
                    {!readOnly && (
                        <div className="flex flex-wrap items-center justify-between gap-3 glass-panel p-4 rounded-2xl border border-white/10">
                            <span className="text-xs text-slate-300">
                                Cliquez sur le crayon <strong className="text-amber-300">✏️</strong> d&apos;un match pour changer ses tireurs, ou ajoutez manuellement un Quart / Demie / Finale !
                            </span>
                            <div className="flex flex-wrap gap-2">
                                {koMatches.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => syncBracketFromDB(true)}
                                        className="px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                        title="Recalculer les qualifiés en Demies, Finale et Petite Finale depuis les matchs terminés"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" /> Actualiser les qualifiés
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => openAddMatchModal('quarter')}
                                    className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Plus className="w-4 h-4" /> Ajouter un match KO
                                </button>
                                {contest.format === 'poules_ko' && (
                                    <button
                                        type="button"
                                        onClick={handleGenerateKO}
                                        className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-slate-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                                        {koMatches.length > 0 ? 'Régénérer depuis Poules' : 'Générer depuis Poules'}
                                    </button>
                                )}
                            </div>
                        </div>
                    )}

                    {bracketColumns.length === 0 ? (
                        <div className="glass-panel p-10 rounded-3xl border border-white/10 text-center space-y-4">
                            <Trophy className="w-12 h-12 text-amber-400 mx-auto" />
                            <h2 className="text-xl font-black text-white">Phase Finale pas encore créée</h2>
                            <p className="text-sm text-slate-400 max-w-md mx-auto">
                                Générez automatiquement l&apos;arbre depuis les poules, ou ajoutez manuellement vos Quarts / Demies / Finale !
                            </p>
                            {!readOnly && (
                                <div className="flex flex-wrap justify-center gap-3">
                                    {contest.format === 'poules_ko' && (
                                        <button
                                            type="button"
                                            onClick={handleGenerateKO}
                                            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-sm shadow-lg cursor-pointer"
                                        >
                                            🏆 Générer depuis les Poules
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => openAddMatchModal('semi')}
                                        className="px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm cursor-pointer"
                                    >
                                        + Créer un match KO manuellement
                                    </button>
                                </div>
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
            {/* CONTEST STANDINGS TABLE (PURE ELO + LIVE DELTA)                   */}
            {/* ================================================================= */}
            {currentTab === 'standings' && (
                <div className="glass-panel rounded-3xl border border-white/10 overflow-x-auto">
                    {standings.length === 0 ? (
                        <div className="p-10 text-center text-slate-400 text-sm">
                            Aucun match terminé pour le moment.
                        </div>
                    ) : (
                        <>
                            <table className="w-full text-left border-collapse text-sm">
                                <thead className="bg-white/5 text-[11px] uppercase tracking-wider text-slate-400">
                                    <tr>
                                        <th className="p-4">#</th>
                                        <th className="p-4">Tireur</th>
                                        <th className="p-4">Parcours</th>
                                        <th className="p-4 text-center">V - D</th>
                                        <th className="p-4 text-right">Ratio</th>
                                        <th className="p-4 text-right">Elo Avant → Après</th>
                                        <th className="p-4 text-right">Gain / Perte Elo</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5">
                                    {standings.map((row, idx) => {
                                        const ed = contestElo.byCompetitor.get(row.competitorId);
                                        const ratio = row.played > 0 ? Math.round((row.wins / row.played) * 100) : 0;
                                        return (
                                            <tr key={`${row.competitorId}-${idx}`} className="hover:bg-white/5">
                                                <td className="p-4 font-mono font-black text-slate-400">
                                                    {row.rank === 1 ? '🥇' : row.rank === 2 ? '🥈' : row.rank === 3 ? '🥉' : `#${row.rank}`}
                                                </td>
                                                <td className="p-4 font-black text-white">
                                                    <span>{getName(row.competitorId)}</span>
                                                    {row.teamName && <span className="text-xs text-slate-400 ml-2">({row.teamName})</span>}
                                                    {ed?.isDebut && (
                                                        <span className="ml-2 px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-400/35 text-[10px] font-bold text-cyan-200">
                                                            1re compète
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="p-4 text-xs font-bold text-amber-300">{row.stageReached}</td>
                                                <td className="p-4 text-center font-mono">
                                                    <span className="text-emerald-400 font-bold">{row.wins}V</span>-
                                                    <span className="text-rose-400">{row.losses}D</span>
                                                </td>
                                                <td className="p-4 text-right font-mono font-bold text-slate-200">
                                                    {row.played > 0 ? `${ratio}%` : '—'}
                                                </td>
                                                <td className="p-4 text-right font-mono text-xs">
                                                    {ed ? (
                                                        <span>
                                                            <span className="text-slate-400">{ed.eloBefore}</span>
                                                            <span className="text-slate-600 mx-1.5">→</span>
                                                            <span className="text-amber-300 font-black text-sm">{ed.eloAfter}</span>
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-500">Non classé</span>
                                                    )}
                                                </td>
                                                <td className="p-4 text-right font-mono">
                                                    {ed ? (
                                                        <span
                                                            className={clsx(
                                                                'inline-block px-2.5 py-1 rounded-xl font-black text-xs border',
                                                                ed.delta > 0
                                                                    ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                                                                    : ed.delta < 0
                                                                        ? 'bg-rose-500/20 border-rose-400/40 text-rose-300'
                                                                        : 'bg-slate-800 border-white/10 text-slate-300'
                                                            )}
                                                        >
                                                            {ed.delta > 0 ? `+${ed.delta}` : ed.delta} Elo
                                                        </span>
                                                    ) : (
                                                        <span className="text-slate-500">—</span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            <div className="px-4 py-2.5 text-xs text-slate-500 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                                <span>
                                    Évolution Elo calculée en direct manche par manche (coeff. prestige ×{getPrestigeEloMultiplier(contest.prestige).toFixed(2)}).
                                </span>
                                <span>Égalité : confrontation directe → dernier match.</span>
                            </div>
                        </>
                    )}
                </div>
            )}

            {/* ================================================================= */}
            {/* INTERACTIVE SHOOTING RANGE + MATCH EDITOR MODAL                   */}
            {/* ================================================================= */}
            {!readOnly && editingMatch && (
                <div className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
                    <div className="w-full max-w-4xl bg-slate-900 border border-amber-400/35 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
                        {/* Modal Header */}
                        <div className="p-5 bg-gradient-to-r from-amber-500/20 via-slate-900 to-orange-500/15 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <div className="text-xs font-black uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
                                    <Crosshair className="w-3.5 h-3.5" />
                                    <span>Pas de Tir • {contest.shotsPerMatch} tirs ({Math.round(contest.shotsPerMatch / 5)} séries de 5)</span>
                                </div>
                                <h2 className="text-xl font-black text-white mt-0.5">
                                    {draftMatchLabel || editingMatch.label || editingMatch.groupName || `Match #${editingMatch.roundNumber}`}
                                </h2>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShowMatchRosterEditor(v => !v)}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 cursor-pointer',
                                        showMatchRosterEditor
                                            ? 'bg-amber-500 text-slate-950 border-amber-300'
                                            : 'bg-white/5 hover:bg-white/10 text-slate-200 border-white/15'
                                    )}
                                >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>{showMatchRosterEditor ? 'Retour aux scores' : 'Modifier tireurs / infos'}</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setEditingMatch(null)}
                                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        {/* Modal Body */}
                        <div className="p-5 overflow-y-auto space-y-5 flex-1">
                            {/* Match Roster / Label / Stage Editor */}
                            {showMatchRosterEditor && (
                                <div className="p-4 rounded-2xl bg-slate-950/70 border border-amber-400/30 space-y-4">
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-bold uppercase text-slate-400">Nom du match</label>
                                            <input
                                                type="text"
                                                value={draftMatchLabel}
                                                onChange={e => setDraftMatchLabel(e.target.value)}
                                                placeholder="Ex: Quart 1, Poule A..."
                                                className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                                            />
                                        </div>
                                        <div className="space-y-1">
                                            <label className="text-[11px] font-bold uppercase text-slate-400">Tour / Phase</label>
                                            <select
                                                value={draftMatchStage}
                                                onChange={e => setDraftMatchStage(e.target.value as ShootingStage)}
                                                className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                                            >
                                                {(Object.keys(STAGE_LABELS) as ShootingStage[]).map(st => (
                                                    <option key={st} value={st}>
                                                        {STAGE_LABELS[st]}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        {draftMatchStage === 'pool' && (
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-bold uppercase text-slate-400">Poule</label>
                                                <select
                                                    value={draftMatchGroup}
                                                    onChange={e => setDraftMatchGroup(e.target.value)}
                                                    className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                                                >
                                                    {(poolNames.length > 0 ? poolNames : ['Poule A', 'Poule B']).map(pn => (
                                                        <option key={pn} value={pn}>
                                                            {pn}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}
                                        {koStages.includes(draftMatchStage) && (
                                            <div className="space-y-1">
                                                <label className="text-[11px] font-bold uppercase text-slate-400">Manches gagnantes</label>
                                                <select
                                                    value={draftBestOfWins}
                                                    onChange={e => setDraftBestOfWins(Number(e.target.value) as 1 | 2 | 3)}
                                                    className="w-full bg-slate-900 border border-white/15 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-amber-400"
                                                >
                                                    <option value={1}>1 manche sèche</option>
                                                    <option value={2}>2 manches gagn. (BO3)</option>
                                                    <option value={3}>3 manches gagn. (BO5)</option>
                                                </select>
                                            </div>
                                        )}
                                    </div>

                                    {contest.format !== 'relay' && (
                                        <div className="space-y-2">
                                            <div className="text-xs font-bold text-slate-300">
                                                Tireurs de ce match ({draftParticipants.length}/3 — cliquez pour ajouter/retirer) :
                                            </div>
                                            <div className="flex flex-wrap gap-2">
                                                {contest.participantIds.map(cid => {
                                                    const active = draftParticipants.some(p => p.competitorId === cid);
                                                    return (
                                                        <button
                                                            key={cid}
                                                            type="button"
                                                            onClick={() => toggleDraftMatchPlayer(cid)}
                                                            className={clsx(
                                                                'px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer',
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
                                    )}

                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            onClick={handleSaveMatchMetaOnly}
                                            className="px-4 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-black cursor-pointer"
                                        >
                                            Enregistrer les changements du match
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Multi-Leg Series Scoreboard Banner (BO3 / BO5) */}
                            {!showMatchRosterEditor && koStages.includes(draftMatchStage) && draftBestOfWins > 1 && draftParticipants.length >= 2 && (
                                <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-500/15 via-slate-950/90 to-amber-500/15 border border-rose-400/40 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="text-xs font-black uppercase tracking-wider text-rose-200 flex items-center gap-2">
                                            <span>🏆 Série en {draftBestOfWins} manches gagnantes (BO{draftBestOfWins * 2 - 1})</span>
                                            {editingMatch.status !== 'finished' && (
                                                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 font-black">
                                                    Manche {draftLegs.length + 1}
                                                </span>
                                            )}
                                        </div>
                                        {draftLegs.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={handleUndoLastLeg}
                                                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                                            >
                                                <RotateCcw className="w-3 h-3" /> Annuler manche {draftLegs.length}
                                            </button>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        {draftParticipants.slice(0, 2).map(p => {
                                            const won = draftLegs.filter(l => l.winnerId === p.competitorId).length;
                                            return (
                                                <div
                                                    key={p.competitorId}
                                                    className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
                                                >
                                                    <span className="font-black text-sm text-white truncate">{getName(p.competitorId)}</span>
                                                    <div className="flex items-center gap-1.5 shrink-0">
                                                        {Array.from({ length: draftBestOfWins }).map((_, pi) => (
                                                            <span
                                                                key={pi}
                                                                className={clsx(
                                                                    'w-3 h-3 rounded-full border',
                                                                    pi < won
                                                                        ? 'bg-emerald-400 border-emerald-200 shadow-[0_0_8px_#34d399]'
                                                                        : 'bg-slate-900 border-slate-600'
                                                                )}
                                                            />
                                                        ))}
                                                        <span className="font-mono font-black text-lg text-amber-300 ml-1">{won}</span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {draftLegs.length > 0 && (
                                        <div className="flex flex-wrap gap-1.5 text-[11px]">
                                            {draftLegs.map(l => (
                                                <span
                                                    key={l.legNumber}
                                                    className="px-2.5 py-0.5 rounded-lg bg-white/5 border border-white/10 text-slate-300 font-semibold"
                                                >
                                                    M{l.legNumber} : <strong className="text-emerald-300">{l.winnerId ? getName(l.winnerId) : '—'}</strong>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Rapid 2-Beep Start Horn (Bip 1 PRÊT -> Bip 2 PARTEZ + Handicap Countdown!) */}
                            {!showMatchRosterEditor && draftParticipants.length >= 2 && (
                                (() => {
                                    const relH = getMatchRelativeHandicaps(
                                        contest,
                                        draftParticipants.map(p => p.competitorId)
                                    );
                                    return (
                                        <ShootingStartBeeper
                                            compact
                                            title="Starter Duel / Triel (2 Bips Rapides)"
                                            players={draftParticipants.map(p => ({
                                                competitorId: p.competitorId,
                                                name: getName(p.competitorId),
                                                delaySec: relH[p.competitorId] || 0,
                                            }))}
                                        />
                                    );
                                })()
                            )}

                            {/* Participants: Carabine #1/#2/#3 + Winner / Order Picker */}
                            {draftParticipants.length < 2 ? (
                                <div className="p-6 text-center text-slate-400 text-sm bg-slate-950/40 rounded-2xl border border-white/5">
                                    Sélectionnez au moins 2 tireurs ci-dessus pour saisir ce match.
                                </div>
                            ) : contest.format === 'relay' && contest.teams ? (
                                <div className="space-y-3">
                                    <div className="text-xs font-black uppercase tracking-wider text-amber-300">
                                        🏆 Cliquez sur l&apos;équipe gagnante de cette manche :
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {contest.teams.map(team => {
                                            const isTeamWin = draftParticipants.some(
                                                p => p.teamId === team.id && p.rank === 1
                                            );
                                            return (
                                                <button
                                                    key={team.id}
                                                    type="button"
                                                    onClick={() => setRelayWinningTeam(team.id)}
                                                    className={clsx(
                                                        'p-5 rounded-2xl border text-left transition-all cursor-pointer space-y-2',
                                                        isTeamWin
                                                            ? 'bg-emerald-500/20 border-emerald-400 ring-2 ring-emerald-400/30'
                                                            : 'bg-slate-950/70 border-white/10 hover:border-amber-400/50'
                                                    )}
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-lg font-black text-white">{team.name}</span>
                                                        {isTeamWin && (
                                                            <span className="px-2.5 py-1 rounded-full bg-emerald-400 text-slate-950 text-xs font-black">
                                                                🏆 VAINQUEUR
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-slate-400">
                                                        {team.memberIds.map(cid => getName(cid)).join(' • ')}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                                        <span>
                                            1. Choisis le n° de <strong className="text-cyan-300">{contest.weapon === 'pistol' ? 'pistolet' : 'carabine'} (#1, #2 ou #3)</strong> de chaque tireur
                                        </span>
                                        <span>
                                            2. Désigne le <strong className="text-amber-300">{draftParticipants.length === 3 ? 'classement (1er / 2e / 3e)' : 'vainqueur'}</strong>
                                        </span>
                                    </div>

                                    <div
                                        className={clsx(
                                            'grid gap-4',
                                            draftParticipants.length === 2
                                                ? 'grid-cols-1 md:grid-cols-2'
                                                : 'grid-cols-1 md:grid-cols-3'
                                        )}
                                    >
                                        {draftParticipants.map((p, pIdx) => {
                                            const ed = contestElo.byCompetitor.get(p.competitorId);
                                            const curElo = ed?.eloAfter ?? weaponEloMap.get(p.competitorId);
                                            const isWin = p.rank === 1;

                                            return (
                                                <div
                                                    key={`${p.competitorId}-${pIdx}`}
                                                    className={clsx(
                                                        'p-5 rounded-2xl border space-y-4 transition-all',
                                                        isWin
                                                            ? 'bg-emerald-500/[0.12] border-emerald-400/60 shadow-[0_0_24px_rgba(52,211,153,0.12)]'
                                                            : 'bg-slate-950/70 border-white/10'
                                                    )}
                                                >
                                                    {/* Shooter Name + Live Elo */}
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="min-w-0">
                                                            <div className="font-black text-xl text-white truncate">
                                                                {getName(p.competitorId)}
                                                            </div>
                                                            <div className="text-xs font-mono text-slate-400 mt-0.5">
                                                                {curElo !== undefined ? `Elo ${curElo}` : 'Non classé (départ 1000)'}
                                                                {ed && (
                                                                    <span
                                                                        className={clsx(
                                                                            'ml-1.5 font-black',
                                                                            ed.delta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                                                                        )}
                                                                    >
                                                                        ({ed.delta >= 0 ? `+${ed.delta}` : ed.delta})
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                        {p.rank && (
                                                            <span className="text-2xl shrink-0">
                                                                {p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : '🥉'}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* Mandatory Gun Selector (#1, #2, #3) */}
                                                    <div className="space-y-1.5">
                                                        <div className="flex items-center justify-between text-[11px]">
                                                            <span className="font-black uppercase tracking-wider text-slate-400">
                                                                {contest.weapon === 'pistol' ? '🔫 Pistolet utilisé' : '🎯 Carabine utilisée'}
                                                            </span>
                                                            {!p.weaponNumber && (
                                                                <span className="text-rose-400 font-bold">Obligatoire</span>
                                                            )}
                                                        </div>
                                                        <div className="grid grid-cols-3 gap-2">
                                                            {([1, 2, 3] as const).map(num => {
                                                                const selected = p.weaponNumber === num;
                                                                return (
                                                                    <button
                                                                        key={num}
                                                                        type="button"
                                                                        onClick={() => setParticipantWeaponNumber(pIdx, num)}
                                                                        className={clsx(
                                                                            'py-2.5 rounded-xl font-mono font-black text-sm border transition-all cursor-pointer',
                                                                            selected
                                                                                ? 'bg-cyan-400 text-slate-950 border-cyan-200 shadow-lg shadow-cyan-500/20 scale-[1.03]'
                                                                                : 'bg-slate-900 text-slate-300 border-white/10 hover:border-cyan-400/50 hover:text-white'
                                                                        )}
                                                                    >
                                                                        #{num}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>

                                                    {/* Winner / Rank Selector */}
                                                    {draftParticipants.length === 2 ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setManualRank(pIdx, 1)}
                                                            className={clsx(
                                                                'w-full py-3.5 rounded-xl font-black text-sm border transition-all cursor-pointer flex items-center justify-center gap-2',
                                                                isWin
                                                                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 border-emerald-200 shadow-lg'
                                                                    : 'bg-white/5 hover:bg-emerald-500/15 text-slate-200 border-white/15 hover:border-emerald-400/50'
                                                            )}
                                                        >
                                                            <Trophy className="w-4 h-4" />
                                                            <span>{isWin ? 'VAINQUEUR ✓' : 'Désigner Vainqueur'}</span>
                                                        </button>
                                                    ) : (
                                                        <div className="space-y-1.5">
                                                            <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                                                                Classement du triel
                                                            </div>
                                                            <div className="grid grid-cols-3 gap-2">
                                                                {([1, 2, 3] as const).map(r => (
                                                                    <button
                                                                        key={r}
                                                                        type="button"
                                                                        onClick={() => setManualRank(pIdx, r)}
                                                                        className={clsx(
                                                                            'py-2.5 rounded-xl text-xs font-black border cursor-pointer transition-all',
                                                                            p.rank === r
                                                                                ? r === 1
                                                                                    ? 'bg-yellow-400 text-slate-950 border-yellow-200 scale-[1.03]'
                                                                                    : r === 2
                                                                                        ? 'bg-slate-300 text-slate-950 border-white'
                                                                                        : 'bg-amber-600 text-white border-amber-400'
                                                                                : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                                                                        )}
                                                                    >
                                                                        {r === 1 ? '🥇 1er' : r === 2 ? '🥈 2e' : '🥉 3e'}
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 bg-slate-950/70 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                                {editingMatch.status === 'finished' && (
                                    <button
                                        type="button"
                                        onClick={handleResetMatch}
                                        className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                        <RotateCcw className="w-3.5 h-3.5" /> Remettre en attente
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={handleDeleteMatch}
                                    className="px-3 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-xs font-bold text-rose-400 inline-flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Trash2 className="w-3.5 h-3.5" /> Supprimer
                                </button>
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
                                    disabled={draftParticipants.length < 2}
                                    onClick={handleSaveMatch}
                                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-40 text-slate-950 font-black text-sm shadow-lg inline-flex items-center gap-2 cursor-pointer"
                                >
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>
                                        {koStages.includes(draftMatchStage) && draftBestOfWins > 1 && editingMatch.status !== 'finished' && contest.format !== 'relay'
                                            ? `Valider la Manche ${draftLegs.length + 1}`
                                            : 'Valider le match'}
                                    </span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* EDIT POOLS MODAL                                                  */}
            {/* ================================================================= */}
            {!readOnly && showEditPools && (
                <div className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
                    <div className="w-full max-w-3xl bg-slate-900 border border-amber-400/35 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[90vh] flex flex-col">
                        <div className="p-5 border-b border-white/10 flex items-center justify-between">
                            <div>
                                <h2 className="text-xl font-black text-white flex items-center gap-2">
                                    <Layers className="w-5 h-5 text-amber-400" />
                                    <span>Modifier les Poules manuellement</span>
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Cliquez sur une lettre de poule pour déplacer un tireur instantanément.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowEditPools(false)}
                                className="p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-5 flex-1">
                            {/* Pool Pills & Add Pool */}
                            <div className="flex flex-wrap items-center gap-2">
                                {Object.entries(draftPools).map(([pName, ids]) => (
                                    <div
                                        key={pName}
                                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/35 text-xs font-black text-amber-200"
                                    >
                                        <span>
                                            {pName} ({ids.length})
                                        </span>
                                        {Object.keys(draftPools).length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => removeDraftPool(pName)}
                                                className="text-rose-400 hover:text-rose-300 cursor-pointer"
                                                title={`Supprimer ${pName}`}
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                                <button
                                    type="button"
                                    onClick={addDraftPool}
                                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
                                >
                                    <Plus className="w-3.5 h-3.5" /> Ajouter une poule
                                </button>
                            </div>

                            {/* Every Participant with Pool Switcher */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {contest.participantIds.map(cid => {
                                    const currentPool =
                                        Object.entries(draftPools).find(([, arr]) => arr.includes(cid))?.[0] || '';
                                    return (
                                        <div
                                            key={cid}
                                            className="p-3 rounded-xl bg-slate-950/60 border border-white/10 flex items-center justify-between gap-2"
                                        >
                                            <span className="font-bold text-sm text-white truncate">{getName(cid)}</span>
                                            <div className="flex flex-wrap gap-1 shrink-0">
                                                {Object.keys(draftPools).map(pName => (
                                                    <button
                                                        key={pName}
                                                        type="button"
                                                        onClick={() => movePlayerToPool(cid, pName)}
                                                        className={clsx(
                                                            'px-2.5 py-1 rounded-lg text-xs font-black border cursor-pointer transition-all',
                                                            currentPool === pName
                                                                ? 'bg-amber-500 text-slate-950 border-amber-300'
                                                                : 'bg-slate-800 text-slate-400 border-white/10 hover:text-white'
                                                        )}
                                                    >
                                                        {pName.replace('Poule ', '')}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="p-4 bg-slate-950/70 border-t border-white/10 flex flex-wrap items-center justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowEditPools(false)}
                                className="px-4 py-2 rounded-xl bg-white/5 text-xs font-bold text-slate-300 cursor-pointer"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                onClick={() => saveDraftPools(false)}
                                className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer"
                            >
                                Enregistrer (garder les matchs actuels)
                            </button>
                            <button
                                type="button"
                                onClick={() => saveDraftPools(true)}
                                className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-xs cursor-pointer"
                            >
                                Enregistrer & Régénérer les matchs de poules
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* EDIT CONTEST METADATA & PARTICIPANTS MODAL                        */}
            {/* ================================================================= */}
            {!readOnly && showEditContest && (
                <div className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
                    <div className="w-full max-w-3xl bg-slate-900 border border-amber-400/35 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col">
                        <div className="p-5 border-b border-white/10 flex items-center justify-between">
                            <h2 className="text-xl font-black text-white flex items-center gap-2">
                                <Settings2 className="w-5 h-5 text-amber-400" />
                                <span>Modifier le Concours</span>
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowEditContest(false)}
                                className="p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-5 overflow-y-auto space-y-5 flex-1">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="sm:col-span-2 space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Nom</label>
                                    <input
                                        type="text"
                                        value={editName}
                                        onChange={e => setEditName(e.target.value)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white font-bold"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Date</label>
                                    <input
                                        type="date"
                                        value={editDate}
                                        onChange={e => setEditDate(e.target.value)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white font-bold"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Lieu</label>
                                    <input
                                        type="text"
                                        value={editLocation}
                                        onChange={e => setEditLocation(e.target.value)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Arme</label>
                                    <select
                                        value={editWeapon}
                                        onChange={e => setEditWeapon(e.target.value as ShootingWeapon)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                                    >
                                        <option value="rifle">🎯 Carabine</option>
                                        <option value="pistol">🔫 Pistolet</option>
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Format</label>
                                    <select
                                        value={editFormat}
                                        onChange={e => setEditFormat(e.target.value as ShootingFormat)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                                    >
                                        {(['poules_ko', 'bracket', 'league', 'duels', 'relay'] as ShootingFormat[]).map(f => (
                                            <option key={f} value={f}>
                                                {SHOOTING_FORMAT_META[f].label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Prestige</label>
                                    <select
                                        value={editPrestige}
                                        onChange={e => setEditPrestige(Number(e.target.value))}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                                    >
                                        {SHOOTING_PRESTIGE_LEVELS.map(p => (
                                            <option key={p.level} value={p.level}>
                                                {p.stars} — {p.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Tirs par match</label>
                                    <select
                                        value={editShots}
                                        onChange={e => setEditShots(Number(e.target.value))}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                                    >
                                        {[5, 10, 15, 20, 25].map(n => (
                                            <option key={n} value={n}>
                                                {n} tirs ({n / 5} séries de 5)
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Tireurs / match</label>
                                    <select
                                        value={editPlayersPerMatch}
                                        onChange={e => setEditPlayersPerMatch(Number(e.target.value) as 2 | 3)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                                    >
                                        <option value={2}>2 (Duels)</option>
                                        <option value={3}>3 (Triels)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Aller-Retour & Phase Finale BO3/BO5 */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-white/10">
                                <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/70 border border-white/10 cursor-pointer">
                                    <div>
                                        <div className="text-xs font-black text-white">🔄 Poules / Championnat Aller-Retour</div>
                                        <div className="text-[10px] text-slate-400">Régénère automatiquement les matchs non joués (ou ajoute les Retours)</div>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={editDoubleRoundRobin}
                                        onChange={e => setEditDoubleRoundRobin(e.target.checked)}
                                        className="w-4 h-4 accent-cyan-400 cursor-pointer"
                                    />
                                </label>
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Phase Finale — Manches gagn.</label>
                                    <select
                                        value={editKnockoutWins}
                                        onChange={e => setEditKnockoutWins(Number(e.target.value) as 1 | 2 | 3)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3.5 py-2.5 text-sm text-white"
                                    >
                                        <option value={1}>1 manche sèche</option>
                                        <option value={2}>2 manches gagnantes (BO3)</option>
                                        <option value={3}>3 manches gagnantes (BO5)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Handicaps Editor */}
                            <div className="space-y-2.5 pt-2 border-t border-white/10">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <label className="flex items-center gap-2.5 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={editHandicapsEnabled}
                                            onChange={e => {
                                                const v = e.target.checked;
                                                setEditHandicapsEnabled(v);
                                                if (v && Object.keys(editHandicaps).length === 0) {
                                                    setEditHandicaps(computeAutoShootingHandicaps(editParticipantIds, weaponEloMap, editShots));
                                                }
                                            }}
                                            className="w-4 h-4 accent-amber-500 cursor-pointer"
                                        />
                                        <span className="text-xs font-black uppercase tracking-wider text-amber-300">
                                            ⚖️ Handicaps de départ (secondes de retard)
                                        </span>
                                    </label>
                                    {editHandicapsEnabled && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setEditHandicaps(computeAutoShootingHandicaps(editParticipantIds, weaponEloMap, editShots));
                                                toast.success(`Handicaps recalculés pour ${editShots} tirs !`);
                                            }}
                                            className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-black cursor-pointer"
                                        >
                                            ✨ Calcul auto ({editShots} tirs)
                                        </button>
                                    )}
                                </div>
                                {editHandicapsEnabled && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-44 overflow-y-auto">
                                        {editParticipantIds.map(cid => {
                                            const delay = Math.max(0, Math.round(editHandicaps[cid] || 0));
                                            return (
                                                <div
                                                    key={cid}
                                                    className="p-2 rounded-xl bg-slate-950/80 border border-white/10 flex items-center justify-between gap-2"
                                                >
                                                    <span className="text-xs font-bold text-white truncate">{getName(cid)}</span>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setEditHandicaps(prev => ({
                                                                    ...prev,
                                                                    [cid]: Math.max(0, (prev[cid] || 0) - 1),
                                                                }))
                                                            }
                                                            className="w-6 h-6 rounded bg-white/5 hover:bg-white/15 text-xs font-black text-slate-300 cursor-pointer"
                                                        >
                                                            −
                                                        </button>
                                                        <span className="min-w-[36px] text-center font-mono text-xs font-black text-amber-300">
                                                            {delay > 0 ? `+${delay}s` : '0s'}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setEditHandicaps(prev => ({
                                                                    ...prev,
                                                                    [cid]: Math.min(15, (prev[cid] || 0) + 1),
                                                                }))
                                                            }
                                                            className="w-6 h-6 rounded bg-white/5 hover:bg-white/15 text-xs font-black text-slate-300 cursor-pointer"
                                                        >
                                                            +
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>

                            {/* Participants Editor */}
                            <div className="space-y-2.5 pt-2 border-t border-white/10">
                                <div className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                                    <Users className="w-4 h-4 text-amber-400" />
                                    <span>Participants ({editParticipantIds.length})</span>
                                </div>
                                <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto">
                                    {allCompetitorsList.map(c => {
                                        const active = editParticipantIds.includes(c.id!);
                                        return (
                                            <button
                                                key={c.id}
                                                type="button"
                                                onClick={() =>
                                                    setEditParticipantIds(prev =>
                                                        prev.includes(c.id!)
                                                            ? prev.filter(x => x !== c.id!)
                                                            : [...prev, c.id!]
                                                    )
                                                }
                                                className={clsx(
                                                    'px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer',
                                                    active
                                                        ? 'bg-amber-500 text-slate-950 border-amber-300'
                                                        : 'bg-slate-800 text-slate-300 border-white/10 hover:text-white'
                                                )}
                                            >
                                                {getFirstName(c.name)}
                                            </button>
                                        );
                                    })}
                                </div>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={quickAthleteName}
                                        onChange={e => setQuickAthleteName(e.target.value)}
                                        placeholder="Nouveau participant..."
                                        className="flex-1 bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white"
                                    />
                                    <button
                                        type="button"
                                        onClick={handleQuickAddAthleteInEdit}
                                        className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
                                    >
                                        + Ajouter
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 bg-slate-950/70 border-t border-white/10 flex justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setShowEditContest(false)}
                                className="px-4 py-2 rounded-xl bg-white/5 text-sm font-bold text-slate-300 cursor-pointer"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveContestEdits}
                                className="px-6 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black text-sm cursor-pointer"
                            >
                                Enregistrer
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ================================================================= */}
            {/* ADD CUSTOM MATCH MODAL (POOLS / KO / DUELS / LEAGUE)              */}
            {/* ================================================================= */}
            {!readOnly && showAddMatch && (
                <div className="fixed inset-0 z-[200] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
                    <div className="w-full max-w-lg bg-slate-900 border border-amber-400/35 rounded-3xl p-6 space-y-5 shadow-2xl">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xl font-black text-white flex items-center gap-2">
                                <Swords className="w-5 h-5 text-amber-400" />
                                <span>Ajouter un match personnalisé</span>
                            </h2>
                            <button
                                type="button"
                                onClick={() => setShowAddMatch(false)}
                                className="p-2 rounded-xl bg-white/5 text-slate-400 hover:text-white cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-[11px] font-bold uppercase text-slate-400">Tour / Type</label>
                                <select
                                    value={newMatchStage}
                                    onChange={e => setNewMatchStage(e.target.value as ShootingStage)}
                                    className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-white"
                                >
                                    <option value="pool">Poule</option>
                                    <option value="round_of_16">Huitième de finale</option>
                                    <option value="quarter">Quart de finale</option>
                                    <option value="semi">Demi-finale</option>
                                    <option value="third_place">Petite Finale (3e)</option>
                                    <option value="final">GRANDE FINALE</option>
                                    <option value="league">Championnat</option>
                                    <option value="duel">Duel / Triel libre</option>
                                </select>
                            </div>
                            {newMatchStage === 'pool' ? (
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Poule</label>
                                    <select
                                        value={newMatchGroup}
                                        onChange={e => setNewMatchGroup(e.target.value)}
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-white"
                                    >
                                        {(poolNames.length > 0 ? poolNames : ['Poule A', 'Poule B']).map(pn => (
                                            <option key={pn} value={pn}>
                                                {pn}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            ) : (
                                <div className="space-y-1">
                                    <label className="text-[11px] font-bold uppercase text-slate-400">Nom (optionnel)</label>
                                    <input
                                        type="text"
                                        value={newMatchLabel}
                                        onChange={e => setNewMatchLabel(e.target.value)}
                                        placeholder="Ex: Quart 1, Revanche..."
                                        className="w-full bg-slate-950 border border-white/15 rounded-xl px-3 py-2 text-sm text-white"
                                    />
                                </div>
                            )}
                        </div>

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
