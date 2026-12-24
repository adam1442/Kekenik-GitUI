/** Small pictures of what an action does, drawn from the project's numbers. */
import type { ReactNode } from "react";
import { t } from "@/i18n/en";

const BLUE = "var(--color-branch-main)";
const GREEN = "var(--color-git-added)";
const YELLOW = "var(--color-git-modified)";
const RED = "var(--color-git-deleted)";

const short = (name: string) => (name.length > 26 ? `${name.slice(0, 25)}…` : name);

function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure
      dir="ltr"
      className="rounded-sm border border-outline-variant bg-surface-lowest p-2"
    >
      <figcaption className="text-label-md text-on-surface-variant">
        {t.branches.what}
      </figcaption>
      {/* History flows left to right in every language. */}
      <svg
        viewBox="0 0 220 64"
        role="img"
        aria-label={label}
        className="h-16 w-full font-mono"
      >
        {children}
      </svg>
    </figure>
  );
}

const Line = ({ d, color, dashed }: { d: string; color: string; dashed?: boolean }) => (
  <path
    d={d}
    fill="none"
    stroke={color}
    strokeWidth="1.6"
    strokeDasharray={dashed ? "3 2" : undefined}
  />
);
const Dot = ({ x, y, color }: { x: number; y: number; color: string }) => (
  <circle cx={x} cy={y} r="3.5" fill={color} />
);
const Label = ({
  x,
  y,
  color,
  children,
  end,
}: {
  x: number;
  y: number;
  color: string;
  children: ReactNode;
  end?: boolean;
}) => (
  <text x={x} y={y} fill={color} fontSize="7.5" textAnchor={end ? "end" : "start"}>
    {children}
  </text>
);

/** Up to four dots; a number stands for the rest. */
function Commits({ n, y, color }: { n: number; y: number; color: string }) {
  return (
    <>
      {Array.from({ length: Math.min(n, 4) }, (_, i) => (
        <Dot key={i} x={70 + i * 22} y={y} color={color} />
      ))}
      {n > 4 && (
        <Label x={158} y={y - 6} color={color}>
          +{n - 4}
        </Label>
      )}
    </>
  );
}

export function CreateDiagram({ from, name }: { from: string; name: string }) {
  return (
    <Frame label={`${from} → ${name}`}>
      <Line d="M8 44H212" color={GREEN} />
      <Dot x={30} y={44} color={GREEN} />
      <Dot x={82} y={44} color={GREEN} />
      <Line d="M82 44C104 44 104 20 126 20H205" color={BLUE} dashed />
      <Dot x={160} y={20} color={BLUE} />
      <Label x={212} y={12} color={BLUE} end>
        {short(name)}
      </Label>
      <Label x={8} y={57} color={GREEN}>
        {short(from)}
      </Label>
    </Frame>
  );
}

export function SwitchDiagram({ from, to }: { from: string; to: string }) {
  return (
    <Frame label={`${from} → ${to}`}>
      <Line d="M8 22H90" color={GREEN} />
      <Dot x={66} y={22} color={GREEN} />
      <Label x={8} y={13} color={GREEN}>
        {short(from)}
      </Label>
      <Line d="M66 22L160 44" color={BLUE} dashed />
      <Line d="M130 44H212" color={YELLOW} />
      <Dot x={160} y={44} color={YELLOW} />
      <Label x={212} y={57} color={YELLOW} end>
        {short(to)}
      </Label>
    </Frame>
  );
}

export function MergeDiagram(props: {
  from: string;
  into: string;
  incoming: number;
  own: number;
}) {
  const { from, into, incoming, own } = props;
  return (
    <Frame label={`${from} → ${into}`}>
      <Label x={8} y={11} color={GREEN}>
        {short(into)}
      </Label>
      {own ? (
        <>
          <Line d="M8 20H212" color={GREEN} />
          <Line d="M20 20C40 20 40 44 62 44H148C170 44 164 20 182 20" color={YELLOW} />
          <circle cx={182} cy={20} r="5" fill="none" stroke={GREEN} strokeWidth="2" />
          <Label x={212} y={33} color="var(--color-on-surface)" end>
            {t.branches.merge.result}
          </Label>
        </>
      ) : (
        <>
          <Line d="M8 20H44" color={GREEN} />
          <Line d="M44 20C54 20 52 44 62 44H180" color={YELLOW} />
          <circle cx={180} cy={44} r="5.5" fill="none" stroke={GREEN} strokeWidth="2" />
          <Label x={212} y={16} color="var(--color-on-surface)" end>
            {t.branches.merge.forward}
          </Label>
        </>
      )}
      <Commits n={incoming} y={44} color={YELLOW} />
      <Label x={62} y={59} color={YELLOW}>
        {short(from)}
      </Label>
    </Frame>
  );
}

export function DeleteDiagram(props: { keep: string; name: string; unmerged: number }) {
  const { keep, name, unmerged } = props;
  return (
    <Frame label={name}>
      <Line d="M8 18H212" color={BLUE} />
      <Label x={8} y={10} color={BLUE}>
        {short(keep)}
      </Label>
      <Line d="M40 18C55 18 52 44 68 44H170" color={RED} dashed />
      <Commits n={unmerged} y={44} color={RED} />
      <Label x={62} y={59} color={RED}>
        {short(name)}: {t.branches.delete.removed}
      </Label>
    </Frame>
  );
}
