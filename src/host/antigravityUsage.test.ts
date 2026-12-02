import test from "node:test";
import assert from "node:assert/strict";
import * as Option from "effect/Option";
import type { ServerConfig } from "@t3tools/contracts";
import { parseAntigravityUsage } from "./antigravityUsage.js";
import { T3Client } from "./t3Client.js";
import { provider, server } from "./testing/fakeTransport.js";

const report = (buckets: unknown[]) => ({ status: "SUCCESS", command: { name: "usage", data: {
  groups: [{ name: "Gemini Models", buckets }],
} } });
const bucket = { id: "gemini-5h", window: "5h", remaining_fraction: 0.75, reset_time: "2026-12-02T10:00:00Z" };
const limits = parseAntigravityUsage(report([bucket]));

test("AGV command reports retain group, cadence, fractions and real reset times", () => {
  const result = parseAntigravityUsage(report([bucket, { ...bucket, id: "gemini-weekly", window: "weekly", remaining_fraction: 1, reset_time: "1970-01-01T00:00:00Z" }]));
  assert.equal(result.windows[0]?.label, "Gemini Models · 5h");
  assert.equal(result.windows[0]?.usedPercent, 25);
  assert.equal(result.windows[0]?.windowDurationMins, 300);
  assert.equal(result.windows[1]?.kind, "weekly");
  assert.equal(result.windows[1]?.usedPercent, 0);
  assert.equal(result.windows[1]?.resetsAt, undefined);
  assert.match(result.windows[0]!.id, /^gemini-/);
});

test("Unknown or disabled quota values never become exhausted or full buckets", () => {
  const unknown = [undefined, null, "0.5", NaN, -0.1, 1.1].map(remaining_fraction => ({ ...bucket, remaining_fraction }));
  assert.throws(() => parseAntigravityUsage(report([...unknown, { ...bucket, disabled: true }, { ...bucket, enabled: false }])), /no supported quota/);
  assert.throws(() => parseAntigravityUsage({ status: "SUCCESS", usage: { total_tokens: 1234 } }), /successful \/usage/);
  assert.throws(() => parseAntigravityUsage({ ...report([bucket]), status: "ERROR" }), /successful \/usage/);
});

test("The production client overlays local quota and rejects paired servers, accounts and custom auth", async () => {
  let calls = 0;
  const client = new T3Client(async () => { calls++; return limits; });
  const config = { settings: { providerInstances: { antigravity: { driver: "antigravity", config: {} } } },
    providers: [{ ...provider, instanceId: "antigravity", driver: "antigravity", usageLimits: { checkedAt: provider.checkedAt, windows: [], unavailable: { reason: "unsupported" } } }],
  } as unknown as ServerConfig;
  client["configState"] = Option.some({ config } as never);
  client["server"] = { ...server, origin: "http://127.0.0.1:1234" };
  await client["refreshAntigravityQuota"]();
  assert.equal(calls, 1);
  assert.deepEqual(client.config?.providers[0]?.usageLimits, limits);
  client["server"] = { ...server, origin: "https://paired.example" };
  assert.equal(client.config?.providers[0]?.usageLimits?.unavailable?.reason, "unsupported");
  await client["refreshAntigravityQuota"]();
  assert.equal(calls, 1);
  client["server"] = { ...server, origin: "http://127.0.0.1:1234" };
  for (const custom of [{ authMethod: "api-key" }, { binaryPath: "/custom/acp" }]) {
    client["configState"] = Option.some({ config: { ...config, settings: { providerInstances: { antigravity: { driver: "antigravity", config: custom } } } } } as never);
    await client["refreshAntigravityQuota"]();
    assert.equal(calls, 1);
  }
  client["configState"] = Option.some({ config: { ...config, providers: config.providers.map(p => ({ ...p, usageLimits: limits })) } } as never);
  await client["refreshAntigravityQuota"]();
  assert.equal(calls, 1);
  for (const instance of [undefined, { driver: "codex", config: {} },
    { driver: "antigravity", config: {}, environment: [{ name: "HOME", value: "/different-account" }] }]) {
    client["configState"] = Option.some({ config: { ...config, settings: { providerInstances: instance ? { antigravity: instance } : {} } } } as never);
    await client["refreshAntigravityQuota"]();
    assert.equal(calls, 1);
  }
});

test("Disconnect during quota refresh discards the old result and allows the next connection to refresh", async () => {
  let finish!: (value: typeof limits) => void;
  let calls = 0;
  const client = new T3Client(() => ++calls === 1 ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(limits));
  const config = { settings: { providerInstances: { antigravity: { driver: "antigravity", config: {} } } },
    providers: [{ ...provider, instanceId: "antigravity", driver: "antigravity" }],
  } as unknown as ServerConfig;
  client["configState"] = Option.some({ config } as never);
  client["server"] = { ...server, origin: "http://127.0.0.1:1234" };
  client["session"] = {} as never;
  const old = client["refreshAntigravityQuota"]();
  await client.disconnect();
  client["server"] = { ...server, origin: "http://127.0.0.1:1234" };
  client["session"] = {} as never;
  await client["refreshAntigravityQuota"]();
  finish({ ...limits, windows: [] });
  await old;
  assert.equal(calls, 2);
  assert.deepEqual(client.config?.providers[0]?.usageLimits, limits);
});

test("An account switch during a probe starts a fresh request and discards the old account's quota", async () => {
  let finish!: (value: typeof limits) => void;
  let calls = 0;
  const client = new T3Client(() => ++calls === 1 ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(limits));
  const config = { settings: { providerInstances: { antigravity: { driver: "antigravity", config: {} } } },
    providers: [{ ...provider, instanceId: "antigravity", driver: "antigravity" }],
  } as unknown as ServerConfig;
  client["configState"] = Option.some({ config } as never);
  client["server"] = { ...server, origin: "http://127.0.0.1:1234" };
  const old = client["refreshAntigravityQuota"]();
  client["configState"] = Option.some({ config: { ...config, providers: config.providers.map(p =>
    ({ ...p, auth: { ...p.auth, email: "new-account@example.test" } })) } } as never);
  await client["refreshAntigravityQuota"]();
  finish({ ...limits, windows: [] });
  await old;
  assert.equal(calls, 2);
  assert.deepEqual(client.config?.providers[0]?.usageLimits, limits);
});
