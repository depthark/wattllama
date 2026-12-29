// Public demo page only: answers the page's API calls from demo-data.js, no server behind it.
(() => {
  const D = window.WATTLLAMA_DEMO, DAY = 86400e3, now = Date.now.bind(Date);
  // Move the recording forward by whole days, and hold the clock at its time of day.
  const shift = Math.floor((now() - D.t) / DAY) * DAY, late = now() - D.t - shift;
  Date.now = () => now() - late;
  const move = (v) => typeof v === "number" ? (v > 1.6e12 && v < 4e12 ? v + shift : v)
    : typeof v === "string" ? (/^\d{4}-\d\d-\d\d$/.test(v) ? new Date(Date.parse(v) + shift).toISOString().slice(0, 10) : v)
    : Array.isArray(v) ? v.map(move)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, move(x)])) : v;

  // Live numbers: 40 s of generating, 20 s idle, with a little noise.
  function live() {
    const s = (now() / 1000) % 60, busy = s < 40, noise = (n) => (Math.random() - 0.5) * n;
    const L = structuredClone(D.live), g = L.gpus[0];
    if (busy) {
      Object.assign(g, { power: 172 + noise(16), temp: Math.round(61 + s / 10), util: Math.round(91 + noise(8)), fan: 38, clockSm: 2640, clockMem: 10501, memUtil: 54 });
      Object.assign(L.cpu, { power: 52 + noise(8), dram: 2.3, util: 44 + noise(8), mhz: 4150, temp: 62 });
    } else Object.assign(g, { power: 17 + noise(2), pstate: "P8" });
    g.power = Math.round(g.power * 10) / 10;
    const model = (id, nCtx, on) => ({ id, engine: "llama.cpp", processing: on, genRate: on ? 53 + noise(4) : 0,
      slots: [{ ctx: on ? Math.round(18200 + s * 53) : 0, nCtx, processing: on, speculative: false }] });
    return { ...L, t: Date.now(), sysW: (g.power + L.cpu.power + L.cpu.dram + 35) / 0.88,
      gpu: { n: 1, power: g.power, temp: g.temp, vramUsed: g.vramUsed, vramTotal: g.vramTotal, util: g.util, limit: g.limit, fan: g.fan },
      llm: { t: Date.now(), reachable: true, processing: busy, engines: [{ name: "llama.cpp", reachable: true }],
        models: [model(D.chat, 65536, busy), model(D.small, 8192, false)] } };
  }

  window.fetch = async (u) => {
    const body = u === "api/live" ? live() : u in D.api ? move(D.api[u]) : null;
    return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
  };
  // Downloads need the real server.
  addEventListener("DOMContentLoaded", () => {
    document.querySelector(".exp").hidden = true;
    document.getElementById("reportCsv").hidden = true;
  });
})();
