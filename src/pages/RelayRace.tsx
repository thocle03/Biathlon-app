import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Race as RaceType } from '../db/db';
import { Play, Square, Flag, CheckCircle, Timer, Undo2, Volume2, VolumeX, Settings2, Save, X, ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
// @ts-ignore
import confetti from 'canvas-confetti';
import clsx from 'clsx';
import { getFirstName } from '../utils/formatName';
import { isSoundEnabled, setSoundEnabled, playSplitBeep, playCountdownTick, playStartGo, playUndoBeep } from '../utils/sound';
import { TargetRackInput, buildShootingScore, countErrorsFromTargets, defaultTargets } from '../components/TargetRackInput';
import { RelayTeamSetup } from '../components/RelayTeamSetup';
import { isStandingOnlyEvent } from '../utils/raceRules';
import { goBack } from '../utils/navigation';

export const RelayRace = () => {
    const { id } = useParams();
    const navigate = useNavigate();
    const eventId = Number(id);

    const event = useLiveQuery(() => db.events.get(eventId), [eventId]);
    const allRaces = useLiveQuery(() => db.races.where('eventId').equals(eventId).toArray(), [eventId]);
    const competitors = useLiveQuery(() => db.competitors.toArray());

    const [timer, setTimer] = useState(0);
    const [isRunning, setIsRunning] = useState(false);
    const [startTime, setStartTime] = useState<number | null>(null);
    const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled);
    const [countdown, setCountdown] = useState<number | null>(null);

    // Filter by team
    const team1Races = allRaces?.filter(r => r.teamId === 1).sort((a, b) => a.passageNumber! - b.passageNumber!) || [];
    const team2Races = allRaces?.filter(r => r.teamId === 2).sort((a, b) => a.passageNumber! - b.passageNumber!) || [];

    const [team1Index, setTeam1Index] = useState(0);
    const [team2Index, setTeam2Index] = useState(0);
    const [team1DraftTargets, setTeam1DraftTargets] = useState<boolean[]>(defaultTargets);
    const [team2DraftTargets, setTeam2DraftTargets] = useState<boolean[]>(defaultTargets);

    // Pre-race passage & role editor
    const [showOrderEditor, setShowOrderEditor] = useState(false);
    const [draftTeam1, setDraftTeam1] = useState<number[]>([]);
    const [draftTeam2, setDraftTeam2] = useState<number[]>([]);
    const [isSavingOrder, setIsSavingOrder] = useState(false);

    const hasAnyProgress = Boolean(
        allRaces?.some(r => r.totalTime !== undefined || r.splits?.lap1 !== undefined || r.splits?.shoot1 !== undefined)
    );
    const standingOnly = isStandingOnlyEvent(event);

    const openOrderEditor = () => {
        setDraftTeam1(team1Races.map(r => r.competitorId));
        setDraftTeam2(team2Races.map(r => r.competitorId));
        setShowOrderEditor(true);
    };

    const handleSaveOrder = async () => {
        if (draftTeam1.length === 0 || draftTeam1.length !== draftTeam2.length) {
            toast.error('Les deux équipes doivent avoir le même nombre de passages');
            return;
        }
        setIsSavingOrder(true);
        try {
            await db.transaction('rw', db.events, db.races, async () => {
                await db.events.update(eventId, {
                    team1: draftTeam1,
                    team2: draftTeam2,
                    relayTotalLegs: draftTeam1.length,
                });
                await db.races.where('eventId').equals(eventId).delete();
                const adds: Promise<number>[] = [];
                draftTeam1.forEach((competitorId, idx) => {
                    adds.push(db.races.add({
                        eventId,
                        competitorId,
                        mode: 'relay',
                        splits: {},
                        shooting1: { errors: 0 },
                        shooting2: { errors: 0 },
                        penaltyCount: 0,
                        teamId: 1,
                        passageNumber: idx + 1,
                    }));
                });
                draftTeam2.forEach((competitorId, idx) => {
                    adds.push(db.races.add({
                        eventId,
                        competitorId,
                        mode: 'relay',
                        splits: {},
                        shooting1: { errors: 0 },
                        shooting2: { errors: 0 },
                        penaltyCount: 0,
                        teamId: 2,
                        passageNumber: idx + 1,
                    }));
                });
                await Promise.all(adds);
            });
            setTeam1Index(0);
            setTeam2Index(0);
            setShowOrderEditor(false);
            toast.success(`Passages mis à jour (${draftTeam1.length} passages / équipe) !`);
        } catch (err) {
            console.error(err);
            toast.error('Erreur lors de la sauvegarde des passages');
        } finally {
            setIsSavingOrder(false);
        }
    };

    // Initial state loading
    useEffect(() => {
        if (team1Races.length > 0) {
            const lastDoneIndex = team1Races.findIndex(r => !r.totalTime);
            setTeam1Index(lastDoneIndex === -1 ? team1Races.length : lastDoneIndex);
        }
        if (team2Races.length > 0) {
            const lastDoneIndex = team2Races.findIndex(r => !r.totalTime);
            setTeam2Index(lastDoneIndex === -1 ? team2Races.length : lastDoneIndex);
        }
    }, [allRaces]);

    // Timer Logic
    useEffect(() => {
        let interval: ReturnType<typeof setInterval> | undefined;
        if (isRunning) {
            interval = setInterval(() => {
                setTimer(Date.now() - (startTime || Date.now()));
            }, 100);
        }
        return () => { if (interval) clearInterval(interval); };
    }, [isRunning, startTime]);

    const formatTime = (ms: number) => {
        const totalSeconds = Math.floor(ms / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        const tenths = Math.floor((ms % 1000) / 100);
        return `${minutes}:${seconds.toString().padStart(2, '0')}.${tenths}`;
    };

    const toggleSound = () => {
        const next = !soundOn;
        setSoundOn(next);
        setSoundEnabled(next);
        if (next) playSplitBeep();
    };

    const handleStart = () => {
        setStartTime(Date.now());
        setIsRunning(true);
        playStartGo();
    };

    const handleStartWithCountdown = () => {
        if (isRunning || countdown !== null) return;
        setCountdown(3);
        playCountdownTick();
        setTimeout(() => { setCountdown(2); playCountdownTick(); }, 1000);
        setTimeout(() => { setCountdown(1); playCountdownTick(); }, 2000);
        setTimeout(() => {
            setCountdown(null);
            playStartGo();
            setStartTime(Date.now());
            setIsRunning(true);
        }, 3000);
    };

    const getName = (cid: number) => getFirstName(competitors?.find(c => c.id === cid)?.name) || 'Inconnu';

    const handleRecordSplit = async (teamId: 1 | 2, action: 'lap1' | 'shoot1' | 'finish', targetsArg?: boolean[]) => {
        if (!startTime) return;

        const races = teamId === 1 ? team1Races : team2Races;
        const index = teamId === 1 ? team1Index : team2Index;

        if (index >= races.length) return; // Finished

        const currentRace = races[index];
        const currentTime = Date.now() - startTime;
        const updates: Partial<RaceType> = { splits: { ...currentRace.splits } };

        if (action === 'lap1') {
            updates.splits!.lap1 = currentTime;
            await db.races.update(currentRace.id!, updates);
            if (teamId === 1) setTeam1DraftTargets(defaultTargets());
            else setTeam2DraftTargets(defaultTargets());
            playSplitBeep();
            toast.success(`Fin Tour 1 (Équipe ${teamId})`);
        } else if (action === 'shoot1') {
            const t = targetsArg || defaultTargets();
            const score = buildShootingScore(t);
            updates.splits!.shoot1 = currentTime;
            updates.shooting1 = score;
            updates.penaltyCount = score.errors;
            await db.races.update(currentRace.id!, updates);
            if (teamId === 1) setTeam1DraftTargets(defaultTargets());
            else setTeam2DraftTargets(defaultTargets());
            playSplitBeep();
            toast.success(`Tir ${5 - score.errors}/5 (Équipe ${teamId})`);
        } else if (action === 'finish') {
            updates.splits!.finish = currentTime;
            updates.totalTime = currentTime;
            await db.races.update(currentRace.id!, updates);
            playStartGo();

            if (teamId === 1) setTeam1Index(i => i + 1);
            else setTeam2Index(i => i + 1);

            const isLast = index === races.length - 1;
            if (isLast) {
                toast.success(`ÉQUIPE ${teamId} TERMINE !!`, { icon: '🏆' });
            } else {
                toast.success(`Passage de relais (Équipe ${teamId})`);
            }
        }
    };

    const handleUndoTeam = async (teamId: 1 | 2) => {
        const races = teamId === 1 ? team1Races : team2Races;
        const index = teamId === 1 ? team1Index : team2Index;

        const currentRace = index < races.length ? races[index] : null;
        if (currentRace) {
            const splits = { ...currentRace.splits };
            if (splits.shoot1 !== undefined) {
                delete splits.shoot1;
                await db.races.update(currentRace.id!, {
                    splits,
                    shooting1: undefined,
                    penaltyCount: 0
                });
                playUndoBeep();
                toast(`Tir annulé (Équipe ${teamId})`, { icon: '↩️' });
                return;
            }
            if (splits.lap1 !== undefined) {
                delete splits.lap1;
                await db.races.update(currentRace.id!, { splits });
                playUndoBeep();
                toast(`Fin de tour annulée (Équipe ${teamId})`, { icon: '↩️' });
                return;
            }
        }

        // Otherwise roll back the finish of the previous leg
        if (index > 0) {
            const prevRace = races[index - 1];
            const splits = { ...prevRace.splits };
            delete splits.finish;
            await db.races.update(prevRace.id!, {
                splits,
                totalTime: undefined
            });
            if (teamId === 1) setTeam1Index(index - 1);
            else setTeam2Index(index - 1);
            playUndoBeep();
            toast(`Relais précédent rouvert (Équipe ${teamId})`, { icon: '↩️' });
        }
    };

    // Determine Winner
    const team1CachedTime = team1Races[team1Races.length - 1]?.totalTime;
    const team2CachedTime = team2Races[team2Races.length - 1]?.totalTime;
    const winner = team1CachedTime && team2CachedTime
        ? (team1CachedTime < team2CachedTime ? 1 : 2)
        : (team1CachedTime ? 1 : (team2CachedTime ? 2 : null));

    useEffect(() => {
        if (winner && team1CachedTime && team2CachedTime) {
            confetti({
                particleCount: 100,
                spread: 70,
                origin: { y: 0.6 }
            });
            setIsRunning(false);
        }
    }, [team1CachedTime, team2CachedTime]);

    if (!event || !team1Races.length) return <div className="p-8">Chargement...</div>;

    const renderTeamRow = (teamId: 1 | 2, races: RaceType[], currentIndex: number) => {
        const isFinished = currentIndex >= races.length;
        const currentRace = !isFinished ? races[currentIndex] : null;
        const canUndo = Boolean(
            (currentRace && (currentRace.splits.lap1 !== undefined || currentRace.splits.shoot1 !== undefined)) ||
            currentIndex > 0
        );

        return (
            <div className={`w-full glass-panel p-6 rounded-xl border-l-8 ${teamId === 1 ? 'border-blue-500 bg-slate-800/80' : 'border-emerald-500 bg-slate-800/80'} shadow-xl`}>
                <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                    {/* Left: Team Info & Current Runner */}
                    <div className="flex items-center gap-6 min-w-[200px]">
                        <div className={`p-4 rounded-xl ${teamId === 1 ? 'bg-blue-500/20 text-blue-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                            <Flag className="w-8 h-8" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-bold text-white mb-1">Équipe {teamId}</h2>
                            {isFinished ? (
                                <span className="text-green-400 font-bold flex items-center gap-2">
                                    <CheckCircle className="w-4 h-4" /> Terminé
                                </span>
                            ) : (
                                <div className="animate-in fade-in">
                                    <span className="text-slate-400 text-xs uppercase font-bold tracking-wider">
                                        Passage {currentIndex + 1}/{races.length} • En piste
                                    </span>
                                    <div className="text-xl font-bold text-white">{getName(currentRace!.competitorId)}</div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Middle: Controls */}
                    <div className="flex-1 w-full md:w-auto flex justify-center">
                        {!isFinished && currentRace ? (
                            <div className="w-full max-w-lg">
                                {!currentRace.splits.lap1 ? (
                                    <button
                                        onClick={() => handleRecordSplit(teamId, 'lap1')}
                                        disabled={!isRunning}
                                        className="w-full py-6 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl font-bold text-xl shadow-lg transition-transform active:scale-95"
                                    >
                                        FIN DU TOUR
                                    </button>
                                ) : !currentRace.splits.shoot1 ? (
                                    <div className="space-y-3">
                                        <TargetRackInput
                                            label={standingOnly ? 'Tir Debout · Méribel (cliquer pour faute en rouge)' : 'Cibles du tir (cliquer pour faute en rouge)'}
                                            targets={teamId === 1 ? team1DraftTargets : team2DraftTargets}
                                            onChange={next => (teamId === 1 ? setTeam1DraftTargets(next) : setTeam2DraftTargets(next))}
                                            accent={teamId === 1 ? 'blue' : 'emerald'}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => handleRecordSplit(teamId, 'shoot1', teamId === 1 ? team1DraftTargets : team2DraftTargets)}
                                            className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl font-black text-base shadow-lg transition-transform active:scale-95"
                                        >
                                            SORTIE TIR ({5 - countErrorsFromTargets(teamId === 1 ? team1DraftTargets : team2DraftTargets)}/5)
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => handleRecordSplit(teamId, 'finish')}
                                        className="w-full py-6 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold text-xl shadow-lg transition-transform active:scale-95 animate-pulse"
                                    >
                                        {currentIndex === races.length - 1 ? 'ARRIVÉE FINALE 🏁' : 'PASSAGE DE RELAIS ➔'}
                                    </button>
                                )}
                            </div>
                        ) : isFinished ? (
                            <div className="text-4xl font-mono font-bold text-white">
                                {formatTime(races[races.length - 1].totalTime || 0)}
                            </div>
                        ) : (
                            <div className="text-slate-500 italic">En attente...</div>
                        )}
                    </div>

                    {/* Right: Undo + History Miniatures */}
                    <div className="flex items-center gap-3">
                        {canUndo && (
                            <button
                                onClick={() => handleUndoTeam(teamId)}
                                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors shrink-0"
                                title="Annuler le dernier clic de cette équipe"
                            >
                                <Undo2 className="w-4 h-4" />
                                Annuler
                            </button>
                        )}
                        <div className="flex gap-2 overflow-x-auto max-w-md pb-1">
                            {races.map((r, idx) => (
                                <div
                                    key={r.id}
                                    className={`flex-shrink-0 w-12 h-12 rounded-lg flex items-center justify-center font-bold text-sm border ${idx === currentIndex ? 'bg-white text-slate-900 border-white ring-2 ring-blue-500 ring-offset-2 ring-offset-slate-900' :
                                        idx < currentIndex ? 'bg-slate-700 text-slate-400 border-slate-600' :
                                            'bg-slate-800/50 text-slate-600 border-slate-700/50'
                                        }`}
                                    title={getName(r.competitorId)}
                                >
                                    {idx + 1}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-slate-900 text-white p-4 pb-20 bg-[url('/biathlon_bg.png')] bg-cover bg-fixed">
            <div className="absolute inset-0 bg-slate-900/90 backdrop-blur-sm fixed" />

            <div className="relative z-10 max-w-6xl mx-auto space-y-8">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <button onClick={() => goBack(navigate, '/events')} className="p-3 bg-white/5 hover:bg-white/10 rounded-xl transition-colors backdrop-blur-md cursor-pointer" title="Retour">
                            <ArrowLeft className="w-6 h-6" />
                        </button>
                        <div>
                            <h1 className="text-3xl font-bold text-white drop-shadow-md">{event.name}</h1>
                            <div className="flex flex-wrap items-center gap-2 text-slate-400 text-sm font-medium">
                                <span>Relais · {team1Races.length} passages/équipe · {event.location || 'Feucherolles'}</span>
                                {standingOnly && (
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-cyan-500/20 text-cyan-200 border border-cyan-400/35">
                                        🏔️ Tir Debout uniquement
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {!isRunning && !hasAnyProgress && (
                        <button
                            type="button"
                            onClick={openOrderEditor}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/40 text-violet-200 font-bold text-sm transition-all cursor-pointer"
                        >
                            <Settings2 className="w-4 h-4" />
                            <span>Définir / Modifier les passages</span>
                        </button>
                    )}

                    {/* Global Timer */}
                    <div className="bg-slate-800/80 backdrop-blur-md px-6 py-4 rounded-2xl border border-white/10 flex flex-wrap items-center gap-4 shadow-2xl">
                        <Timer className="w-8 h-8 text-blue-400" />
                        <span className="text-5xl font-mono font-black tracking-widest min-w-[200px] text-center bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
                            {countdown !== null ? `-${countdown}` : formatTime(timer)}
                        </span>
                        <button
                            onClick={toggleSound}
                            className={clsx(
                                "p-3 rounded-xl border transition-colors",
                                soundOn
                                    ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25"
                                    : "bg-slate-900 border-white/10 text-slate-400 hover:text-white"
                            )}
                            title={soundOn ? "Son activé" : "Son coupé"}
                        >
                            {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                        </button>
                        {!isRunning ? (
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={handleStartWithCountdown}
                                    disabled={countdown !== null}
                                    className="px-4 py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-sm transition-all disabled:opacity-50"
                                    title="Départ avec compte à rebours sonore 3-2-1 BIP"
                                >
                                    {countdown !== null ? `${countdown}...` : '🔊 3-2-1 BIP'}
                                </button>
                                <button
                                    onClick={handleStart}
                                    className="w-14 h-14 bg-green-500 hover:bg-green-400 rounded-full flex items-center justify-center transition-all shadow-lg shadow-green-500/30 hover:scale-105"
                                    title="Départ immédiat"
                                >
                                    <Play className="w-6 h-6 fill-current ml-1" />
                                </button>
                            </div>
                        ) : (
                            <button
                                onClick={() => setIsRunning(false)}
                                className="w-14 h-14 bg-red-500 hover:bg-red-400 rounded-full flex items-center justify-center transition-all shadow-lg shadow-red-500/30 hover:scale-105"
                            >
                                <Square className="w-5 h-5 fill-current" />
                            </button>
                        )}
                    </div>
                </div>

                {/* Rows */}
                <div className="space-y-6">
                    {renderTeamRow(1, team1Races, team1Index)}
                    {renderTeamRow(2, team2Races, team2Index)}
                </div>
            </div>

            {/* Pre-race Passage & Role Editor Modal */}
            {showOrderEditor && (
                <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-start justify-center p-4 overflow-y-auto">
                    <div className="w-full max-w-5xl my-6 glass-panel rounded-3xl border border-violet-400/40 bg-slate-900 p-6 space-y-6 shadow-2xl">
                        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
                            <div>
                                <h2 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
                                    <Settings2 className="w-6 h-6 text-violet-400" />
                                    <span>Rôles & Ordre des Passages (Avant Départ)</span>
                                </h2>
                                <p className="text-xs text-slate-400 mt-1">
                                    Ajuste le nombre de passages, les effectifs (même inégaux) et l’ordre exact juste avant de lancer le chrono.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowOrderEditor(false)}
                                className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <RelayTeamSetup
                            competitors={competitors || []}
                            team1={draftTeam1}
                            team2={draftTeam2}
                            onTeam1Change={setDraftTeam1}
                            onTeam2Change={setDraftTeam2}
                            location={event.location}
                        />

                        <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-white/10">
                            <button
                                type="button"
                                onClick={() => setShowOrderEditor(false)}
                                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 font-bold text-sm cursor-pointer"
                            >
                                Annuler
                            </button>
                            <button
                                type="button"
                                disabled={isSavingOrder || draftTeam1.length === 0 || draftTeam1.length !== draftTeam2.length}
                                onClick={handleSaveOrder}
                                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-sm inline-flex items-center gap-2 shadow-lg cursor-pointer"
                            >
                                <Save className="w-4 h-4" />
                                <span>{isSavingOrder ? 'Enregistrement...' : 'Valider les passages'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};
