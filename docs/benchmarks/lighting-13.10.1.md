# Unified illumination · Phase 13.10.1

On Solara Orbital, the sunlit wing kept its brightness while the opposite wing fell
into shade. At Port Helios, roofs and façades now face the actual sun. The lettering,
approach lamps and powered windows remain readable. A beam or overhang still needs
[local cast shadows in phase 13.10.2](../milestones/milestone-13.10.md#13102--dynamic-shadows).

## Matched views

Asset Library → Architecture, High, 1280 × 720, DPR 1, inspector hidden. The same
bookmarks and Day or Night presets were used on both sides. These PNGs retain the
normal exposure policy. The daytime exposure was 1×. Traffic, cloud animation and
streamed vegetation can vary between launches.

| Bookmark                       | Before                                                                                          | After                                                                                                   |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Solara Orbital · Three-quarter | ![Original ivory hull](../verification/milestone-13.10/solara-before.png)                       | ![The left wing catches the star](../verification/milestone-13.10/solara-after.png)                     |
| Port Helios · Grand Capital    | ![Original terminal and towers](../verification/milestone-13.10/helios-before.png)              | ![Lit roof and shaded tower fronts](../verification/milestone-13.10/helios-after.png)                   |
| Solara · Night fixture         | ![Original shell in the dimmed preset](../verification/milestone-13.10/solara-night-before.png) | ![Window ribbons and deck under weak starlight](../verification/milestone-13.10/solara-night-after.png) |
| Helios · Night                 | ![Original powered city](../verification/milestone-13.10/helios-night-before.png)               | ![Window groups above the terminal](../verification/milestone-13.10/helios-night-after.png)             |

**Source control.** The baseline was a working-tree snapshot on `85d4434`, including
uncommitted station and laboratory changes. A second local build retained the original
Solara geometry, paint pattern and signage with the new lighting. This isolates lighting
from concurrent work on the station's stripes and lettering. The [live working-tree
capture](../verification/milestone-13.10/solara-current.png) and the [automated
replay record](lighting-13.10.1.json) use the updated markings.

Median linear luminance decoded from the daytime PNGs gives a direct check on the
brightness problem. On the left wing at (343, 315), the 24 × 16 patch went from
0.7911 to 0.7966. On the opposite wing at (796, 345), it went from 0.6897 to 0.0203.
At Helios the roof at (580, 433), 24 × 9, went from 0.6887 to 0.5178. The tower
front at (583, 181), 22 × 45, went from 0.1590 to 0.0307. These measure displayed
contrast after tone mapping. They do not measure physical irradiance.

## Verification

