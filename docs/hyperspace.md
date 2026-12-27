# Hyperspace — safety, pacing and flight guidance

Galactic coordinates are light years. Heading and distance come from the same catalogue positions;
local flight and collision coordinates remain metres. Transit lasts `3.4 + distance × 0.12` seconds.
The bank takes 3.2 seconds. Entry begins 2.2 seconds into the turn, so departure takes 5.2 seconds.
The flight engines continue through the turn. Recorded and synthesized converter beds fade in
after 38% of the lead-in and reach full spool 0.4 seconds after alignment, 1.4 seconds into entry.
The departure lunge runs from 1.8 to 2.1 seconds into entry.
Beam growth and whitening span three seconds,
then exit reverses that same curve. The entry optical sequence also includes 0.42 seconds of flash
recovery inside early transit, giving each complete boundary transition 3.42 seconds. Cooldown is
another four seconds after keyboard flight returns. Solara → Vesper is 48.5 LY and about 17.8 seconds
before control returns. Solara → Aether is 63.0 LY and about 19.6 seconds. Preparation/readiness holds
can extend those estimates.

The flight instruments fade over the first 0.79 seconds of alignment. A compact lane display
appears in the upper right, fading away for the crossings. **L** cycles compact, cinematic
and expanded views during travel. Cinematic hides the display except on holds. Expanded keeps
the full chart and light-year counters on screen. Reduced motion skips the fades. The ship
points up and the route and nearby systems rotate around it as it follows each bend.
Chart routes use short detours with rounded turns to clear intervening systems, such as Vesper
and Umbra on a Pelagia to Nivalis course. The tunnel uses those same curves. Jump timing and
arrival use the physical galactic coordinates.

The live chart samples the journey clock at up to 24 FPS when compact and 60 FPS when expanded. The marker
stays at departure during alignment and entry, follows the plotted curve in transit and reaches
the destination during arrival. The map uses the direction of the route at the Kestrel's current
position and keeps system names upright. Distance and ETA update at 10 Hz. To cancel a jump, open
the flight menu with **Esc** and choose **Abort jump**.
Arrival waits display HOLD. Escape opens or closes the flight menu. Offline, the menu, focus loss,
and visibility loss hold the jump. It resumes when the menu is closed and the game is visible and
focused. Multiplayer jumps continue while the menu is open. The bounded-delta clock limits
catch-up after a tab switch.

## Departing near a planet or facility

Alignment first chooses a clear local launch bearing: the galactic bearing, then at most forty cone
headings and a reverse bearing. Every candidate checks the full configured entry sweep. A planet beside the
ship can sweep out of view during the burst; heading settles onto the galactic arrival direction
under full tunnel coverage. The client and server share this bounded search.

A plan still blocked by an atmosphere/facility closes the chart and returns to keyboard flight.
An amber bearing and distance point toward a clear launch waypoint. Follow the route using normal
controls; V/R remain planet-relative near a landable body. A clear lane offers Tab or the Engage
button. Confirmation remains available
until conditions change; there is no quick-time deadline or automatic launch. The destination stays
selected and every confirmation rechecks clearance. No multiplayer permit is requested while blocked.

The pure escape planner compares ten bounded boundary candidates per attempt, preferring a short
outward escape that permits a clear launch heading before trying the full departure capsule. It
rejects obstructed local flight segments and chooses the shortest safe candidate found. It refreshes
after 0.5 seconds or 500 m of movement. This is a local escape planner, not a global optimal pathfinder;
overlapping facilities may require manual repositioning. If no candidate is available the HUD requests outward flight while it
recalculates. Suggestions never steer, teleport, or author authority coordinates.

In desktop windows below 1100 CSS pixels the bearing becomes a compact banner, leaving hull and
altitude instruments unobstructed. Ordinary body markers and the duplicate Tab prompt yield to launch
guidance. Detailed guidance and a bounded screen bearing remain available on larger viewports.

## Collision and transition guarantees

- Departure validates the whole configured entry sweep and the source-side transit/preparation window.
- Bounds include maximum terrain/engineered foundation height, physical atmosphere height, rings,
  camera margin and orbital motion of every ancestor. Moving/rotating facilities use cached collision
  extents and conservative motion bounds.
- Arrival validates both sides of the holding point, including the backwards client lead-in and
  authoritative occupied-spawn offsets. Receiver clearance includes the remaining distance-scaled
  transit, readiness timeout and exit. Corridors are checked again at commit and confirmation.
  System-only jumps try the default world and three fallback rings. A plotted contact uses its
  planet or moon, with 300 km of approach room outside the swept safety boundary on the
  source side. Both kinds of jump end one additional stopping distance upstream, based on the
  fitted ship's brakes at maximum boost. The sweep includes that braking run. A blocked approach
  tries eight parallel lanes at each lateral distance, doubling from 25 to 1,600 km to clear obstacles such as a moon's parent planet. All preserve the galactic
  arrival heading. The jump fails if the search finds no clear lane.
- Preparation and destination-frame readiness retain independent twelve-second timeouts. The system
  switches under full tunnel coverage; a stale source frame cannot reveal the destination.
- Offline cancellation before commit and multiplayer cancellation before admission keep the source.
  After admission or commit, recovery keeps the destination. Travel preserves health, fuel,
  statistics and camera mode. Multiplayer requires matching client and server builds.

## Cinematic presentation

