const SOUND_STORAGE_KEY = 'biathlon_chrono_sound_enabled';

let audioCtx: AudioContext | null = null;
let masterCompressor: DynamicsCompressorNode | null = null;

function getAudioChain(): { ctx: AudioContext; destination: AudioNode } | null {
    if (typeof window === 'undefined') return null;
    if (!audioCtx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
    }
    if (!audioCtx) return null;
    if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    if (!masterCompressor) {
        // DynamicsCompressor acts as a loudness maximizer & soft limiter so outdoor beeps hit hard without harsh clipping
        masterCompressor = audioCtx.createDynamicsCompressor();
        masterCompressor.threshold.setValueAtTime(-10, audioCtx.currentTime);
        masterCompressor.knee.setValueAtTime(12, audioCtx.currentTime);
        masterCompressor.ratio.setValueAtTime(12, audioCtx.currentTime);
        masterCompressor.attack.setValueAtTime(0.002, audioCtx.currentTime);
        masterCompressor.release.setValueAtTime(0.08, audioCtx.currentTime);
        masterCompressor.connect(audioCtx.destination);
    }
    return { ctx: audioCtx, destination: masterCompressor };
}

export function isSoundEnabled(): boolean {
    try {
        const v = localStorage.getItem(SOUND_STORAGE_KEY);
        return v === null ? true : v === 'true';
    } catch {
        return true;
    }
}

export function setSoundEnabled(enabled: boolean): void {
    try {
        localStorage.setItem(SOUND_STORAGE_KEY, String(enabled));
    } catch {
        // Ignore storage errors
    }
}

export function playTone(
    freq = 880,
    durationMs = 110,
    volume = 0.45,
    force = false,
    wave: OscillatorType = 'triangle'
): void {
    if (!force && !isSoundEnabled()) return;
    const chain = getAudioChain();
    if (!chain) return;
    const { ctx, destination } = chain;

    try {
        const now = ctx.currentTime;
        const durSec = durationMs / 1000;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = wave;
        osc.frequency.setValueAtTime(freq, now);

        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(volume, now + 0.008);
        gain.gain.setValueAtTime(volume, Math.max(now + 0.01, now + durSec - 0.03));
        gain.gain.exponentialRampToValueAtTime(0.001, now + durSec);

        osc.connect(gain);
        gain.connect(destination);
        osc.start(now);
        osc.stop(now + durSec + 0.02);
    } catch {
        // Ignore audio errors
    }
}

/** Layered loud stadium-horn beep using sawtooth + square harmonics for maximum outdoor audibility */
function playLoudHorn(
    baseFreq: number,
    durationMs: number,
    peakGain: number
): void {
    if (!isSoundEnabled()) return;
    const chain = getAudioChain();
    if (!chain) return;
    const { ctx, destination } = chain;

    try {
        const now = ctx.currentTime;
        const durSec = durationMs / 1000;

        const layers: { freq: number; type: OscillatorType; gainMul: number }[] = [
            { freq: baseFreq, type: 'sawtooth', gainMul: 0.72 },
            { freq: baseFreq * 1.004, type: 'square', gainMul: 0.52 }, // Slight detune adds intense acoustic presence
            { freq: baseFreq * 2, type: 'square', gainMul: 0.32 }, // Cutting upper harmonic
        ];

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.001, now);
        masterGain.gain.linearRampToValueAtTime(peakGain, now + 0.006);
        masterGain.gain.setValueAtTime(peakGain, Math.max(now + 0.01, now + durSec - 0.04));
        masterGain.gain.exponentialRampToValueAtTime(0.001, now + durSec);
        masterGain.connect(destination);

        layers.forEach(layer => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = layer.type;
            osc.frequency.setValueAtTime(layer.freq, now);
            g.gain.setValueAtTime(layer.gainMul, now);
            osc.connect(g);
            g.connect(masterGain);
            osc.start(now);
            osc.stop(now + durSec + 0.03);
        });
    } catch {
        // Ignore audio errors
    }
}

export function playSplitBeep(): void {
    playTone(920, 95, 0.45, false, 'square');
}

/** Punchy, unmistakable 3 — 2 — 1 countdown horn */
export function playCountdownTick(): void {
    playLoudHorn(880, 230, 0.95);
}

/** Violent, piercing World-Cup start-gate BIIIIIP! */
export function playStartGo(): void {
    playLoudHorn(1396.9, 620, 1.0);
}

/** Concours de Tir — Bip 1 (PRÊT !) : bref, net, grave-médium */
export function playShootingReadyBeep(): void {
    playLoudHorn(784, 210, 0.95);
}

/** Concours de Tir — Bip 2 (PARTEZ !) : plus long et plus aigu pour lancer le duel/triel */
export function playShootingGoBeep(): void {
    playLoudHorn(1318.5, 680, 1.0);
}

export function playUndoBeep(): void {
    playTone(420, 110, 0.3, false, 'triangle');
}
