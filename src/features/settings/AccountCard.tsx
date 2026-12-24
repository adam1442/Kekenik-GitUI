import { KeyRound } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n/en";
import type { System, TokenMode, TokenStatus } from "@/platform/types";
import { toPlatformError, useApp } from "@/stores/app";
import { card, input } from "./card";

export function AccountCard({ system }: { system: System }) {
  const [status, setStatus] = useState<TokenStatus | null>(null);
  const [token, setToken] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [chosen, setChosen] = useState<TokenMode | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    system.token.status().then(setStatus, (error) => {
      useApp.setState({ error: toPlatformError(error) });
    });
  }, [system]);

  if (!status) return null;
  const mode = chosen ?? (status.dpapiAvailable ? "dpapi" : "passphrase");
  const modes: TokenMode[] = status.dpapiAvailable
    ? ["dpapi", "passphrase", "memory"]
    : ["passphrase", "memory"];
  const stored = status.mode !== null;

  async function act(action: () => Promise<TokenStatus>) {
    setBusy(true);
    useApp.getState().clearError();
    try {
      setStatus(await action());
      setToken("");
      setPassphrase("");
    } catch (error) {
      useApp.setState({ error: toPlatformError(error) });
    }
    setBusy(false);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void act(() =>
      status?.locked
        ? system.token.unlock(passphrase)
        : system.token.save(token, mode, passphrase),
    );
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
    <section className={card}>
      <h2 className="flex items-center gap-2 text-headline-md">
        <KeyRound className="size-4 text-primary" aria-hidden />
        {t.account.title}
      </h2>
      <p className="text-body-sm text-on-surface-variant">{t.account.body}</p>
      <form className="mt-3 flex flex-col gap-3" onSubmit={submit}>
        {status.unreadable ? (
          <p className="text-body-md">{t.account.unreadable}</p>
        ) : status.locked ? (
          <>
            <p className="text-body-md">{t.account.locked}</p>
            {passphraseField}
            <Button type="submit" disabled={busy || !passphrase} className="self-start">
              {t.account.unlock}
            </Button>
          </>
        ) : status.mode ? (
          <p className="text-body-md">
            {t.account.active} {t.account.modes[status.mode].hint}
          </p>
        ) : (
          <>
            <label className="flex flex-col gap-1 text-label-md">
              {t.account.token}
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                className={input}
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
            </label>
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
            {mode === "passphrase" && passphraseField}
            <Button type="submit" disabled={busy || !token} className="self-start">
              {t.account.save}
            </Button>
          </>
        )}
        {(stored || status.unreadable) && (
          <Button
            type="button"
            disabled={busy}
            className="self-start"
            onClick={() => void act(() => system.token.forget())}
          >
            {t.account.remove}
          </Button>
        )}
      </form>
    </section>
  );
}
