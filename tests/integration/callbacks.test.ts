import { afterAll, describe, expect, it } from "vitest";
import GitFilterRepo, { Commit, PathType } from "../../src/gitFilterRepo";
import { cleanupRepos, createRepo, git, log, writeCommit } from "../helpers/repo";

afterAll(cleanupRepos);

function filterRepo(repo: string) {
  return new GitFilterRepo(repo, { pipe: false });
}

function touchedPaths(repo: string): string[] {
  const out = git(repo, ["log", "--all", "--pretty=format:", "--name-only"]);
  return [...new Set(out.split("\n").filter(Boolean))].toSorted();
}

describe("commit callback against a real repository", () => {
  it("rewrites author and committer identity across all history", async () => {
    const repo = createRepo("commit-identity");
    writeCommit(repo, { "a.txt": "a" }, "first");
    writeCommit(repo, { "b.txt": "b" }, "second");
    writeCommit(repo, { "c.txt": "c" }, "third");

    expect(log(repo, "%an <%ae>")).toEqual([
      "Fixture Author <author@fixture.test>",
      "Fixture Author <author@fixture.test>",
      "Fixture Author <author@fixture.test>",
    ]);

    const seen: string[] = [];
    await filterRepo(repo).commitCallback((commit: Commit) => {
      seen.push(commit.message.trim());
      return {
        ...commit,
        authorName: "Rewritten Author",
        authorEmail: "rewritten@example.com",
        committerName: "Rewritten Committer",
        committerEmail: "rewritten@example.com",
      };
    });

    expect(seen).toEqual(["first", "second", "third"]);
    expect(log(repo, "%an <%ae>")).toEqual([
      "Rewritten Author <rewritten@example.com>",
      "Rewritten Author <rewritten@example.com>",
      "Rewritten Author <rewritten@example.com>",
    ]);
    expect(log(repo, "%cn <%ce>")).toEqual([
      "Rewritten Committer <rewritten@example.com>",
      "Rewritten Committer <rewritten@example.com>",
      "Rewritten Committer <rewritten@example.com>",
    ]);
    expect(log(repo, "%s")).toEqual(["first", "second", "third"]);
  });

  it("rewrites commit timestamps and preserves the timezone offset", async () => {
    const repo = createRepo("commit-dates");
    writeCommit(repo, { "a.txt": "a" }, "first", {
      date: "2021-01-01T00:00:00+0000",
    });
    writeCommit(repo, { "b.txt": "b" }, "second", {
      date: "2021-01-02T00:00:00+0000",
    });

    await filterRepo(repo).commitCallback((commit: Commit) => ({
      ...commit,
      authorDate: [commit.authorDate[0] + 86400, 5 * 3600 + 30 * 60],
      committerDate: [commit.committerDate[0] + 86400, 5 * 3600 + 30 * 60],
    }));

    expect(log(repo, "%ad")).toEqual([
      "Sat Jan 2 05:30:00 2021 +0530",
      "Sun Jan 3 05:30:00 2021 +0530",
    ]);
  });

  it("leaves history untouched when the callback returns the commit as-is", async () => {
    const repo = createRepo("commit-noop");
    writeCommit(repo, { "a.txt": "a" }, "first");
    writeCommit(repo, { "b.txt": "b" }, "second");
    const before = log(repo, "%H");

    await filterRepo(repo).commitCallback((commit: Commit) => commit);

    expect(log(repo, "%H")).toEqual(before);
  });
});

describe("scalar callbacks against a real repository", () => {
  it("rewrites every commit message", async () => {
    const repo = createRepo("message");
    writeCommit(repo, { "a.txt": "a" }, "add a");
    writeCommit(repo, { "b.txt": "b" }, "add b");

    await filterRepo(repo).messageCallback((message: string) => `chore: ${message.trim()}\n`);

    expect(log(repo, "%s")).toEqual(["chore: add a", "chore: add b"]);
  });

  it("rewrites author and committer email addresses", async () => {
    const repo = createRepo("email");
    writeCommit(repo, { "a.txt": "a" }, "first");

    await filterRepo(repo).emailCallback((email: string) =>
      email.replace("@fixture.test", "@example.com"),
    );

    expect(log(repo, "%ae")).toEqual(["author@example.com"]);
    expect(log(repo, "%ce")).toEqual(["committer@example.com"]);
  });

  it("renames files across all of history", async () => {
    const repo = createRepo("filename");
    writeCommit(repo, { "src/old.txt": "one" }, "first");
    writeCommit(repo, { "src/old.txt": "two" }, "second");

    await filterRepo(repo).filenameCallback((filename: string) =>
      filename.replace("src/old.txt", "src/new.txt"),
    );

    expect(git(repo, ["ls-files"])).toBe("src/new.txt");
    expect(touchedPaths(repo)).toEqual(["src/new.txt"]);
  });
});

describe("invertPaths against a real repository", () => {
  it("removes a file from every commit that ever contained it", async () => {
    const repo = createRepo("invert");
    writeCommit(repo, { "keep.txt": "keep", "secret.env": "TOKEN=1" }, "first");
    writeCommit(repo, { "secret.env": "TOKEN=2" }, "second");
    writeCommit(repo, { "keep.txt": "keep more" }, "third");

    expect(touchedPaths(repo)).toEqual(["keep.txt", "secret.env"]);

    await filterRepo(repo).invertPaths(["secret.env"]);

    expect(touchedPaths(repo)).toEqual(["keep.txt"]);
  });

  it("removes files matched by a glob", async () => {
    const repo = createRepo("invert-glob");
    writeCommit(repo, { "a.key": "k", "a.txt": "t" }, "first");
    writeCommit(repo, { "b.key": "k" }, "second");

    await filterRepo(repo).invertPaths([{ type: PathType.Glob, value: "*.key" }]);

    expect(touchedPaths(repo)).toEqual(["a.txt"]);
  });
});
