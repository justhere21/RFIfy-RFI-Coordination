import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { RedisState } from "../src/redisState.js";

function redisMock() {
  const values = new Map();
  const fetcher = async (_url, options) => {
    const command = JSON.parse(options.body);
    const operation = command[0].toUpperCase();
    let result;
    if (operation === "GET") result = values.get(command[1]) ?? null;
    else if (operation === "SET") {
      const nx = command.at(-1) === "NX";
      if (nx && values.has(command[1])) result = null;
      else { values.set(command[1], command[2]); result = "OK"; }
    } else if (operation === "EVAL") {
      const key = command[3], token = command[4];
      result = values.get(key) === token ? Number(values.delete(key)) : 0;
    } else throw new Error(`Unexpected Redis command: ${operation}`);
    return { ok: true, status: 200, async json() { return { result }; } };
  };
  return { values, fetcher };
}

test("RedisState persists JSON files and lists only direct children", async () => {
  const root = path.resolve("/tmp/rfify-state-test");
  const mock = redisMock();
  const first = new RedisState(root, { url: "https://redis.test", token: "test", fetcher: mock.fetcher, stateKey: "test-state" });
  await first.load();
  first.set(path.join(root, "directory.json"), { people: 3 });
  first.set(path.join(root, "results", "RFI-001.json"), { id: "RFI-001" });
  assert.equal(first.has(path.join(root, "directory.json")), true);
  assert.deepEqual(first.list(root), ["directory.json"]);
  assert.deepEqual(first.list(path.join(root, "results")), ["RFI-001.json"]);
  assert.equal(first.owns(path.resolve(root, "..", "outside.json")), false);
  await first.flush();

  const second = new RedisState(root, { url: "https://redis.test", token: "test", fetcher: mock.fetcher, stateKey: "test-state" });
  await second.load();
  assert.deepEqual(second.get(path.join(root, "directory.json")), { people: 3 });
  assert.deepEqual(second.get(path.join(root, "results", "RFI-001.json")), { id: "RFI-001" });
});

test("RedisState queue locks are exclusive and token-protected", async () => {
  const mock = redisMock();
  const options = { url: "https://redis.test", token: "test", fetcher: mock.fetcher, stateKey: "lock-state" };
  const first = new RedisState("/tmp/rfify-lock", options);
  const second = new RedisState("/tmp/rfify-lock", options);
  const token = await first.lock("queue", 30_000);
  assert.equal(typeof token, "string");
  assert.equal(await second.lock("queue", 30_000), null);
  assert.equal(await second.unlock("queue", "wrong-token"), 0);
  assert.equal(await first.unlock("queue", token), 1);
  assert.equal(typeof await second.lock("queue", 30_000), "string");
});
