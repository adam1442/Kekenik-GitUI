/** The part of the graph that belongs to one row, drawn as SVG. */
import { GitMerge } from "lucide-react";
import { memo } from "react";
import { laneVar, type GraphRow } from "@/git/graph";
import type { Commit } from "@/git";
import { cn } from "@/utils/cn";
import { initials } from "./format";

export const ROW_HEIGHT = 48;
export const LANE_WIDTH = 26;
/** The compact graph is the same drawing, made smaller. */
export const COMPACT_SCALE = 0.75;
const PADDING = 20;
const MIDDLE = ROW_HEIGHT / 2;

export const laneX = (lane: number) => PADDING + lane * LANE_WIDTH;
export const graphContentWidth = (lanes: number) =>
  PADDING * 2 + Math.max(0, lanes - 1) * LANE_WIDTH;

/** From one row centre to the next, leaving and arriving vertically. */
function curve(from: number, to: number, top: number) {
  const [a, b] = [laneX(from), laneX(to)];
  const bottom = top + ROW_HEIGHT;
  if (a === b) return `M${a} ${top}V${bottom}`;
  const middle = top + MIDDLE;
  return `M${a} ${top}C${a} ${middle} ${b} ${middle} ${b} ${bottom}`;
}

interface Props {
  row: GraphRow<Commit>;
  /** The row above, whose lines end in this one. */
  previous: GraphRow<Commit> | undefined;
  width: number;
  /** How far the graph is scrolled sideways. */
  offset: number;
  /** The line to emphasise; others fade. */
  highlight: number | null;
  working: boolean;
  shallow: boolean;
  /** A pill on this row is joined to the node. */
  connected: boolean;
  scale: number;
}

export const GraphCell = memo(function GraphCell({
  row,
  previous,
  width,
  offset: scrolled,
  highlight,
  working,
  shallow,
  connected,
  scale,
}: Props) {
  const offset = scrolled / scale;
  const { commit, lane } = row;
  const x = laneX(lane);
  const color = laneVar(row.color);
  const merge = commit.parents.length > 1;
  const head = commit.refs.includes("HEAD");
  const dim = (line: number) => highlight !== null && line !== highlight;

  const paths = (from: GraphRow<Commit>, top: number, dashed: boolean) =>
    from.edges.map((edge) => (
      <path
        key={`${top}:${edge.from}:${edge.to}:${edge.line}`}
        d={curve(edge.from, edge.to, top)}
        stroke={laneVar(edge.color)}
        strokeWidth={highlight === edge.line ? 3.5 : 2.75}
        strokeDasharray={dashed && edge.from === from.lane ? "4 5" : undefined}
        opacity={dim(edge.line) ? 0.3 : 1}
      />
    ));

  return (
    <svg width={width} height={ROW_HEIGHT * scale} className="block shrink-0" aria-hidden>
      <g
        transform={`scale(${scale}) translate(${-offset} 0)`}
        fill="none"
        strokeLinecap="round"
      >
        {connected && (
          <path
            d={`M${offset} ${MIDDLE}H${x}`}
            stroke={color}
            strokeWidth={1.5}
            opacity={dim(row.line) ? 0.2 : 0.7}
          />
        )}
        {previous &&
          paths(previous, MIDDLE - ROW_HEIGHT, previous.commit.oid === "WORKING")}
        {paths(row, MIDDLE, working)}
        {shallow && (
          <path
            d={`M${x} ${MIDDLE}V${ROW_HEIGHT}`}
            stroke={color}
            strokeWidth={2.75}
            strokeDasharray="1 6"
          />
        )}
        <g opacity={dim(row.line) ? 0.45 : 1} className={cn("transition-opacity")}>
          {/* Halo, then the ring that marks the current position. */}
          <circle cx={x} cy={MIDDLE} r={13} fill={color} opacity={0.18} />
          {head && (
            <circle
              cx={x}
              cy={MIDDLE}
              r={14}
              stroke="var(--on-surface)"
              strokeWidth={2}
              data-ring="head"
            />
          )}
          <circle
            cx={x}
            cy={MIDDLE}
            r={10}
            fill={working ? "var(--surface-lowest)" : color}
            stroke={working ? color : "var(--surface-lowest)"}
            strokeWidth={working ? 2.5 : 1.5}
            strokeDasharray={working ? "3 3" : undefined}
          />
          {!working &&
            (merge ? (
              <GitMerge
                x={x - 7}
                y={MIDDLE - 7}
                width={14}
                height={14}
                color="var(--on-lane)"
                strokeWidth={2.5}
                data-icon="merge"
              />
            ) : (
              <text
                x={x}
                y={MIDDLE}
                textAnchor="middle"
                dominantBaseline="central"
                fill="var(--on-lane)"
                className="font-sans text-[8px] font-bold"
              >
                {initials(commit.authorName)}
              </text>
            ))}
        </g>
      </g>
    </svg>
  );
});
