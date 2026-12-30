import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";

const RELAY = fileURLToPath(new URL("../src/index.ts", import.meta.url));
const TSX = import.meta.resolve("tsx");

const agentEvent = {
  type: "agent_status",
  agent: {
    id: "backup",
    name: "Backup",
    role: "Nightly backup",
    status: "running",
    currentTask: "Copy the database",
    updatedAt: 1_798_660_000_000,
  },
};

let folder: string;
let relay: ChildProcess | undefined;

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), "relay-test-"));
});

afterEach(async () => {
  await stopRelay();
  await fs.rm(folder, { recursive: true, force: true, maxRetries: 5 });
});

async function getFreePort(): Promise<number> {
  const server = net.createServer().listen(0);
  await once(server, "listening");
  const { port } = server.address() as net.AddressInfo;
  server.close();
  await once(server, "close");
  return port;
}

/** Starts the real relay in the test folder and returns its address. */
async function startRelay(options: { envFile?: string; env?: Record<string, string> } = {}): Promise<string> {
  const port = await getFreePort();
  if (options.envFile !== undefined) await fs.writeFile(path.join(folder, ".env"), options.envFile);

  const env: NodeJS.ProcessEnv = { ...process.env, PORT: String(port) };
  for (const name of ["WEBHOOK_SECRET", "CORS_ORIGIN", "HISTORY_FILE"]) delete env[name];
  Object.assign(env, options.env);

  relay = spawn(process.execPath, ["--import", TSX, RELAY], { cwd: folder, env, stdio: "ignore" });
  const url = `http://localhost:${port}`;
  for (let attempt = 0; attempt < 100; attempt++) {
    if (relay.exitCode !== null) throw new Error(`The relay stopped with exit code ${relay.exitCode}`);
    try {
      await fetch(`${url}/health`);
      return url;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("The relay did not start in time");
}

async function stopRelay() {
  if (relay && relay.exitCode === null && relay.signalCode === null) {
    const exited = once(relay, "exit");
    relay.kill();
    await exited;
  }
  relay = undefined;
}

async function sendEvent(url: string, body: unknown, secret?: string): Promise<number> {
  const response = await fetch(`${url}/webhook/agent-event`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(secret && { Authorization: `Bearer ${secret}` }) },
    body: JSON.stringify(body),
  });
  return response.status;
}

async function countAgents(url: string): Promise<number> {
  const health = (await (await fetch(`${url}/health`)).json()) as { history: { agents: number } };
  return health.history.agents;
}

/** Reads the live stream until it contains the text. */
async function readStreamUntil(url: string, text: string): Promise<string> {
  const response = await fetch(`${url}/events`, { signal: AbortSignal.timeout(5000) });
  let received = "";
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
    received += chunk;
    if (received.includes(text)) break;
  }
  return received;
}

test("the secret in .env protects the webhook", async () => {
  const url = await startRelay({ envFile: "WEBHOOK_SECRET=from-file\n" });

  assert.equal(await sendEvent(url, agentEvent), 401);
  assert.equal(await sendEvent(url, agentEvent, "wrong"), 401);
  assert.equal(await countAgents(url), 0);

  assert.equal(await sendEvent(url, agentEvent, "from-file"), 202);
  assert.equal(await countAgents(url), 1);
});

test("a real environment variable wins over .env", async () => {
  const url = await startRelay({
    envFile: "WEBHOOK_SECRET=from-file\n",
    env: { WEBHOOK_SECRET: "from-environment" },
  });

  assert.equal(await sendEvent(url, agentEvent, "from-file"), 401);
  assert.equal(await sendEvent(url, agentEvent, "from-environment"), 202);
});

test("the relay starts without a .env file and accepts events for local use", async () => {
  const url = await startRelay();
  assert.equal(await sendEvent(url, agentEvent), 202);
});

test("an invalid event is refused", async () => {
  const url = await startRelay();
  assert.equal(await sendEvent(url, { type: "unknown" }), 400);
  assert.equal(await countAgents(url), 0);
});

test("a dashboard that connects after a restart still gets the saved state", async () => {
  await sendEvent(await startRelay(), agentEvent);
  const historyFile = path.join(folder, "data", "history.json");
  for (let attempt = 0; attempt < 50; attempt++) {
    const saved = await fs.readFile(historyFile, "utf8").catch(() => "");
    if (saved.includes("backup")) break;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await stopRelay();

  const url = await startRelay();
  assert.match(await readStreamUntil(url, "Copy the database"), /"type":"agent_status"/);
});
