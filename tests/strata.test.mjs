import assert from "node:assert/strict";
import test from "node:test";
import * as llamacpp from "../engines/llamacpp.mjs";
import * as strata from "../engines/strata.mjs";
import { mockServer, tokenSink } from "./helpers.mjs";

// Shaped like a real answer of Strata 0.2.44 (engine 0.1.94), shortened.
const ENGINE = { model: "qwen4-35b-a3b", context: 65536, kv: "int8", version: "0.1.94", drafting: "dflash2", expert_cache_mib: 5716 };
const IDLE = { state: "idle", prompt_tokens: null, generated: null, tok_s: null };
const req = (id, end, o = {}) => ({ id, time: end - 1.5, duration_s: 1.5, prompt_tokens: 100, reused: 40, output_tokens: 250, prompt_ms: 400, decode_ms: 600, drafts_offered: 209, drafts_accepted: 100, ...o });

test("Strata: exact counts once, busy time of short requests, live state", async () => {
  let m = { engine: ENGINE, live: IDLE, requests: [req("old", 90)], time: 100 };
  const api = await mockServer({ "/metrics": () => m });
  const { got, addTokens } = tokenSink(), requests = [];
  try {
    const e = strata.create({ env: { DASH_STRATA_URL: api.url }, addTokens, addRequest: (r) => requests.push(r) });
    let p = await e.poll();
    assert.equal(got.size, 0, "requests from before the start are not counted");
    assert.equal(p.models[0].processing, false);

    m = { ...m, requests: [req("a", 101.5), req("old", 90)], time: 102 };
    p = await e.poll();
    assert.deepEqual(got.get("qwen4-35b-a3b"), { gen: 250, pp: 60, req: 1 }, "reused prompt tokens are not prefill");
    assert.equal(p.models[0].busySec, 1);
    assert.deepEqual({ ...requests[0] }, { ts: 101500, model: "qwen4-35b-a3b", ctx: 350, nCtx: 65536, pp: 60, ppMs: 400, gen: 250, genMs: 600, draftAcc: 100, draftGen: 209, cached: 40 });

    m = { ...m, live: { state: "generating", prompt_tokens: 32, generated: 75, tok_s: 78.1 }, time: 104 };
    p = await e.poll();
    assert.equal(got.get("qwen4-35b-a3b").gen, 250, "the same request is not counted twice");
    assert.equal(p.models[0].processing, true);
    assert.equal(p.models[0].genRate, 78.1);
    assert.equal(p.models[0].slots[0].ctx, 107);

    m = { ...m, live: IDLE, requests: [req("b", 104.5, { time: 94.5, duration_s: 10, decode_ms: 9600 }), ...m.requests], time: 106 };
    p = await e.poll();
    assert.equal(p.models[0].busySec, 0.5, "only the part after the last poll: the rest was seen live");
    const s = await e.setup();
    assert.ok(s.models[0].args.some(([k, v]) => k === "drafting" && v === "dflash2"));
  } finally { api.close(); }
});

test("Strata and llama.cpp on one port: each adapter takes only its own server", async () => {
  const st = await mockServer({ "/metrics": { engine: ENGINE, live: IDLE, requests: [], time: 1 }, "/slots": [{ id: 0, is_processing: true }],
    "/models": { data: [{ id: "qwen4-35b-a3b", owned_by: "strata", status: { value: "loaded" } }] } });
  const ll = await mockServer({ "/metrics": "llamacpp:tokens_predicted_total 5\n", "/models": { data: [{ id: "m.gguf", owned_by: "llamacpp" }] } });
  try {
    await assert.rejects(llamacpp.create({ env: { DASH_LLAMA_URL: st.url }, addTokens: () => {} }).poll(), /Strata/);
    await assert.rejects(strata.create({ env: { DASH_STRATA_URL: ll.url }, addTokens: () => {} }).poll());
    assert.equal(strata.create({ env: { DASH_STRATA_URL: "" }, addTokens: () => {} }), null);
  } finally { st.close(); ll.close(); }
});
