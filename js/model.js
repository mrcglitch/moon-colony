// Turns colony.json into everything the world and the panel need.

export const cleanHandle = (h) => String(h || '').trim().replace(/^@/, '').replace(/[^A-Za-z0-9._]/g, '').slice(0, 30);

export const DEFAULT_RULES = {
  followsPerModule: 20,
  bunksPerModule: 16,
  bunksFirstFloor: 8,
  sharesPerCanister: 10,
  canisterOxygen: 5,
  beaconSegments: 20,
  beaconFollowersPerSegment: 100,
  podsUnlockAt: 50,
  pods: 10,
  apartmentsUnlockDay: 14,
  apartments: 4,
  maxModules: 30,
};

export const MODULE_NAMES = ['COMMAND', 'BUNK ROOM', 'MESS HALL', 'GREENHOUSE', 'LAB', 'RADIO ROOM', 'WORKSHOP', 'MED BAY', 'GYM', 'OBSERVATORY', 'ARCADE', 'LIBRARY'];

export function buildModel(d) {
  const R = { ...DEFAULT_RULES, ...(d.rules || {}) };
  const slug = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 20);
  const cols = (d.colonists || []).map((c, i) => ({
    ...c,
    // People are shown by name. Their Instagram handle (when we know it) is only used for the link on their card.
    known: !!cleanHandle(c.handle),
    label: String(c.name || '').trim().slice(0, 24) || (cleanHandle(c.handle) ? '@' + cleanHandle(c.handle) : 'Colonist'),
    handle: cleanHandle(c.handle) || slug(c.name),
    role: String(c.role || 'Colonist').slice(0, 40),
    look: c.look ? String(c.look).slice(0, 20) : '',
    fact: String(c.fact || '').slice(0, 140),
    joined: Number(c.joined) || 0,
    points: { week: Number(c.points?.week) || 0, all: Number(c.points?.all) || 0 },
    idx: i,
    home: null,
  })).filter((c) => c.handle);
  const founder = cols.find((c) => c.founder) || null;
  const residents = cols.filter((c) => !c.founder);
  const followers = Number(d.stats?.followers) || 0;
  const shares = Number(d.stats?.shares) || 0;
  const modules = Math.max(1, Math.min(R.maxModules, 1 + Math.floor(followers / R.followsPerModule)));
  const colonyPoints = residents.reduce((s, c) => s + c.points.all, 0);
  const beacon = Math.min(R.beaconSegments, Math.floor(followers / R.beaconFollowersPerSegment));
  const day = Number(d.day) || 0;
  const podsOpen = residents.length >= R.podsUnlockAt;
  const aptsOpen = day >= R.apartmentsUnlockDay;

  const tie = (a, b) => a.joined - b.joined || a.idx - b.idx;
  const byAll = [...residents].sort((a, b) => b.points.all - a.points.all || b.points.week - a.points.week || tie(a, b));
  const byWeek = [...residents].sort((a, b) => b.points.week - a.points.week || b.points.all - a.points.all || tie(a, b));

  const taken = new Set();
  if (aptsOpen) byAll.filter((c) => c.points.all > 0).slice(0, R.apartments).forEach((c, i) => { c.home = { kind: 'apt', idx: i }; taken.add(c); });
  if (podsOpen) byWeek.filter((c) => !taken.has(c) && c.points.week > 0).slice(0, R.pods).forEach((c, i) => { c.home = { kind: 'pod', idx: i }; taken.add(c); });

  // the Command floor has 8 bunks, every module above it has 16
  const capOf = (i) => (i === 0 ? R.bunksFirstFloor : R.bunksPerModule);
  const baseOf = (i) => (i === 0 ? 0 : R.bunksFirstFloor + (i - 1) * R.bunksPerModule);
  const cap = baseOf(modules);
  // bunks go to the highest-ranked colonists (all-time points, then who joined first)
  const dormers = [founder, ...byAll.filter((c) => !taken.has(c))].filter(Boolean);
  let slot = 0, camp = 0;
  for (const c of dormers) {
    if (slot < cap) { let mi = 0; while (slot >= baseOf(mi + 1)) mi++; c.home = { kind: 'dorm', module: mi, slot: slot - baseOf(mi), count: capOf(mi), tier: slot < 4 ? 'suite' : slot < 12 ? 'standard' : 'basic' }; slot++; }
    else c.home = { kind: 'camp', idx: camp++ };
  }

  const moduleNames = Array.from({ length: modules }, (_, i) => String((d.moduleNames || [])[i] || MODULE_NAMES[i % MODULE_NAMES.length] + (i >= MODULE_NAMES.length ? ` ${Math.floor(i / MODULE_NAMES.length) + 1}` : '')).toUpperCase().slice(0, 18));

  // arrivals grouped by day, newest first
  const byDay = new Map();
  for (const c of [...residents].sort(tie)) {
    if (!byDay.has(c.joined)) byDay.set(c.joined, []);
    byDay.get(c.joined).push(c);
  }
  const arrivals = [...byDay.entries()].sort((a, b) => b[0] - a[0]).map(([d, list]) => ({ day: d, list }));

  const rankWeek = new Map(byWeek.map((c, i) => [c, i + 1]));
  const rankAll = new Map(byAll.map((c, i) => [c, i + 1]));

  // a coming event (meteor shower): the shield is charged by follows and shares, and what happens on the day depends on how full it is
  let event = null;
  if (d.event && d.event.day != null) {
    const e = d.event, pf = Number(e.perFollow ?? 1), ps = Number(e.perShare ?? 3), goal = Number(e.goal) || 200;
    const power = Math.round(followers * pf + shares * ps);
    const pct = Math.max(0, Math.min(100, Math.round((power / goal) * 100)));
    const daysLeft = Number(e.day) - day;
    event = {
      name: String(e.name || 'Meteor shower').toUpperCase().slice(0, 24), text: String(e.text || '').slice(0, 220),
      day: Number(e.day), daysLeft, power, goal, pct, perFollow: pf, perShare: ps,
      state: daysLeft > 0 ? 'incoming' : daysLeft === 0 ? 'now' : 'over',
      outcome: pct >= 100 ? 'safe' : pct >= 50 ? 'damaged' : 'wrecked',
    };
  }

  return {
    d, R, cols, event, founder, residents, byAll, byWeek, rankWeek, rankAll,
    name: d.name || 'Moon Colony',
    handle: cleanHandle(d.handle),
    day, followers, shares, modules, moduleNames,
    canisters: Math.floor(shares / R.sharesPerCanister),
    oxygen: Math.max(0, Math.min(100, Number(d.oxygen?.level ?? 100))),
    dailyDrop: Number(d.oxygen?.dailyDrop ?? 5),
    colonyPoints, beacon, beaconMax: R.beaconSegments,
    beaconNext: followers % R.beaconFollowersPerSegment,
    arrivals,
    newToday: day > 0 ? (byDay.get(day) || []) : [],
    podsOpen, podCount: R.pods, podsUnlockAt: R.podsUnlockAt,
    aptsOpen, aptsUnlockDay: R.apartmentsUnlockDay,
    campCount: camp,
    bunks: cap,
    bunksOf: capOf,
    bunkBase: baseOf,
    followsPerModule: R.followsPerModule,
    nextProgress: followers % R.followsPerModule,
    shops: (d.shops || []).slice(0, 3).map((s) => ({ name: String(s.name || '').toUpperCase().slice(0, 16), handle: cleanHandle(s.handle), sponsor: !!s.sponsor })),
    history: d.history || [],
    log: d.log || [],
  };
}

