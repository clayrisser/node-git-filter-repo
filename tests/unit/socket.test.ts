import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { connect } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import Socket from "../../src/socket";

const sockets: Socket[] = [];

function track(socket: Socket) {
  sockets.push(socket);
  return socket;
}

afterEach(async () => {
  await Promise.all(sockets.splice(0).map((socket) => socket.close()));
});

function request(socketPath: string, frames: string[]): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const client = connect(socketPath);
    const received: string[] = [];
    let buffer = "";
    client.setEncoding("utf8");
    client.on("error", reject);
    client.on("connect", () => {
      for (const frame of frames) client.write(frame);
    });
    client.on("data", (chunk: string) => {
      buffer += chunk;
      const parts = buffer.split("\r\n");
      buffer = parts.pop() as string;
      received.push(...parts);
      if (received.length >= frames.filter((f) => f.includes("\r\n")).length) {
        client.end();
        resolve(received);
      }
    });
  });
}

describe("socket hardening", () => {
  it("never reuses a predictable path", async () => {
    const a = track(new Socket({}));
    const b = track(new Socket({}));
    expect(a.path).not.toBe(b.path);
    expect(path.dirname(a.path)).not.toBe(path.dirname(b.path));
    expect(a.path).not.toBe(path.join(os.tmpdir(), "captain_hook.sock"));
  });

  it("creates a 0700 directory and a 0600 socket", async () => {
    const socket = track(new Socket({}));
    expect(fs.statSync(socket.dir).mode & 0o777).toBe(0o700);
    await socket.connect();
    expect(fs.statSync(socket.path).mode & 0o777).toBe(0o600);
  });

  it("removes the socket directory on close", async () => {
    const socket = new Socket({});
    await socket.connect();
    const { dir } = socket;
    await socket.close();
    expect(fs.existsSync(dir)).toBe(false);
  });

  it("dispatches a command and returns its result", async () => {
    const socket = track(new Socket({ echoCallback: (value: string) => `${value}!` }));
    await socket.connect();
    const [reply] = await request(socket.path, [`${JSON.stringify({ echoCallback: ["hi"] })}\r\n`]);
    expect(JSON.parse(reply)).toBe("hi!");
  });

  it("reassembles a frame split across writes", async () => {
    const socket = track(new Socket({ echoCallback: (value: string) => value.toUpperCase() }));
    await socket.connect();
    const payload = JSON.stringify({ echoCallback: ["split me"] });
    const [reply] = await request(socket.path, [payload.slice(0, 5), payload.slice(5), "\r\n"]);
    expect(JSON.parse(reply)).toBe("SPLIT ME");
  });

  it("handles two frames coalesced into one write", async () => {
    const socket = track(new Socket({ echoCallback: (value: number) => value * 2 }));
    await socket.connect();
    const replies = await request(socket.path, [
      `${JSON.stringify({ echoCallback: [1] })}\r\n${JSON.stringify({
        echoCallback: [2],
      })}\r\n`,
    ]);
    expect(replies.map((reply) => JSON.parse(reply))).toEqual([2, 4]);
  });
});
