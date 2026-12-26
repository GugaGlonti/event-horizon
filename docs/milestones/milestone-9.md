# Milestone 9 · Spacecraft, ownership and equipment

## The fleet

| Manufacturer          | Construction and cockpit language                                                                | Available designs                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Meridian Aeronautics  | Porcelain load-bearing surfaces, swept fins, teal identification panels and compact sightlines   | P-8 Peregrine (pursuit), O-12 Osprey (atmospheric patrol), S-19 Swift (high-speed interception) |
| Foundry Cooperative   | Exposed structural members, amber service panels, replaceable drives and practical work displays | M-42 Mule (courier), G-44 Gantry (maintenance), N-75 Nomad (heavy freight)                      |
| Aster Instrumentworks | Ceramic skins, observation bridges, visible sensor spars and instrument pods                     | W-17 Wayfarer (survey), P-63 Parallax (exploration), F-21 Finch (reconnaissance)                |
| Cinder Armory         | Deep armor, recessed controls, heavy mounts and replaceable oxide-red panels                     | H-28 Harrow (strike), B-61 Bastion (assault), R-82 Rampart (defensive escort)                   |

The catalogue consists of original Blender hulls and cockpit meshes in metres. Each has three
authored LODs, a gear clip, a five-metre sweep sphere and shared camera, weapons and engine sockets.
An attitude-aware terrain contact footprint uses the 1.4 m deployed foot plane. Space and station
sweeps retain the model's sphere. Foundry's surface courier models use the same assets and existing
non-firing route controls. The Peregrine continues the starter Kestrel identity.

Each hull's loadout tunes combat and Sublight acceleration, steering, braking, lift and drag.
Loaded mass changes handling. React readouts and the server derive from the same formulas. Shield
generators change capacity and recovery. Energy weapons provide distinct speed, cadence, range,
damage and heat. Missiles and flak consume finite magazines. Armor and cargo pods occupy dedicated equipment
slots. Power allocation favours drive, defense or weapons. Wear reduces component performance
after hull damage thresholds. Aftermarket repeater, cannon and sprint sleeves use the production
GLB loader and their parent hull's sockets. Fixed hull hardpoints retain firing alignment.

## Ownership and persistence

A new Main fleet receives one Peregrine and 12,500 credits. Dock using existing station controls to
access Esc → Shipyard. Dealership stock varies by facility type. Buying stores the ship at the
current site, retrieval atomically deposits the outgoing ship at the same berth, and selling a
stored hull returns its installed parts to inventory. Resale values account for wear and the
factory kit. The Hangar previews names, three material regions, livery presets and a custom registration decal. Equipment
provides a before-and-after table, a saved loadout per hull and ballast in whole tonnes.

Credits, owned hulls, inventory, stored locations, active deployment, appearance, condition, fuel
and ammunition persist together. Station services quote prices from actual condition and check
the facility's available services. Patrol kills pay 620 credits and practice contacts earn no
reward. Insurance restores the same hull and installed items. An emergency claim survives a zero
balance with limited fuel and ammunition. The claim retains installed component wear and discards
ballast. A full account or other cross-device identity is a future feature.

Offline Main uses a versioned browser profile. Multiplayer issues an opaque credential to an
opted-in Main browser and stores only its fingerprint. Each authority transaction validates the
protocol, deployment lease, dock occupancy, revision, request ID, stock, compatibility and credits.
SQLite stores one validated profile and bounded transaction receipts within the same commit.
Ownership and condition survive reconnect and orderly restarts. A killed or docked state is sampled
on change, and live condition is checkpointed periodically. A crash can lose unstored combat
condition since the last checkpoint. The deployment lease expires after an unclean shutdown.
Use a backed-up local volume for `SERVER_FLEET_DB` and route multiplayer through the configured
TLS endpoint in hosted deployments.

## Authoring a hull or equipment module

1. Establish the manufacturer's construction language, the ship's role and a deliberate silhouette.
2. Add the recipe to `assets-source/catalog.json`, with explicit paint regions and any imported source
   dependencies. Reuse shared modeling helpers and packed deterministic PBR maps. Give each hull an
   independently designed cockpit and geometry at three useful projected sizes.
