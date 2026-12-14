import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";
import assert from "node:assert/strict";

test("PWA upgrade reloads icons and removes only its own old caches", async () => {
  const listeners = new Map();
  const removed = [];
  const requested = [];
  const names = ["memoflow-v2", "memoflow-v4", "memoflow-v5", "memoflow-v6", "memoflow-v7", "another-app"];
  runInNewContext(readFileSync(new URL("../public/sw.js", import.meta.url), "utf8"), {
    Request: class { constructor(path, options) { requested.push({ path, ...options }); } },
    URL,
    self: {
      addEventListener: (name, handler) => listeners.set(name, handler),
      skipWaiting() {},
      clients: { claim() {} },
      location: { origin: "https://example.test" },
    },
    caches: {
      open: async () => ({ addAll: async () => {} }),
      keys: async () => names,
      delete: async name => removed.push(name),
    },
  });
  for (const name of ["install", "activate"]) {
    let result;
    listeners.get(name)({ waitUntil: promise => { result = promise; } });
    await result;
  }
  assert.deepEqual(removed, ["memoflow-v2", "memoflow-v4", "memoflow-v5", "memoflow-v6"]);
  for (const path of ["icon-192.png", "icon-512.png", "icon-512-maskable.png", "apple-touch-icon.png", "flexflow.svg"]) {
    assert.ok(requested.some(item => item.path === `/${path}?v=flexflow-1`), path);
  }
  assert.ok(requested.some(item => item.path === "/favicon.ico"));
  assert.ok(requested.every(item => item.cache === "reload"));
  for (const url of ["https://example.test/api/profile", "https://example.supabase.co/auth/v1/user"]) {
    listeners.get("fetch")({ request: { url, method: "GET" }, respondWith: () => assert.fail("private request intercepted") });
  }
});
