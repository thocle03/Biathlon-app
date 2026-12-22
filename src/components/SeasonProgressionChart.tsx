import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, Crown } from 'lucide-react';
import clsx from 'clsx';
import type { SeasonProgressionData } from '../utils/bibs';
import { getFirstName } from '../utils/formatName';

const LINE_COLORS = [
    { stroke: '#facc15', fill: 'rgba(250, 204, 21, 0.14)', dot: 'bg-yellow-400', text: 'text-yellow-300', border: 'border-yellow-400/50' }, // #1 Gold
    { stroke: '#38bdf8', fill: 'rgba(56, 189, 248, 0.10)', dot: 'bg-sky-400', text: 'text-sky-300', border: 'border-sky-400/50' },       // #2 Sky
    { stroke: '#a855f7', fill: 'rgba(168, 85, 247, 0.10)', dot: 'bg-purple-400', text: 'text-purple-300', border: 'border-purple-400/50' }, // #3 Purple
    { stroke: '#34d399', fill: 'rgba(52, 211, 153, 0.10)', dot: 'bg-emerald-400', text: 'text-emerald-300', border: 'border-emerald-400/50' }, // #4 Emerald
    { stroke: '#fb7185', fill: 'rgba(251, 113, 133, 0.10)', dot: 'bg-rose-400', text: 'text-rose-300', border: 'border-rose-400/50' },     // #5 Rose
    { stroke: '#fb923c', fill: 'rgba(251, 146, 60, 0.10)', dot: 'bg-orange-400', text: 'text-orange-300', border: 'border-orange-400/50' }, // #6 Orange
    { stroke: '#94a3b8', fill: 'rgba(148, 163, 184, 0.08)', dot: 'bg-slate-400', text: 'text-slate-300', border: 'border-slate-400/50' }, // #7 Slate
];

interface SeasonProgressionChartProps {
    data: SeasonProgressionData;
    competitorNameMap: Map<number, string>;
    title?: string;
    subtitle?: string;
    accent?: 'yellow' | 'violet' | 'red';
}

