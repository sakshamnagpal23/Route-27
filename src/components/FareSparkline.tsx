import React, { useState } from 'react';
import type { FareLog } from '../types/travel';
import { formatCompactINR, formatINR, formatShortDate } from '../utils/format';

interface FareSparklineProps {
  logs: FareLog[];
  targetFare: number;
}

export const FareSparkline: React.FC<FareSparklineProps> = ({ logs, targetFare }) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  if (logs.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E5E7EB] bg-[#FAF8F5] px-4 py-5 text-center">
        <p className="text-xs font-medium text-[#6B7280]">
          No fares logged yet. Tap <span className="font-semibold text-[#111827]">Log Price</span> after checking live links to start your trend line.
        </p>
      </div>
    );
  }

  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const prices = sorted.map((l) => l.price);
  const allValues = targetFare > 0 ? [...prices, targetFare] : prices;
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const spread = Math.max(rawMax - rawMin, Math.max(rawMax * 0.12, 2000));
  const minVal = Math.max(0, rawMin - spread * 0.2);
  const maxVal = rawMax + spread * 0.2;
  const range = Math.max(maxVal - minVal, 1);

  const width = 320;
  const height = 104;
  const padX = 16;
  const padTop = 16;
  const padBottom = 22;
  const innerW = width - padX * 2;
  const innerH = height - padTop - padBottom;

  const getX = (index: number) => {
    if (sorted.length === 1) return width / 2;
    return padX + (index / (sorted.length - 1)) * innerW;
  };

  const getY = (val: number) => {
    return padTop + innerH - ((val - minVal) / range) * innerH;
  };

  const points = sorted.map((log, i) => ({
    x: getX(i),
    y: getY(log.price),
    log,
  }));

  const targetY = targetFare > 0 ? getY(targetFare) : null;
  const latest = sorted[sorted.length - 1];
  const isLatestUnder = targetFare > 0 ? latest.price <= targetFare : true;
  const strokeColor = isLatestUnder ? '#15803D' : '#C2410C';
  const fillColor = isLatestUnder ? 'rgba(21, 128, 61, 0.11)' : 'rgba(194, 65, 12, 0.09)';

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 1
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padTop + innerH).toFixed(1)} Z`
      : '';

  const focused = activeIndex !== null ? sorted[activeIndex] : null;
  const trendDiff = sorted.length >= 2 ? latest.price - sorted[0].price : 0;

  return (
    <div className="rounded-xl border border-[#E5E7EB]/90 bg-[#FAF8F5]/75 px-3 pt-2.5 pb-2">
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-[#111827]">
          {focused ? (
            <>
              {formatShortDate(focused.date)}: <span className="tabular-nums">{formatINR(focused.price)}</span>
              {focused.airline ? <span className="font-normal text-[#6B7280]"> · {focused.airline}</span> : null}
            </>
          ) : (
            <span className="text-[#6B7280]">
              {sorted.length} {sorted.length === 1 ? 'fare snapshot' : 'fare snapshots'}
            </span>
          )}
        </span>
        {sorted.length >= 2 && (
          <span
            className={`font-semibold tabular-nums ${
              trendDiff < 0 ? 'text-[#15803D]' : trendDiff > 0 ? 'text-[#C2410C]' : 'text-[#6B7280]'
            }`}
          >
            {trendDiff < 0 ? `↓ ${formatCompactINR(Math.abs(trendDiff))}` : trendDiff > 0 ? `↑ ${formatCompactINR(trendDiff)}` : 'Flat'}
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-[104px] overflow-visible select-none"
        role="img"
        aria-label={`Flight price trend with target ${formatINR(targetFare)}`}
      >
        {/* Subtle bottom axis */}
        <line
          x1={padX}
          y1={padTop + innerH}
          x2={width - padX}
          y2={padTop + innerH}
          stroke="#E5E7EB"
          strokeWidth="1"
        />

        {/* Target reference line */}
        {targetY !== null && (
          <g>
            <line
              x1={padX}
              y1={targetY}
              x2={width - padX}
              y2={targetY}
              stroke="#0F766E"
              strokeWidth="1.25"
              strokeDasharray="4 4"
              opacity="0.7"
            />
            <text
              x={width - padX}
              y={Math.max(10, targetY - 4)}
              textAnchor="end"
              fill="#0F766E"
              fontSize="9.5"
              fontWeight="600"
            >
              Target {formatCompactINR(targetFare)}
            </text>
          </g>
        )}

        {/* Single bar fallback or area + line */}
        {points.length === 1 ? (
          <rect
            x={points[0].x - 18}
            y={points[0].y}
            width="36"
            height={Math.max(4, padTop + innerH - points[0].y)}
            rx="6"
            fill={strokeColor}
            fillOpacity="0.22"
            stroke={strokeColor}
            strokeWidth="1.5"
          />
        ) : (
          <>
            <path d={areaPath} fill={fillColor} />
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </>
        )}

        {/* Points & date labels */}
        {points.map((p, idx) => {
          const isLast = idx === points.length - 1;
          const isUnder = targetFare > 0 ? p.log.price <= targetFare : true;
          const dotColor = isUnder ? '#15803D' : '#C2410C';
          const isActive = activeIndex === idx;
          const showLabel = idx === 0 || isLast || sorted.length <= 4;

          return (
            <g
              key={p.log.id}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseLeave={() => setActiveIndex(null)}
              onClick={() => setActiveIndex(isActive ? null : idx)}
              className="cursor-pointer"
            >
              <circle cx={p.x} cy={p.y} r="14" fill="transparent" />
              {(isLast || isActive) && (
                <circle cx={p.x} cy={p.y} r="7" fill={dotColor} fillOpacity="0.18" />
              )}
              <circle
                cx={p.x}
                cy={p.y}
                r={isActive || isLast ? 4.2 : 3.2}
                fill="#FFFFFF"
                stroke={dotColor}
                strokeWidth="2.2"
              />
              {showLabel && (
                <text
                  x={p.x}
                  y={height - 5}
                  textAnchor={idx === 0 && points.length > 1 ? 'start' : isLast && points.length > 1 ? 'end' : 'middle'}
                  fill="#6B7280"
                  fontSize="9.5"
                  fontWeight="500"
                >
                  {formatShortDate(p.log.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
