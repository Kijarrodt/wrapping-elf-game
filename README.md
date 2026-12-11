# Wrapping Panic! — Santa's Newest Wrapping Elf

Playable 3D browser game for the **Meshy #SomeonesSanta Co-Create Challenge**
(11 Dec 2026 – 1 Jan 2027 UTC), **"Bring it to Life" (game)** category,
**Wish #3 by Novare**:

> "Dear Santa, I wish someone would make a game where you're Santa's newest
> wrapping elf, and the conveyor belt keeps sending gifts that refuse to be
> wrapped: a cactus, a trumpet, a very angry cat"

Static files — no build step. Host on GitHub Pages / itch.io, or run locally.

## How to play

- **Goal:** You're Santa's newest wrapping elf on the night shift. Wrap
  **15 gifts** before your **60-second** shift ends.
- **Click / tap a gift** on the belt to wrap it: **+10 points**. The elf
  reaches out, paper bursts, and the gift is done.
- **Space** wraps the gift nearest the elf. **P** pauses.
- **Do NOT click the troublemakers** — just let them ride past:
  - 🌵 **Cactus** — prick! **−1 heart**.
  - 🎺 **Trumpet** — loud blast! **Stunned for 2 seconds** (can't wrap).
  - 🐱 **Angry cat** — scratch! **−1 heart** + screen shake + the cat rears up.
- A normal gift that falls off the end of the belt **unwrapped = missed,
  −1 heart**.
- Lose all **3 hearts** (or run out of time) and the shift is over.
- The belt **speeds up** every 15 seconds and troublemakers appear more
  often later in the shift. Win bonus: +5 points per second left.

## Files

| File | Description |
| --- | --- |
| `index.html` | Page + HUD + menu / win / lose screens |
| `game.js` | All game logic (Three.js) |
| `wrapping-elf.glb` | Hero model — the wrapping elf, made with Meshy (9.8 MB) |
| `angry-cat-fixed.glb` | The angry cat, made with Meshy, fixed in Blender — the floating Santa-hat pom-pom was removed (9.9 MB) |

## Hero models (MODEL_SWAP)

Both hero subjects are **real Meshy GLBs** — never procedural stand-ins
(the cactus and trumpet are simple procedural props, as they are simple
geometric objects in real life).

- `MODEL_SWAP` at the top of `game.js` holds both paths, target heights
  and facing rotations. Models are normalized after load (uniform scale to
  target height, bottom at y=0, centered) so the game never depends on the
  GLB's original origin.
- If a GLB fails to load, the game records `game.loadError` and reports it —
  it does **not** silently substitute a procedural elf or cat.

## Tech

- Three.js **0.160.0** via CDN (import map, jsdelivr) + GLTFLoader.
- Workshop scene: scrolling conveyor belt with spinning end rollers,
  Christmas tree with ornaments, snowy window with falling snow, twinkling
  light strings, wooden floor, warm lighting + shadows.
- Juice: paper-burst confetti, "+10" score popups, screen shake, damage
  flash, stun flash, elf reach / happy-bounce / flinch / dizzy animations,
  cat wobble + hiss rear-up.
- Responsive: portrait phones pull the camera back and widen the FOV
  (same pattern as Hanoman Terbang). Touch tap + mouse click + Space.

## Run locally

```bash
cd ~/workspace/meshy-someonesanta/wrapping-elf-game
python3 -m http.server 8472
# open http://127.0.0.1:8472/
```

## Verification (actually played in headless Chrome, 11 Dec 2026)

Three full playthrough rounds (Puppeteer + SwiftShader, vendored Three.js
for the test harness only — the shipped game uses the CDN):

- **Both Meshy GLBs load and are visible** (elf + fixed cat, `loadError: null`).
- **Menu → play → wrap gifts** via real mouse clicks: score rises +10/wrap,
  paper-burst confetti + "+10" popup, elf reach + happy bounce.
- **Cat click (fresh coordinates): hearts 3 → 2**, screen shake, cat rears up.
- **Cactus click (clean): hearts 3 → 2.**
- **Trumpet click: STUNNED for 2s** (verified via the stun flag + STUNNED chip).
- **Win: 15 wraps → win screen** (score 280 = 150 + 130 time bonus,
  25.8s left), then **Play Again restarts** cleanly (0 wraps, 3 hearts).
- **Lose: 3 damage hits → 0 hearts → lose screen**, then **Try Again
  restarts** cleanly.
- **Zero console errors** across all three rounds (`CONSOLE ERRORS: NONE`).
- Landscape + portrait screenshots in `shots/` (menu, wrap burst, cat on
  the belt, win, lose, gameplay both orientations).

Notes from verification (fixed during testing, all in the shipped files):

- The elf first stood behind the belt and read as tiny — moved to the
  front-left, enlarged (2.3 units), 3/4 facing, so the hero is unmissable.
- Portrait first framed the belt as a thin strip with the elf half cut off —
  portrait now frames the working zone (elf end fully visible, items enter
  from the right edge) and the back wall was raised to 14 units.
- Belt texture initially scrolled ~6× faster than the items; divisor fixed
  (offset 1.0 = one full 22-unit belt).

## Framing fix — cat unreadable, portrait mostly empty floor (11 Dec 2026)

Parent review of the screenshots found two defects; fixed with framing
and scale only (no mechanics, HUD, balance, or screen-text changes):

- **Cat nearly invisible:** `MODEL_SWAP.cat.targetHeight` 1.0 → **2.0**,
  and belt props scaled up — gifts **1.5×**, cactus **1.8×**, trumpet
  **1.7×** (`ITEM_SCALE` in `spawnItem`). Click-aim heights (`AIM_Y`)
  and score-popup heights raised to match the new sizes.
- **Cameras tightened, level look:** landscape `{fov 55, y 3.6, z 11.8,
  lookY 3.6}` (was y 4.4, z 13.5, lookY 1.7); portrait `{fov 58, x -5.0,
  y 3.6, z 13.5, lookX -5.0, lookY 3.6}` (was fov 68, x -4.5, y 4.8,
  z 17.1, lookX -4.5, lookY 1.8). The level look puts the belt at
  ~67–71% of frame height, so the empty floor below shrinks from ~45%
  to ~26–30% and the wall/lights still fill the top. Portrait lookX
  is -5.0, not -4.2: at -4.2 the elf was half cut off at the left edge.
- **Verified** with `shots/verify-fix.js` (+ `verify-portrait.js`,
  `verify-reshoot.js`; headless Chrome + SwiftShader, vendored Three.js
  in-memory only — shipped files use the CDN): win path 15 wraps →
  win screen (score 450, 3 hearts, 59.9s left, `loadError: null`),
  zero console errors, both GLBs load. New screenshots in `shots/`:
  `09-cat-close-landscape.png`, `10-cat-close-portrait.png`,
  `11-trouble-readable-landscape.png`, `12-win-after-fix.png` — the cat
  reads as an orange tabby with a red Santa hat in both orientations,
  cactus and trumpet are clearly readable, elf fully visible, no
  overlap between the bigger cat and the elf.
- SwiftShader runs this game at ~0.04× real time (two ~10 MB GLBs +
  shadows in software rendering) — a test-environment artifact, not a game
  bug; on a real phone/GPU browser it runs at full speed. The fast test
  copy (shadows off, 640×360) exists only in `../test-harness/game-fast/`.

## Chevron direction + character gait fix (11 Dec 2026, after the user's own playtest)

The user playtested on her phone and found two real issues; fixed with
framing/animation only (no mechanics, scoring, hearts, timer, difficulty,
HUD, or screen-text changes):

- **FIX A — Belt chevrons pointed the wrong way:** items travel LEFT, but
  the chevrons on the belt texture pointed RIGHT. The chevron path in the
  belt texture is now mirrored (apex left), and the texture scroll
  (`beltTex.offset.x`, playing + menu) and the end rollers now move in the
  same direction as the items (left). Verified in
  `shots/13-chevrons-left.png` (+ `13-chevrons-left-clip.png`): chevrons
  visibly point left. (The scroll direction itself was fixed by the sign
  flip and code-reading, not demonstrated in a frame pair.)
- **FIX B — Characters moved stiffly:** both hero GLBs are SINGLE MERGED
  MESHES with no skeleton, so legs/arms/tails cannot move independently —
  all animation is whole-model transforms (position, rotation, scale).
  Within that limit:
  - **Cat (new `updateCatGait()`, `CAT_STRIDE = 0.9`):** walking rhythm
    synced to belt speed — one bob per step (`0.09 * (1 - cos) / 2`),
    forward lean `0.10 + 0.03 * sin` (top tips toward −X, the travel
    direction), side roll `±0.06`, yaw wiggle `±0.07`. Hiss rear-up fixed
    too: it used `rotation.x`, which rolled the cat sideways; it now uses
    `rotation.z = −0.45 * sin` (pitch back) + shake. Gait also runs for
    the cat in the menu backdrop (speed 1.6).
  - **Elf:** bigger wrap step (`+0.7` toward the gift, lean `−0.16`,
    grab dip `−0.06`), sharper flinch (recoil `−0.5`, crouch `−0.08`),
    stronger dizzy wobble (`0.25` + side wobble), idle breathing (scale
    `1 ± 0.02`) + slow look-around (`rotation.y ± 0.1`). **Win:** the elf
    now jumps (`winT = 1.6`) while the win screen shows, and the
    celebration bursts actually fly — the new `won` branch in `animate()`
    runs `updateBursts()` (they were frozen before). Lost: the elf slumps.
  - **Gifts on the belt:** bob `±0.06` + tilt rock `±0.05`; cactus and
    trumpet bob `±0.04` so the whole belt feels alive.
- **Verified** with `shots/verify-gait.js` (headless Chrome + SwiftShader,
  vendored Three.js in-memory only): `shots/13-gait-1..4.png` — four
  clipped frames of the cat mid-belt at different step phases
  (`stepPhase` 0.80 / 2.34 / 0.50 / 2.66 mod 2π, body height 1.005–1.085):
  the low frames show paws planted on the belt, the high frames show the
  body raised with paws lifted — the walking bob reads. Tilt variation is
  subtle (lean 0.114–0.122); the bob is the visible signal. What still
  cannot move: legs, tail, arms, ears — single merged meshes.
- **Win path re-run** (`shots/verify-win.js`, focused: the full
  playthrough lost once on legitimate mechanics — missed gifts draining
  hearts while the trumpet never spawned in its 10-minute phase; cactus
  damage re-confirmed 3 → 2 in that run): **15 wraps → win screen,
  score 450, hearts 3, time left 59.5, `loadError: null`, zero console
  errors.** Win screen held 3s with the new `won` branch running
  (`14-win-after-gait.png`). The win jump itself was not captured in a
  still (the win panel covers the elf); it ran error-free.
- **IMPORTANT — live site is stale:** the fixes above are in the LOCAL
  files only. The GitHub Pages site still serves the pre-fix `game.js`
  (wrong-way chevrons, stiff characters). Re-publish the 5 files
  (`index.html`, `game.js`, `README.md`, `wrapping-elf.glb`,
  `angry-cat-fixed.glb`) to refresh it. The `shots/verify-*.js` scripts
  are test tools, not part of the game — do not upload them.
