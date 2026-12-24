/** The right-click menu of a branch. */
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { mergeName } from "@/git/overview";
import type { Ref } from "@/git/types";
import { t } from "@/i18n/en";
import { useApp } from "@/stores/app";
import { confirmMerge, lookAt, switchTo } from "./actions";
import { confirmDelete } from "./confirm";

const words = t.branches;

export interface MenuTarget {
  branch: Ref;
  x: number;
  y: number;
}

export function BranchMenu(props: {
  target: MenuTarget;
  refs: Ref[];
  onRename: (name: string) => void;
  onClose: () => void;
}) {
  const { target, refs, onRename, onClose } = props;
  const current = useApp((s) => s.repository?.branch);
  const { branch, x, y } = target;
  const here = branch.type === "branch" && branch.current;
  return (
    <DropdownMenu open onOpenChange={(open) => !open && onClose()}>
      <DropdownMenuTrigger asChild>
        {/* Marks where the pointer was; physical coordinates on purpose. */}
        <span className="fixed size-0" style={{ left: x, top: y }} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {!here && (
          <DropdownMenuItem
            label={words.switch.button(branch.name)}
            hint={words.switch.body(branch.name)}
            onSelect={() => void switchTo(branch)}
          />
        )}
        {!here && current && (
          <DropdownMenuItem
            label={words.merge.button(current)}
            hint={words.merge.body(branch.name, current)}
            onSelect={() => confirmMerge(mergeName(branch, refs), current)}
          />
        )}
        {branch.type === "branch" && (
          <DropdownMenuItem
            label={words.rename}
            hint={words.renameHint}
            onSelect={() => onRename(branch.name)}
          />
        )}
        <DropdownMenuItem
          label={words.detach}
          hint={words.detachHint}
          onSelect={() => void lookAt(branch)}
        />
        {!here && (
          <DropdownMenuItem
            label={words.delete.button(branch.name)}
            hint={branch.type === "remote" ? words.delete.remote : words.delete.local}
            onSelect={() => void confirmDelete(branch)}
          />
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
