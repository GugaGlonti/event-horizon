# Indirect lighting · Phase 13.10.4

Solara Orbital’s runway strips stand out against the darker vault and recessed pads.
The blue planet remains visible through the opening. At Port Helios, the Arrivals
floor and the pilot pick up the warm light from the ceiling strips.

| Asset Library bookmark             | Before · artificial lighting                                                      | After · indirect lighting                                                                         |
| ---------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Solara Orbital · Flight deck · Day | ![Flight deck before](../verification/milestone-13.10/solara-indirect-before.png) | ![Darker vault and illuminated runway](../verification/milestone-13.10/solara-indirect-after.png) |
| Port Helios · Arrivals · Night     | ![Arrivals before](../verification/milestone-13.10/helios-indirect-before.png)    | ![Warm pools of light across Arrivals](../verification/milestone-13.10/helios-indirect-after.png) |

These are separate launches of Asset Library → Architecture → Overview, High, 1280 × 720,
DPR 1, inspector hidden. Each pair uses the same bookmark and lighting preset.
The baseline is a saved copy of the working tree at `3eb2275` including local changes
through Phase 13.10.3. The second launch includes the indirect lighting changes.
Streaming, idle animation, weather and traffic can vary between launches.

## What changes the light

The existing stellar sample blends nearby discs by apparent size and phase. A
fourth-power weight favours the brightest reflector while allowing ties to blend.
The sampled strength is capped at 0.29. The local ground term fades into the parent
disc from 1.012 to 1.085 body radii. Sky and ground colours follow the local vertical,
weather, air density, daylight, surface palette and powered district glow. Airless
worlds retain ground return and planetshine.

The shader estimates how much outdoor light reaches a surface using the closest
registered enclosure, its openings and the live shutter. This covers the Solara
vault and the shared terminal and service-room geometry. It cannot resolve individual
props, overlapping interiors or multiple bounces. The calculation runs on receiving
materials, including moving hulls and the pilot. Sky and HUD rendering do not use
the mask. Existing lamp occlusion and direct shadows remain separate. No extra light
pass, texture, shadow map or scene geometry is required.

## Test Realm checks

Run the [replay](../../scripts/playIndirectLighting.mjs) against the default Vite
server. The [raw checks and timing samples](lighting-13.10.4.json) include the
measured pixels, lab readings, positions and door states.

```sh
npm run verify:realms -- "$url" indirect-lighting test-results/indirect-lighting
```

All 13 checks passed with no console errors or warnings. Planets & Terrain
reported zero atmospheric fill over Lyra at `aerial-crater` with reflector strength
0.136. At Pelagos’s `alder-bend` the peak sky channel was 0.425. The Asset Library
showed separate Indirect and Local contributions at Pad 01 and Arrivals with exposure
locked at 1×. Both sites and both planetary starts stayed within 32 MiB of estimated
incremental visual memory.

The [controlled WebGL test](../../scripts/indirectProbe.mjs) renders one hull finish
with the flight shader. These are centre-pixel RGB bytes. The planet comparison
isolates the indirect term with direct illumination removed.

| Condition                             | First sample | Second sample |
| ------------------------------------- | ------------ | ------------- |
| Facing Pelagos / facing away in orbit | 67, 97, 118  | 18, 22, 29    |
| Open sky on Pelagos / airless Lyra    | 76, 99, 129  | 18, 22, 29    |
| Open threshold / rear corner          | 36, 48, 65   | 3, 5, 9       |

The interior read 0, 0, 0 with the shutter closed, 23, 32, 45 at half height
and 36, 48, 65 fully open. Changing viewing angle preserved those readings.
Lamp output stayed at 105, 84, 52 and direct light at 189, 189, 189. Readings
outside, in the next room and beyond the hall were unchanged. Removing the
enclosure restored open sky. The test used one shader program throughout.

### Helios Clinic

The separate Day walk uses the real shutter at 1× exposure. The pilot moves to
trigger it, so the four frames show different positions. Six fixtures remained
active at every stop. The interior lights are visible behind the closed door.

| View        | Closed                                                                          | Open                                                                          |
| ----------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Looking out | ![Closed from clinic](../verification/milestone-13.10/clinic-inside-closed.png) | ![Open to concourse](../verification/milestone-13.10/clinic-inside-open.png)  |
| Looking in  | ![Closed from hall](../verification/milestone-13.10/clinic-outside-closed.png)  | ![Open to reception](../verification/milestone-13.10/clinic-outside-open.png) |

## Performance

One paired Port Helios Arrivals run at Night on Apple M2 Pro, macOS 26.6.2,
headless Chrome 159 with ANGLE Metal. High, 1920 × 1080 CSS, DPR 1.5, actual
canvas 2784 × 1620, inspector hidden. After nine seconds of warm-up, sample
animation frame intervals for 60 seconds standing still and 18 seconds walking
with Shift + W. Read counters every 15 frames. No captures during sampling.

| Sample        | Frames | Median / p95 / p99 ms | Over 33.4 ms | Peak draws / triangles | Peak MiB | Missing tiles |
| ------------- | -----: | --------------------: | -----------: | ---------------------: | -------: | ------------: |
| Before · held |   2315 |    25.7 / 29.9 / 56.5 |           39 |          133 / 523,674 |    25.02 |             0 |
| After · held  |   2070 |    29.0 / 31.4 / 63.7 |           47 |          133 / 523,638 |    25.02 |             0 |
| Before · walk |    692 |    26.0 / 30.9 / 57.0 |           12 |          133 / 523,662 |    25.43 |             1 |
| After · walk  |    619 |    29.2 / 34.3 / 60.8 |           40 |          133 / 523,630 |    25.43 |             2 |

**Performance remains open.** The p95 / p99 increases were 1.5 / 7.2 ms standing
and 3.4 / 3.8 ms walking. Both exceed the proposed +1 / +2 ms tolerances. The
scene already exceeded the 16.7 ms target before this change. Peak draws and
estimated visual memory were unchanged, with six active fixtures, 3 MiB reserved
for shadows, zero star shadow draws and zero worker failures. The scenery
counter sampled one additional missing tile during the walk. Its cause is unknown.
These browser intervals do not establish GPU cost. The full
[milestone gate](../milestones/milestone-13.10.md#measurement-and-release-decision)
requires three paired runs on each reference route.
