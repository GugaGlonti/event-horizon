# Milestone 10.2 — Hyperspace

[Watch both jumps side by side](../verification/tunnel/comparison.mp4) · [Before](../verification/tunnel/before.jpg) · [Chase](../verification/tunnel/chase.jpg) · [Cockpit](../verification/tunnel/cockpit.jpg) · [Clear view](../verification/tunnel/cinematic.jpg) · [Reduced motion](../verification/tunnel/reduced.jpg) · [Measurements](../verification/tunnel/performance.json)

The comparison starts in chase view and switches to the cockpit at 12.4 seconds.
Each half follows Solara → Vesper from the jump start in Hyperspace & Multiplayer. The left side
uses revision `8cfed5b`. The two sides are independent browser recordings aligned to
the entry flash. They can drift by a few frames. Playwright captures silent 1600×900
video at 25 FPS. Cropping the timeline, scaling, labels and side-by-side encoding were
done with FFmpeg outside the game. The shots run at recorded speed. Use the separate
uncaptured runs below to judge frame pacing.

## Flying the lane

Open the map with **M**, select **Galaxy**, select a reachable system and engage
hyperdrive. Use **C** before departure to choose the camera. During the jump **L**
cycles the compact chart, an unobstructed view and the full lane chart. A sustained
hold still shows the waiting readout. **Esc** opens the normal flight menu.
Offline suspension freezes the journey clock. Online travel follows server time.

The second reference guided the bright, twisting center, broad blue-white shafts,
deep blue gaps and the speed difference between near and distant features. The
art is generated locally. No footage or models from the references ship in the game.
The chase camera moves off the centerline to separate the hull from the eye,
tracks the bank and recenters before handoff. The cockpit stays anchored. Cool
reflections pick out the hull edges while the engine wake stays bright. Reduced
motion straightens and freezes the flow, drops the passing streaks and skips the
tracking move.

The separate **Cinematic camera** selected with **C** uses engine, side, frontal and wide
arrival shots. The frontal view looks back along the completed portion of the charted course.
Use **L** to hide the chart independently. To capture the sequence in Hyperspace & Multiplayer,
run `node scripts/playtestTunnel.mjs http://127.0.0.1:43170 test-results/tunnel stills cinematic`
with the browser environment variables below. Use `reduced` in place of `stills` for static
angles or `controls` to exercise the chart, pause, abort and reset.

## Rendering decisions

- A polar grid follows two look-ahead samples of the same plotted course that
  drives the lane chart. The projected radius changes quadratically across the
  grid so the tightest detail is near the eye. A repeated angular coordinate
  preserves texture derivatives across the seam. Course tests bound the curvature
  so neighboring rings stay in order.
- A deterministic 256² texture packs four periodic noise fields. The wall shader
  warps those fields at different rates and overlays a spiral near the eye.
  Thirty soft, instanced shafts cross the wall in a second draw. Light falloff
  and flare are evaluated directly. This replaces the full-resolution raymarch.
  The apparent depth is designed for flight along a course, with no free
  camera inside a simulated volume.
- One depthless RGBA8 target scales with the resolution preset, at 37.5% per
  axis on Low, 50% on Medium and High, and 62.5% on Ultra. It caps at 1800×1080.
  High at the benchmark size uses 1440×810, or 4.45 MiB. The largest target
  uses 7.42 MiB. Add about 0.33 MiB for mipmapped noise and 0.45 MiB for
  geometry. These are payload estimates excluding driver overhead. The
  existing one-light 512² shadow map is reused.
- The full-size mask uses the original 80 m logarithmic depth boundary. Ship,
  glass, cockpit, wake and HUD stay at native resolution. The jump clock owns
  exposure, visibility and arrival timing. The renderer never advances travel.
  Only fully covered cruise skips source scenery. The new system renders
  beneath the opaque mask before its readiness gate releases the crossing.
- The galaxy chart warms the tunnel on opening. Solara's hangar lamp stays
  registered when station meshes are hidden. The GPU otherwise has to relink
  the hull shader when the point-light count changes. Drivers with parallel
  shader compilation also queue the destination's normal lighting variant
  during exit. The pass restores the prior target and releases its resources
  with the flight deck. The immutable noise bytes survive across journeys.

## Results and limitations

| Solara → Vesper                 |      Before |        10.2 |
| ------------------------------- | ----------: | ----------: |
| Chase cruise, three runs pooled |   49.11 FPS |   59.78 FPS |
| Median interval                 |     16.8 ms |     16.6 ms |
| 95th percentile                 |     46.0 ms |     20.1 ms |
| 99th percentile                 |     63.4 ms |     22.8 ms |
| Intervals over 25 ms            |  109 of 759 |    3 of 924 |
| Cruise scene draws / triangles  | 23 / 35,662 | 22 / 31,902 |
| Mean tunnel draw GPU cost       |   12.389 ms |    4.604 ms |
| Cockpit cruise, one run         |   60.02 FPS |   59.81 FPS |

