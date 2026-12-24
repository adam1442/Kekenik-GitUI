import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { firstCommit, hasCommits, publishProject } from "@/app/projects";
import { InlineError } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { input } from "@/features/settings/card";
import { GitHubError, repositoryNameFor } from "@/github/api";
import { t } from "@/i18n/en";
import type { Platform, PlatformError } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { useGitHub } from "@/stores/github";
import { FirstRunIdentity } from "./FirstRunIdentity";

export function PublishDialog({ platform }: { platform: Platform }) {
  const repository = useApp((s) => s.repository);
  const user = useGitHub((s) => s.user);
  const [name, setName] = useState(() => repositoryNameFor(repository?.name ?? ""));
  const [description, setDescription] = useState("");
  const [isPrivate, setPrivate] = useState(true);
  const [committed, setCommitted] = useState<boolean | null>(null);
  const [identified, setIdentified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState<PlatformError | null>(null);
  const copy = t.publish;
  const abort = useRef<AbortController | null>(null);
  const path = repository?.path;
  const close = () => !busy && useApp.getState().showDialog(null);

  useEffect(() => {
    void (async () => {
      const github = useGitHub.getState();
      await github.readStatus(platform);
      const { status, user: known, verify } = useGitHub.getState();
      if (status?.mode && !status.locked && !known) await verify(platform);
    })();
    if (path) {
      hasCommits(platform, path).then(setCommitted, (failure) =>
        setError(toPlatformError(failure)),
      );
    }
  }, [platform, path]);

  if (!repository || !path) return null;

  async function run(task: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (failure) {
      setError(
        failure instanceof GitHubError
          ? { code: failure.code, detail: failure.detail }
          : toPlatformError(failure),
      );
    }
    setBusy(false);
  }

  const snapshot = () =>
    run(async () => {
      await firstCommit({ git: platform.git, files: platform.files, path });
      setCommitted(true);
      await useApp.getState().refresh();
    });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || !path) return;
    abort.current = new AbortController();
    const { signal } = abort.current;
    void run(async () => {
      const target = await publishProject(
        platform,
        path,
        user,
        { name, description, private: isPrivate },
        ({ phase, percent }) => setProgress(`${phase} ${percent}%`),
        signal,
      );
      await useApp.getState().refresh();
      toast.success(copy.done(target.fullName));
      useApp.getState().showDialog(null);
    });
  }

  return (
    <Dialog title={copy.title} description={copy.body} onClose={close}>
      {!user ? (
        <>
          <p className="text-body-md">{copy.signInFirst}</p>
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              useApp.getState().showDialog(null);
              useApp.getState().showScreen("clone");
            }}
          >
            {copy.signIn}
          </Button>
        </>
      ) : committed === false ? (
        <>
          <p className="text-body-md">{copy.noCommits}</p>
          {repository.changes.length === 0 && (
            <p className="text-body-md">{copy.noChanges}</p>
          )}
          <FirstRunIdentity
            system={platform.system}
            onReady={() => setIdentified(true)}
          />
          <InlineError error={error} />
          <Button
            variant="primary"
            size="lg"
            disabled={busy || !identified || repository.changes.length === 0}
            onClick={() => void snapshot()}
          >
            {copy.snapshot}
          </Button>
        </>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={submit}>
          <label className="flex flex-col gap-1 text-label-md">
            {copy.name}
            <input
              type="text"
              dir="ltr"
              className={input}
              value={name}
              onChange={(event) =>
                setName(event.target.value.replace(/[^A-Za-z0-9._-]+/g, "-"))
              }
            />
          </label>
          <label className="flex flex-col gap-1 text-label-md">
            {copy.description}
            <input
              type="text"
              className={input}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>
          {[true, false].map((value) => (
            <label key={String(value)} className="flex items-start gap-2 text-body-md">
              <input
                type="radio"
                name="visibility"
                className="mt-1"
                checked={isPrivate === value}
                onChange={() => setPrivate(value)}
              />
              <span>
                {value ? copy.private : copy.public}
                <span className="block text-body-sm text-on-surface-variant">
                  {value ? copy.privateHint : copy.publicHint}
                </span>
              </span>
            </label>
          ))}
          {busy && (
            <p role="status" className="font-mono text-mono-sm">
              {progress || copy.working}
            </p>
          )}
          <InlineError error={error} />
          <div className="flex justify-end gap-2">
            <Button size="lg" onClick={() => (busy ? abort.current?.abort() : close())}>
              {t.common.cancel}
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={busy || !name || committed === null}
            >
              {copy.submit}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
