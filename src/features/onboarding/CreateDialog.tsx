import { FolderOpen } from "lucide-react";
import { useState, type FormEvent } from "react";
import { createProject } from "@/app/projects";
import { InlineError } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { input } from "@/features/settings/card";
import { isValidDirectoryName } from "@/git";
import { displayPath } from "@/git/bytes";
import { t } from "@/i18n/en";
import type { Platform, PlatformError } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { FirstRunIdentity } from "./FirstRunIdentity";
import { GITIGNORE, LICENSES } from "./templates";

export function CreateDialog({ platform }: { platform: Platform }) {
  const [name, setName] = useState("");
  const [parent, setParent] = useState("");
  const [readme, setReadme] = useState(true);
  const [gitignore, setGitignore] = useState("");
  const [license, setLicense] = useState("");
  const [author, setAuthor] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PlatformError | null>(null);
  const copy = t.create;
  const close = () => !busy && useApp.getState().showDialog(null);
  const valid = isValidDirectoryName(name);

  async function chooseFolder() {
    try {
      const next = await platform.system.pickFolder();
      if (next) setParent(next);
    } catch (failure) {
      setError(toPlatformError(failure));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const path = await createProject(platform, {
        parent,
        name,
        readme,
        gitignore,
        license,
        author,
      });
      useApp.getState().showDialog(null);
      await useApp.getState().openRepository(path);
    } catch (failure) {
      setError(toPlatformError(failure));
      setBusy(false);
    }
  }

  const select = (
    label: string,
    value: string,
    onChange: (value: string) => void,
    options: string[],
  ) => (
    <label className="flex flex-col gap-1 text-label-md">
      {label}
      <select
        className={input}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{copy.none}</option>
        {options.map((option) => (
          <option key={option}>{option}</option>
        ))}
      </select>
    </label>
  );

  return (
    <Dialog title={copy.title} description={copy.body} onClose={close}>
      <FirstRunIdentity
        system={platform.system}
        onReady={(identity) => setAuthor(identity.name)}
      />
      <form className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
        <label className="flex flex-col gap-1 text-label-md">
          {copy.name}
          <input
            type="text"
            className={input}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {name !== "" && !valid && (
          <p className="text-body-sm text-error">{t.clone.badName}</p>
        )}
        <div className="flex items-end gap-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-label-md">{copy.where}</span>
            <span
              dir="ltr"
              className="truncate rounded-sm border border-outline-variant bg-surface-lowest px-3 py-2 font-mono text-mono-sm"
            >
              {parent ? displayPath(parent) : t.clone.noFolder}
            </span>
          </div>
          <Button size="lg" onClick={() => void chooseFolder()}>
            <FolderOpen className="size-4" aria-hidden />
            {t.clone.choose}
          </Button>
        </div>
        <label className="flex items-center gap-2 text-body-md">
          <input
            type="checkbox"
            checked={readme}
            onChange={(event) => setReadme(event.target.checked)}
          />
          {copy.readme}
        </label>
        {select(copy.gitignore, gitignore, setGitignore, Object.keys(GITIGNORE))}
        {select(copy.license, license, setLicense, Object.keys(LICENSES))}
        <InlineError error={error} />
        <div className="flex justify-end gap-2">
          <Button size="lg" onClick={close}>
            {t.common.cancel}
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            disabled={busy || !valid || !parent || !author}
          >
            {copy.submit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
