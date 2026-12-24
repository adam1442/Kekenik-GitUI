import { CircleHelp, Eye, EyeOff, KeyRound, ShieldCheck } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { InlineError } from "@/components/ErrorNotice";
import { Button } from "@/components/ui/button";
import { input } from "@/features/settings/card";
import { t } from "@/i18n/en";
import type { Platform, TokenMode } from "@/platform/types";
import { useGitHub } from "@/stores/github";

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

function TokenHelp() {
  const copy = t.signIn;
  return (
    <div className="rounded-sm border border-outline-variant bg-surface-container p-3">
      <h3 className="flex items-center gap-2 text-title-md">
        <CircleHelp className="size-4 text-primary" aria-hidden />
        {copy.helpTitle}
      </h3>
      <ol className="mt-2 flex list-decimal flex-col gap-2 ps-5 text-body-sm text-on-surface-variant">
        {copy.steps.map((step, index) => (
          <li key={step}>
            {step}
            {index === 0 && (
              <span className="mt-1 flex flex-wrap items-center gap-2">
                <code className="font-mono text-mono-sm break-all text-primary select-text">
                  {copy.helpUrl}
                </code>
                <Button
                  onClick={() =>
                    void navigator.clipboard
                      ?.writeText(copy.helpUrl)
                      .then(() => toast.success(copy.copied))
                  }
                >
                  {copy.copy}
                </Button>
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Sign in with a token, see who is signed in, sign out. */
export function GitHubAccount({ platform }: { platform: Platform }) {
  const { status, user, busy, error } = useGitHub();
  const [token, setToken] = useState("");
  const [visible, setVisible] = useState(false);
  const [passphrase, setPassphrase] = useState("");
  const [chosen, setChosen] = useState<TokenMode | null>(null);
  const copy = t.signIn;

  useEffect(() => {
    void (async () => {
      const github = useGitHub.getState();
      await github.readStatus(platform);
      const current = useGitHub.getState();
      if (current.status?.mode && !current.status.locked && !current.user) {
        await current.verify(platform);
      }
    })();
  }, [platform]);

  if (!status) return <InlineError error={error} />;
  const mode = chosen ?? (status.dpapiAvailable ? "dpapi" : "passphrase");
  const modes: TokenMode[] = status.dpapiAvailable
    ? ["dpapi", "passphrase", "memory"]
    : ["passphrase", "memory"];
  const signedOut = status.mode === null && !status.unreadable;
  const needsPassphrase = status.locked || (signedOut && mode === "passphrase");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const github = useGitHub.getState();
    if (status?.locked) await github.unlock(platform, passphrase);
    else await github.signIn(platform, token, mode, passphrase);
    if (!useGitHub.getState().error) {
      setToken("");
      setPassphrase("");
    }
  }

  const passphraseField = (
    <label className="flex flex-col gap-1 text-label-md">
      {t.account.passphrase}
      <input
        type="password"
        autoComplete="off"
        className={input}
        value={passphrase}
        onChange={(event) => setPassphrase(event.target.value)}
      />
    </label>
  );

  return (
    <div className="flex flex-col gap-3">
      {user && (
        <div className="flex items-center gap-3 rounded-sm border border-git-added/50 bg-surface-container p-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary-container text-label-md text-on-secondary-container">
            {initials(user.name ?? user.login)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-label-md">
              {user.name ?? user.login}
            </span>
            <span className="block truncate font-mono text-mono-sm text-git-added">
              @{user.login}
            </span>
          </span>
          <span className="rounded-full bg-secondary-container px-2 text-label-sm leading-5 text-on-secondary-container">
            {copy.connected}
          </span>
        </div>
      )}
      <InlineError error={error} />
      {status.unreadable && <p className="text-body-md">{t.account.unreadable}</p>}
      {!status.unreadable && (signedOut || status.locked) && (
        <form className="flex flex-col gap-3" onSubmit={(event) => void submit(event)}>
          {status.locked ? (
            <p className="text-body-md">{t.account.locked}</p>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-label-md">
                {t.account.token}
                <span className="flex items-center gap-1">
                  <input
                    type={visible ? "text" : "password"}
                    autoComplete="off"
                    spellCheck={false}
                    dir="ltr"
                    className={input}
                    value={token}
                    onChange={(event) => setToken(event.target.value)}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={visible ? copy.hide : copy.show}
                    onClick={() => setVisible(!visible)}
                  >
                    {visible ? (
                      <EyeOff className="size-4" aria-hidden />
                    ) : (
                      <Eye className="size-4" aria-hidden />
                    )}
                  </Button>
                </span>
              </label>
              <p className="text-body-sm text-on-surface-variant">{copy.stored}</p>
              <fieldset className="flex flex-col gap-2">
                <legend className="text-label-md">{t.account.storage}</legend>
                {modes.map((id) => (
                  <label key={id} className="flex items-start gap-2 text-body-md">
                    <input
                      type="radio"
                      name="token-mode"
                      className="mt-1"
                      checked={mode === id}
                      onChange={() => setChosen(id)}
                    />
                    <span>
                      {t.account.modes[id].label}
                      <span className="block text-body-sm text-on-surface-variant">
                        {t.account.modes[id].hint}
                      </span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </>
          )}
          {needsPassphrase && passphraseField}
          <Button
            type="submit"
            size="lg"
            variant="primary"
            title={copy.verifyHint}
            disabled={busy || (status.locked ? !passphrase : !token.trim())}
          >
            <KeyRound className="size-4" aria-hidden />
            {status.locked ? t.account.unlock : copy.verify}
          </Button>
        </form>
      )}
      {status.mode && !status.locked && (
        <Button
          size="lg"
          disabled={busy}
          onClick={() => void useGitHub.getState().verify(platform)}
        >
          <ShieldCheck className="size-4 text-git-added" aria-hidden />
          {copy.refresh}
        </Button>
      )}
      {(status.mode || status.unreadable) && (
        <Button
          title={copy.signOutHint}
          disabled={busy}
          className="self-start"
          onClick={() => void useGitHub.getState().signOut(platform)}
        >
          {copy.signOut}
        </Button>
      )}
      {signedOut && <TokenHelp />}
    </div>
  );
}
