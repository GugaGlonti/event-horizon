# Planetary exploration and station operations

Milestones 6–7 extend the existing offline and authoritative multiplayer flight simulation. There is
one coordinate convention, controller, damage model, navigation computer and hyperspace transaction.
Pelagos is the reference landable rocky world. Solara Orbital has twelve internal pads in a
through hangar. Vesper Outpost has one industrial berth. All solid worlds/moons now have terrain and landing
capability; see the [galaxy expansion guide](galaxy-expansion.md) for climates, cities, surface ports,
traffic, planetary maps and current verification.

## Scale and coordinates

The old catalogue used 85–1,350 m worlds: Pelagos was a 620 m sphere with a 28 m atmosphere. The
revised catalogue multiplies planetary/lunar radii and orbital/system distances by 300. Stars use
720 km radii. Rocky worlds span 138–207 km, gas giants 330–405 km and moons 25.5–54 km. Spacecraft
retain their approximately 10 m span. Moon periods also increase by 300, preserving bounded orbital
velocities; axial spin is slowed. Since [10.1](milestones/milestone-10.1.md), Pelagos rotates at 0.00006 rad/s.

Pelagos has a 186 km reference radius, up to 1.4 km of relief, a 14 km atmosphere and 7.8 m/s² surface
gravity. Its start is 22 km above the reference radius, facing the station approach. Normal cruise is
180 m/s, boost 360 m/s. Planet-relative V/R jets now reach 800 m/s aloft, while O extends into a
terrain-aware 1.4 km/s approach. The reference 22 km descent takes 45.3 simulated seconds with
the ship hull. Curvature remains visible in orbit and increasingly flat near the ground.

Logical system coordinates remain JavaScript doubles in metres. `coordinates.ts` converts latitude/
longitude, rotating body directions and local east/up/south tangent frames. `SystemRuntime` computes
bodies, stations and surface navigation points from explicit time. It does not accumulate orbital or
surface transforms. Surface attachments retain a body-local direction and orientation.

The existing 1,024 m floating-origin grid changes presentation only. Terrain subtracts each patch's
anchor in CPU double precision before uploading local Float32 vertices; patch transforms subtract the
render origin. Terrain selection uses the actual camera position. The camera uses a 0.1 m near plane,
20,000 km far plane and logarithmic depth. Every depth-tested custom foreground/world shader uses
compatible log-depth writes. The tunnel mask uses the logarithmic equivalent of an 80 m foreground
boundary, preserving ship/cockpit/exhaust while covering distant worlds.

## Deterministic terrain and atmosphere

Optional `CelestialDefinition` capabilities include gravity, physical atmosphere, terrain, landing
eligibility, zones and points of interest. Gas giants and stars cannot be declared landable. Body,
station, zone and landmark navigation IDs must be unique. Definitions stay JSON-serializable and are
validated at preparation. Lightweight deterministic weather and nearby decorative vegetation are
implemented; walking characters remain outside the scope.

`terrain.ts` evaluates bounded, continuous seeded fields on unit directions. Continental shelves,
regional ridge belts, valleys and named landform profiles share the same height query. Landing zones flatten a disc and smoothly
blend its rim into the same field. Physics, CPU normals and render workers query that exact function.
No mesh is downloaded to or generated on the server. Terrain normals use central differences across
cube faces. Elevation/slope colors, distance-faded detail and approximate roughness variation provide
rocky material variation.

`terrainLod.ts` selects six cube faces with a distance/error criterion and a 150-leaf budget. A worker
builds resolution-16 patches (configurable 8/16/32). Level 11 gives roughly 10 m cells on Pelagos.
Coarse parents remain until children are ready; finer geometry morphs from parent triangles, and
radial skirts cover mixed-level edges. The cache retains 256 patches where possible, with a hard
384-patch ceiling while drawn parents remain pinned. It evicts unused patches. Work is
bounded in the shared two-worker queue for the nearest active terrain body; scene teardown
terminates workers and disposes cached GPU geometries and the shared material. The whole planet is
never generated at its finest resolution.

Physical density fades smoothly at the atmosphere boundary and decreases exponentially with
altitude. The exterior limb shader, camera-relative sky, horizon/day/night tint, terrain distance haze
and gradual star/dust suppression use the same environment. Entry changes neither scene nor logical
frame and preserves orientation and velocity. There is no entry teleport or loading screen.

## Flight, gravity and landing

`PlanetaryEnvironment` samples terrain, local frames, surface velocity, density and summed smooth
inverse-square gravity fields. Influence shells fade to zero. `FlightController` applies the shared
forces and handling; `CombatSimulation` retains the resulting velocity while adding sphere impacts.
Station geometry and terrain also obstruct weapon traces.

Shared tuning lives in `engine/planetary/config.ts`. Both flight modes provide gravity
compensation. Use **R** to rise and **V** to descend. Near a landable world, those inputs act
relative to the planetary surface. Releasing them preserves radial momentum while stabilization
damps sideways drift. W/S return to forward-thrust handling. Elsewhere, R/V operate along the
ship's local vertical axis.

For touchdown, level the ship over dry, gentle terrain. The contact must be within 3 m/s vertical
speed, 5 m/s ground speed, approximately 16° of upright alignment and approximately 10° of terrain
slope, with room clear of other ships. Safe contact settles for 0.8 seconds and attaches the hull
to the rotating surface. Unsafe contacts retain the collision response. Survey zones are navigable
landmarks, and terrain collision also applies on worlds closed to landing.

