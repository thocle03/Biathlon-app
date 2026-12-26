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

/**
 * At Méribel (past and future races), there is NO prone shooting:
 * all shootings are Standing (2 debout in Sprint/Pursuit/Relay, 4 debout in Individuel / Individuel Court).
 */
export function isStandingOnlyEvent(event?: { location?: string; type?: string } | null): boolean {
    return isMeribelLocation(event?.location);
}

export function getShootingPosture(
    event: { location?: string; type?: string } | undefined | null,
    stageNum: 1 | 2 | 3 | 4
): 'prone' | 'stand' {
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
    if (isStandingOnlyEvent(event)) {
        return `D${stageNum}`;
    }
    if (isIndividualLike(event?.type)) {
        return posture === 'prone' ? `C${stageNum}` : `D${stageNum - 2}`;
    }
    return posture === 'prone' ? 'C' : 'D';
}

export function getDisciplineLabel(type?: string | null): string {
    if (type === 'short_individual') return 'Individuel Court';
    if (type === 'individual') return 'Individuel';
    if (type === 'pursuit') return 'Poursuite';
    if (type === 'relay') return 'Relais';
    return 'Sprint';
}

export function getDisciplineShortLabel(type?: string | null): string {
    if (type === 'short_individual') return 'Indiv. Court';
    if (type === 'individual') return 'Individuel';
    if (type === 'pursuit') return 'Poursuite';
    if (type === 'relay') return 'Relais';
    return 'Sprint';
}
