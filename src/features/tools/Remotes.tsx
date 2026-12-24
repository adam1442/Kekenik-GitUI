/** Add, change, rename and remove server addresses. */
import { useState } from "react";
import { notify } from "@/components/toasts";
import { Button } from "@/components/ui/button";
import { perform } from "@/features/changes/operations";
import {
  addRemote,
  isValidRemoteUrl,
  listRemotes,
  removeRemote,
  renameRemote,
  setRemoteUrl,
  type Remote,
} from "@/git";
import { t } from "@/i18n/en";
import { askToConfirm } from "@/stores/confirm";
import { card, Field, field, Note, Status, useLoad } from "./shared";

const words = t.tools.remotes;

export function Remotes() {
  const remotes = useLoad(listRemotes, []);
  return (
    <div className="flex flex-col gap-4">
      <Note>{words.explain}</Note>
      <Status state={remotes} />
      {remotes.data?.map((remote) => (
        <Form
          key={`${remote.name} ${remote.url}`}
          remote={remote}
          onDone={remotes.reload}
        />
      ))}
      <Form
        key={`new ${remotes.data?.length}`}
        first={remotes.data?.length === 0}
        onDone={remotes.reload}
      />
      <section className={card}>
        <h2 className="text-label-lg">{words.sshTitle}</h2>
        <p className="text-body-sm text-on-surface-variant select-text">{words.ssh}</p>
      </section>
    </div>
  );
}

function Form({
  remote,
  first,
  onDone,
}: {
  remote?: Remote;
  first?: boolean;
  onDone: () => void;
}) {
  const [name, setName] = useState(remote?.name);
  const [url, setUrl] = useState(remote?.url ?? "");
  const shown = name ?? (first ? "origin" : "");
  const address = url.trim();
  const valid = isValidRemoteUrl(address);
  const changed = !remote || shown !== remote.name || address !== remote.url;

  const save = () =>
    void perform(async (repo) => {
      if (!remote) {
        await addRemote(repo, shown.trim(), address);
      } else {
        if (address !== remote.url) await setRemoteUrl(repo, remote.name, address);
        if (shown !== remote.name) await renameRemote(repo, remote.name, shown.trim());
      }
      notify({ kind: "success", title: words.saved });
    }).then(onDone);

  const remove = ({ name, url }: Remote) =>
    askToConfirm({
      title: words.removeTitle(name),
      description: `${words.removeBody} ${url}`,
      confirm: words.removeConfirm,
      danger: true,
      onConfirm: () =>
        void perform(async (repo) => {
          await removeRemote(repo, name);
          notify({
            kind: "success",
            title: words.removed,
            actions: [
              {
                label: words.restore,
                run: () => void perform((r) => addRemote(r, name, url)).then(onDone),
              },
            ],
          });
        }).then(onDone),
    });

  return (
    <form
      className={`${card} flex flex-col gap-2`}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="flex items-end gap-2">
        <div className="w-40">
          <Field label={words.name}>
            <input
              className={field}
              value={shown}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
        </div>
        <Field label={words.url}>
          <input
            dir="ltr"
            className={field}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </Field>
      </div>
      {address && !valid && <Note warn>{words.invalid}</Note>}
      <div className="flex gap-2">
        <Button
          type="submit"
          variant="primary"
          disabled={!valid || !shown.trim() || !changed}
        >
          {remote ? words.save : words.add}
        </Button>
        {remote && <Button onClick={() => remove(remote)}>{words.remove}</Button>}
      </div>
    </form>
  );
}
