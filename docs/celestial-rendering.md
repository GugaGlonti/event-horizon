# Celestial rendering

For current rendering defaults and presets, see [Stylized Worlds](stylized-worlds.md).
[Planetary Environment Phase II](planetary-environment-phase-ii.md) records the intervening pass.

The existing authority and render paths already shared a deterministic surface field. The gaps
were in presentation. Terrain refinement used a fixed distance ratio, mixed-resolution neighbors
relied on deep radial skirts, and the ocean mesh approximated the liquid datum with triangles.
The orbital atmosphere and low-altitude sky used unrelated shaders. A single fallback shader also
handled globe materials, gas giants and stars, and the cloud layer was a thin translucent surface.

## Render pipeline

- The six-face worker atlas stores surface color and normalized elevation. Globe vertices and
  orbital slope shading sample that atlas. Close terrain patches sample the same authoritative
  height function directly. The shared field already includes warped ridges, valleys, impact
  forms, engineered foundations, and profile-dependent cover. Terrain collision, body rotation,
  orbits and landing thresholds use the existing analytical coordinates.
- Terrain estimates projected cell error from the drawing-buffer size, effective FOV, viewpoint
  and nearest patch footprint. A conservative horizon and view cone prioritize visible detail.
  Presented patches are frustum culled. Workers build patch-local vertices, preserve parent
  coverage during refinement and reuse child samples to build parent-triangle morph data.
  Exposed fine edges are projected onto the visible coarse triangles in CPU doubles, including
  across cube faces. Patch interiors morph from the parent and short skirts cover transient corners.
- One radial scattering model spans the planetary limb, space, and the sky beneath the atmosphere.
  The sky samples optical depth along the view ray. Terrain and liquid use a cheaper endpoint
  approximation for aerial perspective. Molecular tint and aerosol extinction determine the sky
  palette, while the lit column and the curved horizon shape the terminator. Buildings and ships use
  distance fog from the local weather and lighting. Airless worlds skip the scattering pass.
- Solid-world clouds integrate bounded samples through one or two independently drifting altitude
  layers. Their depth test uses the first visible condensate. Terrain and globe shaders use the
  same low-frequency cloud field to approximate cloud shade. Local weather particles and flight
  wind continue to come from shared weather queries.
- Terrestrial surfaces use blended biome cover, triplanar macro material detail, fine bump and
  roughness response. Water renders the analytical sphere at the actual ocean level, with
  distance-filtered waves, Fresnel reflection and atlas-based shallows. Bounded trees, rock groups,
  road meshes, city silhouettes and detailed building blocks retain the existing streaming path.
  The road worker resamples both ribbon edges against terrain and the minimum bridge height.
- Stars, giants, rings and solid globes have dedicated materials. Giant storms distort the band
  flow in body-local space, and the ring optical profile also drives ring shadows on giants.
  Close ring dust uses one bounded decorative point field. Stellar light falls off across the
  compressed system scale. Direct lighting supports penumbrae, a dominant body caster per
  planetary surface, and disc coverage at the pilot for eclipses. Local terrain shadows sample
  the worker-baked height atlas. Photospheric contrast and glare are handled by the star
  material and localized corona.
- Custom depth-writing shaders use the renderer's logarithmic depth convention. Terrain vertices
  remain patch-local and the ship and camera keep the shared 1024 m floating origin. The local
  water, haze and cloud intersection math uses normalized body units.

## Scale reference

Pelagos has a 186 km mean radius, a 14 km atmosphere and a 22 km survey-orbit fixture. Those
dimensions preserve orbital curvature while leaving a useful interval for sky, cloud and terrain
detail. The shared normal Sublight ceiling stays at 2,000 m/s, with the surface-flight controller
managing the descent envelope. Rendering precision comes from camera-relative transforms,
patch-local geometry and logarithmic depth across the 20,000 km far plane.

## Quality and resource limits

Open **Esc → Graphics**. The settings apply to the current session.

| Preset   | Terrain leaves | Sky samples | Cloud layers / samples per segment | Terrain shadow taps | Ring segments |
| -------- | -------------: | ----------: | ---------------------------------: | ------------------: | ------------: |
| Compact  |             90 |           4 |                              1 / 3 |                   0 |           128 |
| Balanced |            135 |           6 |                              2 / 4 |                   2 |           192 |
| High     |            150 |           8 |                              2 / 7 |                   4 |           256 |

Balanced is the default. Compact uses simpler close material detail and omits the ring dust field.
The scanline toggle affects the DOM overlay. The maximum DPR is 1.5. The nearest solid planet
streams within 2.5 body radii. Its cache targets 256 patches and is bounded at 384. The existing
32 MiB incremental GPU budget counts all terrain attributes, indices and tracked texture mipmaps.
The estimate excludes driver overhead. A scene owns the workers, geometry, atlases and fog.
Reduced motion suppresses cosmetic cloud drift, waves and plasma animation. Physical axial rotation
still follows simulation time.

## Author a body

1. Add a serializable definition to the system catalogue in
   `src/engine/world/systems.ts` or `expandedSystems.ts`. Choose a unique ID, radius in metres,
   tilt and spin in radians and radians per second, and either a parent-relative position or a
   validated analytical orbit. Keep its radius, atmosphere and rings clear of known arrival corridors.
