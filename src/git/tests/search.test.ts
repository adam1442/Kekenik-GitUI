import { expect, it } from "vitest";
import { containsPathspec, searchHistory } from "../search";
import { temporaryRepositories } from "./helpers";

const temp = temporaryRepositories();

it("finds commits by message, author, hash and file name", async () => {
  const t = temp.create();
  const first = t.commit("Add the Parser [v1]", { "src/Lexer.ts": "1" });
  const second = t.commit("docs", { "README.md": "2" });
  const find = async (query: string) =>
    (await searchHistory(t.repo, query)).hits.map((h) => [h.commit.oid, h.matches]);

  expect(await find("parser [v1]")).toEqual([[first, ["message"]]]);
  expect(await find("lexer")).toEqual([[first, ["file"]]]);
  expect(await find("readme.MD")).toEqual([[second, ["file"]]]);
  expect(await find(first.slice(0, 8))).toEqual([[first, ["hash"]]]);
  const author = t.git("log", "-1", "--format=%ae").trim();
  expect((await find(author)).map((h) => h[0]).sort()).toEqual([first, second].sort());
  expect(await find("--all")).toEqual([]);
  expect(await find("nothing like this")).toEqual([]);
});

it("escapes pattern characters in file names", () => {
  expect(containsPathspec("a*[1]")).toBe("*[aA]\\*\\[1\\]*");
});