export const SeasonProgressionChart = ({
    data,
    competitorNameMap,
    title = 'Course au Gros Globe',
    subtitle = 'Évolution cumulée des points étape par étape',
    accent = 'yellow',
}: SeasonProgressionChartProps) => {
    const navigate = useNavigate();
    const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
    const [focusedCompId, setFocusedCompId] = useState<number | null>(null);

    const { events, topCompetitorIds, maxPoints } = data;

    // SVG dimensions (responsive via viewBox)
    const width = 920;
    const height = 300;
    const padLeft = 52;
    const padRight = 28;
    const padTop = 22;
    const padBottom = 42;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    // Nice rounded Y-axis max
    const yMax = useMemo(() => {
        if (maxPoints <= 20) return Math.ceil(maxPoints / 5) * 5;
        if (maxPoints <= 100) return Math.ceil(maxPoints / 20) * 20;
        if (maxPoints <= 500) return Math.ceil(maxPoints / 50) * 50;
        return Math.ceil(maxPoints / 100) * 100;
    }, [maxPoints]);

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => Math.round(yMax * t));

    if (events.length < 2 || topCompetitorIds.length === 0) return null;

    const getX = (idx: number) =>
        events.length === 1
            ? padLeft + plotW / 2
            : padLeft + (idx / (events.length - 1)) * plotW;

    const getY = (pts: number) => padTop + plotH - (pts / yMax) * plotH;

    const activeIdx = hoveredIdx !== null ? hoveredIdx : events.length - 1;
    const activeEvent = events[activeIdx];

    // Leaderboard at activeEvent
    const snapshotRows = topCompetitorIds
        .map((cid, colorIdx) => ({
            cid,
            colorIdx,
            name: getFirstName(competitorNameMap.get(cid) || `#${cid}`),
            pts: activeEvent.pointsByCompetitor[cid] || 0,
            gained: activeEvent.gainedByCompetitor[cid] || 0,
            isLeader: activeEvent.leaderIds.includes(cid),
        }))
        .sort((a, b) => b.pts - a.pts);

    return (
        <div className="glass-panel rounded-3xl p-5 sm:p-6 border border-white/10 space-y-5">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className={clsx(
                        'w-10 h-10 rounded-2xl flex items-center justify-center border',
                        accent === 'red'
                            ? 'bg-rose-500/15 border-rose-500/30 text-rose-400'
                            : accent === 'violet'
                                ? 'bg-violet-500/15 border-violet-500/30 text-violet-400'
                                : 'bg-yellow-500/15 border-yellow-500/30 text-yellow-400'
                    )}>
                        <TrendingUp className="w-5 h-5" />
                    </div>
                    <div>
                        <h2 className="text-lg sm:text-xl font-black text-white">{title}</h2>
                        <p className="text-xs text-slate-400">{subtitle}</p>
                    </div>
                </div>

                {/* Active Stage Indicator */}
                <div className="flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-slate-900/70 border border-white/10 text-xs">
                    <span className={clsx(
                        'font-black font-mono px-2 py-0.5 rounded-lg',
                        accent === 'red'
                            ? 'bg-rose-500/20 text-rose-300'
                            : accent === 'violet'
                                ? 'bg-violet-500/20 text-violet-300'
                                : 'bg-yellow-500/20 text-yellow-300'
                    )}>
                        {activeEvent.shortLabel}/{events.length}
                    </span>
                    <button
                        type="button"
                        onClick={() => navigate(`/events/${activeEvent.eventId}`)}
                        className="font-bold text-white hover:text-blue-300 transition-colors truncate max-w-[200px] sm:max-w-[260px]"
                        title="Ouvrir cet événement"
                    >
                        {activeEvent.eventName}
                    </button>
                    <span className="text-slate-500 hidden sm:inline">({activeEvent.dateLabel})</span>
                </div>
            </div>

            {/* Interactive SVG Chart */}
            <div className="w-full overflow-x-auto">
                <div className="min-w-[600px]">
                    <svg
                        viewBox={`0 0 ${width} ${height}`}
                        className="w-full h-auto select-none"
                        onMouseLeave={() => setHoveredIdx(null)}
                    >
                        {/* Horizontal Grid Lines & Y Labels */}
                        {yTicks.map(tick => {
                            const y = getY(tick);
                            return (
                                <g key={tick}>
                                    <line
                                        x1={padLeft}
                                        y1={y}
                                        x2={width - padRight}
                                        y2={y}
                                        stroke="rgba(255,255,255,0.07)"
                                        strokeDasharray={tick === 0 ? undefined : '4 4'}
                                    />
                                    <text
                                        x={padLeft - 10}
                                        y={y + 4}
                                        textAnchor="end"
                                        className="fill-slate-500 text-[11px] font-mono"
                                    >
                                        {tick}
                                    </text>
                                </g>
                            );
                        })}

                        {/* Active Vertical Guide */}
                        <line
                            x1={getX(activeIdx)}
                            y1={padTop}
                            x2={getX(activeIdx)}
                            y2={padTop + plotH}
                            stroke={
                                accent === 'red'
                                    ? 'rgba(244,63,94,0.45)'
                                    : accent === 'violet'
                                        ? 'rgba(167,139,250,0.45)'
                                        : 'rgba(250,204,21,0.45)'
                            }
                            strokeWidth="1.5"
                            strokeDasharray="4 4"
                        />

                        {/* Polylines (reverse order so #1 renders on top) */}
                        {[...topCompetitorIds].reverse().map(cid => {
                            const colorIdx = topCompetitorIds.indexOf(cid);
                            const palette = LINE_COLORS[colorIdx % LINE_COLORS.length];
                            const isDimmed = focusedCompId !== null && focusedCompId !== cid;
                            const isFocused = focusedCompId === cid;

                            const pts = events.map((ev, idx) => `${getX(idx)},${getY(ev.pointsByCompetitor[cid] || 0)}`).join(' ');

                            return (
                                <g key={cid} opacity={isDimmed ? 0.18 : 1} className="transition-opacity duration-200">
                                    {/* Soft Area under #1 or focused athlete */}
                                    {(colorIdx === 0 || isFocused) && (
                                        <polygon
                                            points={`${getX(0)},${getY(0)} ${pts} ${getX(events.length - 1)},${getY(0)}`}
                                            fill={palette.fill}
                                        />
                                    )}
                                    <polyline
                                        fill="none"
                                        stroke={palette.stroke}
                                        strokeWidth={isFocused || colorIdx === 0 ? 3 : 2}
                                        strokeLinecap="round"
                                        strokeLinejoin="round"
                                        points={pts}
                                    />
                                    {/* Data Points */}
                                    {events.map((ev, idx) => {
                                        const cx = getX(idx);
                                        const cy = getY(ev.pointsByCompetitor[cid] || 0);
                                        const isCurrent = idx === activeIdx;
                                        return (
                                            <circle
                                                key={ev.eventId}
                                                cx={cx}
                                                cy={cy}
                                                r={isCurrent ? 5.5 : 3}
                                                fill={palette.stroke}
                                                stroke="#0f172a"
                                                strokeWidth={isCurrent ? 2 : 1}
                                            />
                                        );
                                    })}
                                </g>
                            );
                        })}

                        {/* X-Axis Labels & Invisible Hover Hit Columns */}
                        {events.map((ev, idx) => {
                            const x = getX(idx);
                            const colWidth = events.length > 1 ? plotW / (events.length - 1) : plotW;
                            const showLabel = events.length <= 12 || idx === 0 || idx === events.length - 1 || idx % Math.ceil(events.length / 10) === 0;
                            return (
                                <g key={ev.eventId}>
                                    {showLabel && (
                                        <text
                                            x={x}
                                            y={height - 14}
                                            textAnchor="middle"
                                            className={clsx(
                                                'text-[11px] font-mono',
                                                idx === activeIdx ? 'fill-white font-bold' : 'fill-slate-500'
                                            )}
                                        >
                                            {ev.dateLabel}
                                        </text>
                                    )}
                                    <rect
                                        x={x - colWidth / 2}
                                        y={padTop}
                                        width={colWidth}
                                        height={plotH + padBottom}
                                        fill="transparent"
                                        className="cursor-pointer"
                                        onMouseEnter={() => setHoveredIdx(idx)}
                                        onClick={() => setHoveredIdx(idx)}
                                    />
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>

            {/* Interactive Snapshot Bar / Legend */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-2.5 pt-2 border-t border-white/10">
                {snapshotRows.map(row => {
                    const palette = LINE_COLORS[row.colorIdx % LINE_COLORS.length];
                    const isFocused = focusedCompId === row.cid;

                    return (
                        <div
                            key={row.cid}
                            onMouseEnter={() => setFocusedCompId(row.cid)}
                            onMouseLeave={() => setFocusedCompId(null)}
                            onClick={() => navigate(`/competitors/${row.cid}`)}
                            className={clsx(
                                'p-2.5 rounded-xl border cursor-pointer transition-all flex flex-col justify-between bg-slate-900/60 hover:bg-white/10',
                                isFocused ? palette.border : 'border-white/5'
                            )}
                        >
                            <div className="flex items-center justify-between gap-1.5">
                                <span className="flex items-center gap-1.5 min-w-0">
                                    <span className={clsx('w-2.5 h-2.5 rounded-full shrink-0', palette.dot)} />
                                    <span className="text-xs font-bold text-white truncate">{row.name}</span>
                                </span>
                                {row.isLeader && (
                                    <Crown className={clsx('w-3.5 h-3.5 shrink-0', accent === 'red' ? 'text-rose-400' : accent === 'violet' ? 'text-violet-400' : 'text-yellow-400')} />
                                )}
                            </div>
                            <div className="flex items-baseline justify-between mt-1.5 font-mono">
                                <span className={clsx('text-sm font-black', palette.text)}>{row.pts} pts</span>
                                {row.gained > 0 && (
                                    <span className="text-[10px] font-bold text-emerald-400">+{row.gained}</span>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

