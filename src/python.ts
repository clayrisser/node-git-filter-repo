/**
 * Copyright 2021-2026 Silicon Hills LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { accessSync, constants } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";

export const vendoredScriptPath = path.resolve(
  __dirname,
  "..",
  "vendor",
  "git-filter-repo",
  "git_filter_repo.py",
);

export const vendoredScriptVersion = "2.47.0";

const minimumPythonVersion = [3, 6];

let resolvedInterpreter: string | undefined;

/**
 * Locate a Python 3 interpreter new enough to run git-filter-repo.
 *
 * git-filter-repo declares `requires-python >= 3.6` and imports nothing
 * outside the standard library, so any interpreter that satisfies the
 * version floor can run the vendored script without a package install.
 */
export function resolvePython(override?: string): string {
  if (override) return interrogate(override);
  if (resolvedInterpreter) return resolvedInterpreter;
  const candidates = [
    process.env.GIT_FILTER_REPO_PYTHON,
    process.env.PYTHON,
    "python3",
    "python",
  ].filter(Boolean) as string[];
  const failures: string[] = [];
  for (const candidate of candidates) {
    try {
      resolvedInterpreter = interrogate(candidate);
      return resolvedInterpreter;
    } catch (err) {
      failures.push(`  ${candidate}: ${(err as Error).message}`);
    }
  }
  throw new Error(
    [
      "no usable python3 interpreter found (git-filter-repo requires python >= " +
        `${minimumPythonVersion.join(".")})`,
      ...failures,
      "set GIT_FILTER_REPO_PYTHON to point at an interpreter",
    ].join("\n"),
  );
}

/**
 * Check a candidate interpreter and return its absolute path.
 *
 * The absolute path matters: git-filter-repo always runs with `cwd` set to the
 * repository being rewritten, and version-manager shims (asdf, mise, pyenv)
 * resolve their version from the current directory. A bare `python3` that works
 * where the node process started can exit 126 once it is re-resolved inside the
 * target repository, so `sys.executable` is captured here instead.
 */
function interrogate(interpreter: string): string {
  let raw: string;
  try {
    raw = execFileSync(
      interpreter,
      ["-c", 'import sys; print("%d.%d %s" % (*sys.version_info[:2], sys.executable))'],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
    ).trim();
  } catch (err) {
    throw new Error(`not executable (${(err as Error).message})`, {
      cause: err,
    });
  }
  const [version, executable] = raw.split(" ");
  const [major, minor] = version.split(".").map(Number);
  const [minMajor, minMinor] = minimumPythonVersion;
  if (major < minMajor || (major === minMajor && minor < minMinor)) {
    throw new Error(`version ${version} is older than ${minMajor}.${minMinor}`);
  }
  return executable || interpreter;
}

/**
 * Resolve the git-filter-repo script this process should drive.
 *
 * Defaults to the copy vendored inside this package. Vendoring is deliberate:
 * installing git-filter-repo at runtime with `pip install --user` fails on
 * every PEP 668 "externally managed" interpreter (Debian, Ubuntu and Homebrew
 * python by default), and even where it succeeds it leaves the binding at the
 * mercy of whichever upstream version happens to resolve. The script is a
 * single stdlib-only file, so shipping it makes installs offline-safe and
 * pins the Python API surface this binding is written against.
 */
export function resolveFilterRepoScript(override?: string): string {
  const scriptPath = override || process.env.GIT_FILTER_REPO_PATH || vendoredScriptPath;
  try {
    accessSync(scriptPath, constants.R_OK);
  } catch {
    throw new Error(`git-filter-repo script not readable at ${scriptPath}`);
  }
  return scriptPath;
}