The ship carries its velocity and spin into a banked turn. On a clear course it reaches
480 m/s from rest or adds 180 m/s to the incoming speed, whichever gives the higher speed.
The two-second straight run starts at that same velocity. Guidance checks the complete curve and
shifted launch lane, tightening the turn or dropping unsafe drift near obstacles.
Arrival retains its derived reentry speed through the world reveal, then brakes over
the final 2.7 seconds. Both offline and online journeys use a near-planet endpoint with the entire
configured exit distance behind it; normal flight resumes at the selected speed. Exit samples
remaining distance backward from that endpoint to avoid precision loss near the end of a very long
path. Bodies grow and move across the view from actual ship translation.
The physics integrator never receives cinematic speeds. The
requested [supercut moments](https://www.youtube.com/watch?v=qckDs0ODemg&t=142s) were inspected in the
browser; film footage is not bundled.

Tune the four fields of `HYPERSPACE_MOTION` in `src/engine/navigation/HyperspaceController.ts`:

| Field            | Meaning                                                                           |
| ---------------- | --------------------------------------------------------------------------------- |
| `entryDistanceM` | Total real-space acceleration distance in metres.                                 |
| `exitDistanceM`  | Total real-space exit distance in metres.                                         |
| `easeExponent`   | Shared power-curve sharpness; higher delays entry motion and front-loads braking. |
| `resumeSpeedMps` | Local-flight handoff speed, set by the 100,000 m/s Sublight boost limit.          |

Initial reentry speed is derived from exit distance, coast/braking timing and easing. Changing
`easeExponent` preserves both selected distances and the resume speed. Timing remains in
`HYPERSPACE_TIMING`: entry is three seconds and exit 3.42 seconds. The initial exit coast preserves
planetary motion through reveal before visible braking; the optical/audio cue timings are independent
of the simplified physical entry curve. Offline and multiplayer hand off in Sublight at maximum boost.
W and S adjust the selection, and G switches local modes.

The persistent 12,000-star field supplies every beam. Its original projected star point stays
anchored while only the forward endpoint approaches the viewer, extending outward from the
vanishing point. Signed projection clamps away reverse extension; there is no virtual star-head
translation or inward scatter. The ray keeps a soft white core, pale cyan edges and diffuse blue bloom.
Length combines three smooth ramps. The full three seconds contribute 40% of the extension,
0.8–2.7 seconds contribute 32% and the 1.8–2.1 second thrust surge contributes 28%.
Stretch reaches about 30% halfway through acceleration, 43% at impact and 84% by the end
of the surge. The same percentages drive the white core, cyan edges and blue glow on entry
and in reverse on exit. Beam widening follows the sixth power of foreground exposure so
overlapping trails stay distinct through recoil.
Endpoint travel scales with each star's own camera-space depth, approaching 98–99.5% of that depth
at full stretch. A 0.5% remaining-depth floor bounds projection. Distant stars' trails now leave
the viewport earlier instead of remaining short under a fixed sky-radius displacement.
Stretch keeps growing until the peak, without an early full-length hold.
Ordinary source stars retain their normal radiance, and the white/blue ray color stays fixed.
Full-screen scatter is reserved for the top 10% of foreground exposure.
At 1.4 seconds the camera eases back as the drive ignites. Recoil, the contactor sound,
the exhaust burst and the fastest trail growth start together at 1.8 seconds. The lens
peaks around 2.1 seconds and the kick settles by 2.7 seconds. Tunnel coverage starts
at 2.82 seconds. The steep easing concentrates
most departure translation into the final crossing. Both ordinary stars
and stretched beams stay at sky depth, so solid planets and moons occlude them. Atmosphere and
the tunnel draw over the star field; the tunnel retains its independent logarithmic 80 m boundary.
Hull, cockpit and exhaust retain foreground depth. The crossing flash still overexposes the scene.

The source contrail follows the ship through alignment and the first 1.08 seconds of acceleration.
The nozzles keep their current power and boost tint at engagement, then build toward white-hot cyan.
The ship-local wake lengthens and carries the earlier emission colors aft as sparks intensify. Past the crossing
flash, the engines sustain
white-hot thrust, a blue-white wake and active sparks through transit. Once the destination is revealed,
the existing braking cue releases a single outward spark burst and a blue cockpit reflection.
The wake cools and gives way to a fresh world-space contrail at the Sublight handoff. The wake
and burst use the ready-gated cinematic clock. Reduced motion keeps the color change and hides
the wake and sparks.

One canonical optical time advances through entry and its 0.42-second flash recovery, holds during
cruise and runs backward on exit. Beam width and peak-only scatter derive from that same
clock. Entry reaches white
at three seconds and immediately fades into the plasma tunnel. Exit brightens the tunnel to white over 0.42 seconds, then contracts the beams
and fades from white together over the following three seconds. There is no full-white plateau or
fully extended beam hold. The small screen-space scatter quad overexposes the foreground at the
peak; the independent depth-tested mask retains exact zero/full endpoints and destination readiness.
The destination scene checks its terrain coverage, submits mounted shaders with parallel compilation
when available, and observes a later render frame before releasing the mask. See
[destination readiness](seamless-rendering.md#scheduling-and-arrival).
Star beams vanish and return only under near-white exposure; transit stays beam-free.
Star sources stay anchored to their catalogue coordinates throughout both crossings; exit contracts
the forward endpoints back to those stars. Exit stays opaque through 0.42 seconds, then reverses the
entry wipe over 0.42–0.6 seconds. Beam visibility recovers at 0.42–0.48 seconds as contraction and
the white fade start together. Heavy braking, engine release and the camera/audio impulse begin at
0.72 seconds, after the world mask clears. Lens widening holds through the reveal before settling;
chase-camera spacing follows the braking beat. Braking follows mask clearance by 0.12 seconds
independently of the departure impulse. Optical trails cannot release the world mask. The analytical coast still ends at
the configured resume speed. In the masked transit, the hull and cockpit yaw and bank toward the
same plotted bend as the tunnel. The hull sweeps sideways and rises through the turn.
The engine wakes bend back toward the earlier path. As a bright cloud passes, the lit wing
dips and the field rumble deepens. The ship drifts away from the cloud and gently corrects.
The chase camera follows the path 0.34 seconds later. The ship and camera settle before
arrival. Entry and exit retain their crossing recoil.
The final camera matrices update before rendering. The shader projects the travel direction at
infinity with the same matrices as the stars and exposed endpoints, avoiding finite-anchor parallax
and a separate CPU projection. The bright core uses signed perpendicular pixel distance, with the
local perspective flare reconstructed along the ray. This avoids the diagonal kink caused by
interpolating normalized corner coordinates across a tapered billboard's two triangles.

[The rotating cloud tunnel](verification/tunnel/rotating-clouds.jpg) uses the curved wall and
reduced-resolution target introduced in [Milestone 10.2](milestones/milestone-10.2.md). A repeating
four-channel texture supplies irregular cloud fronts, backlit rims and faster wisps.
A native-resolution, depth-tested mask composites that image before glass
and engine effects. The handoff stays opaque even where the wall is dark.
The brightest bank, the hull spotlight and the canopy reflection share a direction and pulse.
A dimmer light on the opposite side keeps the wings visible when the bank passes beneath the ship.
System light fades with tunnel coverage. The hull, wings and canopy cast moving shadows.
A single 512×512 soft
shadow map covers only the visible player hull/cockpit, with a 32 m light frustum. Its depth material
uses projected light depth to avoid logarithmic-depth shadow artifacts. The map is retained across
jumps, freezes on journey holds and has no normal-flight shadow pass; Fiber disposes it on teardown.

The clouds expand toward the viewer through an inverse-radius depth mapping. Angular
coordinates run continuously around the wall. The banks turn 72 degrees per second and
the core turns about 101. Fourteen faint streaks travel in two faster layers along
the same bend. The chase camera arcs to one side during transit and returns to center before
commit. Its movement is removed before the next follow update, just like the recoil impulse.
Glass reflections share the journey clock with tunnel lighting across system commit.
Reduced motion keeps a static straight tunnel, steady blue illumination and a uniform
opacity transition. It suppresses the tracking shot, trails, bank, turbulence, recoil,
dynamic FOV, flash and moving highlights. The noise texture is generated locally.
Normal-flight audio ownership and gestures are unchanged.

In one uncaptured Solara → Vesper chase replay, Chrome on an Apple M2 Pro at 1920×1080 CSS
and DPR 1.5 averaged 60.02 FPS over 309 transit intervals. The p95 was 18.3 ms and p99
was 19.0 ms, with one interval over 25 ms. Two separate GPU timer runs summed the mean
wall, streak and composite costs to 5.19 and 8.73 ms, above the 5 ms target. These short
local samples exclude the ship and shadows from the GPU timings. See the
[replay commands](milestones/milestone-10.2.md#reproducing-the-checks).

The camera retains its pre-jump speed/FOV contribution through the masked world relocation, then
blends toward the configured resume-speed contribution during braking. Both cameras preserve their lens at
system commit and control handoff. This removes a 3.33-degree cockpit FOV step that chase damping
had previously concealed.

The optical sequence is:

```text
beams grow and whiten together (3 s) → white peak → plasma tunnel
plasma tunnel → white peak → beams contract and white fades together (3 s)
```

| Visual effect                                        | Entry            | Exit — reversed |
| ---------------------------------------------------- | ---------------- | --------------- |
| Beam growth/brightening or contraction/recovery      | 0–3 s            | 0.42–3.42 s     |
| World mask closes/clears                             | 2.82–3 s         | 0.42–0.6 s      |
| Beams disappear/reappear beneath white               | 2.94–3 s         | 0.42–0.48 s     |
| White recovers into tunnel/tunnel brightens to white | Transit 0–0.42 s | 0–0.42 s        |

Reduced motion disables flashes and dynamic star trails. The spotlight, ambient light and canopy
reflection share the foreground exposure curve. The scatter quad adds one draw/two triangles during exposure,
with no render target, texture or noise sample. Both complete optical sequences last 3.42 seconds;
the merged beam/white effect occupies exactly three seconds each way. Exit timings derive from entry.
Shared authority and client coast integrals/corridor checks use the shortened exit, while the
endpoint hands off at the configured resume speed.

The visual direction follows the requested modern-film cues: screen-filling white/cyan streaks,
blue cloud depth and illuminated foreground surfaces. Inspected primary references were the
[official Solo gallery](https://www.starwars.com/films/solo-a-star-wars-story-gallery) and
[Rob Bredow's production discussion](https://www.starwars.com/news/rob-bredow-making-solo-book-interview).
The effect is an original procedural interpretation; film images/footage are not bundled.
The [requested Andor clip at 0:07](https://www.youtube.com/watch?v=_y92SdOjJ2M&t=7s) was also inspected
in the browser for cloud detail, blue pulses and directional hull illumination.

## Maximum boost arrival checks

The Chrome travel replay at 1366×768 and DPR 1 recorded 100,000 m/s at all three
handoffs on Solara → Vesper → Aether → Solara. The console reported no errors or warnings.
The regression in `tests/planetaryArc.test.ts` follows a Vesper arrival through landing at
Port Helios. It checks the first 5° deviation from inward flight, sustained low cruise,
vertical speed, route size and hull health.

Local authority runs with a factory Peregrine, Rampart and Finch landed at Port Helios,
Rime Haven and Elysium Heights without hull damage. Each began from a plotted jump
arrival at world time zero. All nine turned at 31–33 km and cruised at 6.9–7.9 km
above the reference radius. Ground clearance varies with terrain.

`LOAD_AUTOPILOT=true LOAD_SECONDS=5 npm run test:load -- 2 8 16` sampled local guided
flight in Solara with Node 22.20 on macOS. CPU as a percentage of one core and RSS include
the server and clients. Bandwidth counts binary payloads. These short runs cover routine
guidance and exclude simultaneous transfers and internet latency.

| Clients | Mean / max tick ms | Down / up KiB/s per client | p95 ack ms | CPU % | RSS MiB | Overruns |
| ------- | ------------------ | -------------------------- | ---------- | ----- | ------- | -------- |
| 2       | 2.520 / 6.881      | 55.2 / 6.6                 | 35         | 18.4  | 179.7   | 0        |
| 8       | 3.805 / 8.005      | 136.9 / 6.6                | 36         | 27.0  | 176.1   | 0        |
| 16      | 4.699 / 11.565     | 245.4 / 6.6                | 36         | 33.9  | 183.1   | 0        |

## Straight beam profile and faster reach verification — 3 November 2026

The reach follow-up uses fourth-power ease-out for length and depth-relative endpoint travel.
It reaches 68.36% extension after 0.75 seconds and 93.75% halfway through, while the independent
brightness envelope is unchanged. In-app captures about 0.5 seconds into acceleration show long
trails clearing screen edges in chase/cockpit and 390×844. `npm run check` passed all 617 tests,
lint, strict TypeScript and production build. Solara → Vesper → Aether → Solara, cloud-only transit,
map Tab focus and reset passed with no horizontal overflow or browser warnings/errors.

Before the reach follow-up, an isolated browser GPU probe rendered the actual game shaders on a single tapered quad, then
sampled peak radiance normal to its mathematical centerline at five positions. A control restored
the old normalized-corner profile while keeping the same geometry. Maximum offsets were:

| Viewport | Old profile | Corrected pixel profile |
| -------- | ----------- | ----------------------- |
| 512×512  | 6.00 px     | 0.25 px                 |
| 768×512  | 6.50 px     | 0.50 px                 |
| 390×844  | 5.00 px     | 0.25 px                 |

The probe passed in all three shapes; this is an isolated GPU regression, not a full-scene quality
or performance measurement. `npm run check` passed lint, 617 tests, strict TypeScript and production
build. The in-app browser completed Solara → Vesper → Aether → Solara in chase/cockpit, with entry,
exit and cloud-only transit captures. The 390×844 return had no horizontal overflow. Map Tab focus,
alignment abort and reset passed; the warning/error console was empty. Audio playback, OS reduced
motion and multiplayer browser journeys were not manually rechecked. Timings and easing were unchanged
by the profile correction; no new draw, geometry, texture or render target was added to the game.

## Immediate stretch and later brightening verification — 3 November 2026

The preceding onset iteration used separate curves on the same three-second clock: immediate quadratic
ease-out extension from normalized time, with fourth-power late widening/extra radiance. Thin
trails retain 25% core radiance from their first extension. Midway values are 75% extension and
6.25% of the added brightness/widening envelope. Both reverse exactly on exit and retain the
existing masked beam/cloud exchange.

All 617 tests passed, including first-tick extension before brightening, stronger early stretching
and mirrored exit. Lint, strict TypeScript and production build also passed. The in-app browser
completed Solara → Vesper → Aether → Solara with chase/cockpit, entry/exit captures and cloud-only
transit. Captures about 0.15 seconds after acceleration began showed readable trails. The 390×844
return had no horizontal overflow; map Tab focus passed, and the warning/error console was empty.
Alignment abort/reset passed in the preceding curve iteration; those, audio playback, OS reduced
motion and multiplayer browser journeys were not manually rechecked for this onset follow-up.
No new performance benchmark was made.

## Eased beam radiance verification — 3 November 2026

`Starfield` now applies the existing eased crossing exposure to the white trail cores and blue
source glow through its mounted material uniform. Ordinary source-star radiance stays steady.
Length, width and radiance share the same three-second timeline, reversed on exit; there is no
extra brightening phase, draw, resource or timing change. The white peak, beam-free transit,
depth occlusion and reduced-motion suppression retain their existing paths.

`npm run check` passed lint, 615 tests across 43 files, strict TypeScript checking and production
build. The added envelope regression checks slow brightness changes at both endpoints, faster
mid-curve change and mirrored exit values. Chrome completed Solara → Vesper → Aether → Solara in
chase/cockpit, including 390×844 without horizontal overflow. Entry/exit captures, map focus,
alignment abort, reset and a clean warning/error console were checked. Focus loss held the first
journey, and explicit resume completed it. OS reduced motion and audible playback were not manually
rechecked; no new performance benchmark was made for this shader-only follow-up.

## Simplified distance-based motion — 3 November 2026

`npm run check` passed lint, all 614 tests across 43 files, strict TypeScript checking and the
production build, including nine real-socket integration tests. Pure motion regressions exercise
8/20/30 easing with fixed exit distances, coast/braking continuity, exact endpoints and stable
resume derivatives on a 50,000,000,000 m exit. Authority checks the entire exit corridor and uses
the same resume setting; boost-speed relocation bounds throttle and rejects speeds above its limit.

Chrome completed Solara → Vesper → Aether → Solara in chase/cockpit, with 50,000,000,000 m entry
and exit distances, live easing adjustments between 15 and 20, and a 360 m/s resume speed.
The masked handoff and camera following remained intact. The 390×844 return had no horizontal
overflow; chart Tab focus, map suppression, alignment abort and reset were exercised, and the
warning/error console was empty. Audio playback, OS reduced motion and a multiplayer browser
journey were not manually rechecked. The source configuration remains the tuning reference.

Before committing, `npm run check` passed again with 5,000,000,000,000 m entry/exit distances,
easing 30 and a 360 m/s resume speed: 615 tests, lint, strict TypeScript and production build.
The coast-speed regression uses a relative comparison at this scale; endpoint/resume checks retain
their absolute tolerances. This larger live tuning was not rechecked in the browser.

Three-second real-SDK Combat load samples ran on an Apple M2 Pro / 32 GiB with Node 25.9.0.
Server and clients shared one process on loopback, with no injected latency, no test suite running
and agent QA tabs closed. Observed authority rates were 29.87 / 30.00 / 29.99 Hz. These short normal
Combat samples do not measure simultaneous transfers, rendering, Internet latency or sustained
capacity. Binary rates exclude WebSocket/TCP headers; CPU is percent of one core.

| Clients | Mean / max tick ms | Down / up KiB/s per client | p95 ack ms | CPU % | RSS MiB | Overruns |
| ------- | ------------------ | -------------------------- | ---------- | ----- | ------- | -------- |
| 2       | 4.538 / 8.749      | 189.3 / 4.5                | 27         | 27.4  | 193.3   | 0        |
| 8       | 6.284 / 9.744      | 446.1 / 4.5                | 46         | 31.2  | 215.8   | 0        |
| 16      | 8.233 / 21.541     | 713.3 / 4.5                | 53         | 39.8  | 233.1   | 0        |

## Longer real-space paths — 3 November 2026

The preceding distance-only iteration used 30/30 easing. `npm run check` passed lint, 607 tests across 43 files,
TypeScript checking and production build, including nine real-socket integration tests.
Route tests cover all ninety directed catalogue routes, the full 18,000 km departures and
derived receiver sweeps, plus a regression for finding another arrival side when a star blocks
the preferred long approach. Motion tests retain continuous poses, endpoint/100 m/s handoff and
visible planetary movement; near-cruise derivatives allow floating-point tolerance.

Before the subsequent easing changes, Chrome completed Solara → Vesper → Aether → Solara and
Solara → Ignis through ordinary UI controls. Chase/cockpit, masked handoff, map suppression/focus,
alignment abort and reset were exercised. The 390×844 view had no horizontal overflow; the warning/error
console was empty. That iteration's final 30/30 visual motion was not rechecked in the browser.

The same earlier distance-only configuration ran three-second, real-SDK Combat load samples on
an Apple M2 Pro / 32 GiB, Node 22.20.0, loopback, server and clients in one process. QA tabs were
closed and tests were not running. These samples do not exercise simultaneous transfers or measure
the new arrival search, Internet latency, sustained capacity or renderer performance. Binary rates
exclude WebSocket/TCP headers; CPU is percent of one core.

| Clients | Mean / max tick ms | Down / up KiB/s per client | p95 ack ms | CPU % | RSS MiB | Overruns |
| ------- | ------------------ | -------------------------- | ---------- | ----- | ------- | -------- |
| 2       | 4.864 / 15.002     | 193.0 / 4.5                | 35         | 27.8  | 177.3   | 0        |
| 8       | 6.327 / 13.742     | 446.2 / 4.5                | 47         | 35.6  | 187.0   | 0        |
| 16      | 9.082 / 14.899     | 712.2 / 4.5                | 55         | 49.5  | 162.8   | 0        |

## Volumetric tunnel verification — 3 November 2026

`npm run check` passed lint, all 606 tests, strict typecheck and the production build. Motion tests
cover forward cloud travel, smooth 62–64°/s rotation through wraps, held clocks and reduced-motion
suppression. Chrome completed Solara → Vesper → Aether → Solara in chase and cockpit, including
a 390×844 cockpit return, chart focus containment, alignment abort and reset. The warning/error
console was empty. The requested Andor clip and supplied texture frames informed the cloud shapes;
no reference media is bundled.

A short cockpit transit check collected eight FPS-counter readings over roughly eight seconds,
without screenshot capture: 120–122 FPS at 1920×1080 CSS and a 1920×1080 canvas (render DPR 1),
in local Chrome. This is a limited HUD-sampled check, not GPU timing, a 60-second profile, cold
generation, a DPR 1.5 result or a broader hardware guarantee. OS reduced motion and audible
playback were not manually verified.

## Celestial occlusion verification — 3 November 2026

`npm run check` passed lint, all 606 tests, strict typecheck and the production build. Chrome
completed Solara → Vesper → Aether → Solara in chase and cockpit views, including a 390×844
return, map focus containment, alignment abort and reset. Entry and exit captures show solid
celestial silhouettes blocking the streaks while the crossing flash still covers the scene.
The warning/error console was empty. This was visual verification, not a performance profile;
OS reduced motion and audible playback were not manually verified.

## Forward-only beam verification — 3 November 2026

`npm run check` passed lint, all 606 tests, strict typecheck and the production build. Temporal
regressions verify that screen scatter stays zero at half growth, covers the beam/cloud exchange,
and mirrors on exit; reduced motion suppresses the flash. Chrome exercised Solara → Vesper →
Aether → Solara through the normal UI in chase and cockpit views, including a 390×844 return,
map focus containment, alignment abort and reset. Captures show anchored white streaks widening
into overlapping soft cyan bloom, a near-white crossing and cloud-only transit. The warning/error
console was empty. Screenshot capture is visual evidence, not a performance benchmark; OS
reduced motion and audible playback were not manually verified.

## Merged three-second beam verification — 3 November 2026

`npm run check` passed lint, all 606 tests across 43 files, strict typecheck and production build.
The visual regression samples simultaneous growth/whitening and reversed contraction/recovery at
120 Hz over exactly three seconds. No-hold peaks, beam-free transit, destination-frame masking,
all-system corridors and the 100 m/s handoff remain covered. Browser checks completed Solara →
Vesper → Aether → Solara in chase/cockpit, including a 390×844 cockpit return, chart focus, abort
and reset. The warning/error console was empty. Captures show the continuous beam/white buildup
and mirrored exit. No new performance profile, audible-mix or OS reduced-motion check is claimed.

## Mirrored optical sequence verification — 3 November 2026

This historical record predates the merged three-second beam/white curve.

`npm run check` passed lint, all 602 tests across 43 files, strict typecheck and production build.
Regressions sample the complete 3.82-second entry and reversed exit at 120 Hz, comparing beam
growth, visibility, exposure and world coverage. All-system route checks, real-server integration,
100 m/s handoff, audio cue timing and opaque destination-frame holds also passed.
Browser journeys completed Solara → Vesper → Aether → Solara in wide chase/cockpit, plus a
390×844 cockpit jump, abort and reset. Chart focus stayed contained, the compact layout had no
horizontal overflow and the warning/error console was empty. Captures show the full white peaks
covering beam exchanges, broad arrival beams and cloud-only transit.

A valid 60-second 1920×1080 CSS / DPR 1 Chrome sample on the local M2 Pro recorded 7,136 frames:
8.3 / 9.3 / 11.4 ms p50 / p95 / p99, with peaks of 104 draws and 326,708 triangles. The mixed
three-system journey included chart holds, runtime preparation, handoffs and screenshot capture;
no tests or load harness ran concurrently. It is not an isolated GPU measurement or the DPR 1.5
reference profile. OS reduced motion and audible mixing were not checked manually, and no new
multiplayer load measurement is claimed. See the [raw record](benchmarks/hyperspace-mirrored-2026-11-03.json).

## Choreography rework verification — 2 November 2026

The historical checks below precede the later shared optical timeline.

The choreography rework is recorded in `14277c0`, based on `33bdfe8`; focused follow-up commits add
the crossing flashes and matching exit-beam duration. The final
`npm run check` passed lint, 583 tests across 43 files (including nine real-socket integrations),
TypeScript checking and production build. New regressions cover continuously increasing departure
speed, visible travel before mask coverage, fixed arrival star heads, synchronized braking/impulses,
cue timing and both cameras' FOV continuity at commit and control handoff. Vite retains its existing
large-chunk advisory.

The exit-duration follow-up adds a regression asserting exactly 3.4 seconds of clear exit beams,
matching entry, while flash recovery and reveal stay at 0.714 and 0.504–0.882 seconds. The longer
shared arrival integral passed all ninety directed route/corridor checks and the full real-socket
integration suite. Fresh browser journeys completed Solara → Vesper in wide chase, Vesper → Aether
in 390×600 cockpit, and Aether → Solara in wide cockpit; extended trails settled into normal control
without console warnings/errors or compact horizontal overflow. These checks used ordinary flight
controls with no position fixtures. The earlier renderer measurements predate this duration change;
no new performance or multiplayer load measurement is claimed.

![Extended star-beam contraction during arrival](verification/hyperspace-longer-exit.jpg)

The final beam-flash follow-up completed Solara → Vesper in 1920×1080 chase, Vesper → Aether in
1920×1080 cockpit, and Aether → Solara in 390×600 cockpit. Captures show a fully white crossing at
both ends, beam-free cloud transit, and star streaks recovering before braking. Compact layout had
no horizontal overflow; the warning/error console was empty. Tests cover phase continuity, exactly
two bounded flashes, holds/cancellation, reduced-motion suppression, and hiding both beam visibility
changes beneath fully white peaks. OS reduced motion and audible mixing were not manually checked.

Before the exit-duration extension, a warm 60-second Chrome capture at 1920×1080 CSS / DPR 1 on Apple M2 Pro / 32 GiB recorded
8.3 / 9.3 / 11.9 ms p50 / p95 / p99 over 7,140 frames, valid/complete. It included one Solara → Vesper
chase jump plus normal flight and substantial chart/menu time; screenshots were sampled during the
jump, with no tests or load harness running. This is not an isolated flash/tunnel GPU profile, a
cold/city workload or the DPR 1.5 reference profile, and establishes no performance improvement or
other-hardware guarantee. The raw result and conditions are in the
[beam-flash measurement record](benchmarks/hyperspace-flashes-2026-11-02.json).

![Star stretch, entry flash, cloud-only tunnel, exit flash and arrival streaks](verification/hyperspace-flash-sequence.jpg)

The follow-up star-jitter regression failed in both cameras before the matrix-order fix and passes
afterward. It compares pre-draw star projections with actual Three.js render matrices across twenty
100 km oblique origin shifts per camera; a steady bearing remains steady without a one-frame lag.
Fresh Chrome captures exercised Solara → Vesper in chase at 1920×1080 and Vesper → Aether in
cockpit at 390×600 through departure and arrival. Compact layout had no horizontal overflow and
the warning/error console was empty. These checks cover the reproduced projection mismatch;
intentional brief camera impulses remain visible.

Chrome completed Solara → Vesper → Aether in chase view and Aether → Solara in cockpit at 390×600
CSS. Further wide cockpit jumps checked the tightened exit contraction. Successive entry, tunnel
and exit frames were captured through ordinary UI controls; no position fixtures or game-state
injection was used. The player hull/canopy remained visible, clouds flowed outward with differential
swirl, and the planet rush accompanied the reveal/braking beat. Compact layout had no horizontal
overflow. Map Tab focus, disabled maps during jumps, abort during moving departure and reset were
checked. A final 1920×1080 cockpit Solara → Vesper jump checked the corrected speed/FOV handoff.
The warning/error console was empty.

The historical cloud shader rework added no noise samples, textures or shadow maps; the later beam-flash iteration
adds one temporary scatter draw. An interim warm
60-second Chrome cockpit sample at 1920×1080 CSS / DPR 1 on Apple M2 Pro / 32 GiB recorded
8.3 / 9.5 / 13.7 ms p50 / p95 / p99 over 7,175 frames, valid/complete. It included one Solara → Vesper
jump, normal flight/combat and a death overlay after arrival; the sample predates the final camera
FOV continuity correction and the beam-flash iteration. It is not an isolated tunnel GPU measurement, a cold/city workload, or
the DPR 1.5 reference profile. It does not establish a performance improvement or other-hardware
guarantee.

Three-second real-client Combat smoke runs on loopback used Node 22.20.0 with server and clients in
one process. The QA tab was closed and no test suite or renderer capture ran during measurement.
These exercise join/combat stability; they do not measure simultaneous transfers or sustained capacity.

| Clients | Mean / max tick ms | Down / up KiB/s per client | p95 ack ms | CPU % of one core | RSS MiB | Overruns |
| ------- | ------------------ | -------------------------- | ---------- | ----------------- | ------- | -------- |
| 2       | 3.475 / 7.809      | 193.3 / 4.5                | 23         | 21.9              | 173.9   | 0        |
| 8       | 5.835 / 11.859     | 446.1 / 4.5                | 46         | 33.1              | 177.5   | 0        |
| 16      | 9.418 / 16.405     | 708.0 / 4.5                | 56         | 51.2              | 173.2   | 0        |

The [raw measurement record](benchmarks/hyperspace-choreography-2026-11-02.json) includes actual
tick rates and limits. Audible mix assessment, an OS reduced-motion browser pass, native pointer
capture and a multiplayer browser transfer were not repeated. Reduced-motion envelopes, matching
scene readiness, all-route corridor clearance and real-socket transfers retain automated coverage.

![Shearing blue tunnel and broad hull illumination](verification/hyperspace-choreography-tunnel.jpg)

![Contracting arrival trails and the visible planet rush](verification/hyperspace-choreography-exit.jpg)

![Compact cockpit arrival](verification/hyperspace-choreography-compact.jpg)

## Browser verification — 2 November 2026

Chrome checks used 1920×1080, 390×844 and 390×600 CSS viewports, with DPR 1 confirmed from the DOM
and canvas dimensions. Both chase and cockpit views completed Solara → Vesper → Aether → Solara.
Checked source alignment, entry/transit/exit, ship/cockpit visibility, route telemetry, map suppression,
map Tab focus, reset and abort. Console warning/error queries returned no entries.

The departure loop used ordinary UI controls with a finite practice encounter selected: descend at
Pelagos with V, request Vesper, receive a roughly 5.8 km blocked-lane waypoint, climb with R, observe
LAUNCH LANE CLEAR, and confirm with Tab. No QA placement or game-state injection was used. The
390×600 banner ended at y=172; hull/planetary instruments began at y=192, with altitude at y=234 and
no horizontal overflow. Pausing preserved the plan; cancellation/reset cleared it.

Native pointer capture, audible mix assessment, an OS reduced-motion browser pass, long live
multiplayer focus suspensions, simultaneous transfer saturation and a new sixty-second GPU frame
profile were not exercised. Camera/reduced-motion and async lifecycle behavior have unit coverage.
FPS readouts in screenshots are observations on this machine, not a hardware guarantee.

The visual follow-up at `248a750` repeated Solara → Vesper → Aether → Solara using ordinary UI
controls: chase at 1920×1080 and cockpit at 390×600, with no horizontal overflow. Captured entry/exit
frames confirm overlapping cloud detail and bright exit streaks, with hull/canopy preserved. Map Tab
focus, abort during the blend and reset were checked; console warning/error queries remained empty.
The cloud-blend and exit-glow screenshots below record that follow-up. That visual-only follow-up
did not rerun multiplayer load or a sustained GPU profile; the later real-space measurements are below.

The real-space pass completed Solara → Vesper → Aether → Solara at `9cf141e`, using chase at
1920×1080 and cockpit at both 1920×1080 and 390×600. The sharper `b6ed3b9` easing then repeated
Solara → Vesper in chase and cockpit, including the compact viewport, with no horizontal overflow
or console warnings/errors. Abort during the moving departure, reset and map Tab focus were checked
before the exponent-only follow-up. All travel used ordinary UI controls, without placement fixtures
or game-state injection. The two real-space screenshots show the final sharper cockpit approach.

## Automated and load verification

The forward-flow/swirl follow-up at `1b85b53` passed `npm run check`: lint, **574 tests across 43
files**, TypeScript checking and production build, including the nine real-socket integrations.
New tests cover outward feature projection on all three shells, continuous spin across angle wraps,
held clocks and reduced-motion suppression.

Chrome completed Solara → Vesper → Aether → Solara in chase/cockpit views, at 1920×1080 and
390×600 CSS. Successive chase frames were inspected for outward travel and clockwise rotation.
The compact view had no horizontal overflow; map keyboard focus, abort/reset and an empty
warning/error console were checked. Browser suspension and the OS reduced-motion preference were
not rechecked; their motion samples are covered by tests. No new GPU benchmark or multiplayer
browser measurement was made; earlier measurements retain their stated revisions and limits.

The live lane-map follow-up at `4586e8f` passed `npm run check`: lint, **571 tests across 42 files**, TypeScript
checking and production build, including the nine real-socket integrations. New pure tests cover
all ninety directed route frames, reversed and vertical projections, galactic altitude, safe
degenerate input and bounded distance progress. Existing transaction tests cover frozen read models
on hold and retained source identity through arrival.

Chrome completed Solara → Vesper → Aether → Solara through the ordinary UI in chase/cockpit views.
The DOM progress stayed at zero while charging and advanced from 30.5% to 55.4% during transit.
Both 1920×1080 and 390×600 layouts rendered; the compact view had no horizontal overflow. Map Tab
focus, abort/removal, reset and the warning/error console were checked. Browser suspension/resume
was not successfully revalidated by this automation; hold behavior is covered at the read-model
boundary. No new performance or multiplayer browser measurement was made; the earlier records below
retain their stated revisions and limits.

The occasional-hiccup follow-up passed `npm run check`: lint, **568 tests across 41 files**,
TypeScript checking and production build. Regression checks cover brief events, multi-second gaps,
over 80% calm cruise, smooth boundaries, per-journey variation and an exactly steady cockpit between
events, including held-clock nonaccumulation and reduced-motion suppression.
Chrome completed Solara → Vesper → Aether → Solara across chase/cockpit views, including 390×600
without horizontal overflow. Map focus, abort/reset and a clean warning/error console were checked
through ordinary UI controls. No new performance capture or multiplayer browser run was performed;
the renderer/load records below retain their stated revisions and limits.

The tunnel-lighting follow-up at `607006a` passed `npm run check`: lint, **566 tests across 41 files**,
TypeScript checking and production build, including the nine real-socket integration tests. New
behavior tests cover bounded/smooth light pulses and steady reduced-motion/held-clock samples.
Chrome completed Solara → Vesper → Aether → Solara in chase and Aether → Solara in cockpit after
the shadow-depth correction. The 390×600 view retained its hull/HUD without horizontal overflow;
abort and reset removed the tunnel and restored normal lighting. Console warnings/errors were empty.
OS reduced-motion rendering and a multiplayer browser jump were not rechecked in this presentation
iteration; deterministic reduced-motion samples are covered by tests.

A 60-second foreground Chrome sample at 1920×1080 CSS / DPR 1.5 (2880×1620 canvas) on an Apple
M2 Pro / 32 GiB recorded **10.5 / 17.2 / 21.9 ms p50 / p95 / p99**, 5,368 frames, valid/complete.
It mixed Vesper → Aether → Solara journeys, normal flight and chart pauses with warm shader paths;
this is not an isolated tunnel GPU benchmark. No tests/load harness ran during capture. Main-scene
peaks were 55 draws / 325,114 triangles. Three resets those counters after the shadow pass; the
bounded extra pass adds one hull draw / 3,512 triangles or fourteen cockpit draws / 240 triangles,
still within the 180-draw / 350k reference budgets. Shadow color/depth storage adds roughly 2 MiB
outside the planetary allocation counter. An earlier cold development entry showed roughly 1.7 s
of visible clock lag during initialization; the cause was not isolated. That observation was not an
instrumented cold benchmark and is excluded from the warm sample. Results do not guarantee other hardware,
cold loading, high-detail cities or production builds. Raw capture data and conditions are in the
[tunnel-lighting measurement record](benchmarks/hyperspace-lighting-2026-11-02.json).

The preceding real-space iteration passed lint, **564 tests across 40 files**, TypeScript checking
and production build, including all nine real-socket integration tests. Coverage includes all ninety directed
catalogue routes, distance/progress clocks, receiver lead-ins and holds, future moon/facility
incursions, camera continuity and nonaccumulation, seeded turbulence, input/focus and cancellation.
The visual regression tests also check entry overlap, early exit glow, its visible full-stretch hold
and continuous optical visibility across phase boundaries.
Real-space regressions cover late acceleration, fast coasting through reveal, heavy visible braking,
the exact endpoint/velocity handoff, planet angular movement, clear launch bearings, short atmosphere
escapes and camera following across 100 km render-origin steps.
Vite retains its existing large-chunk advisory.

The preceding code revision `b6ed3b9` was measured on an Apple M2 Pro with 32 GiB RAM and Node
22.20.0. These three-second Combat join/combat runs used real SDK clients and the server in one
process on loopback, with no injected latency. QA Chrome tabs were closed; neither browser automation
nor the test suite ran during measurement. Binary rates exclude WebSocket/TCP headers. Full data,
actual tick rates and the pre-tuning sample are in
[the real-space measurement record](benchmarks/hyperspace-realspace-2026-11-02.json).
The [earlier hyperspace record](benchmarks/hyperspace-2026-11-02.json) remains at its stated revision.

| Clients | Mean / max tick ms | Down / up KiB/s per client | p95 ack ms | CPU % of one core | RSS MiB | Overruns |
| ------- | ------------------ | -------------------------- | ---------- | ----------------- | ------- | -------- |
| 2       | 3.332 / 7.63       | 193.2 / 4.5                | 23         | 22.5              | 173.5   | 0        |
| 8       | 6.283 / 11.98      | 443.1 / 4.5                | 35         | 34.9              | 186.8   | 0        |
| 16      | 9.612 / 15.88      | 713.7 / 4.5                | 56         | 51.9              | 177.8   | 0        |

A pre-tuning run at `9cf141e` recorded one 16-client overrun with a 43.59 ms maximum tick; the final
sample recorded none. Both runs are retained. These short samples do not establish sustained capacity,
Internet latency, renderer performance or simultaneous-transfer capacity, and do not profile the
departure-heading search under transfer saturation. Transfer behavior is covered by
real-socket integration tests; moving-boundary and extended receiver-window regressions are headless.

![Clouds flowing toward the ship with a clockwise swirl](verification/hyperspace-tunnel-forward.jpg)

![Live hyperspace lane map in cockpit view](verification/hyperspace-lane-map.jpg)

![Compact live lane map](verification/hyperspace-lane-map-compact.jpg)

![Detailed blue tunnel and moving hull light](verification/hyperspace-tunnel-detail.jpg)

![Directional tunnel light and cockpit shadows](verification/hyperspace-tunnel-cockpit.jpg)

![Compact tunnel and journey HUD](verification/hyperspace-tunnel-compact.jpg)

![Full star stretch before ignition](verification/hyperspace-stretch.jpg)

![Cloud detail blending directly with entry streaks](verification/hyperspace-cloud-blend.jpg)

![Glowing exit streaks before contraction](verification/hyperspace-exit-glow.jpg)

![Fast cockpit approach before heavy braking](verification/hyperspace-realspace-approach.jpg)

![Visible real-space arrival and braking](verification/hyperspace-realspace-arrival.jpg)

![Compact hyperspace HUD](verification/hyperspace-phone.jpg)

![Compact departure guidance with hull and altitude visible](verification/hyperspace-departure-phone.jpg)
