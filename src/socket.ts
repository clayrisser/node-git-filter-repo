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
import os from "node:os";
import path from "node:path";
import { createServer, Socket as NetSocket, Server } from "node:net";
import { randomUUID } from "node:crypto";
import { HashMap } from "./types";

const delimiter = "\r\n";

export default class Socket {
  /** Directory holding the socket. Created 0700 and removed on close. */
  readonly dir: string;

  readonly path: string;

  server?: Server;

  private clients = new Set<Client>();

  private buffers = new WeakMap<Client, string>();

  private cleanup = () => {
    this.closeSync();
  };

  /**
   * The socket lives in a per-run directory created with `mkdtemp`, which is
   * mode 0700. A predictable `$TMPDIR/<name>.sock` let any local user connect
   * and drive the command handlers; the 0700 parent directory is the real
   * boundary, since another user cannot traverse into it to reach the socket
   * at all. The 0600 mode on the socket itself is defence in depth for
   * platforms that enforce socket permissions.
   */
  constructor(
    protected commands: HashMap<(...args: any[]) => any> = {},
    name = "git-filter-repo",
  ) {
    this.dir = fs.mkdtempSync(path.join(os.tmpdir(), `${name}-`));
    this.path = path.join(this.dir, "hook.sock");
    if (Buffer.byteLength(this.path) >= 104) {
      throw new Error(`socket path ${this.path} exceeds the platform sun_path limit`);
    }
  }

  async handleCommand(commandName: string, data: any) {
    const command = this.commands[commandName];
    let result = command;
    if (typeof command === "function") {
      result = await command(...(Array.isArray(data) ? data : [data]));
    }
    if (typeof result === "undefined") return null;
    return result;
  }

  /**
   * Frames are delimited by CRLF. A single 'data' event can carry a partial
   * frame, several frames, or a frame plus the head of the next one, so the
   * tail is carried over instead of assuming one event is one message.
   */
  async handleData(chunk: string, client: Client) {
    const pending = `${this.buffers.get(client) || ""}${chunk}`;
    const frames = pending.split(delimiter);
    this.buffers.set(client, frames.pop() as string);
    for (const frame of frames) {
      if (!frame.length) continue;
      // Sequential on purpose: filter-repo expects one reply per request in
      // the order it sent them.
      // oxlint-disable-next-line no-await-in-loop
      await this.handleFrame(frame, client);
    }
  }

  private async handleFrame(frame: string, client: Client) {
    const data = this.parseFrame<HashMap>(frame);
    if (typeof data === "string") {
      const err = new Error(`'${data}' is invalid`);
      client.write(`${JSON.stringify({ err: { message: err.message } })}${delimiter}`);
      throw err;
    }
    let results = (
      await Promise.all(
        Object.entries(data).map<Promise<[string, any]>>(
          async ([command, commandData]: [string, any]) => [
            command,
            await this.handleCommand(command, commandData),
          ],
        ),
      )
    ).reduce((result: HashMap, [command, commandData]: [string, any]) => {
      result[command] = commandData;
      return result;
    }, {});
    const resultsKeys = Object.keys(results);
    if (resultsKeys.length === 1) results = results[resultsKeys[0]];
    client.write(`${JSON.stringify(results)}${delimiter}`);
  }

  parseFrame<T = any>(frame: string): T {
    try {
      return JSON.parse(frame);
    } catch {
      return frame as unknown as T;
    }
  }

  async connect() {
    process.on("exit", this.cleanup);
    process.on("SIGINT", this.cleanup);
    process.on("SIGTERM", this.cleanup);
    this.server = await new Promise<Server>((resolve, reject) => {
      const server = createServer((socket: NetSocket) => {
        const client = socket as Client;
        client.id = randomUUID();
        client.setEncoding("utf8");
        this.clients.add(client);
        client.on("data", (chunk: string) => {
          this.handleData(chunk, client).catch((err: Error) => client.destroy(err));
        });
        client.on("close", () => {
          this.clients.delete(client);
          this.buffers.delete(client);
        });
        client.on("error", () => client.destroy());
      });
      server.once("error", reject);
      server.once("listening", () => {
        try {
          fs.chmodSync(this.path, 0o600);
        } catch (err) {
          return reject(err);
        }
        return resolve(server);
      });
      server.listen(this.path);
    });
  }

  async close() {
    this.removeCleanupListeners();
    const server = this.server;
    this.server = undefined;
    for (const client of this.clients) client.destroy();
    this.clients.clear();
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    fs.rmSync(this.dir, { recursive: true, force: true });
  }

  private closeSync() {
    this.removeCleanupListeners();
    for (const client of this.clients) client.destroy();
    this.clients.clear();
    this.server?.close();
    this.server = undefined;
    fs.rmSync(this.dir, { recursive: true, force: true });
  }

  private removeCleanupListeners() {
    process.removeListener("exit", this.cleanup);
    process.removeListener("SIGINT", this.cleanup);
    process.removeListener("SIGTERM", this.cleanup);
  }
}

export interface Client extends NetSocket {
  id: string;
}
