import { FolderOpen, Lock } from "lucide-react";
import { useState } from "react";
import { InlineError } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { input } from "@/features/settings/card";
import { directoryFromUrl, isValidDirectoryName, isValidRemoteUrl } from "@/git";
import { displayPath } from "@/git/bytes";
import type { RepositoryFilter } from "@/github/api";
import { t } from "@/i18n/en";
import type { Platform } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { useClone } from "@/stores/clone";
import { useGitHub } from "@/stores/github";
import { cn } from "@/utils/cn";
import { GitHubAccount } from "./GitHubAccount";
import { RepositoryList } from "./RepositoryList";

type Tab = RepositoryFilter | "url";
const TABS: Tab[] = ["all", "yours", "starred", "url"];

export function CloneScreen({ platform }: { platform: Platform }) {
  const signedIn = useGitHub((s) => s.user !== null);
  const [chosen, setChosen] = useState<Tab | null>(null);
  const [picked, setPicked] = useState("");
  const [typed, setTyped] = useState("");
  const [parent, setParent] = useState("");
  const [name, setName] = useState<string | null>(null);
  const clone = useClone();
  const copy = t.clone;
  const tab = chosen ?? "all";
  const url = tab === "url" ? typed.trim() : signedIn ? picked : "";
  const folder = name ?? (url ? directoryFromUrl(url) : "");
  // A password in the address would be saved in the project's settings.
  const secretInUrl = /^https?:\/\/[^/@]*:[^/@]*@/i.test(url);
  const validUrl = isValidRemoteUrl(url) && !secretInUrl;
  const validName = isValidDirectoryName(folder);

  async function chooseFolder() {
    try {
      const next = await platform.system.pickFolder();
      if (next) setParent(next);
    } catch (error) {
      useApp.setState({ error: toPlatformError(error) });
    }
  }

  const percent = clone.progress?.percent ?? 0;

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(16rem,25rem)_1fr] gap-2">
      <aside className="island flex flex-col gap-4 overflow-y-auto p-5">
        <div>
          <h2 className="text-headline-md">{t.signIn.connectTitle}</h2>
          <p className="text-body-sm text-on-surface-variant">{t.signIn.connectBody}</p>
        </div>
        <GitHubAccount platform={platform} />
        <p className="mt-auto flex items-center gap-2 rounded-sm border border-outline-variant bg-surface-lowest p-3 text-body-sm text-on-surface-variant">
          <Lock className="size-4 shrink-0 text-primary" aria-hidden />
          {t.signIn.revoke}
        </p>
      </aside>
      <main className="island flex min-h-0 flex-col gap-3 overflow-y-auto p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-headline-md">{copy.title}</h2>
            <p className="text-body-sm text-on-surface-variant">{copy.body}</p>
          </div>
          <div className="flex gap-1">
            {TABS.map((id) => (
              <Button
                key={id}
                aria-pressed={tab === id}
                className={cn(
                  tab === id &&
                    "border-primary/50 bg-secondary-container text-on-secondary-container",
                )}
                onClick={() => {
                  setChosen(id);
                  setName(null);
                  useGitHub.setState({ listError: null });
                }}
              >
                {copy.filters[id]}
              </Button>
            ))}
          </div>
        </div>
        {tab === "url" ? (
          <div className="flex flex-1 flex-col gap-1">
            <label className="flex flex-col gap-1 text-label-md">
              {copy.url}
              <input
                type="text"
                dir="ltr"
                spellCheck={false}
                className={input}
                value={typed}
                onChange={(event) => {
                  setTyped(event.target.value);
                  setName(null);
                }}
              />
            </label>
            <p className="text-body-sm text-on-surface-variant">{copy.urlHint}</p>
            {secretInUrl && (
              <p className="text-body-sm text-error">{copy.passwordInUrl}</p>
            )}
          </div>
        ) : signedIn ? (
          <RepositoryList
            key={tab}
            platform={platform}
            filter={tab}
            selected={picked}
            onSelect={(repository) => {
              setPicked(repository.cloneUrl);
              setName(null);
            }}
          />
        ) : (
          <p className="flex-1 text-body-md text-on-surface-variant">
            {copy.signInFirst}
          </p>
        )}
        <section className="flex shrink-0 flex-col gap-3 rounded-md border border-outline-variant bg-surface-container p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex min-w-48 flex-1 flex-col gap-1">
              <span className="text-label-md">{copy.saveTo}</span>
              <span
                dir="ltr"
                className="truncate rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 font-mono text-mono-sm"
              >
                {parent ? displayPath(parent) : copy.noFolder}
              </span>
            </div>
            <Button size="lg" onClick={() => void chooseFolder()}>
              <FolderOpen className="size-4 text-branch-develop" aria-hidden />
              {copy.choose}
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-label-md">
              {copy.folderName}
              <input
                type="text"
                className={input}
                value={folder}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <Button
              variant="primary"
              size="lg"
              title={copy.startHint}
              disabled={clone.running || !parent || !validUrl || !validName}
              onClick={() => void clone.start(platform, url, parent, folder)}
            >
              {copy.start}
            </Button>
          </div>
          {folder !== "" && !validName && (
            <p className="text-body-sm text-error">{copy.badName}</p>
          )}
          <InlineError error={clone.error} />
          {clone.cancelled && <p role="status">{copy.cancelled}</p>}
          {clone.running && (
            <div className="rounded-sm border border-primary/50 bg-surface-lowest p-3">
              <p className="flex justify-between gap-2 text-label-md">
                <span>{copy.cloning(clone.name)}</span>
                <span className="font-mono text-mono-sm text-primary">{percent}%</span>
              </p>
              <div
                role="progressbar"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="my-2 h-2 overflow-hidden rounded-full bg-surface-high"
              >
                <div className="h-full bg-primary" style={{ width: `${percent}%` }} />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="truncate font-mono text-mono-sm text-on-surface-variant"
                  dir="ltr"
                >
                  {clone.line || copy.starting}
                </span>
                <Button onClick={() => clone.cancel()}>{copy.cancel}</Button>
              </div>
            </div>
          )}
          {clone.path && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 rounded-sm border border-git-added/50 bg-surface-lowest p-3"
            >
              <span>{copy.done(clone.name)}</span>
              <Button
                variant="primary"
                onClick={() => {
                  const path = clone.path!;
                  clone.reset();
                  void useApp.getState().openRepository(path);
                }}
              >
                {copy.open}
              </Button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
