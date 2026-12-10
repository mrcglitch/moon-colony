# Moon Colony — Launch Reel (Day 0)

**Story:** we're stranded on the moon. To get home we have to keep a colony alive long enough to build the Beacon, a tower strong enough to signal Earth. The followers are the crew.

**Format:** 1080×1920 vertical, 60fps, about 46 s. It works with the sound off (every key line is on screen).
**Look:** the live site's own pixel world, filmed with a moving camera. Pixel titles and clean captions.
**VO tone:** calm and a little lonely, as if from a stranded astronaut who is hopeful, not dramatic. Short lines with space between them.

| # | Time | Picture | On-screen text | VO (to record) |
|---|---|---|---|---|
| 1 | 0:00–0:04 | Close on Earth among the stars and shooting stars. The camera falls away from it, down to the grey moon and a single tiny room. | THAT'S HOME → **WE'RE STRANDED ON THE MOON** | "That's home. And we're stuck up here." |
| 2 | 0:04–0:07.5 | Push into the room. One person paces past the screens and bunks. | DAY 0 · **ONE ROOM. ONE PERSON. ME.** | "One room. One person. Me." |
| 3 | 0:07.5–0:11 | Slide to the oxygen tank. It drains from 100% to 80% and the alarm blinks red. | OXYGEN · **THE AIR DROPS 5% A DAY** | "And the air drops five percent every day." |
| 4 | 0:11–0:18 | Up to the roof. Wall panels click into the empty frame one by one, then a whole new room is built. | **1 FOLLOW = 1 PANEL** → **20 PANELS = A NEW ROOM** | "Every follow adds a panel. Twenty panels, a new room." |
| 5 | 0:18–0:24.5 | New colonists pop in with green NEW tags. A speech bubble shows a comment: "Maya · Botanist". A ghost "@YOU?" waits in an empty bunk. | **COMMENT YOUR NAME + JOB** → **YOU MOVE IN TOMORROW** | "Comment your name and your job, and tomorrow you move in." |
| 6 | 0:24.5–0:29 | A canister parachutes down onto the tank, and the oxygen jumps back up with a cyan flash. | **10 SHARES = +5% AIR** | "Share it, and we get more air." |
| 7 | 0:29–0:34 | Fast pan right along a row of pods lighting up, then the apartments. | **TOP 10 GET THEIR OWN POD** → **TOP 4 GET AN APARTMENT** | "The hardest workers get their own pods." |
| 8 | 0:34–0:40 | Whip to the Beacon. Tilt up as it builds segment by segment, then the beam fires up into the sky. | **TOGETHER WE BUILD THE BEACON** → **SIGNAL EARTH. GO HOME.** | "And together, we build the Beacon. If it reaches Earth before the air runs out, we go home." |
| 9 | 0:40–0:46 | Pull out to the whole colony under the stars, with Earth in the sky. End card. | **MOON COLONY** · Stranded. Building our way home. · **DAY 1 STARTS NOW** · Comment your name + job to move in | "Day one starts now. Comment your name and your job." |

## VO full read (about 40 s at a relaxed pace)

> That's home. And we're stuck up here.
> One room. One person. Me.
> And the air drops five percent every day.
> Every follow adds a panel. Twenty panels, a new room.
> Comment your name and your job, and tomorrow you move in.
> Share it, and we get more air.
> The hardest workers get their own pods.
> And together, we build the Beacon. If it reaches Earth before the air runs out, we go home.
> Day one starts now. Comment your name and your job.

## Caption for the post

Day 0 🌑 We're stranded on the moon. The air drops 5% a day.

🧱 Follow → 1 panel. 20 panels = a new room
💬 Comment your name + the job you'd do → you move in tomorrow
🔁 Share → 10 shares = +5% oxygen
📡 Build the Beacon together. Signal Earth. Go home.

Find your bunk → link in bio

#pixelart #indiegame #worldbuilding #interactivestory #mooncolony

## Notes

- The colonist names in the video are made up for the trailer. From Day 1, the daily videos use real commenters.
- Timings live in `video/film.js` (the `T` table). When the VO arrives, the scenes get re-timed to it and the audio is mixed in.

## Day 1 reel

Built from the real data: `FILM=film1 AUDIO=video/audio/day1/final.m4a OUT=video/out/day1-reel.mp4 node video/record.mjs`, cover `THUMB=thumb1 OUT=cover_day1.png node video/thumb.mjs`, audio `video/mix1.sh`. Scene times in `video/film1.js` follow the VO word timings.

## Reel 2 (template: result first, "previously", replay, sound effects; 30 s max)
Picture: `film2.js` + `timeline2.mjs` (numbers come from data/colony.json). Sound: `mix2.mjs`. VO = ImagineArt "Brian", speed 0.95, stability 0.55, one clip per line saved as `audio/day2/vo/L1.mp3 ... L10.mp3`; start times are fixed in mix2.mjs (L8 follows the follow that finishes the floor). Each clip must be shorter than the gap to the next one.
- L1 (0.5s): "{N} of you moved in overnight."
- L2 (3.0s): "And the colony grew a floor."
- L3 (5.9s): "Yesterday... it was just me."
- L4 (9.6s): "One floor. Empty bunks."
- L5 (12.0s): "You commented your jobs. And you moved in."
- L6 (15.6s): "Not enough bunks. The rest had to wait."
- L7 (17.6s): "{F} follows. Every one built a panel."
- L8 (floor time): "A new floor. Sixteen new bunks."
- L9 (24.2s): "{fighter name} hunts the aliens."
- L10 (27.1s): "Day two starts now."
Render: `FILM=film2 OUT=out/day2-reel2.mp4 AUDIO=audio/day2/final.m4a node video/record.mjs`
