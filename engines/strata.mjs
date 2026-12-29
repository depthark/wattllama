// Strata (https://github.com/Niko1221/Strata). Its server reports everything in one place,
// GET /metrics (JSON): the engine's settings, what it is doing now, and the last finished
// requests with their exact counts and times.
//   generating now         live.state, live.tok_s
//   token counts           requests[]: exact, counted when a request ends
//   short requests         finished between two polls: their exact time, from requests[]
// The llama.cpp adapter leaves a Strata server alone, so sharing port 8080 is no problem.

import { getJSON } from "./common.mjs";

export const name = "Strata";

const num = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
const WORKING = new Set(["reading", "generating", "decoding"]);

export function create({ env, addTokens, addRequest = () => {} }) {
  const url = (env.DASH_STRATA_URL ?? "http://127.0.0.1:8080").replace(/\/$/, "");
  if (!url) return null;
  const headers = env.DASH_STRATA_API_KEY ? { authorization: `Bearer ${env.DASH_STRATA_API_KEY}` } : {};
  let seen = null, lastPoll = 0;       // seen: ids of the finished requests of the previous poll

  async function read() {
    const j = await getJSON(`${url}/metrics`, { headers });
    if (!j?.engine?.model || !Array.isArray(j.requests)) throw new Error("not a Strata server");
    return j;
  }

  async function poll() {
    const j = await read(), E = j.engine, L = j.live || {}, id = String(E.model);
    // Strata's own clock, so request times and poll times compare even across machines.
    const now = num(j.time) * 1000 || Date.now();
    const processing = WORKING.has(L.state), speculative = !!E.drafting && E.drafting !== "off";
    let busy = 0;
    for (const r of seen ? j.requests : []) {            // the first poll only learns what is already done
      if (!r?.id || seen.has(r.id)) continue;
      const gen = num(r.output_tokens), cached = Math.min(num(r.reused), num(r.prompt_tokens)), pp = num(r.prompt_tokens) - cached;
      const ms = num(r.prompt_ms) + num(r.decode_ms), end = (num(r.time) + num(r.duration_s)) * 1000;     // time = when it started
      addTokens(id, gen, pp, 1);
      addRequest({ ts: end || Date.now(), model: id, ctx: num(r.prompt_tokens) + gen, nCtx: E.context || null, pp, ppMs: r.prompt_ms,
        gen, genMs: r.decode_ms, draftAcc: r.drafts_offered ? r.drafts_accepted : null, draftGen: r.drafts_offered || null, cached });
      busy += Math.max(0, Math.min(end, now) - Math.max(end - ms, lastPoll));     // only the part since the last poll
    }
    seen = new Set(j.requests.map((r) => r?.id));
    const dt = lastPoll ? now - lastPoll : 0;
    lastPoll = now;
    return { tokenSource: "metrics", models: [{ id, kind: "text", processing,
      busySec: processing ? 0 : Math.max(0, Math.min(busy, dt)) / 1000,
      genRate: processing ? num(L.tok_s) : 0,
      slots: [{ processing, ctx: processing ? num(L.prompt_tokens) + num(L.generated) : 0, nCtx: E.context || null, speculative }] }] };
  }

  async function setup() {
    const E = (await read()).engine;
    return { mode: "server", models: [{ id: String(E.model), status: "loaded", kind: "text",
      args: [["ctx-size", E.context], ["kv", E.kv], ["drafting", E.drafting], ["expert cache", E.expert_cache_mib ? `${E.expert_cache_mib} MiB` : null], ["engine", E.version]]
        .filter(([, v]) => v != null && v !== "").map(([k, v]) => [k, String(v)]) }] };
  }

  return { name, url, poll, setup };
}