Baseline chase runs averaged 27.76, 59.78 and 59.79 FPS. The slow first
run accounts for most of the pooled difference. Its cause is uncertain.
The other two baseline runs had slightly tighter p95 intervals at 19.3 and
19.4 ms. The strongest result is GPU headroom. All three new runs stayed
at 59.76–59.79 FPS. The pooled p95 missed the 20 ms goal by 0.1 ms.

**Crossings still hitch.** A development CPU profile found a blocking shader
link at the moment the source scenery disappeared. Preserving the hangar
light reduced that first cruise interval from 107–131 ms in the initial
implementation to 49–56 ms. Each final chase sample had exactly one interval
above 25 ms in HYPERSPACE, at entry. The first cooldown interval dropped
from 120–141 ms on the baseline to 55–75 ms, but more work happened earlier.
EXITING had 3–4 intervals over 25 ms per run, up from 2, with a worst case
of 82.3 ms versus 70.2 ms. The next profiling priority is destination
material linking and React work as the scene changes.

With browser frame limiting and GPU vsync disabled the cruise callback
rate went from 63.49 to 408.16 per second. This synthetic run still
had a 197 ms interval in EXITING. It only measures submission throughput.
The short runs cover one machine, route and graphics preset. They cannot
establish sustained frame rates, performance on other GPUs or fully smooth
crossings.

## Measurement method

The baseline and the new game ran in headless Chrome 159 on Apple M2 Pro,
ANGLE Metal, using the development server and the High preset. The viewport
was 1920×1080 CSS at DPR 1.5. The script checks for a 2880×1620 drawing
buffer. Each benchmark opens a fresh browser, selects the same authored jump
start, opens Galaxy and engages via the UI. No frame capture runs in the
timing passes. The scripted start shortens setup. The jump and system
transfer run through gameplay.

The chase comparison pools callback intervals from three passes per revision,
including the interval that first reports HYPERSPACE. Each pass spends about
5.15 seconds in that phase. FPS is the number of intervals divided by their
combined duration. Frame times use wall time between animation callbacks.
They include main-thread scheduling and differ from display presentation
times. EXITING includes the destination handoff. COOLDOWN records just the
first interval. The cockpit and unlocked runs are separate single passes.

GPU measurements use a separate run with WebGL 2 disjoint timer queries around
individual draws. Both builds reported 308 samples per measured draw and no
disjoints. The new sum of means is **4.604 ms** across wall (1.219), shafts
(0.819) and compositing (2.566), down **62.8%** from 12.389 ms for the old
tunnel draw. This excludes ship, shadows, other world draws and any work
outside the queries. Queries can change scheduling. The fixed budget of 5 ms
is met on average on this machine. A mean cannot guarantee a 5 ms upper bound.

## Reproducing the checks

Use the default Vite mode and the [browser setup](../playtesting/README.md).
The project uses an external Playwright installation for these scripts.
The recording comparison used an isolated FFmpeg binary because the host
installation had a missing library. The game has no new runtime dependencies.

```sh
npm run dev
# In another terminal with PLAYWRIGHT_MODULE and optionally CHROME_EXECUTABLE set
url=http://127.0.0.1:43170
for run in 1 2 3; do
  node scripts/playtestTunnel.mjs "$url" "test-results/jump-$run" frames chase
done
node scripts/playtestTunnel.mjs "$url" test-results/jump gpu chase
node scripts/playtestTunnel.mjs "$url" test-results/jump frames cockpit
node scripts/playtestTunnel.mjs "$url" test-results/jump video chase
node scripts/playtestTunnel.mjs "$url" test-results/jump video cockpit
node scripts/playtestTunnel.mjs "$url" test-results/jump stills chase
node scripts/playtestTunnel.mjs "$url" test-results/jump controls chase
node scripts/playtestTunnel.mjs "$url" test-results/jump reduced chase
node scripts/playtestRealms.mjs "$url" travel test-results/travel
node scripts/playtestRealms.mjs "$url" main test-results/main
```

For baseline measurements use the same script against a second dev server
serving the baseline revision. The GPU mode requires
`EXT_disjoint_timer_query_webgl2`. To stress scheduling, prefix a frames
run with `UNLOCK_FPS=1`. The network suite requires a separate loopback
server with explicit test realm opt-in as described in the playtesting guide.

## Gameplay and automated checks

The keyboard replay checks map suppression, cycling **L**, the 1024×576
layout, suspension with a frozen world clock, abort back to Solara and reset.
Separate runs cover reduced motion, both cameras, the arrival flash, reveal
and return to flight. The travel replay injects one failed preparation,
then flies Solara → Vesper → Aether → Solara. The successful round trip
took about 15.2, 15.1 and 15.6 seconds per leg. The Main replay flies
in cockpit view to Vesper and checks the saved system across a sandbox visit.
The local network replay verifies two pilots sharing a test room, an isolated
Main pilot and transfer to a different room in Vesper. These are automated
browser flights using real controls and a local server.

TypeScript, Biome, the production build and all 14 real-server integration
tests passed. The build retains its large-chunk warning. The full suite passed
1,070 of 1,075 tests. Five DC-offset assertions for the turbine, boost, jets,
engage and release flight samples in `tests/hyperdriveAssets.test.ts`
also failed on archived revision `8cfed5b`. This change leaves those samples
and assertions untouched. No audio quality assessment was performed.
