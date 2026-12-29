// Builds the public demo page (GitHub Pages): the real page from public/, with answers recorded
// from `server.mjs --demo` instead of a server. Usage: node tools/demo/build.mjs <output dir>
// Nothing of the building PC gets in: history is the made-up demo data, and hardware, live
// numbers and model cards are the samples in this file.
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "../..");
const REPO = "https://github.com/depthark/wattllama";
const out = path.resolve(process.argv[2] || path.join(ROOT, "site"));

const CHAT = "Qwen4-35B-A3B-Q4_K_M", SMALL = "d1-3B-Q4_K_M";
const SETUP = { pi: null, tasks: null, engines: [{ engine: "llama.cpp", models: [
  { id: CHAT, status: "loaded", kind: "text", args: [["ctx-size", "65536"], ["n-gpu-layers", "99"], ["flash-attn", "on"], ["jinja", ""]] },
  { id: SMALL, status: "loaded", kind: "text", args: [["ctx-size", "8192"], ["n-gpu-layers", "99"]] }] }] };
const LIVE = {
  sysW: 0, control: false, platform: "linux", lhm: "native", sensors: null, alerts: [],
  gpus: [{ index: "0", name: "NVIDIA GeForce RTX 4070", temp: 45, power: 20, vramUsed: 10632, vramTotal: 12282, util: 1, fan: 0,
    clockSm: 210, clockMem: 405, limit: 200, limitDefault: 200, limitMin: 100, limitMax: 200, safeMin: 120, safeMax: 200,
    throttle: [], pstate: "P2", pcie: "Gen4 x16", memUtil: 6 }],
  cpu: { power: 14, dram: 1.3, util: 8, measured: true, mhz: 2500, zoneC: null, temp: 41 },
  ram: { used: 20.4 * 2 ** 30, total: 32 * 2 ** 30 }, disk: { read: 120000, write: 260000 },
};

const freePort = () => new Promise((ok) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => ok(port)); }); });
const port = await freePort(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wattllama-demo-"));
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("DASH_")));
const dead = "http://127.0.0.1:9";
Object.assign(env, { DASH_HOST: "127.0.0.1", DASH_PORT: String(port), DASH_DATA_DIR: tmp, DASH_PI_DIR: path.join(tmp, "none"), DASH_TASKS: "",
  DASH_TOKEN: "", DASH_ALERT_WEBHOOK: "", DASH_PRICE_PER_KWH: "", DASH_CURRENCY: "", DASH_ALLOW_POWER_LIMIT: "0", DASH_LHM_URL: "",
  DASH_LLAMA_LOG: "", DASH_LLAMA_URL: dead, DASH_OLLAMA_URL: dead, DASH_LMSTUDIO_URL: dead, DASH_STRATA_URL: dead,
  DASH_REST_W: "35", DASH_PSU_EFF: "0.88", TZ: "UTC" });
const srv = spawn(process.execPath, ["--no-warnings", "--import", pathToFileURL(path.join(HERE, "clock.mjs")).href, path.join(ROOT, "server.mjs"), "--demo"],
  { env, stdio: "ignore" });

const api = {};
try {
  const get = async (u) => { const r = await fetch(`http://127.0.0.1:${port}/${u}`); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.json(); };
  for (let i = 0; ; i++) {
    try { await get("api/summary"); break; } catch (e) { if (i > 60 || srv.exitCode != null) throw e; await new Promise((r) => setTimeout(r, 500)); }
  }
  const m = (id) => id ? `&model=${encodeURIComponent(id)}` : "";
  const urls = ["api/summary", "api/runs", "api/efficiency", "api/alerts",
    ...["1h", "6h", "24h", "7d", "30d"].map((r) => `api/series?range=${r}`),
    ...[7, 14, 30].flatMap((d) => ["", CHAT, SMALL].map((id) => `api/heatmap?days=${d}${m(id)}`)),
    ...["24h", "7d", "30d"].flatMap((r) => ["", CHAT].map((id) => `api/requests?range=${r}${m(id)}`)),
    ...["this-month", "last-month", "7d", "30d", "this-year", "last-year", "all"].map((p) => `api/report?period=${p}`)];
  for (const u of urls) api[u] = await get(u);
  const { t } = await get("api/live");
  api["api/setup"] = SETUP;
  // No models here: made-up numbers must never become a "Share your result" issue.
  api["api/share"] = { version: "demo", os: "", cpu: "", ramGB: 0, gpus: [], models: [] };

  fs.mkdirSync(out, { recursive: true });
  for (const f of ["app.js", "style.css", "logo.svg"]) fs.copyFileSync(path.join(ROOT, "public", f), path.join(out, f));
  fs.copyFileSync(path.join(ROOT, "docs", "social-preview.png"), path.join(out, "social-preview.png"));
  fs.copyFileSync(path.join(HERE, "demo.js"), path.join(out, "demo.js"));
  const round = (k, v) => typeof v === "number" && !Number.isInteger(v) ? +v.toFixed(3) : v;
  fs.writeFileSync(path.join(out, "demo-data.js"), `window.WATTLLAMA_DEMO = ${JSON.stringify({ t, chat: CHAT, small: SMALL, live: LIVE, api }, round)};\n`);

  const desc = "See what WattLlama shows: whole-PC watts, temperatures, tokens and energy per token of local LLMs. Runs on Windows and Linux. Sample data.";
  let html = fs.readFileSync(path.join(ROOT, "public", "index.html"), "utf8");
  const swap = (from, to) => { if (html.split(from).length !== 2) throw new Error(`index.html: expected one ${from}`); html = html.replace(from, () => to); };
  swap("<title>WattLlama</title>", `<title>WattLlama live demo: watts and energy per token of local LLMs</title>
<meta name="description" content="${desc}">
<meta property="og:title" content="WattLlama live demo">
<meta property="og:description" content="${desc}">
<meta property="og:image" content="https://depthark.github.io/wattllama/social-preview.png">
<meta property="og:url" content="https://depthark.github.io/wattllama/">
<meta name="twitter:card" content="summary_large_image">`);
  swap("<main>", `<main>
  <div class="card" style="margin-bottom:14px"><b>Live demo with made-up sample data</b>, nothing here is a measurement.
    WattLlama runs on your own Windows or Linux PC and shows your numbers.
    <a href="${REPO}#install">Install it</a> · <a href="${REPO}">GitHub</a> · <a href="${REPO}/blob/main/RESULTS.md">real results</a></div>`);
  swap(`<script src="app.js"></script>`, `<script src="demo-data.js"></script>\n<script src="demo.js"></script>\n<script src="app.js"></script>`);
  fs.writeFileSync(path.join(out, "index.html"), html);
  console.log(`demo page: ${out}`);
} finally {
  const gone = new Promise((r) => srv.once("exit", r));
  if (srv.exitCode == null) { srv.kill(); await gone; }
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
