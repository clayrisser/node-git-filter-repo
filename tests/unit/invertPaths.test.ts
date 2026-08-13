import { describe, expect, it } from "vitest";
import GitFilterRepo, { PathType } from "../../src/gitFilterRepo";

async function argvFor(paths: Parameters<GitFilterRepo["invertPaths"]>[0]) {
  const gitFilterRepo = new GitFilterRepo(process.cwd(), { pipe: false });
  const command: string = await gitFilterRepo.invertPaths(paths, {
    dryrun: true,
  });
  return command.split(" ");
}

describe("invertPaths", () => {
  it("passes literal paths through to --path", async () => {
    const argv = await argvFor(["secrets.txt", "docs/private.md"]);
    expect(argv).toContain("--invert-paths");
    expect(argv.filter((arg, i) => argv[i - 1] === "--path")).toEqual([
      "secrets.txt",
      "docs/private.md",
    ]);
  });

  it("routes glob and regex entries to their own flags", async () => {
    const argv = await argvFor([
      { type: PathType.Glob, value: "*.key" },
      { type: PathType.Regex, value: "^build/" },
    ]);
    expect(argv.filter((arg, i) => argv[i - 1] === "--path-glob")).toEqual(["*.key"]);
    expect(argv.filter((arg, i) => argv[i - 1] === "--path-regex")).toEqual(["^build/"]);
    expect(argv).not.toContain("--path");
  });

  it("treats an untyped Path object as a literal path", async () => {
    const argv = await argvFor([{ value: "untyped.txt" }]);
    expect(argv.filter((arg, i) => argv[i - 1] === "--path")).toEqual(["untyped.txt"]);
  });

  it("skips empty entries instead of forwarding them", async () => {
    const argv = await argvFor(["keep.txt", "", { value: "" } as any]);
    expect(argv.filter((arg, i) => argv[i - 1] === "--path")).toEqual(["keep.txt"]);
  });
});