3. Put common sockets outside the static LOD groups. Author in Blender metres and export as game-local
   -Z forward and +Y up. Keep weapons aligned with their projectile sockets. Constrain ground gear
   to the 1.4 m design plane. Check the collision proxy with the complete deployed mechanism.
4. Run `npm run assets:generate -- <asset-id> --blend`, copy the editable scene from `.asset-work` to
   `assets-source/editable`, and format the generated manifest. Runtime consumes the checked-in
   Meshopt GLB and embedded KTX2 maps. Keep one current production binary per asset.
5. Register the gameplay definition in `src/engine/fleet/definitions.ts`. Check the default fit, slot
   sizes, derived mass and power, collision, camera and projectile coordinates against the manifest.
   The asset tests exercise this comparison for every hull.
6. Use the Production Asset Laboratory to inspect the hull under different lighting, toggle wireframe,
   sockets and collision, force each LOD and play gear. Fly it in the Spacecraft & Shipyard Laboratory
   and check fit and appearance through the actual Main and multiplayer paths.

`engine/fleet` owns the shared contracts and pure transaction rules. `server/FleetRepository.ts`
owns versioned storage, write transactions and deployment leases. Browser `PilotFleet` owns private
session read models. Three.js geometry and textures are leased per renderer using the existing
asset loader. Asset LOD shares the existing projected-size opaque dither implementation. Incoming
owned hulls are prepared when selected for retrieval. The docked preview uses on-demand rendering.

## Test realms and commands

The Spacecraft & Shipyard Laboratory contains the shipyard approach, a worn-freighter service start, an emergency insurance start, two controlled touchdown
starts and a flight/weapons track and atmospheric approach for each hull. Its disposable local
fleets start with test credits. Loopback multiplayer uses a separate memory ledger and expires
disposable profiles on departure. Main progress and production endpoints stay isolated.
The Production Asset Laboratory is the showroom, material comparison, LOD viewer and fleet
render stress scene. It shares the runtime asset renderer.

```sh
npm run assets:doctor
npm run assets:validate
npm run check
npm run test:integration
LOAD_FLEETS=true LOAD_SECONDS=20 npm run test:load -- 2 8 16
npm run verify:fleet -- http://127.0.0.1:43170 test-results/fleet-main main
npm run verify:fleet -- http://127.0.0.1:43170 test-results/fleet-local local
npm run verify:fleet -- http://127.0.0.1:43170 test-results/fleet-network network
npm run verify:fleet -- http://127.0.0.1:43170 test-results/fleet-flight flight
npm run assets:benchmark -- http://127.0.0.1:43170 test-results/fleet-assets fleet
```

Set `PLAYWRIGHT_MODULE` to an installed Playwright module and optionally set
`CHROME_EXECUTABLE`. Benchmarks use the production renderer in the development launcher.
For browser multiplayer, point Vite at a matching authority with `SERVER_TEST_REALMS=true`
on loopback. Restart both after changing the protocol. The packaged build uses no Blender dependency.

## Scope and known limitations

- The catalogue delivers 12 hulls, the lower end of the requested range. Existing hostile patrol
  archetypes and legacy guest presentations remain in the game. The updated ambient traffic uses
  three Foundry hulls.
- Persistent multiplayer ownership is tied to a server-issued browser credential. Account
  recovery, cross-device ownership, station-to-station ship transfers and commercial cargo trading
  remain unimplemented. Ballast models loaded handling without a commodity economy. Patrol
  rewards provide the current credits loop.
- The physical cockpit models use the flight HUD for live instruments. Manufacturer-specific
  audio sets, individually driven instrument meshes and a general-purpose decal editor remain open.
  Aftermarket visual modules cover the I6, H24 and M11. Other component categories use integrated
  hull details and shared effects.
- A single stored loadout is available per ship. Repair and insurance resolve immediately through
  the station or claim flow. Timed workshop jobs, additional insurance tiers and recoverable
  wreck cargo remain open.
- The multiplayer and rendering benchmarks are local measurements. Sustained performance in
  every atmosphere, complex mixed-fleet PvP and real WAN scaling need further profiling.

## Verification record

Development used macOS arm64 on an Apple M2 Pro with 32 GiB RAM. Blender 5.3.1 ran in background
with bpy and Python 3.13.13. Basis Universal 2.50 encoded KTX2, and Node 22.20 plus npm 10.9
ran the existing project commands. No new dependencies were required.

