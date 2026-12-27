import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Race as RaceType, type Competitor } from '../db/db';
import { Play, Flag, ArrowLeft, RotateCcw, Undo2, Volume2, VolumeX } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { getFirstName } from '../utils/formatName';
import { isSoundEnabled, setSoundEnabled, playSplitBeep, playCountdownTick, playStartGo, playUndoBeep } from '../utils/sound';
import { TargetRackInput, buildShootingScore, defaultTargets, targetsFromShootingScore } from '../components/TargetRackInput';
import { LiveTvTelemetry, LiveTvToggleButton, useLiveTvHudOption } from '../components/LiveTvTelemetry';
import { getShootingStageLabel, isStandingOnlyEvent } from '../utils/raceRules';
import { goBack } from '../utils/navigation';

// Format helper: ms -> MM:SS.t
const formatTime = (ms: number) => {
    if (ms < 0) return "00:00.0";
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${tenths}`;
};

export const Race = () => {
    const { id } = useParams();
    const raceId = Number(id);
    const navigate = useNavigate();

    // Fetch data
    const mainRace = useLiveQuery(() => db.races.get(raceId), [raceId]);
    const event = useLiveQuery(() => mainRace ? db.events.get(mainRace.eventId) : undefined, [mainRace]);
    const opponentRace = useLiveQuery(
        () => mainRace?.opponentId ? db.races.where('competitorId').equals(mainRace.opponentId).and(r => r.eventId === mainRace.eventId).first() : undefined,
        [mainRace]
    );

    const competitors = useLiveQuery(() => db.competitors.toArray());

    const c1 = competitors?.find(c => c.id === mainRace?.competitorId);
    const c2 = competitors?.find(c => c.id === opponentRace?.competitorId);

    // Global refresh trigger for timers
    const [now, setNow] = useState(Date.now());
    const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled);
    const [countdown, setCountdown] = useState<number | null>(null);
    const { tvHudEnabled, toggleTvHud } = useLiveTvHudOption();

    useEffect(() => {
        const interval = setInterval(() => setNow(Date.now()), 100); // 10Hz update
        return () => clearInterval(interval);
    }, []);

    const toggleSound = () => {
        const next = !soundOn;
        setSoundOn(next);
        setSoundEnabled(next);
        if (next) playSplitBeep();
    };

    const startWithCountdown = () => {
        if (!mainRace || mainRace.splits.start || countdown !== null) return;
        setCountdown(3);
        playCountdownTick();
        setTimeout(() => { setCountdown(2); playCountdownTick(); }, 1000);
        setTimeout(() => { setCountdown(1); playCountdownTick(); }, 2000);
        setTimeout(() => {
            setCountdown(null);
            playStartGo();
            handleSplit(mainRace, 'start', true);
        }, 3000);
    };

    const handleSplit = async (race: RaceType, currentPhase: string, silent = false) => {
        const currentTime = Date.now();
        const splits = { ...race.splits };
        const updates: Partial<RaceType> = {};

        switch (currentPhase) {
            case 'start':
                splits.start = currentTime;
                if (!silent) playStartGo();
                // If it's a duel, also start the opponent's timer
                if (opponentRace && !opponentRace.splits.start) {
                    const opponentSplits = { ...opponentRace.splits, start: currentTime };
                    await db.races.update(opponentRace.id!, { splits: opponentSplits });
                }
                break;
            case 'lap1':
                splits.lap1 = currentTime; // Fin Tour 1 / Entrée Tir 1
                if (!silent) playSplitBeep();
                break;
            case 'shoot1':
                splits.shoot1 = currentTime; // Sortie Tir 1
                if (!race.shooting1?.targets) updates.shooting1 = buildShootingScore(targetsFromShootingScore(race.shooting1));
                if (!silent) playSplitBeep();
                break;
            case 'lap2':
                splits.lap2 = currentTime; // Fin Tour 2 / Entrée Tir 2
                if (!silent) playSplitBeep();
                break;
            case 'shoot2':
                splits.shoot2 = currentTime; // Sortie Tir 2
                if (!race.shooting2?.targets) updates.shooting2 = buildShootingScore(targetsFromShootingScore(race.shooting2));
                if (!silent) playSplitBeep();
                break;
            case 'finish':
                splits.finish = currentTime;
                updates.totalTime = splits.finish - (splits.start || 0);
                if (!race.shooting1?.targets) updates.shooting1 = buildShootingScore(targetsFromShootingScore(race.shooting1));
                if (!race.shooting2?.targets) updates.shooting2 = buildShootingScore(targetsFromShootingScore(race.shooting2));
                if (!silent) playStartGo();
                break;
        }

        updates.splits = splits;
        await db.races.update(race.id!, updates);
    };

    const handleUndoLastSplit = async (race: RaceType) => {
        const splits = { ...race.splits };
        const order: (keyof typeof splits)[] = ['finish', 'shoot2', 'lap2', 'shoot1', 'lap1', 'start'];
        const lastKey = order.find(k => splits[k] !== undefined);
        if (!lastKey) return;
        delete splits[lastKey];
        const updates: Partial<RaceType> = { splits };
        if (lastKey === 'finish') updates.totalTime = undefined;
        await db.races.update(race.id!, updates);
        playUndoBeep();
        toast('Dernier clic annulé', { icon: '↩️' });
    };

    const handleShootingTargets = async (race: RaceType, nextTargets: boolean[], round: 1 | 2) => {
        const score = buildShootingScore(nextTargets);
        const updates: Partial<RaceType> = {};

        if (round === 1) {
            updates.shooting1 = score;
        } else {
            updates.shooting2 = score;
        }

        const err1 = round === 1 ? score.errors : (race.shooting1?.errors || 0);
        const err2 = round === 2 ? score.errors : (race.shooting2?.errors || 0);
        updates.penaltyCount = err1 + err2;
        await db.races.update(race.id!, updates);
    };

    const resetRace = async (race: RaceType) => {
        if (!confirm("Réinitialiser le chrono de ce concurrent ?")) return;
        await db.races.update(race.id!, {
            splits: {},
            totalTime: undefined,
            shooting1: buildShootingScore(defaultTargets()),
            shooting2: buildShootingScore(defaultTargets()),
            penaltyCount: 0
        });
    };

    if (!mainRace || !c1) return <div className="p-8">Chargement...</div>;

    return (
        <div className="space-y-6">
            <div className="sticky top-0 z-20 bg-slate-900/80 backdrop-blur-md p-4 rounded-b-2xl border-b border-white/10 shadow-2xl flex items-center justify-between gap-3">
                <button onClick={() => goBack(navigate, '/events')} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                    <ArrowLeft className="w-6 h-6" />
                </button>
                <div className="text-lg sm:text-xl font-bold text-slate-300 flex items-center gap-3">
                    <span>Chronométrage Course</span>
                    {isStandingOnlyEvent(event) && (
                        <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-xs font-black">
                            🏔️ 2 tirs debout
                        </span>
                    )}
                    {countdown !== null && (
                        <span className="px-3 py-1 rounded-full bg-amber-500 text-slate-950 font-black font-mono text-lg animate-ping">
                            {countdown}
                        </span>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <LiveTvToggleButton enabled={tvHudEnabled} onToggle={toggleTvHud} />
                    {!mainRace.splits.start && countdown === null && (
                        <button
                            onClick={startWithCountdown}
                            className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 text-xs font-bold transition-all"
                            title="Lancer avec compte à rebours 3-2-1 BIP"
                        >
                            3-2-1 BIP
                        </button>
                    )}
                    <button
                        onClick={toggleSound}
                        title={soundOn ? 'Couper les bips sonores' : 'Activer les bips sonores'}
                        className={clsx(
                            'p-2 rounded-xl border transition-colors',
                            soundOn
                                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                                : 'bg-white/5 border-white/10 text-slate-500'
                        )}
                    >
                        {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                {/* Racer 1 */}
                <RacerColumn
                    racer={mainRace}
                    competitor={c1}
                    event={event}
                    now={now}
                    tvHudEnabled={tvHudEnabled}
                    onSplit={(phase) => handleSplit(mainRace, phase)}
                    onShootingTargets={(targets, round) => handleShootingTargets(mainRace, targets, round)}
                    onUndo={() => handleUndoLastSplit(mainRace)}
                    onReset={() => resetRace(mainRace)}
                />

                {/* Racer 2 */}
                {c2 && opponentRace && (
                    <RacerColumn
                        racer={opponentRace}
                        competitor={c2}
                        event={event}
                        now={now}
                        tvHudEnabled={tvHudEnabled}
                        onSplit={(phase) => handleSplit(opponentRace, phase)}
                        onShootingTargets={(targets, round) => handleShootingTargets(opponentRace, targets, round)}
                        onUndo={() => handleUndoLastSplit(opponentRace)}
                        onReset={() => resetRace(opponentRace)}
                    />
                )}
            </div>
        </div>
    );
};

const RacerColumn = ({ racer, competitor, event, now, tvHudEnabled, onSplit, onShootingTargets, onUndo, onReset }: {
    racer: RaceType;
    competitor: Competitor;
    event?: { location?: string; type?: string };
    now: number;
    tvHudEnabled: boolean;
    onSplit: (phase: string) => void;
    onShootingTargets: (targets: boolean[], round: 1 | 2) => void;
    onUndo: () => void;
    onReset: () => void;
}) => {
    // Determine Phase based on existing splits
    let phase = 'start';
    let timerValue = 0;

    if (racer.splits.start) {
        phase = 'lap1';
        timerValue = now - racer.splits.start;
    }
    if (racer.splits.lap1) {
        phase = 'shoot1';
    }
    if (racer.splits.shoot1) {
        phase = 'lap2';
    }
    if (racer.splits.lap2) {
        phase = 'shoot2';
    }
    if (racer.splits.shoot2) {
        phase = 'finish';
    }
    if (racer.splits.finish) {
        phase = 'done';
        timerValue = racer.splits.finish - (racer.splits.start || 0);
    }

    const targets1 = targetsFromShootingScore(racer.shooting1);
    const targets2 = targetsFromShootingScore(racer.shooting2);

    return (
        <div className="glass-panel p-6 rounded-3xl border-t-4 border-t-blue-500 flex flex-col space-y-6 relative overflow-visible">
            <div className="flex justify-between items-start">
                <div>
                    <h2 className="text-3xl font-bold">{getFirstName(competitor.name)}</h2>
                    <div className="text-6xl font-black font-mono mt-2 tabular-nums">
                        {formatTime(timerValue)}
                    </div>
                </div>
                {racer.splits.start && (
                    <div className="flex items-center gap-1.5">
                        <button
                            onClick={onUndo}
                            title="Annuler le dernier clic"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors"
                        >
                            <Undo2 className="w-4 h-4" />
                            <span>Annuler</span>
                        </button>
                        <button onClick={onReset} title="Tout réinitialiser" className="p-2 text-slate-500 hover:text-red-500">
                            <RotateCcw className="w-5 h-5" />
                        </button>
                    </div>
                )}
            </div>

            {/* Optional Read-Only Live TV Telemetry HUD (OFF by default) */}
            <LiveTvTelemetry
                enabled={tvHudEnabled}
                race={racer}
                mode={event?.type === 'short_sprint' ? 'short_sprint' : 'sprint'}
            />

            {/* Split Button */}
            {phase !== 'done' && (
                <button
                    onClick={() => onSplit(phase)}
                    className={clsx(
                        "w-full rounded-2xl text-white shadow-xl transition-all active:scale-95 group relative overflow-hidden",
                        tvHudEnabled ? "py-11 ring-2 ring-white/25" : "py-8",
                        phase === 'start' ? "bg-emerald-500 hover:bg-emerald-400" :
                            phase === 'finish' ? "bg-amber-500 hover:bg-amber-400" :
                                "bg-blue-600 hover:bg-blue-500"
                    )}
                >
                    <span className="text-3xl font-bold flex items-center justify-center gap-3 relative z-10">
                        {phase === 'start' && <Play className="w-8 h-8" />}
                        {phase === 'finish' && <Flag className="w-8 h-8" />}
                        {getButtonLabel(phase)}
                    </span>
                </button>
            )}

            {/* Shooting Inputs - 5 Clickable Targets (default 0 fault, click to mark red) */}
            <div className="grid grid-cols-1 gap-4">
                <TargetRackInput
                    label={getShootingStageLabel(event, 1)}
                    targets={targets1}
                    onChange={(next) => onShootingTargets(next, 1)}
                    accent={isStandingOnlyEvent(event) ? "blue" : "emerald"}
                />
                <TargetRackInput
                    label={getShootingStageLabel(event, 2)}
                    targets={targets2}
                    onChange={(next) => onShootingTargets(next, 2)}
                    accent="blue"
                />
            </div>

            {/* Split List */}
            <div className="space-y-1 text-sm font-mono text-slate-400 border-t border-white/5 pt-4">
                {racer.splits.lap1 && <div className="flex justify-between"><span>Tour 1</span> <span className="text-white">{formatTime(racer.splits.lap1 - (racer.splits.start || 0))}</span></div>}
                {racer.splits.shoot1 && <div className="flex justify-between"><span>Tir 1 (Sortie)</span> <span className="text-white">{formatTime(racer.splits.shoot1 - (racer.splits.start || 0))}</span></div>}
                {racer.splits.lap2 && <div className="flex justify-between"><span>Tour 2</span> <span className="text-white">{formatTime(racer.splits.lap2 - (racer.splits.start || 0))}</span></div>}
                {racer.splits.shoot2 && <div className="flex justify-between"><span>Tir 2 (Sortie)</span> <span className="text-white">{formatTime(racer.splits.shoot2 - (racer.splits.start || 0))}</span></div>}
                {racer.splits.finish && <div className="flex justify-between text-emerald-400 font-bold"><span>Total</span> <span>{formatTime(racer.splits.finish - (racer.splits.start || 0))}</span></div>}
            </div>
        </div>
    );
};

const getButtonLabel = (phase: string) => {
    switch (phase) {
        case 'start': return 'DÉPART';
        case 'lap1': return 'ARRIVÉE TOUR 1';
        case 'shoot1': return 'SORTIE TIR 1';
        case 'lap2': return 'ARRIVÉE TOUR 2';
        case 'shoot2': return 'SORTIE TIR 2';
        case 'finish': return 'ARRIVÉE';
        case 'done': return 'TERMINE';
        default: return phase;
    }
};
