# Moon Colony

We're stranded on the moon. Instagram followers build the colony: follows build modules, a comment with your name and job moves you in, and shares send oxygen. Together the colony builds the Beacon to signal Earth and go home, before the air runs out.

- Live site: GitHub Pages (see the repo's Pages settings)
- Demo with sample colonists: add `?demo` to the URL
- Jump to someone: `?h=handle`

Plain static site: `index.html`, `style.css`, `js/`, and one data file. No build step.

## The data file

Everything the site shows comes from `data/colony.json`. The daily job (Instagram API → Claude) only needs to rewrite this file and push.

| Field | What it is |
|---|---|
| `name`, `handle` | Colony name and the Instagram handle (no @) |
| `day` | Current day of the season |
| `stats.followers`, `stats.shares` | Real totals from Instagram |
| `oxygen.level` | Oxygen % today. Daily job: `level - dailyDrop + new canisters × canisterOxygen` |
| `oxygen.dailyDrop` | % lost per day |
| `rules` | Tuning numbers (follows per module, pods unlock, etc.) |
| `moduleNames` | Optional names chosen by module leaders, e.g. `["COMMAND", "THE NOODLE BAR"]` |
| `colonists[]` | `handle`, `role`, `fact`, `joined` (day), `points.week`, `points.all`, `founder` (only one) |
| `shops[]` | Up to 3 Supply Depot shops: `name`, `handle`, `sponsor` |
| `history[]` | One entry per day: `day`, `followers`, `oxygen`, `colonists` |
| `log[]` | Newest first: `day`, `text` |

The site works out the rest itself:

- Modules = 1 + followers ÷ `followsPerModule`
- Bunks go to the highest-ranked colonists (all-time points, ties by who joined first); anyone without a bunk waits in Crater Camp
- Pods open at `podsUnlockAt` colonists and go to this week's top `pods`
- Apartments open on `apartmentsUnlockDay` and go to the all-time top `apartments`
- Beacon segments = followers ÷ `beaconFollowersPerSegment` (100), so the full tower takes `beaconSegments` × 100 followers

## House rules

Every number is real. Points, votes and homes are never sold. Paid things carry a sponsor sign. Handles are checked before they appear, and anyone can ask to be removed.

## Jobs on the map

Each colonist's job changes how they look and where they spend the day (see `GEAR` and `DUTIES` in `js/world.js`): guards patrol outside, botanists tend a planter, chefs cook at a fire, builders hammer at the work site, comms staff man an antenna, miners dig, janitors sweep. Jobs we don't recognise stay home. Add a keyword to the table to teach it a new job.
