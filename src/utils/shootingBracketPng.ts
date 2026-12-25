import type { ShootingContest, ShootingMatch } from '../db/db';
import {
    SHOOTING_FORMAT_META,
    SHOOTING_WEAPON_META,
    getPrestigeMeta,
    type ContestCompetitorEloDelta,
    type ContestStandingRow,
} from './shootingStats';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
}

function truncateText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
    if (ctx.measureText(text).width <= maxW) return text;
    let t = text;
    while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) {
        t = t.slice(0, -1);
    }
    return `${t}…`;
}

/**
 * Generates and downloads a high-resolution PNG poster of a Shooting Contest:
 * - Full visual KO Bracket Tree (Quarters → Semis → Final + 3rd Place) when KO matches exist
 * - Or Full Standings & Highlights Poster for League / Duels / Relay formats
 */
export function downloadShootingBracketPng(
    contest: ShootingContest,
    matches: ShootingMatch[],
    standings: ContestStandingRow[],
    compNameMap: Map<number, string>,
    eloDeltas?: Map<number, ContestCompetitorEloDelta>
): void {
    const W = 1600;
    const H = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isPistol = contest.weapon === 'pistol';
    const accentPrimary = isPistol ? '#f59e0b' : '#22d3ee';
    const accentSoft = isPistol ? 'rgba(245,158,11,0.18)' : 'rgba(34,211,238,0.18)';
    const accentBorder = isPistol ? 'rgba(251,191,36,0.45)' : 'rgba(103,232,249,0.45)';
    const weaponMeta = SHOOTING_WEAPON_META[contest.weapon];
    const formatMeta = SHOOTING_FORMAT_META[contest.format];
    const prestigeMeta = getPrestigeMeta(contest.prestige);

    // Background Gradient
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    bgGrad.addColorStop(0, '#020617');
    bgGrad.addColorStop(0.5, isPistol ? '#1c1208' : '#081b29');
    bgGrad.addColorStop(1, '#090d16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Ambient Radial Glows
    const g1 = ctx.createRadialGradient(280, 140, 20, 280, 140, 420);
    g1.addColorStop(0, accentSoft);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W - 240, H - 180, 20, W - 240, H - 180, 460);
    g2.addColorStop(0, 'rgba(234,179,8,0.12)');
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Outer Frame
    roundRect(ctx, 24, 24, W - 48, H - 48, 34);
    ctx.strokeStyle = accentBorder;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Header Section
    ctx.fillStyle = accentPrimary;
    ctx.font = '900 18px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
        `${weaponMeta.emoji}  CONCOURS DE TIR  •  ${weaponMeta.label.toUpperCase()}  •  ${formatMeta.short.toUpperCase()}  •  ${prestigeMeta.stars}`,
        64,
        82
    );

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 46px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(truncateText(ctx, contest.name, 980), 64, 138);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 20px system-ui, -apple-system, Segoe UI, sans-serif';
    const metaParts = [
        `📅 ${new Date(contest.date).toLocaleDateString('fr-FR')}`,
        contest.location ? `📍 ${contest.location}` : '',
        `👥 ${contest.participantIds.length} tireurs`,
        `🎯 ${contest.shotsPerMatch} tirs / match`,
    ].filter(Boolean);
    ctx.fillText(metaParts.join('    •    '), 64, 174);

    // Top-Right Podium Mini-Banner
    const top3 = standings.slice(0, 3);
    if (top3.length > 0) {
        const podX = W - 540;
        const podY = 58;
        const podW = 476;
        const podH = 122;
        roundRect(ctx, podX, podY, podW, podH, 22);
        ctx.fillStyle = 'rgba(15,23,42,0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(250,204,21,0.40)';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#fde047';
        ctx.font = '900 14px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('🏆 PODIUM DU TOURNOI', podX + 20, podY + 28);

        const medals = ['🥇', '🥈', '🥉'];
        const colors = ['#fde047', '#e2e8f0', '#fdba74'];
        const colW = (podW - 32) / Math.max(1, top3.length);
        top3.forEach((row, idx) => {
            const cx = podX + 16 + idx * colW + colW / 2;
            ctx.textAlign = 'center';
            ctx.font = '900 22px system-ui, -apple-system, Segoe UI, sans-serif';
            ctx.fillStyle = colors[idx];
            const label = row.teamName || compNameMap.get(row.competitorId) || '?';
            ctx.fillText(`${medals[idx]} ${truncateText(ctx, label, colW - 14)}`, cx, podY + 72);

            ctx.font = '700 14px system-ui, -apple-system, Segoe UI, sans-serif';
            ctx.fillStyle = '#94a3b8';
            const ed = eloDeltas?.get(row.competitorId);
            const eloTxt = ed ? ` · Elo ${ed.eloAfter} (${ed.delta >= 0 ? `+${ed.delta}` : ed.delta})` : '';
            ctx.fillText(
                `${row.wins}V - ${row.losses}D${eloTxt}`,
                cx,
                podY + 98
            );
        });
    }

    // Divider line
    const divGrad = ctx.createLinearGradient(64, 206, W - 64, 206);
    divGrad.addColorStop(0, 'rgba(255,255,255,0)');
    divGrad.addColorStop(0.5, accentPrimary);
    divGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath();
    ctx.moveTo(64, 206);
    ctx.lineTo(W - 64, 206);
    ctx.strokeStyle = divGrad;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Check KO bracket matches
    const koStagesOrder = ['round_of_16', 'quarter', 'semi', 'final'] as const;
    const koColumns = koStagesOrder
        .map(stage => ({
            stage,
            title:
                stage === 'round_of_16'
                    ? 'HUITIÈMES'
                    : stage === 'quarter'
                        ? 'QUARTS DE FINALE'
                        : stage === 'semi'
                            ? 'DEMI-FINALES'
                            : 'GRANDE FINALE',
            matches: matches.filter(m => m.stage === stage),
        }))
        .filter(col => col.matches.length > 0);

    const thirdPlaceMatch = matches.find(m => m.stage === 'third_place') || null;

    const getParticipantName = (id: number) => {
        if (contest.format === 'relay' && contest.teams) {
            const team = contest.teams.find(t => t.id === id);
            if (team) return team.name;
        }
        return compNameMap.get(id) || `#${id}`;
    };

    const drawMatchBox = (
        m: ShootingMatch,
        x: number,
        y: number,
        w: number,
        h: number,
        highlightGold = false
    ) => {
        roundRect(ctx, x, y, w, h, 16);
        ctx.fillStyle = highlightGold ? 'rgba(234,179,8,0.12)' : 'rgba(15,23,42,0.88)';
        ctx.fill();
        ctx.strokeStyle = highlightGold
            ? 'rgba(250,204,21,0.75)'
            : m.status === 'finished'
                ? accentBorder
                : 'rgba(255,255,255,0.14)';
        ctx.lineWidth = highlightGold ? 2.5 : 1.5;
        ctx.stroke();

        // Match title strip
        ctx.fillStyle = highlightGold ? '#fde047' : '#94a3b8';
        ctx.font = '800 12px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText((m.label || 'Match').toUpperCase(), x + 14, y + 21);

        if (m.status === 'finished') {
            ctx.fillStyle = '#34d399';
            ctx.textAlign = 'right';
            ctx.fillText('TERMINÉ', x + w - 14, y + 21);
        }

        const participants = m.participants.length > 0 ? m.participants : [];
        const rowsTop = y + 32;
        const rowsArea = h - 40;
        const rowH = Math.min(34, rowsArea / Math.max(2, participants.length));

        if (participants.length === 0) {
            ctx.fillStyle = '#64748b';
            ctx.font = 'italic 14px system-ui, -apple-system, Segoe UI, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('En attente...', x + w / 2, y + h / 2 + 8);
            return;
        }

        participants.forEach((p, idx) => {
            const ry = rowsTop + idx * rowH;
            const isWin = m.status === 'finished' && (m.winnerId === p.competitorId || p.rank === 1);
            const pName = getParticipantName(p.competitorId);

            if (isWin) {
                roundRect(ctx, x + 8, ry + 1, w - 16, rowH - 3, 9);
                ctx.fillStyle = highlightGold ? 'rgba(250,204,21,0.22)' : 'rgba(16,185,129,0.18)';
                ctx.fill();
            }

            ctx.textAlign = 'left';
            ctx.font = isWin
                ? '900 16px system-ui, -apple-system, Segoe UI, sans-serif'
                : '600 15px system-ui, -apple-system, Segoe UI, sans-serif';
            ctx.fillStyle = isWin ? (highlightGold ? '#fef08a' : '#6ee7b7') : '#e2e8f0';
            const prefix = isWin ? (highlightGold ? '👑 ' : '✓ ') : '';
            ctx.fillText(truncateText(ctx, `${prefix}${pName}`, w - 115), x + 16, ry + rowH * 0.68);

            // Score text (winner/legs + gun number)
            ctx.textAlign = 'right';
            ctx.font = '800 14px ui-monospace, SFMono-Regular, Menlo, monospace';
            ctx.fillStyle = isWin ? '#ffffff' : '#94a3b8';
            const gunTag = p.weaponNumber ? `#${p.weaponNumber} · ` : '';
            const scoreStr = m.status === 'finished'
                ? (m.bestOfWinsRequired ?? 1) > 1 && p.legsWon !== undefined
                    ? `${gunTag}${p.legsWon}m`
                    : `${gunTag}${isWin ? 'GAGNÉ' : 'PERDU'}`
                : p.weaponNumber ? `#${p.weaponNumber}` : '-';
            ctx.fillText(scoreStr, x + w - 16, ry + rowH * 0.68);
        });
    };

    const bodyTop = 236;
    const bodyBottom = H - 76;
    const bodyH = bodyBottom - bodyTop;

    if (koColumns.length > 0) {
        // DRAW FULL VISUAL BRACKET TREE
        const padX = 64;
        const usableW = W - padX * 2;
        const colCount = koColumns.length;
        const colGap = colCount >= 4 ? 46 : 72;
        const boxW = Math.min(340, (usableW - (colCount - 1) * colGap) / colCount);
        const totalTreeW = colCount * boxW + (colCount - 1) * colGap;
        const startX = (W - totalTreeW) / 2;

        const boxCenters: { x: number; y: number }[][] = [];

        koColumns.forEach((col, cIdx) => {
            const colX = startX + cIdx * (boxW + colGap);
            const isFinalCol = col.stage === 'final';

            // Column Header Pill
            roundRect(ctx, colX, bodyTop, boxW, 34, 12);
            ctx.fillStyle = isFinalCol ? 'rgba(234,179,8,0.20)' : 'rgba(255,255,255,0.06)';
            ctx.fill();
            ctx.fillStyle = isFinalCol ? '#fde047' : accentPrimary;
            ctx.font = '900 14px system-ui, -apple-system, Segoe UI, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(col.title, colX + boxW / 2, bodyTop + 22);

            const areaTop = bodyTop + 52;
            const areaH = bodyH - 56;
            const count = col.matches.length;
            const boxH = Math.min(138, Math.max(94, (areaH - (count - 1) * 18) / count));
            const centers: { x: number; y: number }[] = [];

            col.matches.forEach((m, mIdx) => {
                let cy: number;
                const prevCol = cIdx > 0 ? koColumns[cIdx - 1] : null;
                const prevCenters = cIdx > 0 ? boxCenters[cIdx - 1] : null;

                // Find feeder boxes in previous column (respecting nextSlot when present!)
                const feederIndices: number[] = [];
                if (prevCol && prevCenters) {
                    const hasExplicit = prevCol.matches.some(pm => pm.nextSlot !== undefined);
                    if (hasExplicit) {
                        prevCol.matches.forEach((pm, pIdx) => {
                            if (pm.nextSlot === mIdx) feederIndices.push(pIdx);
                        });
                    } else if (prevCenters.length >= (mIdx + 1) * 2) {
                        feederIndices.push(mIdx * 2, mIdx * 2 + 1);
                    }
                }

                if (feederIndices.length === 2 && prevCenters) {
                    cy = (prevCenters[feederIndices[0]].y + prevCenters[feederIndices[1]].y) / 2;
                } else {
                    const slotH = areaH / count;
                    cy = areaTop + slotH * mIdx + slotH / 2;
                }

                // Shift final up slightly if there's a 3rd place match below it
                if (isFinalCol && thirdPlaceMatch) {
                    cy = Math.min(cy, areaTop + areaH * 0.36);
                }

                const by = cy - boxH / 2;
                drawMatchBox(m, colX, by, boxW, boxH, isFinalCol);
                centers.push({ x: colX, y: cy });

                // Connector lines from previous column
                if (prevCenters && feederIndices.length > 0) {
                    ctx.strokeStyle = 'rgba(148,163,184,0.38)';
                    ctx.lineWidth = 2.2;
                    ctx.beginPath();
                    if (feederIndices.length === 2) {
                        const prevA = prevCenters[feederIndices[0]];
                        const prevB = prevCenters[feederIndices[1]];
                        const prevRight = prevA.x + boxW;
                        const midX = prevRight + colGap / 2;
                        ctx.moveTo(prevRight, prevA.y);
                        ctx.lineTo(midX, prevA.y);
                        ctx.lineTo(midX, prevB.y);
                        ctx.lineTo(prevRight, prevB.y);
                        ctx.moveTo(midX, (prevA.y + prevB.y) / 2);
                        ctx.lineTo(colX, cy);
                    } else {
                        const prevA = prevCenters[feederIndices[0]];
                        const prevRight = prevA.x + boxW;
                        const midX = prevRight + colGap / 2;
                        ctx.moveTo(prevRight, prevA.y);
                        ctx.lineTo(midX, prevA.y);
                        ctx.lineTo(midX, cy);
                        ctx.lineTo(colX, cy);
                    }
                    ctx.stroke();
                }
            });

            boxCenters.push(centers);

            // Draw 3rd Place Match neatly below the Final
            if (isFinalCol && thirdPlaceMatch) {
                const thirdY = areaTop + areaH * 0.66;
                drawMatchBox(thirdPlaceMatch, colX, thirdY, boxW, Math.min(130, boxH), false);
            }
        });
    } else {
        // LEAGUE / DUELS / RELAY: FULL STANDINGS + RECENT MATCHES POSTER
        const leftX = 64;
        const leftW = 760;
        const rightX = 860;
        const rightW = W - rightX - 64;

        ctx.fillStyle = '#fde047';
        ctx.font = '900 20px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('CLASSEMENT FINAL', leftX, bodyTop + 20);

        const shownStandings = standings.slice(0, 10);
        const rowH = Math.min(68, (bodyH - 44) / Math.max(1, shownStandings.length));
        shownStandings.forEach((s, idx) => {
            const ry = bodyTop + 38 + idx * rowH;
            roundRect(ctx, leftX, ry, leftW, rowH - 8, 14);
            ctx.fillStyle = idx === 0 ? 'rgba(234,179,8,0.16)' : 'rgba(15,23,42,0.82)';
            ctx.fill();
            ctx.strokeStyle = idx === 0 ? 'rgba(250,204,21,0.55)' : 'rgba(255,255,255,0.08)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.textAlign = 'left';
            ctx.fillStyle = idx === 0 ? '#fde047' : idx === 1 ? '#e2e8f0' : idx === 2 ? '#fdba74' : '#94a3b8';
            ctx.font = '900 22px ui-monospace, monospace';
            ctx.fillText(`#${s.rank}`, leftX + 20, ry + (rowH - 8) * 0.64);

            ctx.fillStyle = '#ffffff';
            ctx.font = '800 21px system-ui, -apple-system, Segoe UI, sans-serif';
            const rowLabel = s.teamName || compNameMap.get(s.competitorId) || `#${s.competitorId}`;
            ctx.fillText(truncateText(ctx, rowLabel, 280), leftX + 84, ry + (rowH - 8) * 0.64);

            ctx.textAlign = 'right';
            ctx.fillStyle = '#cbd5e1';
            ctx.font = '700 17px ui-monospace, monospace';
            const ratio = s.played > 0 ? Math.round((s.wins / s.played) * 100) : 0;
            ctx.fillText(`${s.wins}V - ${s.losses}D   •   ${ratio}%`, leftX + leftW - 180, ry + (rowH - 8) * 0.64);

            const ed = eloDeltas?.get(s.competitorId);
            ctx.fillStyle = ed ? (ed.delta >= 0 ? '#34d399' : '#fb7185') : '#fde047';
            ctx.font = '900 18px ui-monospace, monospace';
            ctx.fillText(
                ed ? `${ed.eloAfter} (${ed.delta >= 0 ? `+${ed.delta}` : ed.delta})` : s.stageReached,
                leftX + leftW - 20,
                ry + (rowH - 8) * 0.64
            );
        });

        ctx.fillStyle = accentPrimary;
        ctx.font = '900 20px system-ui, -apple-system, Segoe UI, sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText('MATCHS MARQUANTS', rightX, bodyTop + 20);

        const finishedMatches = matches.filter(m => m.status === 'finished').slice(0, 6);
        const mH = Math.min(116, (bodyH - 44) / Math.max(1, finishedMatches.length));
        finishedMatches.forEach((m, idx) => {
            drawMatchBox(m, rightX, bodyTop + 38 + idx * mH, rightW, mH - 10, false);
        });
    }

    // Footer Watermark
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(148,163,184,0.55)';
    ctx.font = '800 16px system-ui, -apple-system, Segoe UI, sans-serif';
    ctx.fillText(
        `BIATHLONPRO  •  CONCOURS DE TIR  •  ${contest.name.toUpperCase()}`,
        W / 2,
        H - 42
    );

    const link = document.createElement('a');
    link.download = `${contest.name.toLowerCase().replace(/[^a-z0-9]/gi, '_')}_tableau_tir.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
}
