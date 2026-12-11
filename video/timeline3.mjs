// Reel 3 (Day 2): the meteor shower. Hook = what happens if we fail, then two days earlier and how the shield works.
export const T = {
  end: 30.0,
  flip: 5.6,     // cut from the destroyed base back to two days earlier
  mir: 9.4,      // Mir spots the shower
  aiman: 14.6,   // the shield generator
  charge0: 18.3, charge1: 22.0, // the shield fills
  nope: 22.1,    // 39%, not enough
  storm: 24.3,   // rocks get through the gap
  card: 26.8,
};
export const POWER = { goal: 200, perFollow: 1, perShare: 3 };
export function shieldAt(t, D) {
  const power = D.stats.followers * POWER.perFollow + D.stats.shares * POWER.perShare;
  const full = Math.min(100, Math.round((power / POWER.goal) * 100));
  const k = Math.max(0, Math.min(1, (t - T.charge0) / (T.charge1 - T.charge0)));
  const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
  return { power: Math.round(power * e), pct: Math.round(full * e), fullPct: full, fullPower: power };
}
