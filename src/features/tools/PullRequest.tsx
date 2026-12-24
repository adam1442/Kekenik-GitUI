/** Create a pull request on GitHub and follow its checks. */
import { CircleCheck, CircleDashed, CircleMinus, CircleX } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { errorCopy } from "@/components/ErrorNotice";
import { notify } from "@/components/toasts";
import { Button } from "@/components/ui/button";
import { pushChanges } from "@/features/sync/operations";
import { listRemotes, log, messageOf, type Remote } from "@/git";
import {
  createPullRequest,
  githubSlug,
  listChecks,
  listPullRequests,
  type Check,
  type PullRequest,
} from "@/github/api";
import { t } from "@/i18n/en";
import { toPlatformError, useApp } from "@/stores/app";
import { card, Field, field, Note, Select, Status, useLoad } from "./shared";

const words = t.tools.pr;

type Slug = { owner: string; name: string };

/** Errors from GitHub carry their own code and explanation. */
function report(error: unknown) {
  const { code } = toPlatformError(error);
  const copy = errorCopy((error as { code?: string }).code ?? code);
  notify({ kind: "error", title: copy.title, body: copy.fix });
}

export function PullRequests() {
  const repository = useApp((s) => s.repository)!;
  const remotes = useLoad(listRemotes, []);
  const github =
    remotes.data?.find((r: Remote) => r.name === "origin" && githubSlug(r.url)) ??
    remotes.data?.find((r: Remote) => githubSlug(r.url));
  if (!remotes.data) return <Status state={remotes} />;
  if (!github) return <Note>{words.notGitHub}</Note>;
  if (!repository.branch) return <Note>{words.noBranch}</Note>;
  // The branch may have another name on the server.
  const prefix = `${github.name}/`;
  const head = repository.upstream?.startsWith(prefix)
    ? repository.upstream.slice(prefix.length)
    : repository.branch;
  return (
    <ForBranch
      key={head}
      slug={githubSlug(github.url)!}
      remote={github.name}
      head={head}
    />
  );
}

function ForBranch({ slug, remote, head }: { slug: Slug; remote: string; head: string }) {
  const repository = useApp((s) => s.repository)!;
  const transport = useApp((s) => s.platform!.github);
  const pulls = useLoad(() => listPullRequests(transport, slug), [slug, head]);
  const existing = pulls.data?.find((p) => p.head === `${slug.owner}:${head}`);
  const unpushed = !repository.upstream || repository.ahead > 0;
  return (
    <div className="flex flex-col gap-3">
      <Note>{words.explain(head)}</Note>
      {unpushed && (
        <div className="flex items-center gap-3">
          <Note warn>{words.push}</Note>
          <Button onClick={() => void pushChanges()}>{words.pushAction}</Button>
        </div>
      )}
      <Status state={pulls} />
      {existing && <Existing slug={slug} pull={existing} />}
      {pulls.data && !existing && (
        <Create
          slug={slug}
          remote={remote}
          head={head}
          disabled={!repository.upstream}
          onCreated={pulls.reload}
        />
      )}
    </div>
  );
}

