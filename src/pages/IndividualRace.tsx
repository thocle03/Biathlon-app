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
import { getDisciplineLabel, getShootingPosture, getShootingStageLabel, isShortIndividual, isStandingOnlyEvent } from '../utils/raceRules';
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

export const IndividualRace = () => {
    const { id } = useParams();
    const raceId = Number(id);
    const navigate = useNavigate();

    // Fetch data
    const mainRace = useLiveQuery(() => db.races.get(raceId), [raceId]);
    const event = useLiveQuery(() => mainRace ? db.events.get(mainRace.eventId) : undefined, [mainRace]);
    const hasPenaltyLoops = Boolean(event?.usePenaltyLoops) && !isShortIndividual(event?.type);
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
                if (opponentRace && !opponentRace.splits.start) {
                    const opponentSplits = { ...opponentRace.splits, start: currentTime };
                    await db.races.update(opponentRace.id!, { splits: opponentSplits });
                }
                break;
            case 'lap1':
                splits.lap1 = currentTime;
                if (!silent) playSplitBeep();
                break;
            case 'shoot1':
                splits.shoot1 = currentTime;
                if (!race.shooting1?.targets) updates.shooting1 = buildShootingScore(targetsFromShootingScore(race.shooting1));
                if (!silent) playSplitBeep();
                break;
            case 'lap2':
                splits.lap2 = currentTime;
                if (!silent) playSplitBeep();
                break;
            case 'shoot2':
                splits.shoot2 = currentTime;
                if (!race.shooting2?.targets) updates.shooting2 = buildShootingScore(targetsFromShootingScore(race.shooting2));
                if (!silent) playSplitBeep();
                break;
            case 'lap3':
                splits.lap3 = currentTime;
                if (!silent) playSplitBeep();
                break;
            case 'shoot3':
                splits.shoot3 = currentTime;
                if (!race.shooting3?.targets) updates.shooting3 = buildShootingScore(targetsFromShootingScore(race.shooting3));
                if (!silent) playSplitBeep();
                break;
            case 'lap4':
                splits.lap4 = currentTime;
                if (!silent) playSplitBeep();
                break;
            case 'shoot4':
                splits.shoot4 = currentTime;
                if (!race.shooting4?.targets) updates.shooting4 = buildShootingScore(targetsFromShootingScore(race.shooting4));
                if (!silent) playSplitBeep();
                break;
            case 'finish': {
                splits.finish = currentTime;
                const skiTime = splits.finish - (splits.start || 0);
                const totalErrors = (race.shooting1?.errors || 0) + (race.shooting2?.errors || 0) + (race.shooting3?.errors || 0) + (race.shooting4?.errors || 0);
                updates.totalTime = hasPenaltyLoops ? skiTime : skiTime + (totalErrors * 15000); // 15s penalty per miss unless penalty loops mode
                if (!race.shooting1?.targets) updates.shooting1 = buildShootingScore(targetsFromShootingScore(race.shooting1));
                if (!race.shooting2?.targets) updates.shooting2 = buildShootingScore(targetsFromShootingScore(race.shooting2));
                if (!race.shooting3?.targets) updates.shooting3 = buildShootingScore(targetsFromShootingScore(race.shooting3));
                if (!race.shooting4?.targets) updates.shooting4 = buildShootingScore(targetsFromShootingScore(race.shooting4));
                if (!silent) playStartGo();
                break;
            }
        }

        updates.splits = splits;
        await db.races.update(race.id!, updates);
    };

    const handleUndoLastSplit = async (race: RaceType) => {
        const splits = { ...race.splits };
        const order: (keyof typeof splits)[] = [
            'finish', 'shoot4', 'lap4', 'shoot3', 'lap3', 'shoot2', 'lap2', 'shoot1', 'lap1', 'start'
        ];
        const lastKey = order.find(k => splits[k] !== undefined);
        if (!lastKey) return;
        delete splits[lastKey];
        const updates: Partial<RaceType> = { splits };
        if (lastKey === 'finish') updates.totalTime = undefined;
        await db.races.update(race.id!, updates);
        playUndoBeep();
        toast('Dernier clic annulé', { icon: '↩️' });
    };

    const handleShootingTargets = async (race: RaceType, nextTargets: boolean[], round: 1 | 2 | 3 | 4) => {
        const updates: Partial<RaceType> = {};
        const score = buildShootingScore(nextTargets);

        if (round === 1) updates.shooting1 = score;
        else if (round === 2) updates.shooting2 = score;
        else if (round === 3) updates.shooting3 = score;
        else if (round === 4) updates.shooting4 = score;

        const s1 = round === 1 ? score.errors : (race.shooting1?.errors || 0);
        const s2 = round === 2 ? score.errors : (race.shooting2?.errors || 0);
        const s3 = round === 3 ? score.errors : (race.shooting3?.errors || 0);
        const s4 = round === 4 ? score.errors : (race.shooting4?.errors || 0);

        updates.penaltyCount = s1 + s2 + s3 + s4;

        // If race is already finished in standard Individual mode, keep totalTime synced with penalties
        if (race.splits.finish && race.splits.start) {
            const skiTime = race.splits.finish - race.splits.start;
            updates.totalTime = hasPenaltyLoops ? skiTime : skiTime + ((s1 + s2 + s3 + s4) * 15000);
        }

        await db.races.update(race.id!, updates);
    };

    const resetRace = async (race: RaceType) => {
        if (!confirm("Réinitialiser le chrono de ce concurrent ?")) return;
        await db.races.update(race.id!, {
            splits: {},
            totalTime: undefined,
            shooting1: buildShootingScore(defaultTargets()),
            shooting2: buildShootingScore(defaultTargets()),
            shooting3: buildShootingScore(defaultTargets()),
            shooting4: buildShootingScore(defaultTargets()),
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
                    <span>{getDisciplineLabel(event?.type || 'individual')} - Chronométrage</span>
                    {isStandingOnlyEvent(event) && (
                        <span className="hidden sm:inline-flex px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-xs font-black">
                            🏔️ 4 tirs debout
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
                    {!mainRace.splits.start && (
                        <button
                            onClick={startWithCountdown}
                            disabled={countdown !== null}
                            className="px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 font-bold text-xs sm:text-sm transition-all disabled:opacity-50"
                            title="Départ avec compte à rebours sonore 3-2-1 BIP"
                        >
                            {countdown !== null ? `Départ dans ${countdown}...` : '🔊 3-2-1 BIP'}
                        </button>
                    )}
                    <button
                        onClick={toggleSound}
                        className={clsx(
                            "p-2 rounded-xl border transition-colors",
                            soundOn
                                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25"
                                : "bg-slate-800 border-white/10 text-slate-400 hover:text-white"
                        )}
                        title={soundOn ? "Son activé" : "Son coupé"}
                    >
                        {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <RacerColumn
                    racer={mainRace}
                    competitor={c1}
                    event={event}
                    now={now}
                    hasPenaltyLoops={hasPenaltyLoops}
                    tvHudEnabled={tvHudEnabled}
                    onSplit={(phase) => handleSplit(mainRace, phase)}
                    onUndo={() => handleUndoLastSplit(mainRace)}
                    onShootingTargets={(targets, round) => handleShootingTargets(mainRace, targets, round)}
                    onReset={() => resetRace(mainRace)}
                />

                {c2 && opponentRace && (
                    <RacerColumn
                        racer={opponentRace}
                        competitor={c2}
                        event={event}
                        now={now}
                        hasPenaltyLoops={hasPenaltyLoops}
                        tvHudEnabled={tvHudEnabled}
                        onSplit={(phase) => handleSplit(opponentRace, phase)}
                        onUndo={() => handleUndoLastSplit(opponentRace)}
                        onShootingTargets={(targets, round) => handleShootingTargets(opponentRace, targets, round)}
                        onReset={() => resetRace(opponentRace)}
                    />
                )}
            </div>
        </div>
    );
};

const RacerColumn = ({ racer, competitor, event, now, hasPenaltyLoops, tvHudEnabled, onSplit, onUndo, onShootingTargets, onReset }: {
    racer: RaceType;
    competitor: Competitor;
    event?: { location?: string; type?: string };
    now: number;
    hasPenaltyLoops: boolean;
    tvHudEnabled: boolean;
    onSplit: (phase: string) => void;
    onUndo: () => void;
    onShootingTargets: (targets: boolean[], round: 1 | 2 | 3 | 4) => void;
    onReset: () => void;
}) => {
    // Determine Phase based on existing splits
    let phase = 'start';
    let timerValue = 0;

    if (racer.splits.start) { phase = 'lap1'; timerValue = now - racer.splits.start; }
    if (racer.splits.lap1) phase = 'shoot1';
    if (racer.splits.shoot1) phase = 'lap2';
    if (racer.splits.lap2) phase = 'shoot2';
    if (racer.splits.shoot2) phase = 'lap3';
    if (racer.splits.lap3) phase = 'shoot3';
    if (racer.splits.shoot3) phase = 'lap4';
    if (racer.splits.lap4) phase = 'shoot4';
    if (racer.splits.shoot4) phase = 'finish';

    if (racer.splits.finish) {
        phase = 'done';
        timerValue = racer.splits.finish - (racer.splits.start || 0);
    }

    const targets1 = targetsFromShootingScore(racer.shooting1);
    const targets2 = targetsFromShootingScore(racer.shooting2);
    const targets3 = targetsFromShootingScore(racer.shooting3);
    const targets4 = targetsFromShootingScore(racer.shooting4);

    return (
        <div className="glass-panel p-6 rounded-3xl border-t-4 border-t-indigo-500 flex flex-col space-y-6 relative overflow-visible">
            <div className="flex justify-between items-start gap-2">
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
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold transition-colors"
                            title="Annuler le dernier clic"
                        >
                            <Undo2 className="w-4 h-4" />
                            Annuler
                        </button>
                        <button
                            onClick={onReset}
                            className="p-2 text-slate-500 hover:text-red-500 rounded-xl hover:bg-red-500/10 transition-colors"
                            title="Réinitialiser tout le chrono"
                        >
                            <RotateCcw className="w-5 h-5" />
                        </button>
                    </div>
                )}
            </div>

            {/* Optional Read-Only Live TV Telemetry HUD (OFF by default) */}
            <LiveTvTelemetry
                enabled={tvHudEnabled}
                race={racer}
                mode={event?.type === 'short_individual' ? 'short_individual' : 'individual'}
                hasPenaltyLoops={hasPenaltyLoops}
            />

            {phase !== 'done' && (
                <button
                    onClick={() => onSplit(phase)}
                    className={clsx(
                        "w-full rounded-2xl text-white shadow-xl transition-all active:scale-95 group relative overflow-hidden",
                        tvHudEnabled ? "py-11 ring-2 ring-white/25" : "py-8",
                        phase === 'start' ? "bg-emerald-500 hover:bg-emerald-400" :
                            phase === 'finish' ? "bg-amber-500 hover:bg-amber-400" :
                                "bg-indigo-600 hover:bg-indigo-500"
                    )}
                >
                    <span className="text-3xl font-bold flex items-center justify-center gap-3 relative z-10">
                        {phase === 'start' && <Play className="w-8 h-8" />}
                        {phase === 'finish' && <Flag className="w-8 h-8" />}
                        {getButtonLabel(phase)}
                    </span>
                </button>
            )}

            <div className="grid grid-cols-1 gap-4">
                <TargetRackInput
                    label={getShootingStageLabel(event, 1)}
                    targets={targets1}
                    onChange={(next) => onShootingTargets(next, 1)}
                    accent={getShootingPosture(event, 1) === 'prone' ? 'emerald' : 'blue'}
                />
                <TargetRackInput
                    label={getShootingStageLabel(event, 2)}
                    targets={targets2}
                    onChange={(next) => onShootingTargets(next, 2)}
                    accent={getShootingPosture(event, 2) === 'prone' ? 'emerald' : 'blue'}
                />
                <TargetRackInput
                    label={getShootingStageLabel(event, 3)}
                    targets={targets3}
                    onChange={(next) => onShootingTargets(next, 3)}
                    accent={getShootingPosture(event, 3) === 'prone' ? 'emerald' : 'blue'}
                />
                <TargetRackInput
                    label={getShootingStageLabel(event, 4)}
                    targets={targets4}
                    onChange={(next) => onShootingTargets(next, 4)}
                    accent={getShootingPosture(event, 4) === 'prone' ? 'emerald' : 'blue'}
                />
            </div>

            <div className="space-y-1 text-sm font-mono text-slate-400 border-t border-white/5 pt-4">
                {racer.splits.lap1 && <SplitRow label="Tour 1" time={racer.splits.lap1 - (racer.splits.start || 0)} />}
                {racer.splits.shoot1 && <SplitRow label="Tir 1 (Sortie)" time={racer.splits.shoot1 - (racer.splits.start || 0)} />}
                {racer.splits.lap2 && <SplitRow label="Tour 2" time={racer.splits.lap2 - (racer.splits.start || 0)} />}
                {racer.splits.shoot2 && <SplitRow label="Tir 2 (Sortie)" time={racer.splits.shoot2 - (racer.splits.start || 0)} />}
                {racer.splits.lap3 && <SplitRow label="Tour 3" time={racer.splits.lap3 - (racer.splits.start || 0)} />}
                {racer.splits.shoot3 && <SplitRow label="Tir 3 (Sortie)" time={racer.splits.shoot3 - (racer.splits.start || 0)} />}
                {racer.splits.lap4 && <SplitRow label="Tour 4" time={racer.splits.lap4 - (racer.splits.start || 0)} />}
                {racer.splits.shoot4 && <SplitRow label="Tir 4 (Sortie)" time={racer.splits.shoot4 - (racer.splits.start || 0)} />}
                {racer.splits.finish && (
                    <div className="flex justify-between text-emerald-400 font-bold">
                        <span>{hasPenaltyLoops ? 'Total (tours de pénalité inclus)' : `Total (+${(racer.penaltyCount || 0) * 15}s pénalité)`}</span>
                        <span>{formatTime(racer.totalTime || 0)}</span>
                    </div>
                )}
            </div>
        </div>
    );
};

const SplitRow = ({ label, time }: { label: string, time: number }) => (
    <div className="flex justify-between">
        <span>{label}</span>
        <span className="text-white">{formatTime(time)}</span>
    </div>
);

const getButtonLabel = (phase: string) => {
    switch (phase) {
        case 'start': return 'DÉPART';
        case 'lap1': return 'ARRIVÉE TOUR 1';
        case 'shoot1': return 'SORTIE TIR 1';
        case 'lap2': return 'ARRIVÉE TOUR 2';
        case 'shoot2': return 'SORTIE TIR 2';
        case 'lap3': return 'ARRIVÉE TOUR 3';
        case 'shoot3': return 'SORTIE TIR 3';
        case 'lap4': return 'ARRIVÉE TOUR 4';
        case 'shoot4': return 'SORTIE TIR 4';
        case 'finish': return 'ARRIVÉE';
        case 'done': return 'TERMINE';
        default: return phase;
    }
};
