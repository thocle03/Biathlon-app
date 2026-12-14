const SOUND_STORAGE_KEY = 'biathlon_chrono_sound_enabled';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!audioCtx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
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

export function playTone(freq = 880, durationMs = 110, volume = 0.25, force = false): void {
    if (!force && !isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);

        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + durationMs / 1000 + 0.02);
    } catch {
        // Ignore audio errors
    }
}

export function playSplitBeep(): void {
    playTone(760, 75, 0.18);
}

export function playCountdownTick(): void {
    playTone(660, 140, 0.28);
}

export function playStartGo(): void {
    playTone(1180, 340, 0.35);
}

export function playUndoBeep(): void {
    playTone(420, 90, 0.16);
}