Hold V to descend using the altitude-based limit shown during approach. The HUD publishes
altitude, vertical and ground speeds, local heading, zone range and an estimated time for a
continuing descent at 10 Hz. Press **Tab** when the HUD offers takeoff. The ship builds thrust
for 0.7 seconds, rises continuously and returns control near 30 m above the touchdown point.

## Station landings

`StationDefinition` supplies stable identity, type, parent-relative position/optional orbit,
orientation, ports, approach points, collision boxes and services. The renderer instantiates the same
oriented boxes used by collision queries. Solara's segmented ring also has solid proxies. Hangar
walls/floor/roof/back leave the forward entrance open. Modular hulls, arms, signs, steady lights and a
near-range interior light give the two facilities different silhouettes. Detail hides at distance;
resources are disposed with the system scene.

`StationSimulation` reserves a compatible free pad and checks the corridor. Select a station
or settlement and engage autopilot with **Tab**. Guidance aligns the ship above its assigned
pad. Press **Tab** again or steer to cancel before touchdown. Terrain and pads share descent
guidance, touchdown limits, settling and takeoff in the [flight controller](architecture.md).

Select a landing zone for a specific touchdown site. Targeting a landable planet or moon
starts a powered approach to the spot beneath the ship. Autopilot holds if touchdown is unsafe.
Landmarks remain observation points. Gear lowers automatically at 40 m of ground clearance
and retracts on climb at 60 m.

A ship landed on a reserved pad can use repair, shield recharge and refuelling where offered.
Press **Tab** to take off through a clear corridor. The berth becomes available when the ship clears it.
Removal/destruction frees leases; a dropped approaching pilot releases clearance, while a landed
pilot retains its berth through reconnection grace. Permanent disconnect removes it.

## Multiplayer and travel

Client and server must run matching builds. Snapshots carry grounded surface attachments,
pad reservations, port occupancy and the full flight state for prediction. Clients send bounded
flight inputs and validated intentions for takeoff, pad clearance and services. The authority owns
touchdown and takeoff. Radial coasting remains physical motion while
the server advances, including during menus. Offline pause freezes it.

Menus neutralize intentions while the server keeps simulating. Landed state survives menus;
there is no new menu immunity. Landing preserves damage. Hyperspace requires ordinary flying
state and a swept lane clear of atmospheres, rings and station structures. Arrival corridors now use
revised planetary extents plus practical clearance instead of seven planetary radii. Existing masked
commit, abort, reconnection, camera handoff, health and input cleanup remain in use.

## Add a planet or station

For another landable world, define a rocky body/moon with gameplay radius, gravity influence,
physical atmosphere (optional), deterministic terrain seed/tuning and `landable: true`. Define zones
in radians with a finite radius/elevation and unique IDs. Keep terrain relief modest relative to body
radius. Provide a safe arrival outside its atmosphere/terrain and tune orbit periods as well as size.
Run validation/height/frame/landing tests and inspect both cameras, the LOD seam, close terrain and
server/client contacts. Do not copy rendered meshes into physics.

For another facility, add a `StationDefinition` to its system. Match visible structures with oriented
box proxies; leave a radius-6 m corridor for ship/camera clearance. Set port -Z approach orientation,
a clear waypoint, unique ID and hull clearance in metres. All facilities use the same
`LandingSpot` definition. The host station supplies services and the `surfaceAnchor`
that makes a spaceport follow its rotating body. Survey markings alone provide no services. Validate
approach and takeoff clearances and test simultaneous occupancy and teardown. Keep total ports
within the protocol's 32-port budget.

## Verification tools

`npm run check` runs lint, unit/integration tests and a strict production build.
`npm run test:integration` exercises actual Colyseus sockets. `LOAD_SCENARIO=low npm run test:load -- 2 8 16`
and `LOAD_SCENARIO=station npm run test:load -- 2 8 16` add surface/station workloads to the ordinary
combat load test. Durations/latency remain configurable through the existing load variables.

`npm run verify:planetary` starts a **loopback-only QA server**, replacing the normal server for
verification. Its terminal accepts `deep`, `orbit`, `entry`, `low`, `land`, `station`, `hangar`,
`descent`, `status`, `damage` and `exit`. These place authority-owned test fixtures for connected pilots; they are absent
from the production server and game message schemas. Browser diagnostics show 0.5 s rolling FPS,
frame time, calls/triangles, geometry/texture counts, patch/cache count and latest worker build time.
Incremental planetary allocation estimates are tracked; driver VRAM is not exposed. Fixtures are
useful for repeatable views; they do not constitute proof
that an entire journey was manually flown. See the dated acceptance record for actual evidence.

## Surface visual generation

Pelagos now has a shared coast/forest/ridge reference region and an upgraded Port Helios. Terrain,
orbital maps and planetary-chart biomes use the same deterministic surface rules. Named locations,
landing-zone elevations, pad poses and approach beacons are preserved. Other solid archetypes use
matching seeded materials/landforms; water remains non-landable.

Cities use modular district layouts with shared authoritative building bounds. Tree/shrub/rock
scatter is decorative and streams close to the ship; it has no additional collision gameplay.
Protocol v6 requires a matching authority/client build. Detailed budgets and measured acceptance
are recorded in [planetary visual generation](planetary-visual-generation.md).
