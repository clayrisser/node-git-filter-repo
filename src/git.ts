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

import { spawn } from "node:child_process";
import { resolveFilterRepoScript, resolvePython } from "./python";

export class GitError extends Error {
  constructor(
    message: string,
    readonly command: string,
    readonly exitCode: number | null,
    readonly stdout: string,
    readonly stderr: string,
  ) {
    super(message);
    this.name = "GitError";
  }
}

export default class Git {
  constructor(
    public gitPath = process.cwd(),
    private logger = console,
  ) {}

  async filterRepo(options: Partial<GitFilterRepoOptions> = {}, args: string | string[] = []) {
    const {
      blobCallback,
      commitCallback,
      debug,
      dryRun,
      emailCallback,
      filenameCallback,
      force,
      help,
      invertPaths,
      messageCallback,
      nameCallback,
      partial,
      paths,
      pathsGlob,
      pathsRegex,
      python,
      refnameCallback,
      refs,
      resetCallback,
      script,
      tagCallback,
    } = { help: false, force: false, ...options };
    const argsArr = [
      ...(Array.isArray(args) ? args : [args]),
      ...(debug ? ["--debug"] : []),
      ...(dryRun ? ["--dry-run"] : []),
      ...(invertPaths ? ["--invert-paths"] : []),
      ...(partial ? ["--partial"] : []),
      ...(paths || []).flatMap((value: string) => ["--path", value]),
      ...(pathsRegex || []).flatMap((value: string) => ["--path-regex", value]),
      ...(pathsGlob || []).flatMap((value: string) => ["--path-glob", value]),
      ...(blobCallback ? ["--blob-callback", blobCallback] : []),
      ...(commitCallback ? ["--commit-callback", commitCallback] : []),
      ...(emailCallback ? ["--email-callback", emailCallback] : []),
      ...(filenameCallback ? ["--filename-callback", filenameCallback] : []),
      ...(help ? ["--help"] : []),
      ...(messageCallback ? ["--message-callback", messageCallback] : []),
      ...(nameCallback ? ["--name-callback", nameCallback] : []),
      ...(refnameCallback ? ["--refname-callback", refnameCallback] : []),
      ...(refs ? ["--refs", ...(Array.isArray(refs) ? refs : [refs])] : []),
      ...(resetCallback ? ["--reset-callback", resetCallback] : []),
      ...(tagCallback ? ["--tag-callback", tagCallback] : []),
      ...(force ? ["--force"] : []),
    ];
    return this.spawnProcess(
      resolvePython(python),
      [resolveFilterRepoScript(script), ...argsArr],
      options,
    );
  }

  async remote(options: Partial<GitRemoteOptions> = {}, args: string | string[] = []) {
    return this.run(["remote", ...(Array.isArray(args) ? args : [args])], options);
  }

  async run(args: string | string[], options: Partial<GitRunOptions> = {}): Promise<any> {
    return this.spawnProcess("git", Array.isArray(args) ? args : [args], options);
  }

  /**
   * Arguments are passed as an argv array to a directly-spawned process with
   * no shell. The previous implementation joined argv into a single string and
   * handed it to `sh -c`, which silently broke on any path containing
   * whitespace and let callback bodies, refnames and paths reach the shell as
   * code.
   */
  private async spawnProcess(
    file: string,
    args: string[],
    options: Partial<GitRunOptions> = {},
  ): Promise<any> {
    const { cwd, pipe, dryrun, env } = {
      dryrun: false,
      pipe: false,
      cwd: this.gitPath,
      ...options,
    };
    const command = [file, ...args].join(" ");
    if (dryrun) {
      this.logger.info(command);
      return command;
    }
    const { stdout, stderr, exitCode } = await new Promise<{
      stdout: string;
      stderr: string;
      exitCode: number | null;
    }>((resolve, reject) => {
      const child = spawn(file, args, {
        cwd,
        env: { ...process.env, ...env },
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
      });
      const out: string[] = [];
      const err: string[] = [];
      child.stdout.setEncoding("utf8");
      child.stderr.setEncoding("utf8");
      child.stdout.on("data", (chunk: string) => {
        out.push(chunk);
        if (pipe) process.stdout.write(chunk);
      });
      child.stderr.on("data", (chunk: string) => {
        err.push(chunk);
        if (pipe) process.stderr.write(chunk);
      });
      child.once("error", reject);
      child.once("close", (code: number | null) =>
        resolve({ stdout: out.join(""), stderr: err.join(""), exitCode: code }),
      );
    });
    if (exitCode !== 0) {
      throw new GitError(
        `command failed with exit code ${exitCode}: ${command}\n${stderr}`,
        command,
        exitCode,
        stdout,
        stderr,
      );
    }
    const trimmed = stdout.trim();
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed;
    }
  }
}

export interface GitRunOptions {
  cwd?: string;
  dryrun?: boolean;
  env?: NodeJS.ProcessEnv;
  pipe?: boolean;
}

export interface GitRemoteOptions extends GitRunOptions {}

export interface GitFilterRepoOptions extends GitRunOptions {
  /** Python source for the callback body, or a path to a file containing it. */
  blobCallback?: string;
  commitCallback?: string;
  debug?: boolean;
  dryRun?: boolean;
  emailCallback?: string;
  filenameCallback?: string;
  force?: boolean;
  help?: boolean;
  invertPaths?: boolean;
  messageCallback?: string;
  nameCallback?: string;
  partial?: boolean;
  paths?: string[];
  pathsGlob?: string[];
  pathsRegex?: string[];
  /** Override the python interpreter used to run git-filter-repo. */
  python?: string;
  refnameCallback?: string;
  refs?: string | string[];
  resetCallback?: string;
  /** Override the git-filter-repo script, defaulting to the vendored copy. */
  script?: string;
  tagCallback?: string;
}