All 12 flight configurations and 22 production assets were checked. The hulls total 23.8 MB of
raw Blender exports and 6.8 MB of production GLBs, a 71.4% reduction. Exterior LOD0 contains
4,676–9,372 triangles per hull after separating the cockpits. LOD2 contains 672–2,060 triangles.
Khronos validation reports the existing KTX2 recognition warnings. The encoder and actual
Chrome WebGL renders verified the compressed payloads. A second export of the final Finch matched byte for byte.

Browser verification used Chrome 159 with ANGLE Metal. The Main playthrough docked at Solara,
compared hulls, bought a Mule, repainted and registered it, installed cooling, set ballast and
reloaded the browser. The shipyard restored the berth and selected hull with 3,720 credits. The
disposable lab verified a real repeater GLB request, practice combat, a 1,125-credit repair, both
Mule and Peregrine touchdown and takeoff, and emergency insurance from a controlled loss.
Both hulls settled at 1.45 m above the Pelagos terrain. Two browsers shared a Mule swap, refit,
paint and registration and retained the fleet after a connection drop. The real-socket tests
restart the authority against SQLite and verify ownership, fitting, duplicate orders and insurance.

At the 1100 × 680 desktop viewport, eight docked swaps left measured JavaScript heap at 33.8 MiB
after 33.3 MiB on the first paired swap. Main-renderer geometries went from 163 to 148 and textures
from 12 to 10. The 10-second switching sample averaged 54.6 FPS with median, p95 and p99 frame
times of 16.7, 33.3 and 50.0 ms.

The scripted flight sweep lasted about 24 minutes across 24 space and Pelagos scenes covering all
12 hulls. With 1920 × 1080 CSS pixels, DPR 1.5 and High graphics, space runs averaged 53.5–60 FPS.
Pelagos runs averaged 25.3–55.3 FPS with median frame times of 16.7–33.4 ms, p95 of 33.3–83.4 ms
and p99 of 33.4–116.7 ms. Some windows overlapped other local verification. These scenes measure
the combined renderer, terrain, weather and flight deck. For the shorter comparison, the same
three-second Sublight input reached 467.8 m/s on the Gantry and 819.7 m/s on the Osprey.

| Equipped clients | Mean server tick | Maximum tick | p95 input acknowledgement | Downstream per client |
| ---------------- | ---------------- | ------------ | ------------------------- | --------------------- |
| 2                | 2.27 ms          | 8.24 ms      | 36 ms                     | 218 KiB/s             |
| 8                | 6.25 ms          | 14.26 ms     | 45 ms                     | 569 KiB/s             |
| 16               | 12.38 ms         | 32.07 ms     | 58 ms                     | 958 KiB/s             |

The load harness ran each population for 20 seconds on loopback with default 30 Hz authority
and 20 Hz snapshots. It recorded zero overruns in the measured windows. The server and clients
shared a host and Node process. At 16 equipped clients, process RSS was 200 MiB and CPU averaged
about 60% of a core. Downstream figures include projectile/effect-heavy combat snapshots and
exclude WebSocket/TCP headers.


The final 60-second mixed stress test rendered 96 ships across two models, including six animated
copies, at 60 FPS. Median, p95 and p99 were 16.7, 17.5 and 17.9 ms. The sampled view drew roughly 459,000 triangles in 122 calls. The single-model instanced control used nine draws,
compared with 216 individual draws for the same geometry. In the raw/optimized Peregrine comparison,
KTX2 reduced estimated texture memory from 0.67 MiB to 0.17 MiB. Local decode measured 76 ms for
the optimized file and 6.3 ms for the raw GLB. Both warmed stress views averaged 60 FPS.

Biome, TypeScript, 833 automated tests, the production build and the 13-test standalone
integration run passed. The built preview passed desktop, phone and tablet entry checks. The
Main purchase, refit, registration and reload walkthrough also passed against the built preview.

The server and test suite require Node 22.13 or later on the 22.x line, or Node 24 or later. This
uses the built-in SQLite module without a feature flag. [Node.js SQLite API history](https://nodejs.org/download/release/v25.9.0/docs/api/sqlite.html)