Run the [browser setup](../playtesting/README.md#run-browser-playtests) and start default Vite.
Use a fresh browser context with the normal UI, keyboard and scroll controls.

```bash
url=http://127.0.0.1:43170
out=test-results/lighting-13.10
npm run verify:realms -- "$url" galaxy-lighting "$out/galaxy"
npm run verify:realms -- "$url" lighting "$out/night"
npm run verify:realms -- "$url" travel "$out/travel"
node scripts/playtestAerial.mjs "$url" "$out/timing" 60 capital-grid
```

The new replay recorded **43 checks** without browser warnings, errors or worker failures.
It checked that Main's realm profile stayed unchanged. Full per-shot times, rectangles,
detail counters and lighting readings are in the [JSON](lighting-13.10.1.json).

- **Planets & Terrain.** From the authored `pelagos-eclipse` start, W + Shift flew
  across the shadow without a teleport or change to the orbit. Stellar visibility was
  97.20%, 0% and 97.28%. Incident strength went from 2.899 to 0 to 2.901. The reflector
  still contributed 0.019 at totality. Hull health stayed at 100. A separate unit test
  kept Solara lit while the viewer passed through totality.
- **Asset Library.** At fixed 1× exposure, the wing's isolated direct term fell from
  0.8123 to 0.0330 under the 96% orbital shade fixture. The Helios roof went from
  0.3872 to zero during the planetary night. Both paint samples had zero emission.
  In a separate tower patch at (449, 222), 10 × 35, window emission rose from
  0.0011 to 0.2086. The station preset deliberately leaves some light.
- **Distance.** Scroll out and reverse in Lighting mode. The station detail count
  reached zero then returned. At Helios the detailed block count went through 16, 4,
  0, 4 and 16. The replay stores intermediate screenshots, including the distant
  footprint. The inspection camera can reach 110 km in this mode alone.
- **Other views.** Inspected Eclipse, Foundry, Vesper Outpost, Rime and Haven for
  material failures. The existing night flight replay recorded 32 checks including
  the grid drill. The travel replay recorded six including the tunnel and local return.
  These are automated Test Realm runs. No multiplayer or full manual galaxy tour was run.
- **Math.** The targeted suite passed 49 tests, including finite logical rays across
  ten systems, the rotating Port Helios roof, camera-independent diffuse response,
  one application of each attenuation and stable uniform identity.

## Renderer inventory

| Family                         | Reflected surfaces and detail                                                                                                                                                                                      | Emission and exceptions                                                                                                                                               |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Orbital and surface stations   | One sample per visible facility for standard batches, detail and proxy. Solara shell, lip, bay, gallery and threshold retain their local paint patterns. Eclipse and Foundry use the same star for metal and rock. | Separate window strips, approach markers and interior spill. Transparent glass, corona effects, illuminated signs and navigation graphics retain dedicated shaders.   |
| Cities and terminals           | One anchor per visible city. Base and upgraded façades, road and paving batches, terminal paint, Rime exterior and distant horizontal roof approximations follow incident light.                                   | Circuit-powered windows, grid effects and emergency markers keep their supply logic. Distant lamps remain batched.                                                    |
| Ships and equipment            | The shared flight sample drives painted panels and asset detail levels. Existing hull details affect paint. The tunnel keeps its own key and projected depth.                                                      | Nozzles, markers, displays and cockpit instruments retain their own emission. Studio inspection keeps its preview rig.                                                |
| Bodies, terrain and vegetation | Analytical body and terrain shaders retain their per-pixel coverage and relief. Standard scenery uses scene lights.                                                                                                | Water, sky, clouds and atmospheric compositing keep their existing paths.                                                                                             |
| Pilots and interiors           | Standard materials follow scene lights. Existing room washes and fixture approximations remain.                                                                                                                    | Unlit overlays and the studio stay independent. The diagnostic selector isolates migrated surfaces, so sky, transparent layers and unlit graphics may remain visible. |

A shared anchor approximates the light across one structure. The stellar visibility
view measures disc coverage. Local geometry blocking a ray, room spill selection and
enclosure-aware indirect light remain in the next phases. No gameplay, save, server,
protocol, landing or collision change is required.

## Performance sample

One warmed 60-second `capital-grid` run per matched build, High, 1920 × 1080 CSS,
DPR 1.5, 2880 × 1620 buffer. Apple M2 Pro, macOS 26.6.2, Chrome 159.0.8154.113,
ANGLE Metal, default Vite. Capture was outside the measured interval. These are browser
frame intervals. Draw, triangle and allocation counters are sampled peaks.

| Metric                                       |           Baseline |            Updated |
| -------------------------------------------- | -----------------: | -----------------: |
| Frames / mean FPS                            |       3189 / 53.14 |       3175 / 52.90 |
| Median / p95 / p99, ms                       | 17.2 / 39.7 / 46.0 | 17.2 / 37.0 / 46.7 |
| Frames above 33.4 ms                         |                342 |                293 |
| Draws / triangles                            |      175 / 424,010 |      175 / 424,010 |
| Tracked planetary MiB                        |             26.488 |             26.488 |
| Peak missing scenery tiles / worker failures |              2 / 0 |              1 / 0 |

The capital exceeded the 350,000 triangle reference in both runs. The 60 FPS target
was missed. No shadow pass, fixture slot, render target or additional draw is introduced
by this phase. The station preview was already above 650,000 triangles, and the Asset Library
views approached the 32 MiB tracked planetary limit. These counters exclude driver VRAM.
The paired sample cannot establish the milestone's regression gate. Three paired runs
on held and moving routes, station timing, preset coverage and lifecycle stress remain
open for the [milestone performance review](../milestones/milestone-13.10.md#measurement-and-release-decision).
