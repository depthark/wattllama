// Preloaded into the demo server (node --import): the clock says 18:30 today, so the snapshot
// always ends in the evening of a busy day, whatever time the build runs.
const Real = Date;
const target = new Real(); target.setHours(18, 30, 0, 0);
const offset = target.getTime() - Real.now();
globalThis.Date = class extends Real {
  constructor(...a) { if (a.length) super(...a); else super(Real.now() + offset); }
  static now() { return Real.now() + offset; }
};
