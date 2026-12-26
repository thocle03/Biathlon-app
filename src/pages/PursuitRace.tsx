import { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Race as RaceType, type Competitor } from '../db/db';
import { Play, Flag, ArrowLeft, Undo2, Volume2, VolumeX } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import { getFirstName } from '../utils/formatName';
import { isSoundEnabled, setSoundEnabled, playSplitBeep, playCountdownTick, playStartGo, playUndoBeep } from '../utils/sound';
import { isStandingOnlyEvent } from '../utils/raceRules';
import { goBack } from '../utils/navigation';
import { TargetRackInput, buildShootingScore, targetsFromShootingScore } from '../components/TargetRackInput';
import { LiveTvTelemetry, LiveTvToggleButton, useLiveTvHudOption } from '../components/LiveTvTelemetry';

const formatTime = (ms: number) => {
    if (ms < 0) return "00:00.0";
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const tenths = Math.floor((ms % 1000) / 100);
    return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}.${tenths}`;
};

export const PursuitRace = () => {
    const { id } = useParams();
    const eventId = Number(id);
    const navigate = useNavigate();

    const event = useLiveQuery(() => db.events.get(eventId), [eventId]);
    const races = useLiveQuery(() => db.races.where('eventId').equals(eventId).toArray(), [eventId]);
    const competitors = useLiveQuery(() => db.competitors.toArray());

    // Map competitors
    const compMap = new Map<number, Competitor>();
    competitors?.forEach(c => compMap.set(c.id!, c));

    const [now, setNow] = useState(Date.now());
    const [soundOn, setSoundOn] = useState<boolean>(isSoundEnabled);
    const [masterCountdown, setMasterCountdown] = useState<number | null>(null);
    const { tvHudEnabled, toggleTvHud } = useLiveTvHudOption();

    // Track staggered countdown beeps & manual start undo so they don't repeat or immediately auto-restart
    const firedCuesRef = useRef<Set<string>>(new Set());
    const manualUndoStartRef = useRef<Set<number>>(new Set());

    // Check if all races are finished
    const allFinished = races?.every(r => r.splits.finish) || false;

    useEffect(() => {
        if (allFinished && event?.startTime) {
            return;
        }
        const interval = setInterval(() => setNow(Date.now()), 100);
        return () => clearInterval(interval);
    }, [allFinished, event?.startTime]);

    // Clear cue history when master clock stops
    useEffect(() => {
        if (!event?.startTime) {
            firedCuesRef.current.clear();
            manualUndoStartRef.current.clear();
        }
    }, [event?.startTime]);

    // Auto-start individual timers + staggered 3-2-1-GO audio cues when offsets are approached
    useEffect(() => {
        if (!event?.startTime || !races) return;

        const masterTime = Date.now() - event.startTime;

        races.forEach(async (race) => {
            if (race.splits.start || !race.id) return;
            if (manualUndoStartRef.current.has(race.id)) return;

            const offset = race.startOffset || 0;
            const remainingMs = offset - masterTime;

            // Play staggered 3-2-1 countdown ticks for racers starting after t=0 (offset >= 3000ms)
            if (offset >= 2500) {
                if (remainingMs <= 3000 && remainingMs > 2000 && !firedCuesRef.current.has(`${race.id}-3`)) {
                    firedCuesRef.current.add(`${race.id}-3`);
                    playCountdownTick();
                } else if (remainingMs <= 2000 && remainingMs > 1000 && !firedCuesRef.current.has(`${race.id}-2`)) {
                    firedCuesRef.current.add(`${race.id}-2`);
                    playCountdownTick();
                } else if (remainingMs <= 1000 && remainingMs > 0 && !firedCuesRef.current.has(`${race.id}-1`)) {
                    firedCuesRef.current.add(`${race.id}-1`);
                    playCountdownTick();
                }
            }

            if (remainingMs <= 0) {
                if (!firedCuesRef.current.has(`${race.id}-0`)) {
                    firedCuesRef.current.add(`${race.id}-0`);
                    playStartGo();
                }
                const splits = { ...race.splits, start: Date.now() };
                await db.races.update(race.id, { splits });
            }
        });
    }, [now, event?.startTime, races]);

    const toggleSound = () => {
        const next = !soundOn;
        setSoundOn(next);
        setSoundEnabled(next);
        if (next) playSplitBeep();
    };

    const startEvent = async () => {
        if (!event) return;
        if (confirm("Lancer le chrono général ?")) {
            playStartGo();
            await db.events.update(eventId, { startTime: Date.now() });
        }
    };

    const startEventWithCountdown = () => {
        if (!event || event.startTime || masterCountdown !== null) return;
        setMasterCountdown(3);
        playCountdownTick();
        setTimeout(() => { setMasterCountdown(2); playCountdownTick(); }, 1000);
        setTimeout(() => { setMasterCountdown(1); playCountdownTick(); }, 2000);
        setTimeout(async () => {
            setMasterCountdown(null);
            playStartGo();
            await db.events.update(eventId, { startTime: Date.now() });
        }, 3000);
    };

    const stopEvent = async () => {
        if (!event) return;
        if (confirm("Arrêter le chrono général ?")) {
            await db.events.update(eventId, { startTime: undefined });
        }
    };

    const updateOffset = async (raceId: number, offsetSec: string) => {
        const offset = parseFloat(offsetSec) * 1000; // Store in ms
        if (isNaN(offset)) return;
        await db.races.update(raceId, { startOffset: offset });
    };

    const handleSplit = async (race: RaceType, currentPhase: string) => {
        const currentTime = Date.now();
        const splits = { ...race.splits };
        const updates: Partial<RaceType> = {};

        switch (currentPhase) {
            case 'ready':
                splits.start = currentTime;
                if (race.id) manualUndoStartRef.current.delete(race.id);
                playStartGo();
                break;
            case 'lap1':
                splits.lap1 = currentTime;
                playSplitBeep();
                break;
            case 'shoot1':
                splits.shoot1 = currentTime;
                if (!race.shooting1?.targets) updates.shooting1 = buildShootingScore(targetsFromShootingScore(race.shooting1));
                playSplitBeep();
                break;
            case 'lap2':
                splits.lap2 = currentTime;
                playSplitBeep();
                break;
            case 'shoot2':
                splits.shoot2 = currentTime;
                if (!race.shooting2?.targets) updates.shooting2 = buildShootingScore(targetsFromShootingScore(race.shooting2));
                playSplitBeep();
                break;
            case 'finish':
                splits.finish = currentTime;
                updates.totalTime = splits.finish - (splits.start || 0);
                if (!race.shooting1?.targets) updates.shooting1 = buildShootingScore(targetsFromShootingScore(race.shooting1));
                if (!race.shooting2?.targets) updates.shooting2 = buildShootingScore(targetsFromShootingScore(race.shooting2));
                playStartGo();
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
        if (lastKey === 'start' && race.id) {
            manualUndoStartRef.current.add(race.id);
        }

        await db.races.update(race.id!, updates);
        playUndoBeep();
        const name = compMap.get(race.competitorId)?.name;
        toast(`Dernier clic annulé (${getFirstName(name)})`, { icon: '↩️' });
    };

    const handleShootingTargets = async (race: RaceType, nextTargets: boolean[], round: 1 | 2) => {
        const score = buildShootingScore(nextTargets);
        const updates: Partial<RaceType> = {};
        if (round === 1) updates.shooting1 = score;
        else updates.shooting2 = score;

        const err1 = round === 1 ? score.errors : (race.shooting1?.errors || 0);
        const err2 = round === 2 ? score.errors : (race.shooting2?.errors || 0);
        updates.penaltyCount = err1 + err2;
        await db.races.update(race.id!, updates);
    };

    if (!event || !races) return <div className="p-8">Chargement...</div>;

    const masterTime = event.startTime ? now - event.startTime : 0;

    return (
        <div className="space-y-6">
            <div className="sticky top-0 z-20 bg-slate-900/90 backdrop-blur-md p-4 border-b border-white/10 shadow-2xl flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <button onClick={() => goBack(navigate, '/events')} className="p-2 hover:bg-white/10 rounded-full transition-colors">
                        <ArrowLeft className="w-6 h-6" />
                    </button>
                    <div>
                        <h1 className="text-xl font-bold">{event.name}</h1>
                        <span className="text-sm text-slate-400 capitalize">{event.type}</span>
                    </div>
                </div>

                <div className="text-center">
                    <div className="text-sm text-slate-400">CHRONO GÉNÉRAL</div>
                    <div className={clsx("text-4xl font-black font-mono tabular-nums", allFinished ? "text-emerald-400" : "text-white")}>
                        {masterCountdown !== null ? `-${masterCountdown}` : formatTime(masterTime)}
                    </div>
                    {allFinished && <div className="text-xs text-emerald-400 font-bold mt-1">ARRÊTÉ</div>}
                </div>

                <div className="flex items-center gap-2">
                    <LiveTvToggleButton enabled={tvHudEnabled} onToggle={toggleTvHud} />
                    <button
                        onClick={toggleSound}
                        className={clsx(
                            "p-2.5 rounded-lg border transition-colors",
                            soundOn
                                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25"
                                : "bg-slate-800 border-white/10 text-slate-400 hover:text-white"
                        )}
                        title={soundOn ? "Bips sonores activés (départs 3-2-1-BIP inclus)" : "Son coupé"}
                    >
                        {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                    </button>

                    {!event.startTime && (
                        <>
                            <button
                                onClick={startEventWithCountdown}
                                disabled={masterCountdown !== null}
                                className="bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 px-4 py-2 rounded-lg font-bold shadow flex items-center gap-2 text-sm disabled:opacity-50"
                                title="Départ général avec compte à rebours sonore 3-2-1 BIP"
                            >
                                {masterCountdown !== null ? `${masterCountdown}...` : '🔊 3-2-1 BIP'}
                            </button>
                            <button onClick={startEvent} className="bg-emerald-500 hover:bg-emerald-400 text-white px-5 py-2 rounded-lg font-bold shadow-lg flex items-center gap-2 text-sm">
                                <Play className="w-4 h-4" /> LANCER
                            </button>
                        </>
                    )}
                    {event.startTime && !allFinished && (
                        <button onClick={stopEvent} className="bg-red-500 hover:bg-red-400 text-white px-5 py-2 rounded-lg font-bold shadow-lg text-sm">
                            ARRÊTER
                        </button>
                    )}
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead className="bg-white/5 text-slate-400 uppercase text-xs">
                        <tr>
                            <th className="p-4 rounded-tl-xl">Concurrent</th>
                            <th className="p-4">Départ (Offset)</th>
                            <th className="p-4">Chrono Course</th>
                            <th className="p-4">{isStandingOnlyEvent(event) ? 'Tir 1 (Debout)' : 'Tir 1 (Couché)'}</th>
                            <th className="p-4">Tir 2 (Debout)</th>
                            <th className="p-4">Action</th>
                            <th className="p-4 rounded-tr-xl">Résultat</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                        {[...races].sort((a, b) => (a.startOffset || 0) - (b.startOffset || 0)).map(race => {
                            const c = compMap.get(race.competitorId);
                            if (!c) return null;

                            // Determine Phase
                            let phase = 'ready';
                            let phaseLabel = 'DÉPART';
                            let timeDisplay = 'En attente';
                            let rowClass = '';

                            if (race.splits.start) {
                                phase = 'lap1';
                                phaseLabel = 'FIN TOUR 1';
                                timeDisplay = formatTime(now - race.splits.start);
                            }
                            if (race.splits.lap1) {
                                phase = 'shoot1';
                                phaseLabel = 'SORTIE TIR 1';
                            }
                            if (race.splits.shoot1) {
                                phase = 'lap2';
                                phaseLabel = 'FIN TOUR 2';
                            }
                            if (race.splits.lap2) {
                                phase = 'shoot2';
                                phaseLabel = 'SORTIE TIR 2';
                            }
                            if (race.splits.shoot2) {
                                phase = 'finish';
                                phaseLabel = 'ARRIVÉE';
                            }
                            if (race.splits.finish) {
                                phase = 'done';
                                phaseLabel = 'TERMINE';
                                timeDisplay = formatTime(race.splits.finish - (race.splits.start || 0));
                                rowClass = 'opacity-60 bg-white/5';
                            }

                            // Staggered Countdown Pill Logic
                            const remainingMs = event.startTime && !race.splits.start
                                ? (race.startOffset || 0) - masterTime
                                : null;
                            const isCountingDown = remainingMs !== null && remainingMs > 0 && remainingMs <= 3500;
                            const countdownSec = isCountingDown ? Math.ceil(remainingMs! / 1000) : null;
                            const shouldStart = event.startTime && (masterTime >= (race.startOffset || 0)) && !race.splits.start;

                            if (isCountingDown) rowClass += ' bg-amber-500/10';
                            else if (shouldStart) rowClass += ' from-emerald-900/20 to-transparent bg-gradient-to-r';

                            const targets1 = targetsFromShootingScore(race.shooting1);
                            const targets2 = targetsFromShootingScore(race.shooting2);

                            const hasAnySplit = Boolean(race.splits.start);

                            return (
                                <tr key={race.id} className={clsx("hover:bg-white/5 transition-colors", rowClass)}>
                                    <td className="p-4">
                                        <div className="font-bold text-lg">{getFirstName(c.name)}</div>
                                        <LiveTvTelemetry enabled={tvHudEnabled} race={race} mode="pursuit" compact />
                                    </td>
                                    <td className="p-4">
                                        {!event.startTime ? (
                                            <input
                                                className="w-20 bg-slate-800 border border-white/10 rounded px-2 py-1 text-sm"
                                                defaultValue={(race.startOffset || 0) / 1000}
                                                onBlur={(e) => updateOffset(race.id!, e.target.value)}
                                                placeholder="sec"
                                            />
                                        ) : (
                                            <span className="font-mono text-slate-400">+{formatTime(race.startOffset || 0)}</span>
                                        )}
                                    </td>
                                    <td className="p-4 font-mono text-xl tabular-nums">
                                        {isCountingDown ? (
                                            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500 text-slate-950 font-black text-base animate-pulse">
                                                DÉPART {countdownSec}…
                                            </span>
                                        ) : remainingMs !== null && remainingMs > 3500 ? (
                                            <span className="text-slate-400 text-base">-{formatTime(remainingMs)}</span>
                                        ) : (
                                            <>
                                                {timeDisplay}
                                                {shouldStart && <span className="ml-2 text-emerald-400 text-xs animate-pulse font-bold">GO !</span>}
                                            </>
                                        )}
                                    </td>

                                    {/* Shoot 1 */}
                                    <td className="p-4">
                                        <TargetRackInput
                                            targets={targets1}
                                            onChange={(next) => handleShootingTargets(race, next, 1)}
                                            accent="emerald"
                                            compact
                                        />
                                    </td>

                                    {/* Shoot 2 */}
                                    <td className="p-4">
                                        <TargetRackInput
                                            targets={targets2}
                                            onChange={(next) => handleShootingTargets(race, next, 2)}
                                            accent="blue"
                                            compact
                                        />
                                    </td>

                                    <td className="p-4">
                                        <div className="flex items-center gap-2">
                                            {phase !== 'done' && (
                                                <button
                                                    onClick={() => handleSplit(race, phase)}
                                                    className={clsx(
                                                        "rounded-lg font-bold shadow flex items-center gap-2",
                                                        tvHudEnabled ? "px-5 py-3.5 text-base ring-2 ring-white/25" : "px-4 py-2 text-sm",
                                                        phase === 'ready' ? "bg-emerald-500 hover:bg-emerald-400 text-white" :
                                                            phase === 'finish' ? "bg-amber-500 hover:bg-amber-400 text-white" :
                                                                "bg-blue-600 hover:bg-blue-500 text-white"
                                                    )}
                                                >
                                                    {phase === 'ready' && <Play className="w-4 h-4" />}
                                                    {phase === 'finish' && <Flag className="w-4 h-4" />}
                                                    {phaseLabel}
                                                </button>
                                            )}
                                            {hasAnySplit && (
                                                <button
                                                    onClick={() => handleUndoLastSplit(race)}
                                                    className="p-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 transition-colors"
                                                    title="Annuler le dernier clic"
                                                >
                                                    <Undo2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </td>

                                    <td className="p-4 font-bold text-emerald-400">
                                        {race.totalTime ? formatTime(race.totalTime) : '-'}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};
