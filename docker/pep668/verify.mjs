/* The package ships CommonJS, so confirm the named exports node's ESM loader
 * synthesises for it are the ones the README tells ESM users to import. */
import assert from "node:assert/strict";
import { GitFilterRepo, gitDate, PathType } from "git-filter-repo";

assert.equal(typeof GitFilterRepo, "function");
assert.equal(typeof gitDate.dateFromGitDate, "function");
assert.deepEqual(gitDate.dateFromGitDate("1609459200 +0530"), [1609459200, 19800]);
assert.equal(PathType.Glob, "glob");

const instance = new GitFilterRepo(process.cwd(), { pipe: false });
assert.equal(await instance.installed(), true);

console.log("OK esm consumer resolved the package and its vendored script");
