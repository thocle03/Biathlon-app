import { useState, useMemo } from 'react';
import {
    Trophy,
    Shuffle,
    Play,
    FastForward,
    RotateCcw,
    Copy,
    Check,
    MapPin,
    Zap,
    Sparkles,
    Users,
    Crosshair,
    Flame,
} from 'lucide-react';
import clsx from 'clsx';
import confetti from 'canvas-confetti';
import toast from 'react-hot-toast';
import {
    predictRaceOutcome,
    drawStageHitProb,
    RACE_WIND_SIGMA,
    type AthleteAiProfile,
    type EnrichedRace,
} from '../utils/aiEngine';
import { getAvailableDisciplinesForLocation, isIndividualLike, isMeribelLocation, isShortIndividual, isStandingOnlyEvent } from '../utils/raceRules';

const DISCIPLINE_LABELS: Record<string, string> = {
    sprint: 'Sprint',
    short_sprint: 'Sprint Court',
    pursuit: 'Poursuite',
    individual: 'Individuel',
    short_individual: 'Individuel Court',
};

function formatMs(ms: number | null | undefined): string {
    if (!ms || !isFinite(ms) || ms <= 0) return '-';
    const totalSec = Math.floor(ms / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

function gaussianRandom(): number {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

interface SimPlayerPerf {
    id: number;
    firstName: string;
    seed: number;
    skiAndRangeMs: number;
    penaltyMs: number;
    totalMs: number;
    stages: { label: string; posture: 'prone' | 'stand'; targets: boolean[]; hits: number }[];
    totalHits: number;
    totalShots: number;
    predictedBaseMs: number;
}

interface SimMatch {
    id: string;
    roundIdx: number;
    matchIdx: number;
    label: string;
    isThirdPlace?: boolean;
    playerA: { id: number; firstName: string; seed: number } | null;
    playerB: { id: number; firstName: string; seed: number } | null;
    perfA?: SimPlayerPerf;
    perfB?: SimPlayerPerf;
    winnerId?: number;
    loserId?: number;
    gapMs?: number;
    isUpset?: boolean;
}

interface AiVirtualTournamentTabProps {
    profiles: AthleteAiProfile[];
    enrichedRaces: EnrichedRace[];
    availableLocations: string[];
}

function buildSeedOrder(size: 4 | 8 | 16): number[] {
    if (size === 4) return [0, 3, 1, 2];
    if (size === 8) return [0, 7, 3, 4, 1, 6, 2, 5];
    return [0, 15, 7, 8, 3, 12, 4, 11, 1, 14, 6, 9, 2, 13, 5, 10];
}

function getRoundName(size: 4 | 8 | 16, roundIdx: number): string {
    const totalRounds = Math.log2(size);
    const remaining = totalRounds - roundIdx;
    if (remaining === 1) return 'Finale';
    if (remaining === 2) return 'Demi-Finales';
    if (remaining === 3) return 'Quarts de Finale';
    return 'Huitièmes de Finale';
}

export const AiVirtualTournamentTab = ({
    profiles,
    enrichedRaces,
    availableLocations,
}: AiVirtualTournamentTabProps) => {
    const sortedPool = useMemo(
        () =>
            [...profiles].sort((a, b) => {
                if (a.isRecentlyActive !== b.isRecentlyActive) return a.isRecentlyActive ? -1 : 1;
                return b.formScore - a.formScore;
            }),
        [profiles]
    );

    const defaultSize: 4 | 8 | 16 = sortedPool.length >= 8 ? 8 : 4;

    const [bracketSize, setBracketSize] = useState<4 | 8 | 16>(defaultSize);
    const [location, setLocation] = useState<string>(availableLocations[0] || 'Feucherolles');
    const [discipline, setDiscipline] = useState<string>('sprint');
    const [drawType, setDrawType] = useState<'seeded' | 'random'>('seeded');
    const [selectedIds, setSelectedIds] = useState<number[]>(() =>
        sortedPool.slice(0, defaultSize).map(p => p.id)
    );

    const [matches, setMatches] = useState<SimMatch[]>([]);
    const [thirdPlaceMatch, setThirdPlaceMatch] = useState<SimMatch | null>(null);
    const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);

    const profileMap = useMemo(() => new Map(profiles.map(p => [p.id, p])), [profiles]);

    const locIsMeribel = isMeribelLocation(location);
    const availableDiscs = getAvailableDisciplinesForLocation(location);
    const effectiveDiscipline = (availableDiscs as string[]).includes(discipline)
        ? discipline
        : discipline === 'individual' && locIsMeribel
            ? 'short_individual'
            : 'sprint';

    const basePredMap = useMemo(() => {
        const preds = predictRaceOutcome(
            profiles,
            enrichedRaces,
            location,
            effectiveDiscipline,
            profiles.map(p => p.id)
        );
        return new Map(preds.map(pr => [pr.competitorId, pr]));
    }, [profiles, enrichedRaces, location, effectiveDiscipline]);

    const penaltyPerMissMs = useMemo(() => {
        if (isIndividualLike(effectiveDiscipline)) return 15000;
        const locRaces = enrichedRaces.filter(r => r.location === location && r.sitePenaltyLoopMs > 0);
        if (locRaces.length > 0) return locRaces[0].sitePenaltyLoopMs;
        return 11500;
    }, [enrichedRaces, location, effectiveDiscipline]);

    const handleSizeChange = (newSize: 4 | 8 | 16) => {
        setBracketSize(newSize);
        setMatches([]);
        setThirdPlaceMatch(null);
        setSelectedMatchId(null);
        setSelectedIds(prev => {
            const valid = prev.filter(id => profileMap.has(id));
            if (valid.length === newSize) return valid;
            if (valid.length > newSize) return valid.slice(0, newSize);
            const extras = sortedPool
                .map(p => p.id)
                .filter(id => !valid.includes(id))
                .slice(0, newSize - valid.length);
            return [...valid, ...extras];
        });
    };

    const toggleAthlete = (id: number) => {
        setSelectedIds(prev => {
            if (prev.includes(id)) return prev.filter(x => x !== id);
            if (prev.length >= bracketSize) {
                toast.error(`Maximum ${bracketSize} participants pour ce tableau`);
                return prev;
            }
            return [...prev, id];
        });
    };

    const simulateAthleteRun = (
        player: { id: number; firstName: string; seed: number },
        windShock: number
    ): SimPlayerPerf => {
        const pred = basePredMap.get(player.id);
        const isIndiv = isIndividualLike(effectiveDiscipline);
        const isShortInd = isShortIndividual(effectiveDiscipline);
        const standingOnly = isStandingOnlyEvent({ location, type: effectiveDiscipline });

        const effPenaltyMs = pred?.penaltyPerMissMs ?? penaltyPerMissMs;
        const baseSkiMs = pred?.predictedSkiMs || (isIndiv ? 380000 : 225000);
        const baseRangeMs = pred?.predictedCleanRangeMs || (isIndiv ? 78000 : 39000);
        const baseTotalMs = pred?.predictedTotalMs || (baseSkiMs + baseRangeMs + (isIndiv ? 4 : 2) * effPenaltyMs);

        // Unified calibrated ski & range variance matching predictRaceOutcome
        const skiStdPct = pred?.skiStdPct ?? 0.044;
        const skiDraw = Math.max(
            baseSkiMs * 0.78,
            baseSkiMs + gaussianRandom() * baseSkiMs * skiStdPct
        );
        const shootCount = isIndiv ? 4 : 2;
        const perVisitMs = baseRangeMs / shootCount;
        const rangeDraw = Math.max(
            baseRangeMs * 0.68,
            baseRangeMs + gaussianRandom() * perVisitMs * 0.10 * Math.sqrt(shootCount)
        );
        const skiAndRangeMs = Math.round(skiDraw + rangeDraw);

        const proneBase = Math.max(0.20, Math.min(0.96, (pred?.predictedProneAcc ?? 75) / 100));
        const standBase = Math.max(0.18, Math.min(0.95, (pred?.predictedStandAcc ?? 67) / 100));

        const stageConfigs: { label: string; posture: 'prone' | 'stand'; prob: number }[] = isShortInd
            ? [
                  { label: 'C1', posture: 'prone', prob: proneBase },
                  { label: 'D1', posture: 'stand', prob: standBase },
                  { label: 'C2', posture: 'prone', prob: proneBase },
                  { label: 'D2', posture: 'stand', prob: standBase },
              ]
            : standingOnly
                ? isIndiv
                    ? [
                          { label: 'D1', posture: 'stand', prob: standBase },
                          { label: 'D2', posture: 'stand', prob: standBase },
                          { label: 'D3', posture: 'stand', prob: standBase },
                          { label: 'D4', posture: 'stand', prob: standBase },
                      ]
                    : [
                          { label: 'Debout 1', posture: 'stand', prob: standBase },
                          { label: 'Debout 2', posture: 'stand', prob: standBase },
                      ]
                : isIndiv
                    ? [
                          { label: 'C1', posture: 'prone', prob: proneBase },
                          { label: 'C2', posture: 'prone', prob: proneBase },
                          { label: 'D1', posture: 'stand', prob: standBase },
                          { label: 'D2', posture: 'stand', prob: standBase },
                      ]
                    : [
                          { label: 'Couché', posture: 'prone', prob: proneBase },
                          { label: 'Debout', posture: 'stand', prob: standBase },
                      ];

        let totalHits = 0;
        let totalMisses = 0;
        const stages = stageConfigs.map(cfg => {
            const pStage = drawStageHitProb(cfg.prob, Math.random, windShock);
            const targets: boolean[] = [];
            let hits = 0;
            for (let i = 0; i < 5; i++) {
                const hit = Math.random() < pStage;
                targets.push(hit);
                if (hit) hits++;
                else totalMisses++;
            }
            totalHits += hits;
            return { label: cfg.label, posture: cfg.posture, targets, hits };
        });

        const penaltyMs = Math.round(totalMisses * effPenaltyMs);
        const totalMs = skiAndRangeMs + penaltyMs;

        return {
            id: player.id,
            firstName: player.firstName,
            seed: player.seed,
            skiAndRangeMs,
            penaltyMs,
            totalMs,
            stages,
            totalHits,
            totalShots: isIndiv ? 20 : 10,
            predictedBaseMs: baseTotalMs,
        };
    };

    const launchTournament = () => {
        if (selectedIds.length !== bracketSize) {
            toast.error(`Sélectionne exactement ${bracketSize} participants (${selectedIds.length}/${bracketSize})`);
            return;
        }

        const seeded = [...selectedIds]
            .sort((a, b) => (basePredMap.get(a)?.predictedTotalMs || 9e9) - (basePredMap.get(b)?.predictedTotalMs || 9e9))
            .map((id, idx) => ({
                id,
                firstName: profileMap.get(id)?.firstName || `#${id}`,
                seed: idx + 1,
            }));

        const slots = drawType === 'seeded'
            ? buildSeedOrder(bracketSize).map(i => seeded[i])
            : [...seeded].sort(() => Math.random() - 0.5);

        const totalRounds = Math.log2(bracketSize);
        const built: SimMatch[] = [];

        for (let r = 0; r < totalRounds; r++) {
            const count = bracketSize / Math.pow(2, r + 1);
            const rName = getRoundName(bracketSize, r);
            for (let m = 0; m < count; m++) {
                built.push({
                    id: `r${r}-m${m}`,
                    roundIdx: r,
                    matchIdx: m,
                    label: count === 1 ? rName : `${rName} #${m + 1}`,
                    playerA: r === 0 ? slots[m * 2] : null,
                    playerB: r === 0 ? slots[m * 2 + 1] : null,
                });
            }
        }

        setMatches(built);
        setThirdPlaceMatch({
            id: 'third-place',
            roundIdx: totalRounds - 1,
            matchIdx: 1,
            label: 'Petite Finale (3e place)',
            isThirdPlace: true,
            playerA: null,
            playerB: null,
        });
        setSelectedMatchId(null);
    };

    const resolveSingleMatch = (m: SimMatch): SimMatch => {
        if (!m.playerA || !m.playerB || m.winnerId !== undefined) return m;
        const sharedWindShock = gaussianRandom() * RACE_WIND_SIGMA;
        const perfA = simulateAthleteRun(m.playerA, sharedWindShock);
        let perfB = simulateAthleteRun(m.playerB, sharedWindShock);
        if (perfA.totalMs === perfB.totalMs) {
            perfB = { ...perfB, totalMs: perfB.totalMs + 100 };
        }
        const aWon = perfA.totalMs < perfB.totalMs;
        const winner = aWon ? m.playerA : m.playerB;
        const loser = aWon ? m.playerB : m.playerA;
        const isUpset = winner.seed > loser.seed && (winner.seed - loser.seed >= 2 || (perfA.predictedBaseMs !== perfB.predictedBaseMs && (aWon ? perfA.predictedBaseMs > perfB.predictedBaseMs + 3000 : perfB.predictedBaseMs > perfA.predictedBaseMs + 3000)));

        return {
            ...m,
            perfA,
            perfB,
            winnerId: winner.id,
            loserId: loser.id,
            gapMs: Math.abs(perfA.totalMs - perfB.totalMs),
            isUpset,
        };
    };

    const propagateWinners = (nextMatches: SimMatch[], nextThird: SimMatch | null) => {
        const totalRounds = Math.log2(bracketSize);
        const byKey = new Map(nextMatches.map(m => [`${m.roundIdx}-${m.matchIdx}`, m]));

        for (let r = 0; r < totalRounds - 1; r++) {
            const count = bracketSize / Math.pow(2, r + 1);
            for (let mIdx = 0; mIdx < count; mIdx++) {
                const cur = byKey.get(`${r}-${mIdx}`);
                if (!cur || !cur.winnerId) continue;
                const winnerObj = cur.winnerId === cur.playerA?.id ? cur.playerA : cur.playerB;
                const nextMatch = byKey.get(`${r + 1}-${Math.floor(mIdx / 2)}`);
                if (nextMatch && winnerObj) {
                    if (mIdx % 2 === 0) nextMatch.playerA = winnerObj;
                    else nextMatch.playerB = winnerObj;
                }
            }
        }

        if (nextThird && totalRounds >= 2) {
            const sfRound = totalRounds - 2;
            const sf0 = byKey.get(`${sfRound}-0`);
            const sf1 = byKey.get(`${sfRound}-1`);
            if (sf0?.loserId) {
                nextThird.playerA = sf0.loserId === sf0.playerA?.id ? sf0.playerA : sf0.playerB;
            }
            if (sf1?.loserId) {
                nextThird.playerB = sf1.loserId === sf1.playerA?.id ? sf1.playerA : sf1.playerB;
            }
        }
    };

    const celebrateChampion = () => {
        confetti({
            particleCount: 110,
            spread: 80,
            origin: { y: 0.55 },
            colors: ['#facc15', '#a855f7', '#38bdf8', '#34d399'],
        });
    };

    const simulateMatchById = (matchId: string) => {
        if (matchId === 'third-place' && thirdPlaceMatch) {
            const solved = resolveSingleMatch({ ...thirdPlaceMatch });
            setThirdPlaceMatch(solved);
            setSelectedMatchId(solved.id);
            return;
        }
        const clone = matches.map(m => ({ ...m }));
        const thirdClone = thirdPlaceMatch ? { ...thirdPlaceMatch } : null;
        const idx = clone.findIndex(m => m.id === matchId);
        if (idx === -1) return;
        clone[idx] = resolveSingleMatch(clone[idx]);
        propagateWinners(clone, thirdClone);
        setMatches(clone);
        setThirdPlaceMatch(thirdClone);
        setSelectedMatchId(clone[idx].id);
        if (clone[idx].roundIdx === Math.log2(bracketSize) - 1 && clone[idx].winnerId) {
            celebrateChampion();
        }
    };

    const simulateNextRound = () => {
        const clone = matches.map(m => ({ ...m }));
        const thirdClone = thirdPlaceMatch ? { ...thirdPlaceMatch } : null;
        const nextPending = clone.find(m => m.playerA && m.playerB && !m.winnerId);
        if (!nextPending) {
            if (thirdClone && thirdClone.playerA && thirdClone.playerB && !thirdClone.winnerId) {
                setThirdPlaceMatch(resolveSingleMatch(thirdClone));
            }
            return;
        }
        const targetRound = nextPending.roundIdx;
        let finalFinished = false;
        let lastSolvedId = nextPending.id;
        for (let i = 0; i < clone.length; i++) {
            if (clone[i].roundIdx === targetRound && clone[i].playerA && clone[i].playerB && !clone[i].winnerId) {
                clone[i] = resolveSingleMatch(clone[i]);
                lastSolvedId = clone[i].id;
                if (targetRound === Math.log2(bracketSize) - 1) finalFinished = true;
            }
        }
        propagateWinners(clone, thirdClone);
        if (finalFinished && thirdClone && thirdClone.playerA && thirdClone.playerB && !thirdClone.winnerId) {
            setThirdPlaceMatch(resolveSingleMatch(thirdClone));
        } else {
            setThirdPlaceMatch(thirdClone);
        }
        setMatches(clone);
        setSelectedMatchId(lastSolvedId);
        if (finalFinished) celebrateChampion();
    };

    const simulateAll = () => {
        const totalRounds = Math.log2(bracketSize);
        const clone = matches.map(m => ({ ...m }));
        const thirdClone = thirdPlaceMatch ? { ...thirdPlaceMatch } : null;
        for (let r = 0; r < totalRounds; r++) {
            for (let i = 0; i < clone.length; i++) {
                if (clone[i].roundIdx === r && clone[i].playerA && clone[i].playerB && !clone[i].winnerId) {
                    clone[i] = resolveSingleMatch(clone[i]);
                }
            }
            propagateWinners(clone, thirdClone);
        }
        const finalThird = thirdClone && thirdClone.playerA && thirdClone.playerB && !thirdClone.winnerId
            ? resolveSingleMatch(thirdClone)
            : thirdClone;
        setMatches(clone);
        setThirdPlaceMatch(finalThird);
        const finalM = clone[clone.length - 1];
        if (finalM) setSelectedMatchId(finalM.id);
        celebrateChampion();
    };

    const totalRounds = Math.log2(bracketSize);
    const finalMatch = matches.find(m => m.roundIdx === totalRounds - 1);
    const champion = finalMatch?.winnerId
        ? (finalMatch.winnerId === finalMatch.playerA?.id ? finalMatch.playerA : finalMatch.playerB)
        : null;
    const runnerUp = finalMatch?.loserId
        ? (finalMatch.loserId === finalMatch.playerA?.id ? finalMatch.playerA : finalMatch.playerB)
        : null;
    const thirdPlaceWinner = thirdPlaceMatch?.winnerId
        ? (thirdPlaceMatch.winnerId === thirdPlaceMatch.playerA?.id ? thirdPlaceMatch.playerA : thirdPlaceMatch.playerB)
        : null;

    const inspectedMatch =
        selectedMatchId === 'third-place'
            ? thirdPlaceMatch
            : matches.find(m => m.id === selectedMatchId) || null;

    const handleCopyWhatsapp = async () => {
        if (!champion || !finalMatch) return;
        const lines: string[] = [
            `🏆 *TOURNOI VIRTUEL IA — ${location.toUpperCase()} (${DISCIPLINE_LABELS[effectiveDiscipline] || effectiveDiscipline})*`,
            `Tableau à ${bracketSize} biathlètes · Simulation balle par balle`,
            '',
            `🥇 *Champion* : ${champion.firstName} (Tête de série #${champion.seed})`,
            runnerUp ? `🥈 *Finaliste* : ${runnerUp.firstName}` : '',
            thirdPlaceWinner ? `🥉 *3e place* : ${thirdPlaceWinner.firstName}` : '',
            '',
            `⚔️ *Finale* : ${finalMatch.perfA?.firstName} ${formatMs(finalMatch.perfA?.totalMs)} (${finalMatch.perfA?.totalHits}/${finalMatch.perfA?.totalShots}) vs ${finalMatch.perfB?.firstName} ${formatMs(finalMatch.perfB?.totalMs)} (${finalMatch.perfB?.totalHits}/${finalMatch.perfB?.totalShots})`,
        ].filter(Boolean);

        const upsets = matches.filter(m => m.isUpset && m.winnerId);
        if (upsets.length > 0) {
            lines.push('', `😱 *Surprises du tournoi* : ${upsets.map(u => {
                const w = u.winnerId === u.playerA?.id ? u.playerA?.firstName : u.playerB?.firstName;
                const l = u.loserId === u.playerA?.id ? u.playerA?.firstName : u.playerB?.firstName;
                return `${w} sort ${l}`;
            }).join(' · ')}`);
        }

        try {
            await navigator.clipboard.writeText(lines.join('\n'));
            setCopied(true);
            toast.success('Résultat du tournoi copié pour WhatsApp !');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Impossible de copier automatiquement');
        }
    };

    return (
        <div className="space-y-6">
            <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-violet-500/25 bg-slate-900/65 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2.5">
                            <Trophy className="w-6 h-6 text-yellow-400" />
                            <span>Tournoi Virtuel IA (Élimination Directe)</span>
                        </h2>
                        <p className="text-xs text-slate-400 mt-1">
                            Choisis 4, 8 ou 16 biathlètes, un site et une discipline — l'IA simule chaque duel balle par balle avec surprises possibles !
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {([4, 8, 16] as const).map(sz => {
                            const disabled = sortedPool.length < sz;
                            return (
                                <button
                                    key={sz}
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => handleSizeChange(sz)}
                                    className={clsx(
                                        'px-3.5 py-2 rounded-xl text-xs font-black border transition-all',
                                        disabled
                                            ? 'opacity-35 cursor-not-allowed bg-white/5 border-white/5 text-slate-500'
                                            : bracketSize === sz
                                                ? 'bg-gradient-to-r from-violet-500 to-fuchsia-600 text-white border-violet-400 shadow-lg cursor-pointer'
                                                : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10 cursor-pointer'
                                    )}
                                >
                                    {sz} joueurs
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-white/10">
                    <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1 mb-2">
                            <MapPin className="w-3.5 h-3.5" /> Lieu du Tournoi
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {availableLocations.map(loc => (
                                <button
                                    key={loc}
                                    type="button"
                                    onClick={() => { setLocation(loc); setMatches([]); }}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                                        location === loc
                                            ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-black'
                                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                    )}
                                >
                                    {loc}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1 mb-2">
                            <Zap className="w-3.5 h-3.5" /> Discipline
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                            {availableDiscs.map(d => (
                                <button
                                    key={d}
                                    type="button"
                                    onClick={() => { setDiscipline(d); setMatches([]); }}
                                    className={clsx(
                                        'px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                                        effectiveDiscipline === d
                                            ? 'bg-amber-500 text-slate-950 border-amber-400 font-black'
                                            : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                    )}
                                >
                                    {DISCIPLINE_LABELS[d]}
                                </button>
                            ))}
                        </div>
                        {locIsMeribel && (
                            <div className="text-[10px] text-cyan-300 font-bold mt-1.5">
                                🏔️{' '}
                                {isShortIndividual(effectiveDiscipline)
                                    ? 'Individuel Court : C-D-C-D (+15s/faute · Petit tour)'
                                    : effectiveDiscipline === 'short_sprint'
                                        ? 'Sprint Court : C-D (Tours de pénalité · Petit tour)'
                                        : 'Méribel Grand tour : 100% Tir Debout'}{' '}
                                · Modèle exclusif Méribel
                            </div>
                        )}
                    </div>

                    <div>
                        <label className="text-[11px] font-bold uppercase tracking-wider text-fuchsia-300 flex items-center gap-1 mb-2">
                            <Shuffle className="w-3.5 h-3.5" /> Tirage du Tableau
                        </label>
                        <div className="flex gap-1.5">
                            <button
                                type="button"
                                onClick={() => setDrawType('seeded')}
                                className={clsx(
                                    'flex-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                                    drawType === 'seeded'
                                        ? 'bg-fuchsia-500 text-white border-fuchsia-400 font-black'
                                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                )}
                            >
                                Têtes de série
                            </button>
                            <button
                                type="button"
                                onClick={() => setDrawType('random')}
                                className={clsx(
                                    'flex-1 px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer',
                                    drawType === 'random'
                                        ? 'bg-fuchsia-500 text-white border-fuchsia-400 font-black'
                                        : 'bg-white/5 text-slate-300 border-white/10 hover:bg-white/10'
                                )}
                            >
                                Aléatoire
                            </button>
                        </div>
                    </div>
                </div>

                <div className="space-y-2.5 pt-3 border-t border-white/10">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-300 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-violet-400" />
                            Participants sélectionnés :{' '}
                            <strong className={selectedIds.length === bracketSize ? 'text-emerald-400' : 'text-amber-300'}>
                                {selectedIds.length} / {bracketSize}
                            </strong>
                        </span>
                        <button
                            type="button"
                            onClick={() => setSelectedIds(sortedPool.slice(0, bracketSize).map(p => p.id))}
                            className="text-[11px] font-bold text-cyan-300 hover:text-cyan-200 cursor-pointer"
                        >
                            Sélection auto (Top {bracketSize} forme)
                        </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {sortedPool.map(p => {
                            const active = selectedIds.includes(p.id);
                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    onClick={() => toggleAthlete(p.id)}
                                    className={clsx(
                                        'px-2.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5',
                                        active
                                            ? 'bg-violet-500/25 border-violet-400 text-white'
                                            : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                                    )}
                                >
                                    <span>{p.firstName}</span>
                                    <span className="text-[10px] font-mono opacity-65">{Math.round(p.formScore)}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                        type="button"
                        disabled={selectedIds.length !== bracketSize}
                        onClick={launchTournament}
                        className={clsx(
                            'px-6 py-3 rounded-2xl font-black text-sm flex items-center gap-2 transition-all shadow-xl',
                            selectedIds.length === bracketSize
                                ? 'bg-gradient-to-r from-amber-400 via-yellow-400 to-fuchsia-400 text-slate-950 hover:scale-[1.02] cursor-pointer'
                                : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        )}
                    >
                        <Sparkles className="w-4 h-4" />
                        <span>{matches.length > 0 ? 'Générer un Nouveau Tableau' : `Générer le Tableau (${bracketSize})`}</span>
                    </button>

                    {matches.length > 0 && !champion && (
                        <>
                            <button
                                type="button"
                                onClick={simulateNextRound}
                                className="px-4 py-3 rounded-2xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                                <Play className="w-4 h-4" />
                                <span>Simuler le Tour Suivant</span>
                            </button>
                            <button
                                type="button"
                                onClick={simulateAll}
                                className="px-4 py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                            >
                                <FastForward className="w-4 h-4" />
                                <span>Tout Simuler</span>
                            </button>
                        </>
                    )}

                    {matches.length > 0 && champion && (
                        <button
                            type="button"
                            onClick={launchTournament}
                            className="px-4 py-3 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Rejouer une simulation</span>
                        </button>
                    )}
                </div>
            </div>

            {champion && finalMatch && (
                <div className="p-6 rounded-3xl border border-yellow-400/50 bg-gradient-to-r from-yellow-500/20 via-amber-950/40 to-fuchsia-500/15 shadow-2xl flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-yellow-300 to-amber-500 text-slate-950 flex items-center justify-center text-3xl shadow-xl shadow-yellow-500/30 shrink-0">
                            🏆
                        </div>
                        <div>
                            <div className="text-xs font-black uppercase tracking-widest text-yellow-300">
                                Vainqueur du Tournoi Virtuel · {location} ({DISCIPLINE_LABELS[effectiveDiscipline]})
                            </div>
                            <div className="text-3xl sm:text-4xl font-black text-white mt-0.5">
                                {champion.firstName}
                            </div>
                            <div className="text-xs text-slate-300 mt-1 flex flex-wrap gap-3">
                                {runnerUp && <span>🥈 Finaliste : <strong>{runnerUp.firstName}</strong></span>}
                                {thirdPlaceWinner && <span>🥉 3e place : <strong>{thirdPlaceWinner.firstName}</strong></span>}
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={handleCopyWhatsapp}
                        className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center gap-2 shadow-lg shrink-0 self-start md:self-auto cursor-pointer"
                    >
                        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        <span>{copied ? 'Copié !' : 'Partager sur WhatsApp'}</span>
                    </button>
                </div>
            )}

            {matches.length > 0 && (
                <div className="glass-panel p-5 sm:p-6 rounded-3xl border border-white/10 bg-slate-950/60 overflow-x-auto">
                    <div className="flex gap-6 min-w-max items-stretch">
                        {Array.from({ length: totalRounds }).map((_, rIdx) => {
                            const roundMatches = matches.filter(m => m.roundIdx === rIdx);
                            const isFinalRound = rIdx === totalRounds - 1;
                            return (
                                <div key={rIdx} className="w-[265px] shrink-0 flex flex-col">
                                    <div className="text-center pb-3 mb-4 border-b border-white/10">
                                        <span className="text-xs font-black uppercase tracking-widest text-violet-300">
                                            {getRoundName(bracketSize, rIdx)}
                                        </span>
                                    </div>

                                    <div className="flex-1 flex flex-col justify-around gap-4">
                                        {roundMatches.map(m => (
                                            <MatchCard
                                                key={m.id}
                                                match={m}
                                                isSelected={selectedMatchId === m.id}
                                                onSimulate={() => simulateMatchById(m.id)}
                                                onInspect={() => setSelectedMatchId(m.id)}
                                            />
                                        ))}

                                        {isFinalRound && thirdPlaceMatch && (
                                            <div className="pt-4 border-t border-white/10">
                                                <div className="text-center text-[10px] font-black uppercase tracking-wider text-amber-400 mb-2">
                                                    🥉 Petite Finale
                                                </div>
                                                <MatchCard
                                                    match={thirdPlaceMatch}
                                                    isSelected={selectedMatchId === 'third-place'}
                                                    onSimulate={() => simulateMatchById('third-place')}
                                                    onInspect={() => setSelectedMatchId('third-place')}
                                                />
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}

            {inspectedMatch && inspectedMatch.perfA && inspectedMatch.perfB && (
                <div className="glass-panel p-6 rounded-3xl border border-cyan-500/30 bg-slate-900/80 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                        <div className="flex items-center gap-2">
                            <Crosshair className="w-5 h-5 text-cyan-400" />
                            <h3 className="text-lg font-black text-white">
                                Détail Balle par Balle — {inspectedMatch.label}
                            </h3>
                            {inspectedMatch.isUpset && (
                                <span className="px-2.5 py-0.5 rounded-full bg-rose-500/20 border border-rose-400/50 text-rose-300 text-[11px] font-black">
                                    😱 SURPRISE !
                                </span>
                            )}
                        </div>
                        <span className="text-xs font-mono text-slate-400">
                            Écart final : +{((inspectedMatch.gapMs || 0) / 1000).toFixed(1)}s
                        </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                        {[inspectedMatch.perfA, inspectedMatch.perfB].map(perf => {
                            const isWinner = perf.id === inspectedMatch.winnerId;
                            return (
                                <div
                                    key={perf.id}
                                    className={clsx(
                                        'p-5 rounded-2xl border space-y-3',
                                        isWinner
                                            ? 'bg-emerald-500/10 border-emerald-400/45'
                                            : 'bg-white/[0.03] border-white/10'
                                    )}
                                >
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <span className="text-[10px] font-mono text-slate-400 mr-1.5">#{perf.seed}</span>
                                            <span className="text-xl font-black text-white">{perf.firstName}</span>
                                            {isWinner && (
                                                <span className="ml-2 px-2 py-0.5 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black">
                                                    QUALIFIÉ
                                                </span>
                                            )}
                                        </div>
                                        <span className={clsx('font-mono font-black text-xl', isWinner ? 'text-emerald-300' : 'text-slate-300')}>
                                            {formatMs(perf.totalMs)}
                                        </span>
                                    </div>

                                    <div className="space-y-2">
                                        {perf.stages.map((st, sIdx) => (
                                            <div key={sIdx} className="flex items-center justify-between px-3 py-2 rounded-xl bg-black/35 border border-white/5">
                                                <span className="text-xs font-bold text-slate-300">{st.label}</span>
                                                <div className="flex items-center gap-1.5">
                                                    {st.targets.map((hit, tIdx) => (
                                                        <span
                                                            key={tIdx}
                                                            className={clsx(
                                                                'w-4 h-4 rounded-full border',
                                                                hit
                                                                    ? 'bg-white border-white shadow-[0_0_8px_rgba(255,255,255,0.7)]'
                                                                    : 'bg-rose-500/80 border-rose-400'
                                                            )}
                                                        />
                                                    ))}
                                                    <span className="ml-2 font-mono text-xs font-black text-white w-7 text-right">
                                                        {st.hits}/5
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                                        <span>Ski + Tir : <strong className="text-slate-200 font-mono">{formatMs(perf.skiAndRangeMs)}</strong></span>
                                        <span>Pénalités : <strong className="text-rose-300 font-mono">+{(perf.penaltyMs / 1000).toFixed(1)}s</strong></span>
                                        <span>Bilan : <strong className="text-white font-mono">{perf.totalHits}/{perf.totalShots}</strong></span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
};

const MatchCard = ({
    match,
    isSelected,
    onSimulate,
    onInspect,
}: {
    match: SimMatch;
    isSelected: boolean;
    onSimulate: () => void;
    onInspect: () => void;
}) => {
    const canSimulate = Boolean(match.playerA && match.playerB && !match.winnerId);
    const isPlayed = Boolean(match.winnerId);

    const renderRow = (
        player: { id: number; firstName: string; seed: number } | null,
        perf?: SimPlayerPerf
    ) => {
        if (!player) {
            return (
                <div className="px-3 py-2.5 text-xs text-slate-600 italic flex items-center justify-between">
                    <span>En attente…</span>
                </div>
            );
        }
        const won = match.winnerId === player.id;
        const lost = isPlayed && !won;
        return (
            <div
                className={clsx(
                    'px-3 py-2.5 flex items-center justify-between gap-2 transition-colors',
                    won ? 'bg-emerald-500/15' : lost ? 'opacity-55' : ''
                )}
            >
                <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[10px] font-mono text-slate-500 w-4 shrink-0">#{player.seed}</span>
                    <span className={clsx('font-bold text-xs truncate', won ? 'text-emerald-300 font-black' : 'text-white')}>
                        {player.firstName}
                    </span>
                </div>
                {perf && (
                    <div className="flex items-center gap-1.5 font-mono text-[11px] shrink-0">
                        <span className="text-slate-400">{perf.totalHits}/{perf.totalShots}</span>
                        <span className={clsx('font-black', won ? 'text-emerald-300' : 'text-slate-300')}>
                            {formatMs(perf.totalMs)}
                        </span>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div
            onClick={isPlayed ? onInspect : canSimulate ? onSimulate : undefined}
            className={clsx(
                'rounded-2xl border overflow-hidden transition-all bg-slate-900/90',
                isSelected
                    ? 'border-cyan-400 ring-2 ring-cyan-400/25 shadow-lg'
                    : isPlayed
                        ? 'border-white/15 hover:border-cyan-400/50 cursor-pointer'
                        : canSimulate
                            ? 'border-violet-400/40 hover:border-violet-300 cursor-pointer'
                            : 'border-white/5'
            )}
        >
            <div className="divide-y divide-white/10">
                {renderRow(match.playerA, match.perfA)}
                {renderRow(match.playerB, match.perfB)}
            </div>
            {canSimulate && (
                <div className="px-3 py-1.5 bg-violet-500/15 border-t border-violet-500/25 text-center text-[10px] font-black text-violet-200 uppercase tracking-wider flex items-center justify-center gap-1">
                    <Play className="w-3 h-3" /> Simuler ce duel
                </div>
            )}
            {isPlayed && match.isUpset && (
                <div className="px-3 py-1 bg-rose-500/15 border-t border-rose-500/25 text-center text-[10px] font-black text-rose-300 flex items-center justify-center gap-1">
                    <Flame className="w-3 h-3" /> Surprise ! (+{((match.gapMs || 0) / 1000).toFixed(1)}s)
                </div>
            )}
        </div>
    );
};