2. Select a `kind` and an `archetype`. The presets in `planetProfiles.ts` assign appropriate
   terrain, climate, gravity and liquid defaults. Use a distinct `surface.seed` and set
   `surface.palette` and `surface.pattern` for the expected geology. Terrain overrides control the
   shared height field through `relief`, `frequency`, `octaves`, `patchResolution` and `maxLevel`.
   Use authored settlement anchors for sites that must survive future generation changes.
3. To override the atmosphere, set its color, strength and scale. Set `scale` to
   `1 + physicalHeight / radius`. The catalogue derives the height from it. `scaleHeight` controls
   density falloff and `density` sets the reference flight density. Optional `scattering` overrides
   the visual `rayleigh` and `aerosol` coefficients on a 0–4 scale and supplies an
   `aerosolColor` in hexadecimal. This can describe dusty, thin, or chemically tinted skies.
   Airless bodies use the barren profile with the atmosphere omitted. For liquid surfaces, use
   `ocean.level` in metres relative to the reference radius and a water color.
4. For a giant, use `kind: 'gas-giant'` and `pattern: 'bands'`. Its seed positions the storms
   and the palette controls the jet belts, high clouds and poles. Atmospheric flight follows the
   configured drag and gravity. Giants do not support landing. An optional ring definition uses
   inner and outer radii in body-radius units and a tilt relative to the equator.
5. For a star, use `kind: 'star'`. The first palette color tints illumination, the second is the
   cooler/contrasting photospheric color, and the third tints active regions. Choose colors and
   brightness for the intended spectral appearance and use the star's configured radius for scale.
   The renderer derives the appearance from these fields and does not infer a spectral class
   or stellar evolution.
6. Run `npm run check`. In the QA authority, `view <body-id> <stage>` provides reproducible
   day-side frames. Append `night` for the facing away from the star. Stages are `deep`, `orbit`, `entry`, `cloud`, `low` and `ground`.
   Use `orbit`, `coast`, `forest`, `ridge`, and the existing city and landing fixtures to
   compare the Pelagos reference region. Fixture commands remain server-side QA controls.

## Scope limits

The atmosphere is single scattering with a bounded path approximation. It has no multiple-scattering
LUT, spectral simulation, or pressure damage. Clouds use procedural optical density in altitude
intervals. They do not simulate fluid evolution or receive individual terrain shadows. Terrain
shadows use a coarse height atlas, so fine rocks and buildings do not cast new long-range shadows.
Lakes, river flow, glaciers and lava do not run a separate hydrology or fluid solver. Existing
river-like valleys, shorelines, lava coloration and icy landforms come from the deterministic
field. Ring dust is decorative. The star material uses a localized analytic corona and glare,
while the renderer retains its existing global tone mapping and exposure.

## Performance measurements

Headless Chrome on an Apple M2 Pro with ANGLE Metal ran the production preview at 1920 × 1080 CSS
pixels and DPR 1.5 (2880 × 1620 drawing buffer). Each row measures 60 seconds of foreground frame
intervals from a warm, stationary multiplayer QA fixture with reduced motion.

| Fixture            | Frames before → Balanced | Median before → Balanced | p95 before → Balanced |
| ------------------ | -----------------------: | -----------------------: | --------------------: |
| Pelagos orbit      |            3,600 → 3,599 |           16.7 → 16.7 ms |        16.7 → 16.7 ms |
| Pelagos low forest |            3,600 → 3,568 |           16.7 → 16.7 ms |        16.7 → 16.8 ms |

The first low-forest pass measured 33.4 ms at p95. Sampling the cloud structure once per interval
at each end and interpolating it for Balanced reduced that run's p95 to 16.8 ms. These are
presentation intervals on one machine at a roughly 60 Hz cadence. The capture includes the full
application, with audio updates between the baseline and the overhaul, and does not measure isolated
GPU pass time. It was taken before the final road-ribbon resampling change. See the
[raw frame summaries](benchmarks/celestial-rendering-2026-12-25.json).

A warm development forest frame after the road change recorded 73 draws, 289,576 triangles,
135 live terrain patches, 256 cached patches, 10.73 MiB of tracked allocations and zero worker
failures. This snapshot used 1440 × 900 CSS pixels and DPR 1.5.

## Verification coverage

The isolated client and authority build passed `npm run check` with 755 tests, including the
real-server integration suite. Added tests cover projected terrain selection, coarse/fine stitching
across a cube edge, road draping, apparent eclipse coverage, and the difference between AGL and
reference altitude.

Chrome exercised Compact, Balanced and High and the scanline toggle. A multiplayer guest traveled
Solara → Vesper → Aether → Solara and exercised the chart focus trap at a 1024 × 768 desktop
viewport. The pilot held normal descent controls from the 22 km Pelagos orbit fixture, switched
to cockpit during final approach, landed, and initiated takeoff. Offline checks selected a navigation
contact and aborted a paused jump while retaining Solara. Phone and tablet emulation displayed the
desktop notice before creating a canvas. Staged views cover Pelagos from space through its clouds and down to low flight, the
Port Helios pad, the dark side of Umbra, Cairn's desert, Lyra's airless terrain, Rime's ice, Pyra's
volcanic terrain, Serein's ocean, Solara and the giant Aureole, and Nacre's rings. These fixture
views sample representative archetypes and stages. They do not form a complete matrix of bodies,
viewing angles, altitudes, and daylight conditions.
