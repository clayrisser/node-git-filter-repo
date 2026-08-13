import path from "node:path";
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";

const require = createRequire(__filename);
const entry = path.resolve(__dirname, "..", "..", "lib", "index.js");

describe("built commonjs entry point", () => {
  const pkg = require(entry);

  it("exposes the class as a named export and as the legacy default", () => {
    expect(typeof pkg.GitFilterRepo).toBe("function");
    expect(pkg.default).toBe(pkg.GitFilterRepo);
  });

  it("re-exports the helper surface consumers depend on", () => {
    expect(typeof pkg.Git).toBe("function");
    expect(typeof pkg.Socket).toBe("function");
    expect(typeof pkg.GitDate).toBe("function");
    expect(typeof pkg.gitDate.dateFromGitDate).toBe("function");
    expect(pkg.PathType.Glob).toBe("glob");
  });

  it("ships the vendored git-filter-repo script alongside the build", () => {
    expect(pkg.vendoredScriptPath).toContain(
      path.join("vendor", "git-filter-repo", "git_filter_repo.py"),
    );
    expect(pkg.resolveFilterRepoScript()).toBe(pkg.vendoredScriptPath);
  });
});
