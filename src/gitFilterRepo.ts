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

import fs from "node:fs";
import path from "node:path";
import Git, { GitFilterRepoOptions } from "./git";
import GitDate from "./gitDate";
import Socket from "./socket";
import { resolveFilterRepoScript, resolvePython } from "./python";
import { DateArr, Options } from "./types";

const gitDate = new GitDate();

const bridgeModule = "git_filter_repo_bridge";

const scriptsPath = path.resolve(__dirname, "..", "scripts");

/**
 * Name the `origin` remote is parked under while filter-repo runs.
 * git-filter-repo drops remotes as part of its post-filter cleanup, so
 * `preserveOrigin` hides the remote from it and restores it afterwards.
 */
const parkedOriginRemote = "git-filter-repo-preserved-origin";

export default class GitFilterRepo {
  private git: Git;

  private options: Options;

  constructor(
    public gitPath = process.cwd(),
    options: Partial<Options> = {},
  ) {
    this.options = {
      pipe: true,
      preserveOrigin: false,
      ...options,
    };
    this.git = new Git(gitPath);
  }

  /**
   * Verify the pieces needed to run git-filter-repo are present.
   *
   * Nothing is installed here. The git-filter-repo script ships inside this
   * package, so there is no `pip install` at runtime and therefore nothing to
   * fail on a PEP 668 externally-managed interpreter.
   */
  async ensure(): Promise<void> {
    resolvePython(this.options.python);
    resolveFilterRepoScript(this.options.script);
  }

