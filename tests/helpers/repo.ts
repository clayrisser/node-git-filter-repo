import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const scratchRoot = process.env.TEST_SCRATCH || path.resolve(__dirname, "..", "..", ".tmp");

const created: string[] = [];

export function git(cwd: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "Fixture Author",
      GIT_AUTHOR_EMAIL: "author@fixture.test",
      GIT_COMMITTER_NAME: "Fixture Committer",
      GIT_COMMITTER_EMAIL: "committer@fixture.test",
    },
  }).trim();
}

export function createRepo(prefix = "repo"): string {
  fs.mkdirSync(scratchRoot, { recursive: true });
  const repo = fs.mkdtempSync(path.join(scratchRoot, `${prefix}-`));
  created.push(repo);
  git(repo, ["init", "--quiet", "--initial-branch", "main"]);
  git(repo, ["config", "user.name", "Fixture Author"]);
  git(repo, ["config", "user.email", "author@fixture.test"]);
  return repo;
}

export interface CommitOptions {
  date?: string;
  authorName?: string;
  authorEmail?: string;
}

export function writeCommit(
  repo: string,
  files: Record<string, string>,
  message: string,
  options: CommitOptions = {},
): string {
  for (const [name, content] of Object.entries(files)) {
    const target = path.join(repo, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content);
  }
  git(repo, ["add", "--all"]);
  const date = options.date || "2021-01-01T00:00:00+0000";
  execFileSync("git", ["commit", "--quiet", "-m", message], {
    cwd: repo,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: options.authorName || "Fixture Author",
      GIT_AUTHOR_EMAIL: options.authorEmail || "author@fixture.test",
      GIT_AUTHOR_DATE: date,
      GIT_COMMITTER_NAME: "Fixture Committer",
      GIT_COMMITTER_EMAIL: "committer@fixture.test",
      GIT_COMMITTER_DATE: date,
    },
  });
  return git(repo, ["rev-parse", "HEAD"]);
}

export function log(repo: string, format: string, ref = "HEAD"): string[] {
  const out = git(repo, ["log", "--reverse", `--format=${format}`, ref]);
  return out.length ? out.split("\n") : [];
}

export function cleanupRepos() {
  while (created.length) {
    const repo = created.pop() as string;
    fs.rmSync(repo, { recursive: true, force: true });
  }
}

export { scratchRoot };
