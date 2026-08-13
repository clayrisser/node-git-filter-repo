import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { resolveFilterRepoScript, resolvePython, vendoredScriptPath } from "../../src/python";

describe("runtime resolution", () => {
  it("finds a python 3 interpreter without installing anything", () => {
    expect(resolvePython()).toMatch(/python/);
  });

  it("rejects an interpreter that cannot be executed", () => {
    expect(() => resolvePython("/nonexistent/python")).toThrow(/not executable/);
  });

  it("defaults to the vendored git-filter-repo script", () => {
    expect(resolveFilterRepoScript()).toBe(vendoredScriptPath);
    expect(fs.existsSync(vendoredScriptPath)).toBe(true);
  });

  it("honours an explicit script override", () => {
    expect(resolveFilterRepoScript(__filename)).toBe(__filename);
    expect(() => resolveFilterRepoScript("/nonexistent/script.py")).toThrow(/not readable/);
  });
});
