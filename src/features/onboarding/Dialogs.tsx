import { Download, FolderGit2, FolderOpen, FolderPlus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { input } from "@/features/settings/card";
import { displayPath } from "@/git/bytes";
import { repositoryName } from "@/git/workflows";
import { t } from "@/i18n/en";
import type { Platform } from "@/platform/types";
import { useApp } from "@/stores/app";
import { CreateDialog } from "./CreateDialog";
import { PublishDialog } from "./PublishDialog";

const close = () => useApp.getState().showDialog(null);

function Switcher() {
  const recent = useApp((s) => s.recent);
  const [query, setQuery] = useState("");
  const app = useApp.getState();
  const needle = query.trim().toLowerCase();
  const found = recent.filter((path) => path.toLowerCase().includes(needle));
  const then = (action: () => void) => () => {
    close();
    action();
  };
  return (
    <Dialog title={t.switcher.title} onClose={close}>
      <input
        type="search"
        autoFocus
        className={input}
        aria-label={t.switcher.search}
        placeholder={t.switcher.search}
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul className="max-h-72 shrink-0 overflow-y-auto">
        {found.map((path) => (
          <li key={path} className="flex items-center gap-1">
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-3 rounded-sm px-3 py-2 text-start hover:bg-surface-highest"
              onClick={then(() => void app.openRepository(path))}
            >
              <FolderGit2 className="size-4 shrink-0 text-primary" aria-hidden />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-label-md">{repositoryName(path)}</span>
                <span
                  dir="ltr"
                  className="truncate font-mono text-mono-sm text-on-surface-variant"
                >
                  {displayPath(path)}
                </span>
              </span>
            </button>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t.switcher.remove(repositoryName(path))}
              title={t.switcher.removeHint}
              onClick={() => void app.forgetRepository(path)}
            >
              <X className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      {found.length === 0 && (
        <p className="text-body-sm text-on-surface-variant">{t.switcher.empty}</p>
      )}
      <p className="text-body-sm text-on-surface-variant">{t.switcher.removeHint}</p>
      <div className="flex flex-wrap gap-2 border-t border-outline-variant pt-3">
        <Button
          title={t.titleBar.openFolderHint}
          onClick={then(() => void app.pickRepository())}
        >
          <FolderOpen className="size-4" aria-hidden />
          {t.titleBar.openFolder}
        </Button>
        <Button
          title={t.titleBar.cloneHint}
          onClick={then(() => app.showScreen("clone"))}
        >
          <Download className="size-4" aria-hidden />
          {t.titleBar.clone}
        </Button>
        <Button
          title={t.titleBar.createHint}
          onClick={() => app.showDialog({ kind: "create" })}
        >
          <FolderPlus className="size-4" aria-hidden />
          {t.titleBar.create}
        </Button>
      </div>
    </Dialog>
  );
}

export function Dialogs({ platform }: { platform: Platform }) {
  const dialog = useApp((s) => s.dialog);
  if (!dialog) return null;
  if (dialog.kind === "switcher") return <Switcher />;
  if (dialog.kind === "create") return <CreateDialog platform={platform} />;
  if (dialog.kind === "publish") return <PublishDialog platform={platform} />;
  if (dialog.kind === "init") {
    return (
      <Dialog title={t.init.title} description={t.init.body} onClose={close}>
        <p dir="ltr" className="font-mono text-mono-sm break-all">
          {displayPath(dialog.folder)}
        </p>
        <div className="flex justify-end gap-2">
          <Button size="lg" onClick={close}>
            {t.common.cancel}
          </Button>
          <Button
            variant="primary"
            size="lg"
            onClick={() => {
              close();
              void useApp.getState().initialize(dialog.folder);
            }}
          >
            {t.init.confirm}
          </Button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog title={t.trust.title} description={t.trust.body} onClose={close}>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          size="lg"
          onClick={() => {
            close();
            void useApp.getState().setTrust(true);
          }}
        >
          {t.trust.trust}
        </Button>
        <Button autoFocus variant="primary" size="lg" onClick={close}>
          {t.trust.keep}
        </Button>
      </div>
    </Dialog>
  );
}
