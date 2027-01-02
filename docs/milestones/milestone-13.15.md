# 13.15 · Cockpit Craft & Flight Instruments

**Delivered · All twelve ships in Main**

Use **C** in solo Main to see the fitted cockpit. Keep routine readings on the instrument
panel and reserve windshield space for guidance, targeting, warnings and immediate actions.
Use the [flight manual](../flight-manual.md) for the controls.

## 13.15.1 · Four production interiors and lighting

The first four decks use a 1980s mix of recessed luminous digits, printed scales, strip
indicators and round phosphor scopes. Matte plates and instrument wells replace reflective
covers. The housings pick up the sky, instrument light, ship beacons and emergency lighting.
Keep existing canopy visibility and the aircraft's exterior, camera, fittings and boarding
geometry intact.

| Ship                   | What to inspect                                                                                                 |
| ---------------------- | --------------------------------------------------------------------------------------------------------------- |
| Meridian P-8 Peregrine | Teal flight instruments flank a painted sky and ground attitude dial with a pitch ladder.                       |
| Foundry M-42 Mule      | Guarded toggles, amber lettering, a continuous speed needle and a separate counter share the dark work console. |
| Cinder H-28 Harrow     | The central tactical panel pairs the weapon, ammunition and heat indicators with a red scope.                   |
| Aster W-17 Wayfarer    | The light survey console pairs a blue scope with local weather, visibility and Sun elevation.                   |

## 13.15.2 · Local flight references and role-specific instruments

Near a planet the navigation panel and expanded instrument details use local heading and
pitch. The Peregrine banks against local up. The reference returns to system coordinates
in space, on orbital berth approaches and during jumps. The system chart stays north-up.
In the Mule, read stopping distance or pad closing speed alongside the speed needle.
In hyperspace the needle tracks lane progress and its counter shows light-years traveled.
The Wayfarer replaces weather with journey distances in transit.

## 13.15.3 · Gloves, cockpit controls and seat movement

The pilot's gloves follow the throttle and stick. The left lever follows the selected
setting across the fitted range. The autopilot and gear switches and lamps indicate actual
engagement and deployment. Acceleration gently displaces the cabin relative to the seat.
Reduced motion suppresses the extra movement. The flight camera and aiming point stay fixed
relative to one another. Existing damage responses and warning priorities remain in force.

## 13.15.4 · Pilot review of the four ships

The first review covered the Peregrine, Mule, Harrow and Wayfarer in Main, with
comparisons at Pelagos, in deep space, on approach to Solara Orbital and during a
jump toward Vesper. The pilot approved the matte retro instruments for fleet rollout.

## 13.15.5 · Remaining eight cockpits and fleet verification

All twelve interiors use the same material, instrument atlas, controls and flight
references. The cockpit no longer creates a reflective cover or a scratch texture.
The eight additional interiors use the existing canopy and pilot eye in each ship.

| Ship                 | Distinguishing hardware and live readings                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Meridian O-12 Osprey | A left-hand attitude dial and right-hand patrol console show local weather, visibility and wind.                                  |
| Meridian S-19 Swift  | A white needle and luminous speed arc occupy the center. Read stopping distance or closing rate on the left.                      |
| Foundry G-44 Gantry  | Amber service rails surround lift and clearance meters. A reserved berth brings up closing rate, alignment and approach range.    |
| Foundry N-75 Nomad   | The offset cab has a freight console with separate hold and mass bars. Available tonnes account for the fitted hull’s mass limit. |
| Cinder B-61 Bastion  | Oxide cheek guards frame the weapon panel and separate shield and hull arcs.                                                      |
| Cinder R-82 Rampart  | The center scope uses broad sector marks. Separate counters track hostile ships and flak ammunition.                              |
| Aster F-21 Finch     | A low reconnaissance panel tracks the nearby zone and ground speed beside a right-hand attitude dial.                             |
| Aster P-63 Parallax  | The wide chart has fine bearing marks. The science panel switches from planetary data to lane distance and transit state.         |

## Verification notes

- The spacecraft validator checked all twelve assets. The four approved models kept
  identical binary content on rollout. The other eight retained their hull LODs, bounds,
  collision, animation, paint and attachment metadata. Their cockpit meshes and editable
  Blender scenes changed. The shared generator digest changed across the catalogue.
- `tests/cockpitDeck.test.ts` checks the display apertures, switch pivots, canopy guidance,
  local attitude at translated and rotated origins, and continuous dial scaling.
- Browser checks use fresh offline Main profiles and matched Shipyard & Fleet starts. The lab
  supplies ship and starting pose. Actual flight telemetry drives the instruments. The
  frames are separate runs with small differences in time, weather and speed.
- All twelve were exercised in offline Main at 1600 × 900 and 1024 × 650 across the
  two rounds. The eight rollout checks used disposable offline profiles, steering,
  throttle, reduced motion and a return to the cockpit after cycling views. The first
  round also exercised the Peregrine’s expanded HUD, radio and map. Shipyard & Fleet supplied
  the matched atmospheric starts for all eight, plus selected day, space, berth and jump views.
- The production build and 403 tests across 19 focused suites passed with a 25 second
  timeout. One exploration test timed out under concurrent browser load at the default
  five seconds. The Main and two-client loopback fleet replays passed, including remote
  paint and loadout, reconnect, ship retrieval and restoring the offline berth.
- Asset Library inspection covered close and distant LODs and the cockpit
  interiors for all twelve. The adapted benchmark ran at 1440 × 900, DPR 1. The separate
  flight samples used Chromium on an Apple M2 Pro with ANGLE Metal at 1366 × 768, DPR 1.
  Across 300 animation frame intervals per ship at Shipyard & Fleet space starts, the Swift and
  Rampart measured 16.7 ms at the 95th percentile and the Nomad and Parallax measured
  16.8 ms. These five-second samples check frame pacing on one machine only.
- The boarding regression check passed both transfer directions on all twelve models.
  Seven exterior foothold checks still fail with the same measurements as the pre-change
  assets at `81c3eb6`. No boarding paths, contact tolerances or simulation rules changed.
