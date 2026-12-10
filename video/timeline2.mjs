// Day-2 reel timeline: shared by the film (browser) and the audio cues (node), so picture and sound line up.
// Everything that depends on the colony's numbers is derived from data/colony.json.
export const T = {
  end: 30.0,
  flip1: 4.6,   // cut back to "previously"
  flip2: 8.7,   // cut forward to "today", replay
  arr0: 9.0, arrEnd: 11.8,
  bus0: 11.9, bus1: 12.8,
  ramp0: 12.8, ramp1: 15.8, // followers climb, the new floor is built
  fight: 17.0,  // meet the colony: alien hunter, miner, explorers, rocket guy
  dig: 19.3,
  bike: 21.4,
  rocket: 23.5,
  card: 26.7,
};

export function plan(D) {
  const N = D.colonists.filter((c) => !c.founder).length;
  const F = D.stats.followers;
  const f0 = ((D.history || []).find((h) => h.day === 0) || {}).followers ?? 2;
  const dtA = Math.min(0.3, (T.arrEnd - T.arr0) / Math.max(1, N));
  const arrivals = Array.from({ length: N }, (_, i) => T.arr0 + i * dtA);
  const steps = Math.max(0, F - f0);
  const dtF = steps ? (T.ramp1 - T.ramp0) / steps : 1;
  const followTimes = Array.from({ length: steps }, (_, k) => T.ramp0 + k * dtF); // time follower number f0+1+k lands
  const perModule = (D.rules && D.rules.followsPerModule) || 20;
  const t20 = followTimes[perModule - f0 - 1] ?? null; // the follow that finishes the next floor
  return { N, F, f0, arrivals, followTimes, t20, perModule };
}

// what the colony looks like at time t
export function stateAt(t, P) {
  if (t < T.flip1) return { phase: 'now', nCol: P.N, followers: P.F };
  if (t < T.flip2) return { phase: 'past', nCol: 0, followers: P.f0 };
  const nCol = P.arrivals.filter((a) => a <= t).length;
  const followers = P.f0 + P.followTimes.filter((a) => a <= t).length;
  return { phase: 'replay', nCol, followers };
}