  async installed(): Promise<boolean> {
    try {
      await this.ensure();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Remove every path in `paths` from history, keeping everything else.
   */
  async invertPaths(paths: (string | Path)[], options: Partial<FilterInvertPathsOptions> = {}) {
    const literalPaths: string[] = [];
    const pathsGlob: string[] = [];
    const pathsRegex: string[] = [];
    paths.forEach((entry: string | Path) => {
      if (!entry) return;
      if (typeof entry === "string") {
        literalPaths.push(entry);
        return;
      }
      const { type, value } = entry;
      if (!value) return;
      if (type === PathType.Glob) {
        pathsGlob.push(value);
      } else if (type === PathType.Regex) {
        pathsRegex.push(value);
      } else {
        literalPaths.push(value);
      }
    });
    return this.git.filterRepo({
      force: true,
      ...options,
      invertPaths: true,
      paths: literalPaths,
      pathsGlob,
      pathsRegex,
      pipe: this.options.pipe,
      python: this.options.python,
      script: this.options.script,
    });
  }

  async blobCallback(
    callback: (blob: Blob) => Blob | Promise<Blob>,
    options: Partial<FilterBlobCallbackOptions> = {},
  ) {
    return this.callback("blob", options, async (blob: Blob) => callback(blob));
  }

  async commitCallback(
    callback: (commit: Commit) => Commit | Promise<Commit>,
    options: Partial<FilterCommitCallbackOptions> = {},
  ) {
    return this.callback("commit", options, async (pythonCommit: PythonCommit) =>
      commitToPythonCommit(await callback(pythonCommitToCommit(pythonCommit))),
    );
  }

  async tagCallback(
    callback: (tag: Tag) => Tag | Promise<Tag>,
    options: Partial<FilterTagCallbackOptions> = {},
  ) {
    return this.callback("tag", options, async (tag: Tag) => callback(tag));
  }

  async resetCallback(
    callback: (reset: Reset) => Reset | Promise<Reset>,
    options: Partial<FilterResetCallbackOptions> = {},
  ) {
    return this.callback("reset", options, async (reset: Reset) => callback(reset));
  }

  async filenameCallback(
    callback: (filename: Filename) => Filename | Promise<Filename>,
    options: Partial<FilterFilenameCallbackOptions> = {},
  ) {
    return this.callback("filename", options, async (filename: Filename) => callback(filename));
  }

  async messageCallback(
    callback: (message: Message) => Message | Promise<Message>,
    options: Partial<FilterMessageCallbackOptions> = {},
  ) {
    return this.callback("message", options, async (message: Message) => callback(message));
  }

  async nameCallback(
    callback: (name: Name) => Name | Promise<Name>,
    options: Partial<FilterNameCallbackOptions> = {},
  ) {
    return this.callback("name", options, async (name: Name) => callback(name));
  }

  async emailCallback(
    callback: (email: Email) => Email | Promise<Email>,
    options: Partial<FilterEmailCallbackOptions> = {},
  ) {
    return this.callback("email", options, async (email: Email) => callback(email));
  }

  async refnameCallback(
    callback: (refname: Refname) => Refname | Promise<Refname>,
    options: Partial<FilterRefnameCallbackOptions> = {},
  ) {
    return this.callback("refname", options, async (refname: Refname) => callback(refname));
  }

  async callback(
    name: string,
    options: Partial<GitFilterRepoOptions> = {},
    callback: (...args: any[]) => any = () => null,
  ) {
    await this.ensure();
    const socket = new Socket({ [`${name}Callback`]: callback });
    await socket.connect();
    try {
      const callbackPath = path.join(socket.dir, `${name}_callback.py`);
      fs.writeFileSync(callbackPath, renderCallbackShim(name), { mode: 0o600 });
      const hasOriginRemote = this.options.preserveOrigin && (await this.hasRemote("origin"));
      if (hasOriginRemote) await this.parkOriginRemote();
      try {
        return await this.git.filterRepo({
          force: true,
          ...options,
          [`${name}Callback`]: callbackPath,
          env: { ...options.env, GIT_FILTER_REPO_SOCKET: socket.path },
          pipe: this.options.pipe,
          python: this.options.python,
          script: this.options.script,
        });
      } finally {
        if (hasOriginRemote) await this.restoreOriginRemote();
      }
    } finally {
      await socket.close();
    }
  }

  async help(options: Partial<FilterRepoHelpOptions> = {}) {
    return this.git.filterRepo({
      ...options,
      help: true,
      pipe: this.options.pipe,
      python: this.options.python,
      script: this.options.script,
    });
  }

  async hasRemote(remote: string): Promise<boolean> {
    const remotes: string = await this.git.remote({ pipe: this.options.pipe }, "-v");
    return new Set(remotes.split("\n").map((line: string) => line.replace(/\s+.*$/g, ""))).has(
      remote,
    );
  }

  private async parkOriginRemote() {
    await this.git
      .remote({ pipe: this.options.pipe }, ["remove", parkedOriginRemote])
      .catch(() => null);
    await this.git.remote({ pipe: this.options.pipe }, ["rename", "origin", parkedOriginRemote]);
  }

  private async restoreOriginRemote() {
    await this.git.remote({ pipe: this.options.pipe }, ["rename", parkedOriginRemote, "origin"]);
  }
}

/**
 * Body handed to `--<name>-callback`. git-filter-repo compiles it once into a
 * function but runs it per object, so the bridge module is imported by name and
 * left in `sys.modules` rather than re-executed from its path each time.
 */
function renderCallbackShim(name: string): string {
  return [
    "import sys",
    `_scripts_path = ${pythonStringLiteral(scriptsPath)}`,
    "if _scripts_path not in sys.path:",
    "  sys.path.insert(0, _scripts_path)",
    `import ${bridgeModule}`,
    `return ${bridgeModule}.callback(${pythonStringLiteral(name)}, ${name})`,
    "",
  ].join("\n");
}

function pythonStringLiteral(value: string): string {
  return JSON.stringify(value);
}

export interface FilterRepoHelpOptions extends Omit<GitFilterRepoOptions, "help"> {}

export interface FilterBlobCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "blobCallback" | "pipe"
> {}

export interface FilterCommitCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "commitCallback" | "pipe"
> {}

export interface FilterTagCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "tagCallback" | "pipe"
> {}

export interface FilterResetCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "resetCallback" | "pipe"
> {}

export interface FilterFilenameCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "filenameCallback" | "pipe"
> {}

export interface FilterMessageCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "messageCallback" | "pipe"
> {}

export interface FilterNameCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "nameCallback" | "pipe"
> {}

export interface FilterEmailCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "emailCallback" | "pipe"
> {}

export interface FilterRefnameCallbackOptions extends Omit<
  GitFilterRepoOptions,
  "refnameCallback" | "pipe"
> {}

export interface FilterInvertPathsOptions extends Omit<
  GitFilterRepoOptions,
  "paths" | "pathsRegex" | "pathsGlob" | "invertPaths" | "pipe"
> {}

export enum Operator {
  Equal = "=",
  GreaterThan = ">",
  GreaterThanOrEqual = ">=",
  LessThan = "<",
  LessThanOrEqual = "<=",
  NotEqual = "!=",
}

export interface PythonCommit {
  author_date: string;
  author_email: string;
  author_name: string;
  branch: string;
  committer_date: string;
  committer_email: string;
  committer_name: string;
  dumped: number;
  id: number;
  message: string;
  old_id: number;
  original_id: string;
  type: string;
}

export type Blob = any;

export type Name = string;

export type Filename = string;

export type Tag = string;

export type Email = string;

export type Message = string;

export type Reset = any;

export type Refname = any;

export interface Commit {
  authorDate: DateArr;
  authorEmail: string;
  authorName: string;
  branch: string;
  committerDate: DateArr;
  committerEmail: string;
  committerName: string;
  dumped: number;
  id: number;
  message: string;
  oldId: number;
  originalId: string;
  type: string;
}

export function pythonCommitToCommit(pythonCommit: PythonCommit): Commit {
  return {
    authorDate: gitDate.dateFromGitDate(pythonCommit.author_date),
    authorEmail: pythonCommit.author_email,
    authorName: pythonCommit.author_name,
    branch: pythonCommit.branch,
    committerDate: gitDate.dateFromGitDate(pythonCommit.committer_date),
    committerEmail: pythonCommit.committer_email,
    committerName: pythonCommit.committer_name,
    dumped: pythonCommit.dumped,
    id: pythonCommit.id,
    message: pythonCommit.message,
    oldId: pythonCommit.old_id,
    originalId: pythonCommit.original_id,
    type: pythonCommit.type,
  };
}

export function commitToPythonCommit(commit: Commit): PythonCommit {
  return {
    author_date: gitDate.gitDateFromDate(commit.authorDate),
    author_email: commit.authorEmail,
    author_name: commit.authorName,
    branch: commit.branch,
    committer_date: gitDate.gitDateFromDate(commit.committerDate),
    committer_email: commit.committerEmail,
    committer_name: commit.committerName,
    dumped: commit.dumped,
    id: commit.id,
    message: commit.message,
    old_id: commit.oldId,
    original_id: commit.originalId,
    type: commit.type,
  };
}

export interface Path {
  type?: PathType;
  value: string;
}

export enum PathType {
  Glob = "glob",
  Regex = "regex",
}
