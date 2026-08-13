/* Consumer-side smoke test: install the published tarball on a PEP 668 host,
 * then drive a real filter-repo pass through a javascript commit callback. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const pkg = require("git-filter-repo");
const { GitFilterRepo } = pkg;

// Both spellings must keep working: `.default` is what 0.0.x published, and
// the named export is what the README now documents.
assert.equal(typeof GitFilterRepo, "function");
assert.equal(pkg.default, GitFilterRepo);

const env = {
  ...process.env,
  GIT_AUTHOR_NAME: "Fixture Author",
  GIT_AUTHOR_EMAIL: "author@fixture.test",
  GIT_AUTHOR_DATE: "2021-01-01T00:00:00+0000",
  GIT_COMMITTER_NAME: "Fixture Committer",
  GIT_COMMITTER_EMAIL: "committer@fixture.test",
  GIT_COMMITTER_DATE: "2021-01-01T00:00:00+0000",
};

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", env }).trim();
}

async function main() {
  const repo = fs.mkdtempSync(path.join(os.tmpdir(), "verify-"));
  git(repo, ["init", "--quiet", "--initial-branch", "main"]);
  for (const name of ["first", "second", "third"]) {
    fs.writeFileSync(path.join(repo, `${name}.txt`), name);
    git(repo, ["add", "--all"]);
    git(repo, ["commit", "--quiet", "-m", name]);
  }

  assert.deepEqual(git(repo, ["log", "--reverse", "--format=%s"]).split("\n"), [
    "first",
    "second",
    "third",
  ]);

  const gitFilterRepo = new GitFilterRepo(repo, { pipe: false });
  await gitFilterRepo.commitCallback((commit) => ({
    ...commit,
    authorName: "Rewritten Author",
    authorEmail: "rewritten@example.com",
    message: `chore: ${commit.message.trim()}\n`,
  }));

  assert.deepEqual(git(repo, ["log", "--reverse", "--format=%s"]).split("\n"), [
    "chore: first",
    "chore: second",
    "chore: third",
  ]);
  assert.deepEqual(
    [...new Set(git(repo, ["log", "--format=%an <%ae>"]).split("\n"))],
    ["Rewritten Author <rewritten@example.com>"],
  );

  await gitFilterRepo.invertPaths(["second.txt"]);
  const remaining = new Set(
    git(repo, ["log", "--all", "--pretty=format:", "--name-only"]).split("\n").filter(Boolean),
  );
  assert.ok(!remaining.has("second.txt"), "second.txt survived the purge");
  assert.ok(remaining.has("first.txt"), "first.txt was lost");

  fs.rmSync(repo, { recursive: true, force: true });
  console.log("OK cjs consumer rewrote history on an externally managed host");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