function Create({
  slug,
  remote,
  head,
  disabled,
  onCreated,
}: {
  slug: Slug;
  remote: string;
  head: string;
  disabled: boolean;
  onCreated: () => void;
}) {
  const branches = useApp((s) => s.repository!.branches);
  const transport = useApp((s) => s.platform!.github);
  const [base, setBase] = useState(
    ["main", "master", "develop"].find((n) => n !== head && branches.includes(n)) ?? "",
  );
  const [title, setTitle] = useState<string | null>(null);
  const [body, setBody] = useState<string | null>(null);
  const [draft, setDraft] = useState(false);
  const [busy, setBusy] = useState(false);
  const commits = useLoad(
    async (repo) => {
      // Compare with the server's copy of the base when there is one.
      for (const from of [`refs/remotes/${remote}/${base}`, `refs/heads/${base}`]) {
        try {
          return (await log(repo, { revisions: [`${from}..HEAD`], limit: 100 })).commits;
        } catch {
          // Not known here; try the next one.
        }
      }
      return [];
    },
    base ? [base] : null,
  );
  const only = commits.data?.length === 1 ? commits.data[0] : undefined;
  const shownTitle = title ?? (only ? only.subject : head.replace(/[-_/]+/g, " "));
  const shownBody =
    body ??
    (only
      ? only.body.trim()
      : (commits.data ?? []).map((c) => `- ${messageOf(c).split("\n")[0]}`).join("\n"));

  const submit = async () => {
    setBusy(true);
    try {
      await createPullRequest(transport, slug, {
        title: shownTitle.trim(),
        head,
        base,
        body: shownBody,
        draft,
      });
      notify({ kind: "success", title: words.created });
      onCreated();
    } catch (error) {
      report(error);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className={`${card} flex flex-col gap-3`}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Select
        label={words.base}
        value={base}
        onChange={setBase}
        options={branches.filter((n) => n !== head).map((n) => ({ value: n, label: n }))}
      />
      {commits.data && <p>{words.commits(commits.data.length)}</p>}
      <Field label={words.title}>
        <input
          dir="auto"
          className={field}
          value={shownTitle}
          onChange={(e) => setTitle(e.target.value)}
        />
      </Field>
      <Field label={words.body}>
        <textarea
          dir="auto"
          rows={6}
          className={field}
          value={shownBody}
          onChange={(e) => setBody(e.target.value)}
        />
      </Field>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={draft} onChange={() => setDraft(!draft)} />
        {words.draft}
      </label>
      <Button
        type="submit"
        size="lg"
        variant="primary"
        className="self-start"
        disabled={disabled || busy || !base || !shownTitle.trim()}
      >
        {words.create}
      </Button>
    </form>
  );
}

const ICONS = {
  passed: [CircleCheck, "text-git-added"],
  failed: [CircleX, "text-error"],
  running: [CircleDashed, "text-primary"],
  skipped: [CircleMinus, "text-on-surface-variant"],
} as const;

function WebButtons({ url }: { url: string }) {
  const system = useApp((s) => s.platform!.system);
  if (!url.startsWith("https://")) return null;
  return (
    <span className="flex gap-2">
      {url.startsWith("https://github.com/") && (
        <Button onClick={() => void system.openWeb(url).catch(report)}>
          {words.open}
        </Button>
      )}
      <Button
        variant="ghost"
        onClick={() =>
          void navigator.clipboard
            .writeText(url)
            .then(() => toast.success(t.inspector.copied))
        }
      >
        {words.copy}
      </Button>
    </span>
  );
}

function Existing({ slug, pull }: { slug: Slug; pull: PullRequest }) {
  const transport = useApp((s) => s.platform!.github);
  const checks = useLoad(() => listChecks(transport, slug, pull.headSha), [pull.headSha]);
  return (
    <section className={`${card} flex flex-col gap-3`} aria-label={words.existing}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-headline-md" dir="auto">
          #{pull.number} {pull.title}
        </h2>
        <WebButtons url={pull.url} />
      </div>
      <div className="flex items-center justify-between">
        <h3 className="text-label-lg">{words.checks}</h3>
        <Button onClick={checks.reload}>{words.refresh}</Button>
      </div>
      <Status state={checks} />
      {checks.data?.length === 0 && <p>{words.noChecks}</p>}
      <ul className="flex flex-col gap-1">
        {checks.data?.map((check: Check, index) => {
          const [Icon, color] = ICONS[check.state];
          return (
            <li key={`${check.name} ${index}`} className="flex items-center gap-2">
              <Icon className={`size-4 ${color}`} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{check.name}</span>
              <span className="text-body-sm">{words.states[check.state]}</span>
              <WebButtons url={check.url} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
