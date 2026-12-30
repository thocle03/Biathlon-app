export function isMeribelLocation(location?: string | null): boolean {
    if (!location) return false;
    return location
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
        .includes('meribel');
}

export function isIndividualLike(type?: string | null): boolean {
    return type === 'individual' || type === 'short_individual';
}

export function isShortIndividual(type?: string | null): boolean {
    return type === 'short_individual';
}

export function isShortSprint(type?: string | null): boolean {
    return type === 'short_sprint';
}

export function isShortTrackType(type?: string | null): boolean {
    return type === 'short_sprint' || type === 'short_individual';
}

export function isSprintLike(type?: string | null): boolean {
    return !type || type === 'sprint' || type === 'short_sprint';
}

/**
 * Canonical specialty family for Red Bibs (Dossard Rouge) and Specialty Crystal Globes (Petits Globes):
 * - `short_sprint` counts in the `sprint` specialty
 * - `short_individual` counts in the `individual` specialty
 * Keeps distinct formats separate for track records, shooting postures, and event listings.
 */
export function getSpecialtyDiscipline(type?: string | null): 'sprint' | 'pursuit' | 'individual' | 'relay' {
    if (type === 'short_sprint' || type === 'sprint' || !type) return 'sprint';
    if (type === 'short_individual' || type === 'individual') return 'individual';
    if (type === 'pursuit') return 'pursuit';
    if (type === 'relay') return 'relay';
    return 'sprint';
}

/**
 * At Méribel (past and future races), Sprint (grand tour), Poursuite, and Relais
 * have NO prone shooting (100% Standing / Debout).
 * Exception: Méribel short-loop formats:
 * - `short_sprint` (Sprint Court): Couché → Debout + tours de pénalité
 * - `short_individual` (Individuel Court): Couché → Debout → Couché → Debout + 15s / faute (pas de tours de pénalité)
 */
export function isStandingOnlyEvent(event?: { location?: string; type?: string } | null): boolean {
    if (!isMeribelLocation(event?.location)) return false;
    if (isShortTrackType(event?.type)) return false;
    return true;
}

export function getShootingPosture(
    event: { location?: string; type?: string } | undefined | null,
    stageNum: 1 | 2 | 3 | 4
): 'prone' | 'stand' {
    if (isShortIndividual(event?.type)) {
        // Individuel Court: Couché (1) -> Debout (2) -> Couché (3) -> Debout (4)
        return stageNum === 1 || stageNum === 3 ? 'prone' : 'stand';
    }
    if (isShortSprint(event?.type)) {
        // Sprint Court: Couché (1) -> Debout (2)
        return stageNum === 1 ? 'prone' : 'stand';
    }
    if (isStandingOnlyEvent(event)) return 'stand';
    if (isIndividualLike(event?.type)) {
        return stageNum <= 2 ? 'prone' : 'stand';
    }
    return stageNum === 1 ? 'prone' : 'stand';
}

export function getShootingStageLabel(
    event: { location?: string; type?: string } | undefined | null,
    stageNum: 1 | 2 | 3 | 4
): string {
    const posture = getShootingPosture(event, stageNum);
    if (isStandingOnlyEvent(event)) {
        return `Tir ${stageNum} (Debout)`;
    }
    if (isIndividualLike(event?.type)) {
        return posture === 'prone' ? `Tir ${stageNum} (Couché)` : `Tir ${stageNum} (Debout)`;
    }
    return posture === 'prone' ? 'Tir 1 (Couché)' : 'Tir 2 (Debout)';
}

export function getShootingStageShortCode(
    event: { location?: string; type?: string } | undefined | null,
    stageNum: 1 | 2 | 3 | 4
): string {
    const posture = getShootingPosture(event, stageNum);
    if (isShortIndividual(event?.type)) {
        if (stageNum === 1) return 'C1';
        if (stageNum === 2) return 'D1';
        if (stageNum === 3) return 'C2';
        return 'D2';
    }
    if (isStandingOnlyEvent(event)) {
        return `D${stageNum}`;
    }
    if (isIndividualLike(event?.type)) {
        return posture === 'prone' ? `C${stageNum}` : `D${stageNum - 2}`;
    }
    return posture === 'prone' ? 'C' : 'D';
}

export function getDisciplineLabel(type?: string | null): string {
    if (type === 'short_sprint') return 'Sprint Court';
    if (type === 'short_individual') return 'Individuel Court';
    if (type === 'individual') return 'Individuel';
    if (type === 'pursuit') return 'Poursuite';
    if (type === 'relay') return 'Relais';
    return 'Sprint';
}

export function getDisciplineShortLabel(type?: string | null): string {
    if (type === 'short_sprint') return 'Sprint C.';
    if (type === 'short_individual') return 'Indiv. Court';
    if (type === 'individual') return 'Individuel';
    if (type === 'pursuit') return 'Poursuite';
    if (type === 'relay') return 'Relais';
    return 'Sprint';
}

/**
 * Available non-relay disciplines for a given location:
 * - Méribel: Sprint (grand tour), Sprint Court (petit tour), Poursuite, Individuel Court (petit tour) — NO classic Individuel!
 * - Other sites: Sprint, Poursuite, Individuel.
 */
export function getAvailableDisciplinesForLocation(location?: string | null): Array<'sprint' | 'short_sprint' | 'pursuit' | 'individual' | 'short_individual'> {
    if (isMeribelLocation(location)) {
        return ['sprint', 'short_sprint', 'pursuit', 'short_individual'];
    }
    return ['sprint', 'pursuit', 'individual'];
}
