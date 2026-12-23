# Event Horizon Milestones 6–7 completion prompt

Finish the remaining work from **Galaxy Expansion, Planetary Exploration & Civilizations** before
starting Missions, Contracts & Player Progression. Use the current repository as the implementation
baseline and this prompt as the remaining scope.

Read `AGENTS.md`, `README.md`, `package.json`, the relevant source and tests, and the existing
[expansion](galaxy-expansion.md), [planetary generation](planetary-visual-generation.md),
[planetary approach](planetary-approach.md), and [hyperspace](hyperspace.md) records. Check the
working tree and preserve changes already in progress. Confirm each gap in the current code before
editing. Give credit for completed work and keep implementation changes focused on the gaps that
still exist.

The baseline already includes ten systems, seven planetary archetypes, shared terrain and flight
physics, weather and oceans, deterministic settlements and city LOD, surface spaceports, orbital
docking, restricted-airspace warnings, ambient traffic, planetary maps, and authoritative multiplayer.
The flight client supports desktop browsers only. Phones and tablets are unsupported.
Keep the existing IDs, authored surface anchors, flight controls, valid docking frames, and gameplay
budgets. Reuse shared terrain, world time, traffic, station, and navigation code across offline and
multiplayer modes.

## 1. Orbital infrastructure

- Give orbital gateways, industrial refineries, research stations, and trading outposts distinct
  silhouettes and recognizable functions. Place representative facilities across suitable systems
  and vary their locations. The expansion currently uses one shared layout for its named gateways
  and refineries. Prefer differentiating existing facilities where their role and location fit.
- Retain Solara's hangar and the existing station interactions. Use the shared station definitions,
  docking guidance, exclusive berth leases, collision geometry, and ship services. Keep facility
  purpose descriptive within this milestone. Trading uses the existing docking and service flow.
- Verify clearance from approach through capture and departure for every changed berth. Check safe
  hyperspace corridors and facility budgets in every affected system. At least one representative
  of each station role should be recognizable on approach and usable through normal controls.

## 2. Planet configuration, hazards, and navigation

- Preserve explicit per-body values for landing eligibility, oceans, hazards, and restricted zones
  during catalogue preparation. Generate archetype defaults for omitted values. An explicit empty
  hazard or zone list should stay empty. Allow a solid world to keep terrain and collision while
  being ineligible for landing. Stars and gas giants remain ineligible for conventional landing.
- Support authored warning zones over military, civic, industrial, or other sensitive facilities.
  Use the authored geometry and altitude ceiling for map boundaries and HUD warnings. Keep hazards
  readable on the chart and use the existing shared terrain and visibility state where relevant.
  The scope is environmental feedback and flight constraints already supported by the simulation.
- Keep cities, spaceports, landing zones, and natural landmarks selectable. Show ground range, bearing,
  and useful altitude context when selecting surface destinations, using consistent body-relative
  coordinates and the existing HUD guidance. Preserve keyboard focus in smaller desktop windows.
- Add distinct terrain-linked landmarks or survey identities where moons still rely on a repeated
  template. Provide and verify at least one usable lunar outpost, reusing a suitable facility if present.
- Keep Pelagos's fixed orientation and established flight routes. Demonstrate changing sunrise,
  sunset, atmosphere, and city lights on a rotating inhabited world. Document Pelagos as an
  explicit exception to the local day/night cycle.

## 3. Settlement infrastructure and nearby traffic

- Review suitable connections from capitals and spaceports to regional cities. Improve coverage
  where terrain permits using the existing bounded terrain-following route generator and workers.
  Keep local access roads readable on approach and use visual bridges for practical short crossings.
  Document routes omitted because of terrain or water.
- Check that the selected capital and regional city read differently during approach and low flight
  through geography, layout, skyline, or infrastructure. Refine them through the existing seeded
  city kits where needed. Keep orbital lights, streaming transitions, and building collision aligned
  with the shared layout.
- Use courier corridors that progress through arrival, local transit, and departure. Retain the
  existing spawn and removal bounds, avoidance, maximum of three active couriers, and 42-ship wire
  limit. Keep traffic outside player capture corridors and ship motion authoritative. End ambient
  routes at the edge of the local traffic area.

## 4. Verification and acceptance

Add focused tests for the changed contracts. Cover explicit planet overrides surviving preparation,
landing eligibility, authored zone boundaries and ceilings, deterministic locations and transport
routes, station clearance and exclusive berths, and courier route completion and cleanup. Exercise
the relevant multiplayer behavior through real clients. Run `npm run check` and report the commands
and results that actually ran.

Complete the original journey in one continuous session through normal controls. Use the current
bindings, including `Y` for the planetary chart, `M` for the galaxy map, and `G` or `Tab` for the
available contextual flight action.

1. Start in Solara, approach Pelagos from space, enter the atmosphere, and observe the horizon and
   terrain as detail streams in. Chart Port Helios, follow its guidance, and fly into the capital
   approach while observing the skyline and infrastructure.
2. Select the spaceport, request clearance, land, exercise a docked service, and depart. Visit a
   regional city and compare its layout. Return to orbit, dock at an orbital station, and undock.
3. Use the galaxy map to jump to a different system. Visit a contrasting archetype and an outpost
   or city. Check that normal targeting, combat, and navigation still work after arrival. Verify
   orbital city lights, sunrise and sunset, and weather on suitable worlds, including a rotating
   inhabited world for the day/night check.
4. With two browser clients where feasible, approach the same spaceport, compare terrain and city
   placement, verify that occupied pads are unavailable to the other player, and land and depart
   with both ships. Check remote motion, then transfer between expanded systems and verify source
   entity cleanup. Record which steps ran continuously and which used fixtures.

Reuse the recorded Solara → Vesper → Aether → Solara journey, prior real-socket transfers, and
fixture-assisted pad checks as historical evidence. Repeat affected checks when changes warrant it.
Keep fixture-assisted results distinct from continuous gameplay. Record any step that remains
unverified and the specific reason. Check both cameras, a smaller desktop window, and the browser console.

Use the existing profiling tools for comparable 60-second foreground captures at 1920×1080 CSS and
DPR 1.5. Include an atmospheric approach, city and pad views, and a contrasting night or weather
case. Separate cold generation from steady flight. Record the browser, hardware, drawing buffer,
frame-interval percentiles, peak draws and triangles, and tracked allocations. Use the existing
2/8/16-client real-client load runs for changed authority paths and report tick time, overruns,
bandwidth, latency, CPU, and RSS. State the tested conditions and any broader hardware, session
length, or network conditions that remain untested.

## 5. Handoff

Update the README and relevant architecture or acceptance records. Update `AGENTS.md` if any
repository convention changes. Record the changed features, reused systems and tradeoffs, any
dependencies, examples of the new configuration, and the actual controls. Include test and build
results, multiplayer and performance measurements, and any remaining feature or verification gaps.
Keep economy, accounts, progression, ground vehicles, and full meteorological simulation outside
this milestone.
