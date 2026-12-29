// The public demo page (tools/demo): it builds, answers every API call the page makes, and
// contains nothing of the PC that built it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("demo page builds, covers the page's API calls and leaks nothing", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "wattllama-site-"));
  try {
    const r = spawnSync(process.execPath, [path.join(ROOT, "tools/demo/build.mjs"), out], { encoding: "utf8", timeout: 90_000 });
    assert.equal(r.status, 0, r.stderr);
    const raw = fs.readFileSync(path.join(out, "demo-data.js"), "utf8");
    const { api, live } = JSON.parse(raw.replace(/^window\.WATTLLAMA_DEMO = /, "").replace(/;\s*$/, ""));
    const known = new Set([...Object.keys(api).map((u) => u.split("?")[0]), "api/live", "api/gpu/power-limit", "api/export.csv", "api/report.csv"]);
    for (const [u] of fs.readFileSync(path.join(ROOT, "public/app.js"), "utf8").matchAll(/api\/[a-z][a-z./-]*/g)) assert.ok(known.has(u), `${u} is not in the demo`);
    assert.ok(api["api/summary"].today.gen > 0, "today has tokens");
    assert.deepEqual(api["api/share"].models, [], "made-up numbers cannot be shared as a result");
    assert.equal(live.control, false);
    for (const s of [os.hostname(), os.homedir()]) assert.ok(!raw.includes(JSON.stringify(s).slice(1, -1)), "nothing of the building PC");
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});
