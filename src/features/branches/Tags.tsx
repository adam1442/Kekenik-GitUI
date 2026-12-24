import { Tag, Trash2, Upload } from "lucide-react";
import { useState, type FormEvent } from "react";
import { INPUT } from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/button";
import { relativeTime } from "@/features/history/format";
import { syncState } from "@/app/sync-state";
import { isValidRefName, type Ref } from "@/git";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { useApp } from "@/stores/app";
import { cn } from "@/utils/cn";
import { newTag, removeRemoteTag, removeTag, uploadTag } from "./actions";

const words = t.tags;

export function Tags({ tags }: { tags: Ref[] }) {
  const repository = useApp((s) => s.repository)!;
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const { remote } = syncState(repository);
  const valid = isValidRefName(name) && !tags.some((tag) => tag.name === name);

  const create = (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !repository.head) return;
    void newTag(name, note).then((done) => {
      if (!done) return;
      setName("");
      setNote("");
    });
  };

  return (
    <section className="island flex h-full min-h-0 flex-col overflow-hidden">
      <form
        onSubmit={create}
        className="flex flex-col gap-2 border-b border-outline-variant p-4"
      >
        <p className="text-body-sm text-on-surface-variant">
          {words.subtitle} {words.createHint(repository.branch ?? t.branches.detached)}
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            aria-label={words.name}
            placeholder={words.namePlaceholder}
            value={name}
            onChange={(e) => setName(e.target.value.trim())}
            dir="ltr"
            className={cn(INPUT, "w-56 font-mono")}
          />
          <input
            aria-label={words.note}
            placeholder={words.note}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={cn(INPUT, "flex-1")}
          />
          <Button
            type="submit"
            size="lg"
            variant="primary"
            disabled={!valid || !repository.head}
          >
            {words.create}
          </Button>
        </div>
      </form>
      {!tags.length && <p className="p-4 text-on-surface-variant">{words.empty}</p>}
      <ul className="min-h-0 flex-1 overflow-y-auto p-3">
        {tags.map((tag) => (
          <li
            key={tag.fullName}
            className="mb-1 flex flex-wrap items-center gap-2 rounded-sm border border-outline-variant bg-surface-container px-3 py-2"
          >
            <Tag className="size-4 text-primary" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-mono text-mono-md" dir="ltr">
                {tag.name}
              </span>
              <span className="block truncate text-body-sm text-on-surface-variant">
                {relativeTime(tag.date)} · {tag.subject}
              </span>
            </span>
            {remote && (
              <>
                <Button
                  title={words.pushHint}
                  onClick={() => void uploadTag(remote, tag.name)}
                >
                  <Upload className="size-3.5" aria-hidden />
                  {words.push}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() =>
                    askToConfirm({
                      title: words.deleteRemoteTitle(tag.name),
                      description: words.deleteRemoteBody,
                      confirm: words.deleteRemote,
                      danger: true,
                      onConfirm: () => void removeRemoteTag(remote, tag.name),
                    })
                  }
                >
                  {words.deleteRemote}
                </Button>
              </>
            )}
            <Button
              variant="ghost"
              onClick={() =>
                askToConfirm({
                  title: words.deleteTitle(tag.name),
                  description: words.deleteBody,
                  confirm: words.delete,
                  danger: true,
                  onConfirm: () => void removeTag(tag.name),
                })
              }
            >
              <Trash2 className="size-3.5" aria-hidden />
              {words.delete}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
