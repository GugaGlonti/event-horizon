# Event Horizon flight manual

[Quick start](../README.md#quick-start) · [Multiplayer setup](#start-multiplayer) ·
[Development commands](#stack-and-commands)

| Topic        | Reference                                                                                                                                                 |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| First flight | [Controls](#controls) · [Instruments and collision warnings](#instruments-and-collision-warnings) · [Audio](#spacecraft-audio)                            |
| Navigation   | [System catalogue](#the-charted-reaches) · [Landing and takeoff](#landing-and-takeoff) · [Hyperspace](#hyperspace)                                        |
| Missions     | [Spacecraft and shipyards](#spacecraft-and-shipyards) · [Pilot operations](#pilot-operations) · [Combat Arena](#combat-arena)                             |
| Test flights | [Realms](#realms-and-playtesting) · [Port Helios](#port-helios) · [Night flight](#night-flight)                                                           |
| Development  | [Blender assets](#blender-asset-pipeline) · [Architecture](#architecture-and-coordinates) · [Verification and limitations](#verification-and-limitations) |

## Controls

| Input             | Action                                                   |
| ----------------- | -------------------------------------------------------- |
| ↑ / ↓             | Nose down/up (inverted pitch)                            |
| ← / →             | Roll left/right                                          |
| Q / E             | Yaw left/right                                           |
| W / S             | Accelerate / brake. Press S again from rest to reverse   |
| Shift + W / S     | 2× acceleration / braking at the same top speed          |
| W W               | Accelerate to top speed automatically. S cancels         |
| Shift             | Toggle 1× / 2× during auto acceleration or braking       |
| S S               | Double-tap to stop or hold position on autopilot         |
| A / D             | Strafe left/right in the ship’s local frame              |
| Space             | Hold to fire the selected weapon                         |
| 1 / 2 / 3 / 4     | Select gun / homing missiles / railgun / flak scattergun |
| 5 / 6 / 7 / 8 / 9 | Drive / Route / Weapons / Ops / Planet with radio closed |
| 0                 | Return to flight from the selected page                  |
| Y                 | Open or close crew radio. Radio uses 5–8 and 0           |
| R / V             | Raise / lower the ship                                   |
| Tab or W          | Resume a held autopilot route                            |
| N                 | Cycle nearby hostile targets                             |
| Tab               | Confirm HUD action, land, take off or engage autopilot   |
| Shift + Tab       | Request manual clearance or hand over a cleared approach |
| L                 | Cycle the lane display during a jump                     |
| C                 | Cycle Chase → Cockpit → Rear → Cinematic → Chase         |
| Z                 | Pin instrument flight or return to automatic selection   |
| T                 | Toggle synthetic vision independently of warnings        |
| Click / Alt       | Capture the mouse in Chase / release the cursor          |
| Home              | Recenter the Chase camera                                |
| M                 | Open the navigation map or close it outside search       |
| /                 | Focus destination search in the map                      |
| Enter             | Select a search result or start the displayed route      |
| X                 | Clear navigation and combat targets                      |
| Alt + Enter       | Enter or exit fullscreen                                 |
| Esc               | Open or close the flight menu, or close a map            |

### Fullscreen and keyboard focus

Use **Fullscreen** on the realm selector or in the **Esc** menu footer. Fullscreen stays on when you
change realms. Press **Alt + Enter** (Option + Return on Mac) to toggle it during flight.
Some browsers reserve **Esc** to exit fullscreen. If that happens, press **Esc** again to
open the flight menu.

Press **Tab** once to confirm the flight prompt. **Shift+Tab** controls approach
clearance. Holding either shortcut does not repeat it. Tab and Shift+Tab cycle through
focused HUD controls, maps and menus.
Your browser and operating system can still handle shortcuts such as switching apps.

The pointer hides after two seconds of inactivity over the flight view. Move the mouse or
open a menu to bring it back. The game blocks page zoom from pinch or Ctrl + wheel across
the launcher, maps, menus and flight view. Normal scrolling and keyboard zoom shortcuts
remain available. The game also suppresses the browser's right-click menu and middle-click
autoscroll on game surfaces. Text fields, radio chat and copyable reports keep their native
menus and clipboard controls. Scroll over a 3D preview to adjust its camera.

### Chase camera

Click the view once, then move the mouse to look around your ship. Keep flying
with the keyboard. **Home** recenters the camera. After two seconds without
movement the view glides back behind the ship. Move the mouse to interrupt the
return. With reduced motion enabled the camera cuts back after the same delay.
Turn off automatic return or Chase mouse look in **Esc → Controls → Mouse**.

Press **Alt** to release the cursor for HUD buttons. Maps, menus, conversations,
camera changes and loss of focus release it too. Click the view again to resume
mouse look. If the browser declines capture, the keyboard stays available.

### Cinematic camera

Press **C** three times from Chase for a letterboxed view. The camera chooses an angle
at each cut in a 72-second sequence. On alternate passes, familiar close-ups give way
to a wing-mounted view, a crossing of the sun and a telephoto view of a moon or planet.
At cruise speed, the camera can look forward through your engine wake. Fly alongside
a nearby escort or squadmate to bring both ships into frame.

The camera pulls back to reveal the horizon on descent and tracks alongside the ship
in the atmosphere. Fly low over terrain for a view from the ground, or approach Solara
Orbital to see your ship through the hangar entrance. Takeoff and the return of sunlight
after an eclipse can trigger an early cut.

For a stationary flyby, fly straight at 12–150 m/s in open space. On an uninterrupted
first pass, the flyby starts at 51 seconds. Outside that speed range the camera moves
to keep the pass in view. Reduced motion holds each composition between cuts.

You can keep flying or let an active autopilot route run. The instruments, targeting cues
and route line disappear. Collision warnings stay in the top bar.

Select Cinematic before or during a jump. The camera moves in on the engines as they
ignite, tracks the ship from the side during acceleration, then faces the nose as the
tunnel recedes behind it. The exit flash cuts to a wide view of the destination world.
The usual camera sequence restarts after cooldown. **L** still cycles the lane display
during travel. Press **C** again to return to Chase. Flight instruments return after the jump.

### Maps and targeting

**M** opens the navigation map with search focused. Type a name, location or type, such as
**Rime Survey** or **Pelagos spaceport**. Search covers all charts in your realm and allows
minor spelling mistakes. Use **↑** and **↓** to highlight a result, then **Enter** to select
it. Check the destination and flight plan before pressing **Enter** again to go.
Press **/** to return to search. While typing, **M** enters a letter and **Esc** dismisses
the search results. Press **Esc** with an empty search to close the map.

The map opens in **Overview** with three linked columns. Choose a system in **Galaxy**
to see its jump time, crew and ports. Select a world in **Local system** to see its globe
and surface destinations in **Planet**. Search also selects the matching system, world and
destination. The bottom bar shows the flight plan and **GO**.

Use the diagonal arrows beside a chart’s name to expand it. Select **Overview** or use the
arrows again to restore the columns. You can also switch directly between expanded charts
using the buttons above them. Your destination and globe orientation stay in place.
Previewing a distant system leaves your flight target and autopilot route intact.
Use **Return to** to get back to your current system. Click **GO** to start the route.
With the keyboard, use **Tab** to move between controls and **Space** to select a focused
item. **Enter** after selecting a destination starts the route.

With only a distant system selected, you arrive near its default world and take control at
your fitted speed limit. Ship markers and ranges are available in your current system.
Realms without galaxy travel show only **Local system** and **Planet**.

To fly to a specific place, select **Vesper** in **Galaxy**, **Rime** in **Local system**
and **Rime Survey** in **Planet**, then press **Enter**. The ship exits near Rime from the direction
of your previous system, then lands at the port. The chart previews the final action.
The **Land** plan covers ports, eligible planets and moons, and marked landing zones.
Landmarks and worlds closed to landing show **Hold position**.
The jump ETA excludes the local flight.

Outside search, **M** or **Esc** closes the map and returns to flight or the pause menu.
Opening the map during flight clears held controls and keeps keyboard focus
inside the map. Your ship keeps its selected throttle and any active autopilot route.
The header shows manual flight or autopilot, speed and distance flown since opening the map.
Collision warnings and chimes continue while you browse. The warning above the search
field shows the action, countdown and hazard. Press **Esc** to return to flight.
With a search in progress, **Esc ×2** clears the search and closes the map.
Orbits and combat continue, so you can still take
damage. Opening the map from the pause menu keeps offline play paused.

In **Local system**, select a planet or moon on the chart or in the contact list.
The **Planet** column shows its globe. Gas giants show cloud bands and have no landing sites.
Drag the globe or focus it and use the arrow keys to rotate. **Home**
or **Center ship** brings the amber ship marker back to the center. In a preview, **Home** or
**Reset view** restores the starting view. In your current system, click a marker to lock a
destination. The list includes sites on the far side and turns the globe to the selected site.
After selecting a city, click **GO** to land at its spaceport. For manual flight to a local
destination, close the map with **M** or **Esc** to keep the target locked.
Dashed amber rings mark restricted sites.

Weather badges stay visible with the overlay off. Look beside a capital or spaceport in
**Galaxy**, search for a destination or select its pin on the globe. A sun or crescent
means clear skies by day or night. Other symbols show rain, snow, heavy snow, a blizzard,
dust, a sandstorm or ash. A warning triangle flags severe conditions. The navigation HUD
shows the selected site's weather and warns of severe conditions along your flight path.

Planet summaries count settlements and landing zones with active weather. Each city's
spaceport counts once with its city. Landmarks have local readings but don't count as
landing sites. The flight plan compares current weather with estimated arrival conditions.
Search, regional summaries and the flight plan stay on live time while you preview the globe.

Toggle **Weather** below the globe in your system or a preview. Choose **Live** or look
**1, 3, 5 or 10 minutes** ahead. The globe, pins and highlighted readings move together.
Brighter areas show stronger precipitation and pale outlines trace intense fronts. Switch
layers to see wind arrows pointing downwind, temperature, visibility, daylight or seasons.
Seasons appear on tilted worlds with a climate year. Airless worlds show temperature and
daylight only. The temperature map compares regions at a common elevation. Site readings
use local terrain height.

**Obs** gives the observation time in world seconds. Dashed rings show storm cells.
Arrows point along their tracks. Select a cell to see the risk at its center, speed
in m/s and altitude range above ground. **Locate** centers the globe on that cell and
leaves your target in place. A broad front can bring bad weather outside the rings.
If graphics memory runs low, use the tracks and site reports even when shading drops out.

The list includes sites on the far side. Green pins indicate favorable weather, amber means
caution and red warns of severe conditions. A whiteout means visibility below 100 m.
Readings update every simulation second and freeze during offline pause.

Select a city or landing zone to see weather at estimated arrival and along the ground
track at 25%, 50% and 75% of the approach. This section always counts from **now**, even
when previewing a later map. It uses the active autopilot ETA when available. Other times
estimate a direct approach and include jump time for distant systems. Look for an alternate
site if arrival weather looks poor. **Alternate** selects the suggested destination.
Review the new ETA before pressing **GO**.

**Onset** and **Clear** bracket the first period of active weather sampled every 10 seconds
over the next ten minutes. A brief change between samples may be missed. **SHEAR** warns
of a wind change of at least 5 m/s across a 300 m layer in the lowest 3 km at arrival.
Suggested departure times check 30 seconds of favorable weather and low shear at the
destination and, when departing in atmosphere, at the origin. Check airspace and pad
availability separately. In the cockpit, read arrival visibility and the next forecast
change beside your navigation target.
In flight, the severe weather warning looks up to 30 seconds ahead along your current velocity.

**Waiting out a whiteout at Rime Survey.** Compare visibility at ETA with the clearing
time. If you have room above terrain, double-tap **S** to hold and watch ground speed
and clearance. Check again as the front passes. Press **Tab** to resume a held route
once the landing conditions suit you. The online clock keeps running with the menu
open. In solo flight, **Escape** freezes the storm as well as the ship. Fresh snow
can remain on the surrounding slopes long after visibility recovers.

Select a portrait beside **Solara** on the galaxy chart to see Pip, Socket and
Juniper in **System Data**. Their portraits beside **Pelagos** on the local
chart and in the contact list select the planet. On its globe, select a portrait
beside the **Port Helios** star to highlight the port and see who’s in Arrivals.

The local chart displays every celestial body, approximate player position, and surface distances.
Moon orbits are enlarged for legibility. The flight HUD shows the target and range.
Open **Route** (6) for its type and course alignment. Put a contact inside the shared reticle
and press **Tab** when its marker displays the **TAB** cue. The reticle picks the closest
eligible marker to its centre. Open brackets identify a candidate. Away from the sight,
a diamond marks a navigation lock and an upward arrow marks the autopilot destination.
When bearings overlap, the brackets and **TAB** label identify which action is available.
Hostile candidates are amber and locked hostiles are coral. **X** clears the selected target.

Visible contacts have small dots. The HUD labels the reticle candidate and the current lock.
Off-screen locks use edge cues, with **AFT** indicating a contact behind the camera. Markers
follow the camera every frame and distance readouts update at 10 Hz. Maps, pauses and hyperspace
hide the reticle.

Press **Esc** during flight or hyperspace to open or close the flight menu. It pauses solo flight.
Multiplayer continues while the menu is open. Choose **Resume** or press **Esc** again to return.
Use the arrow keys to switch tabs when a tab has focus. **Home** and **End** jump to the first
and last tabs. **Map** opens the charts inside the flight menu. Closing a map
opened from the menu brings you back to the menu.

The footer keeps fullscreen and background pause settings available across tabs.
In solo flight, **Reset flight** returns
the craft to a safe arrival in its current system, fully repairs the hull and refills fuel,
missiles and flak. Shield charge and equipment wear stay unchanged. Camera and local flight-mode
preferences survive reset.

### Background flight

Switching tabs or windows releases held keys and mutes audio. The ship keeps your selected
throttle. Autopilot, landing and
hyperspace continue. You can still take damage and burn fuel. A browser that freezes or discards
the tab can interrupt the trip.

Enable **Esc → Pause when unfocused** to pause solo flight automatically. Your route
resumes when the game is visible and focused again. The browser saves this setting separately
for each realm. Multiplayer keeps running either way.

### Speed and autopilot

Hold **W** to accelerate and release to keep the speed you reached in clear space.
Tap **W** for small changes close to a pad. **S** brakes immediately. Release it to
hold a lower speed or double-tap it to stop. Press and hold **S** again from rest
to reverse. The same controls work in combat. **G** has no flight action.

For a tight turn, brake before the pass, release **S**, then turn and use **A** or
**D** to strafe. Try 150 m/s in a factory Peregrine. A heavier load takes more room
to turn. Better maneuvering thrusters help you change direction faster. If your nose
swings past your direction of travel, **Drifting aft** means you still have momentum
from the pass. Check **THR** for forward throttle or **REV** for powered reverse.

Hold **Shift + W** for 2× acceleration or **Shift + S** for 2× braking. Release
**Shift** to return to the normal rate. Top speed and reverse stay the same.

Double-tap **W** to keep accelerating after release until you reach your fitted
top speed. Press **S** once to cancel or double-tap **S** to brake to a stop.
Each automatic maneuver starts at 1×. Tap **Shift** to switch to 2×, then tap it
again to return to 1×. The selection clears when you cancel or reach the target speed.

The speed scale spans the full range of your fitted ship. **Engine power** shows
drive output. Keep holding **W** to accelerate even after power reaches 100%. A starter Kestrel reaches
100,000 m/s. Other hulls, engine upgrades and wear change the limit. Turning and
strafing become less effective as speed rises. You choose how fast to fly around
a planet. Air resistance can slow you down. Check **Stop** before an approach.
At top speed in clear space, a Kestrel needs about 602 km and 25 seconds to stop
with **S**, or 302 km and 12 seconds with **Shift + S**. The estimate updates as you brake.

Engine power builds and tapers as speed changes. Weapons follow their cooldowns, and the railgun
charges before firing. Shields regenerate after a delay following damage.
Thrust and manual jets burn fuel. Fuel use rises with actual forward speed. An empty tank
cuts thrust and the ship coasts gradually to a stop. Refuel at a port. Press Tab or click
the action shown in the HUD. Ship procedures, combat targeting and a cleared manual jump use the
top-center control. The Navigation instrument shows autopilot controls and status
alongside the target. In manual flight, aim at a different contact and press **Tab** to
replace the current lock. Press **Tab** again to engage autopilot. A map selection is already
locked, so one press engages autopilot if no other contact is highlighted in the reticle.

- Press **Tab** when Navigation offers **Engage autopilot**. Autopilot takes off if needed. With zero throttle it selects your fitted top speed as its cruise limit. If you've
  already set a speed, autopilot keeps that setting as your cruise limit.
- **W** and **S** adjust cruise speed. Release to set the new limit.
  Autopilot keeps your selected speed as a limit and slows for turns and arrival.
  Double-tap **S** to brake and hold position. Press **Tab** or **W** to resume.
- Autopilot looks up to 1.5 seconds ahead, eases into a bank and slows before tight
  bends. Emergency braking keeps full steering authority. Steer manually to take over.
- A solid green line traces the visible route. Dashes show where the route passes behind
  a planet or moon. From deep space, the ship aims for a tangent to the planet’s
  terrain envelope when the destination is beyond the horizon. It brakes on the long
  straight leg, follows the remaining arc and descends near the destination. A ridge
  can force a steeper overhead arrival. The line turns amber in the last 1.2 km.
  Navigation estimates travel time including turns and braking, and displays the range to the
  approach or holding point on a direct leg.
- Port routes end with a pad landing. Autopilot waits and retries
  when compatible berths are occupied. Select a landable planet or moon to land beneath
  your starting position, or choose a marked landing zone for a specific site. Lock a friendly ship
  to follow it within sensor range.
- Press **Tab** to disengage during active guidance, even if a different marker crosses the reticle.
  Steering, strafing and manual lift immediately return control and keep the target. Changing
  targets and opening the pause menu release autopilot.
- Autopilot brakes for crossing traffic and retries. If no safe route exists it reports the
  obstruction and disengages. Braking needs room and existing collisions still apply.

To lock a hostile with Tab, keep it inside the reticle and within sensor range.
Confirmations and flight-side rejections appear beneath the current action.
Multiplayer ship actions show when the request was sent. Tab keeps ordinary focus navigation
inside maps and from focused controls. See [flight measurements](milestones/milestone-13.13.md).

## Instruments and collision warnings

In chase view, **Slipstream** keeps heading, pilot control and immediate warnings above the sight.
Pitch appears as you tilt. Ship condition and fuel stay at the upper left.

Press **C** from chase view to enter the cockpit. All thirteen ships show speed,
throttle, fuel and ship condition on physical instruments. On a reserved berth approach,
**M/S REL** is speed relative to the moving pad.

Both views give an impact warning priority over aiming and approach cues. The
center dot remains visible. Follow the climb or brake instruction when one appears.
The current lock, route and instrument selection survive the warning. When it clears,
check the approach director for current clearance or a go-around. Closing on a
destination alone leaves combat in the foreground. An assigned approach takes
precedence over the combat target page.

| Builder  | Cockpit instruments                                                                                                                                                                                                                                                                       |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Meridian | The Peregrine puts attitude between paired displays. The Osprey adds a patrol panel for visibility and wind. The Swift centers a large speed dial between stopping guidance and the systems panel.                                                                                        |
| Foundry  | The Tern and Mule have separate speed and radar dials. The Gantry shows vertical speed, ground speed and clearance near a planet, then closing speed and alignment on a pad approach. The Nomad shows hold capacity, loaded mass and the tonnes you can still carry with the current fit. |
| Aster    | The Wayfarer reports visibility and Sun elevation. The Finch pairs a low reconnaissance console with a right-hand attitude dial and shows the distance to a nearby surface zone. The Parallax centers a large scope beside gravity, Sun angle and weather readings.                       |
| Cinder   | The Harrow centers weapon readiness and heat. The Bastion has a twin shield and hull dial beside its center flight display. The Rampart combines a large central scope with separate counters for hostiles and flak reserves.                                                             |

Near a planet or moon, Chase and cockpit share a set of primary instruments. They stay
visible when you open a computer page. In deep space and on an orbital docking approach,
the instruments return to the system reference.

Press **Z** in Chase or the cockpit to pin instrument flight near a planet or moon.
You can also click **INST AUTO** beside the pilot indication below the heading tape. **INST PIN** stays on when you
switch cameras. Press **Z** again for automatic selection. This changes only the display.
Your throttle, steering and autopilot route stay as set.

In clear daytime cruise, pin the instruments to check the wind. The wind arrow and crosswind
correction appear automatically on approach, during landing, at night and in poor
visibility. Precipitation, poor visibility, gusts and wind shear bring up their own cues.

- **Space** stows planetary scales. **Atmospheric** shows the local horizon, altitude
  and speed. Airless worlds omit wind and visibility.
- **Instrument flight** strengthens the pitch ladder and shows hull clearance. It
  comes on at 1 km visibility or less, or when the Sun drops to 6° below the horizon.
  The low visibility cue clears above 1.5 km, and the night cue clears once the Sun
  rises above 3° below the horizon. Either cue keeps instrument flight active.
- **Approach** shows the course, slant range and turn toward a selected surface
  destination as you close in. With a pad assigned, follow the current approach
  waypoint. The cockpit berth range still measures distance to the pad.
- **Landing** shows lateral drift, clearance, gear and vertical speed. **Pad drift**
  is measured against the moving deck. Watch **Pad ht** to judge the last few metres.
  Pilot control, the instrument pin and synthetic vision remain separate throughout.

For a go-around at Rime, cancel an active landing with **Tab** when offered, then
hold **R** to climb. In a whiteout, the display returns to **Instrument flight**
as you climb away. Touchdown, departure and leaving local flight release the pin.

- **Above the sight** the heading tape follows local north. Turn toward the amber
  diamond to center it under your heading. An arrow at either end means the course
  lies beyond the tape. Read current pitch beside the notch on the ladder.
  The long line marks the local horizon. Short marks show 5° steps and dashed marks indicate
  negative pitch. The Peregrine, Osprey and Finch also have physical attitude dials.
- **At the sight** the winged circle shows where you are moving relative to the rotating
  surface. Close to the fixed aiming dot, the circle opens into two short wings.
  As drift increases the circle returns. A chevron points toward a path outside the scale.
  **AFT** means the path is behind the camera. The marker disappears at rest.
- **Left** shows horizontal ground speed (**GND**). The Chase dial shows total velocity. **Hull clr** on final measures the remaining
  clearance under the ship. On pad final, read drift and AGL here.
- **Right** shows height above local ground or water (**AGL**) and signed vertical
  speed (**V/S**). A positive value means climb. If AGL falls while V/S stays at zero,
  the terrain is rising beneath you. The amber mark shows the descent **LIMIT**.
  On pad final **PAD HT** measures height over the touchdown position along the pad
  vertical. V/S becomes deck-relative. Follow the director’s **PAD TGT**, which can
  be zero while you center the ship. Check the separate touchdown readiness cue.
- **Below the sight** click the surface destination and range to open the local map.
  Its marker stays on the bearing and becomes an arrow at the edge. The wind arrow points downwind relative to the nose. Positive
  **XW** pushes right and negative pushes left. **PAD XW** uses the inbound approach
  direction. **Correct L** or **R** gives the direction to steer against the wind.
  Airless worlds omit wind and weather.

The Tern, Mule and Swift have fixed, unevenly spaced speed markings. Read the counter for exact
speed and the adjacent panel for ground speed near a planet, stopping distance in
space or closing speed on a pad approach. During a jump
the needle shows lane progress and the counter shows light-years traveled.

The **AP** and **GEAR** labels light up for active autopilot and deployed landing gear.
Their switches follow the ship automatically.

The round display shows a north-up system map with your ship in white and the selected
body circled in amber. For surface destinations it marks the parent world. Nearby ships,
a collision warning or docking bring up the forward-up radar. **M** opens the interactive
map. During a jump the display tracks the ship along its course. **L** cycles lane views.
In planetary flight, read ground speed or drift to the left of the sight and altitude
and vertical speed to the right. Follow the heading tape above the sight. During an
instrument approach, the cross to the right of the tape points toward the active fix.
On a surface final the height and descent target follow the moving pad.

The fitted navigation screen shows the terrain profile even without a target. If
the screen is too small, out of view or busy with another task, a compact profile
appears left of the heading tape. A clear orbital approach gives the berth priority
over distant ground. Collision warnings and recovery instructions stay ahead of you
even with a page or radio open. The overhead strip reports changes such as autopilot
stage, weapon selection and gear deployment. Its lamp turns green with the gear down.
Amber and red take priority for braking and danger.

On a distant approach, the selected planet’s profile appears with 20 seconds left
to begin braking, or while braking. The central warning takes over the countdown at
five seconds. A distant clear flyby leaves the glass clear.

Move the pointer to the top edge to reveal the cockpit controls. Keyboard focus also
reveals them. **M**, **Y** and **C** work while the controls are hidden.

In Chase, select a page above the ship gauges. The same selectors in the cockpit
change the fitted navigation screen. It shows four readings at a time. Use **Page Down**
or **Page Up** to cycle through them. You can also click the screen or select **Next**.
Press **Alt** to release mouse look if needed.

| Key   | Page    | Readings and actions                                                                                                                    |
| ----- | ------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **5** | Drive   | Stabilizer, engine power, speed limit, fuel burn, estimated or set range, acceleration, braking distance and time, set speed            |
| **6** | Route   | Destination, range, ETA, cruise limit, berth availability, course alignment, bearing, elevation and maneuver comparisons                |
| **7** | Weapons | Select a weapon, inspect heat, reserves, power distribution, condition, hostiles and kills                                              |
| **8** | Ops     | Contract, progress, destination and wing orders                                                                                         |
| **9** | Planet  | Gravity, air density, Sun angle, reference altitude, weather, snow and vertical stopping distance. Select the nearby site to target it. |

Press **0**, select **Return to flight** or choose the same page again to close it.
Flight controls and emergency guidance stay active. **Tab** confirms the current action
when focus is on flight. Opening the map or crew radio, changing cameras or starting a
jump closes the page. While crew radio is open, **5–8** and **0** control the call.
Use **Esc → Controls** for shortcuts and **Esc → Shipyard** for builder, model and specifications.

- Click **Y COM** on the left switch panel to open the radio on the navigation display.
  Click a portrait, a reply or a playback key. **Y** closes the radio and restores the
  automatic display. The overhead strip shows speed and throttle during ordinary flight calls.
- With a station selected, the right panel beside the gear lamp shows the current **Tab**
  action. Click it to start automatic landing, resume or abort as offered. **SS HOLD**
  appears on the left while holding is available. The overhead strip reports free berths
  near the station, then docking phase and alignment.
- Once parked, the navigation display shows available services. Select **Repair ship**
  to check the quote before confirming a paid repair. At surface ports, choose **Suit**
  to check exposure and change gear. **Services** returns to the berth. On open terrain
  the instrument shows local conditions and suit choices directly.
- Select **F Exit ship** when available or **Tab Take off** when offered. Switching
  displays alone leaves flight and autopilot unchanged.

- During combat the weapon area expands to show heat, ammunition and contacts.
- Near the surface, landing corrections help you line up. Select a nearby station
  to check free berths.
- Once parked, takeoff and available services take priority. Close an instrument
  page to return to the cockpit service panel. Damage, low fuel and collision alerts appear automatically.

- **Lower left** — The outer ticks show the selected percentage of fitted forward or reverse
  speed. The inner arc uses a logarithmic speed scale for fine adjustments near a dock.
  The segmented counter shows actual speed in m/s. Engine power can reach 100% before the ship
  reaches top speed. The chevrons below **THR** show **Accel** or **Brake** as
  speed changes, including in reverse. **Auto Accel** and **Auto Brake** identify
  automatic maneuvers. An amber **×2** marks the higher rate.
- **Lower centre** — The radar shows ships within the indicated sensor range. Forward is up.
  Triangles mark hostiles, dots mark other ships and a ring marks the selected combat target.
  A stem shows displacement above or below the ship's plane. The navigation bracket shows
  the direction to steer, independent of radar range.
- **Lower right** — Select the destination name to open the chart. The action below it
  changes with the lock, departure clearance and autopilot state.

Controls share visible keyboard focus. FPS and rendering statistics are in the development diagnostics.
Speed trends update at 10 Hz and clear on pause. Reduced motion removes animation. A static
CRT texture adds scanlines to selected flight instruments without covering the world. The bundled
Share Tech Mono font is distributed under the SIL Open Font License; see
[`public/assets/fonts/OFL-ShareTechMono.txt`](../public/assets/fonts/OFL-ShareTechMono.txt).

With a destination selected and forward thrust set, **Set range** estimates how far the tank
will take you at that setting. **Insufficient fuel** and a low double chime warn when the route
exceeds that range. Reduce speed with **S** to extend your range. The warning works in manual
flight and on autopilot. It clears when the target is back in range or you clear it with **X**.
The estimate covers the current local leg and assumes steady flight. Turns and maneuvers can
change actual consumption.

For a manual approach, select a planet. **Surface** is the radial distance to the
ground. The flight path instrument measures distance along your course.
On a distant approach, **Brake in** estimates how long you can coast before starting
a straight stop. A clear flyby or opening range has no brake countdown.

**Prepare to brake** appears five seconds before the estimated brake point.
**S · Brake now** marks the last two seconds when braking is recommended. A nearer
collision takes priority over the destination plot. Clearing the target with **X** leaves
impact warnings active. The guidance never operates the controls. Leave a margin
for reaction time, steering, gravity and atmospheric drag. **Vertical stop** refers
only to the descent controls.

### Synthetic vision

In Chase or the cockpit, press **T** or click **SV** below the heading tape.
**SV AUTO ON** means darkness, low visibility or a **Z** pin has turned on the grid.
Use the same control to hide it or bring it up in daylight. Selecting the automatic
state again restores **AUTO**. Changing cameras keeps your choice. Touchdown,
departure or leaving local flight resets it.

- Solid green lines follow the ground. Broken cyan lines mark water. Watch the
  slope of the grid and the crest of the ridge as you bank.
- An amber dashed track points toward the approach destination. A planned autopilot
  route takes precedence. For an assigned surface pad, amber chevrons mark the
  moving waypoint or point toward it at the edge of the sight. On the local heading
  tape, a right turn from 000° passes through 359°.
- The impact cross and warning still work with the grid off. Collision warnings
  take priority over the amber approach cues. The grid follows the visible surface
  detail as it loads. Use **Terrain** to check clearance beyond the visible crest.

### Terrain radar and collision guidance

In Chase, look for **Terrain** at the upper right. In the cockpit, read it on the
navigation screen or left of the heading tape. Read from left to right. The
arrow marks your ship at zero. The dashed line projects the underside of your hull
along your current velocity. If you drift sideways, the profile follows the drift.
All distances use the same horizontal scale. **Terrain · Rel** uses velocity relative
to the moving surface, including descent. **GND** is the horizontal component alone.
**Path · Inertial** and the Drive page use total velocity in the system frame.
These references can give different stopping distances on a rotating world.

- The header gives the full range. The scan extends up to 12 seconds or 6 km.
  If an impact or stop lies farther ahead, the scale expands and hatching marks
  the unknown ground. **No motion** means there is no ground-relative track.
  **Coverage unknown** means terrain data is missing.
- **Min** gives the smallest sampled clearance. A dot marks that
  point. A negative value means the hull would pass below the surface.
- The red **×** marks predicted impact with terrain, water or a solid structure.
  A nearer ship takes priority in the centre warning and clears the terrain cross.
  Even gentle water contact triggers a warning. A safe dry touchdown stays quiet.
- The cyan line ends at **Ⅱ Stop**, where the ship would stop if you braked now.
  Compare it with the cross. If the line extends past the cross, **Short by** gives
  the estimated overrun.
- The amber **▼ Brake point** marks the last estimated place to start a straight
  stop. For example, with impact 500 m ahead and a 200 m stop, the triangle sits
  at 300 m. The estimate accounts for ship fit and cargo. Follow the centre
  warning for the recommended action, which can be a climb.

Read the bold cue above the sight first. **R Pull up · 2.9 s** means a climb
has been checked and impact is 2.9 seconds away at your current velocity. Release
**W** and hold **R** while instructed. The second line identifies the hazard and
gives the range when available. **S Brake** calls for braking. **Too late to stop**
means a straight stop would overrun the impact point. **Brace for impact** has
no maneuver key. In the cockpit the overhead annunciator reinforces urgency.

Select **Route** with **6** for the straight-stop time margin, turn rates and
clearance estimates. A positive margin indicates how long you can coast before
starting a straight stop. A negative margin indicates how late that stop would be.
On a distant planet approach, **Prepare to brake** and **Brake now** count down
to the brake point. A local collision warning always counts down to impact.

The countdown projects your current velocity. The maneuver preview simulates
holding the controls, including acceleration and drag, so it can reach the same
ridge at a different time. The computer checks a limited set of paths. A missing
action cue does not guarantee clear air.

In offline and multiplayer flight, narrowing gates mark your projected path in Chase
and cockpit views. The normal forecast covers eight seconds. Nearby terrain and
facilities can extend that to the radar horizon. An **X** marks the first predicted impact.
Gates, aiming marks and the velocity symbol give way where they overlap the cross.
A filled triangle at the edge of the sight points toward an off-screen hazard.
Follow the escape instruction above the sight to avoid it. The forecast and countdown
refresh at 20 Hz and the escape-path search runs at 10 Hz. The warning turns red at three seconds.
During an evasive maneuver, the countdown changes to **Close pass** while the projected path is
still within a 12 m clearance margin of the same hazard.
Faint gates show the path if you hold your current inputs. A bracket marks where the best tested
turn could put you at the encounter. **Route** (6) compares your measured turn rate with
the available rate and the held course's clearance with the best estimate. Nearby traffic is checked along each path.
In cockpit view, the gates and traffic marks stay inside the windshield. Off-screen impacts keep
their countdown in the flight instruments. Small diamonds mark up to two close, approaching ships.
The amber warning sounds a single chime. The red warning repeats three higher chimes until the
immediate danger clears. **Brace for impact** replaces the maneuver readout when the current
course, all tested turns, and braking still predict contact within three seconds. A reinforced
impact cross and a faster, higher version of the red warning mark this level. **Collision
& fuel audio** in the pause menu's **Audio** tab controls both warnings independently of engine
and combat audio. Collision warnings take priority over the fuel chime.

### Proximity warnings and landing heights

Listen for **Terrain ahead** when the projected path reaches terrain or water.
**Pull up** means the flight computer has checked a climb and the brake margin
is down to two seconds or impact is within three seconds. Hold **R** while the
climb cue is shown. If it disappears, follow the current warning in the centre strip.

Below 500 m, **Sink rate** warns that the descent needs braking. **Bank angle**
warns at 45° of bank and clears below 35°. The collision response takes priority.
Warnings stay visible after the voice finishes and clear as you recover.

On descent, the computer calls **500, 200, 100, 50, 20 and 10 metres**.
Read **AGL** for a field landing and **PAD** during alignment and final descent
to an assigned surface pad. If you cross several heights at once, you hear only
the lowest. Climb clear of a height to hear it again on a second approach.
Changing views keeps the same call in progress.

**Esc → Audio → Collision & fuel audio** controls the warnings and landing calls.
Turn off **NPC voices** to keep the chimes. Both settings leave captions visible.

## The charted reaches

| System       | Central star   | Worlds                                                          | Moons              | Arrival           |
| ------------ | -------------- | --------------------------------------------------------------- | ------------------ | ----------------- |
| **Solara**   | Warm yellow    | Pelagos (blue terrestrial), Cairn (desert), Aureole (gas giant) | Lyra, Tala         | Pelagos approach  |
| **Vesper**   | Dim red-orange | Umbra (dark rock), Rime (ice), Nacre (ringed gas giant)         | Mote, Sable, Veil  | Nacre approach    |
| **Aether**   | Blue-white     | Pyra (volcanic), Serein (ocean), Prism (unusual ringed giant)   | Cinder, Lilt, Opal | Serein approach   |
| **Meridian** | Warm white     | Concord (urban temperate), Brass (desert), Regent (giant)       | Three survey moons | Concord approach  |
| **Kharon**   | Orange         | Sirocco (desert colony), Slag (mining), Ochre (giant)           | Three survey moons | Sirocco approach  |
| **Nivalis**  | White-blue     | Boreal, Hoarfrost (frozen), Pallor (giant)                      | Three survey moons | Boreal approach   |
| **Pelagia**  | Warm yellow    | Thalassa (ocean), Verdant (agriculture), Gyre (giant)           | Three survey moons | Thalassa approach |
| **Ignis**    | Orange-red     | Forge, Scoria (volcanic), Furnace (giant)                       | Three survey moons | Forge approach    |
| **Elysion**  | Pale yellow    | Elysium (developed temperate), Haven (ocean), Pastel (giant)    | Three survey moons | Elysium approach  |
| **Umbra**    | Violet-white   | Noctis (barren), Hush (frozen), Penumbra (giant)                | Three survey moons | Noctis approach   |

Solid worlds share one deterministic elevation and biome field across flight collision, charts,
orbital color and terrain meshes. Planetary materials use altitude, slope, latitude and ground cover
to distinguish forests, deserts, glacial shelves, volcanic terrain and airless regolith. Ocean
surface depth follows the shared water datum. Terrain subdivides against the viewport and FOV,
keeps parent coverage until all four children are resident, and morphs in both directions. Mixed
levels stitch across cube faces. The globe, terrain and atlas refinements fade through the handoff.
Settlements preserve their existing sites, landing pads and collision geometry.

Atmospheres use radial optical depth, molecular and aerosol scattering, and terrain-distance haze.
Independent cloud volumes share the rotating body frame. Giants have their own jet streams, storms
and polar shading. Stellar disks use granulation, spots and limb darkening. Rings use translucent
density bands, reciprocal planet shadows and bounded nearby particles.

In the pause menu, **Graphics** offers Low, Medium, High, Ultra, Custom and Adaptive.
High renders at a 1:1 internal pixel ratio. Custom exposes resolution and separate planetary
detail, city, spacecraft, station and terrain upload controls. Adaptive adjusts its tier during
active flight. HUD scanlines are independent.

**Stylized Worlds** gives Pelagos sculpted ridge spurs, painterly grass, rounded forest crowns,
flower patches, coastal water and color-trimmed survey facilities. Serein's bloomcap islands,
Cairn's terracotta, Rime's ice and Pyra's charcoal terrain have distinct palettes and ecosystems.
Surface generation revision 8 retains the links between the Western Ridge, Silverglass Tarn, Silver Run and
Southreach Estuary. Blender foliage, detailed coastal depth and bounded valley mist render
through the production planetary scene. In **Planets & Terrain**, try **Silver Run in
the mist** and **Alder Bend at water level** for the same stretch from two altitudes. The
distant canopy uses a compressed Blender bake and a filtered terrain pattern. Nearby trees
upgrade to instanced meshes. The [Milestone 9.5 handover](milestones/milestone-9.5.md)
records the architecture, laboratory routes, measurements and remaining art work. The
[landscape overhaul](planetary-landscapes.md) records the earlier surface revision.

**Aerial landscapes (9.5.1)** adds fifteen starts under Planets & Terrain → Aerial
landscapes. Fly Elysium's coast at 2.5 km in daylight, sunset or darkness and inspect
Boreal's ice at 25 and 55 km. [Flight comparisons and timings](milestones/milestone-9.5.1.md)
cover the regional terrain shading, canopy, water and lighting changes.

**Volumetric clouds and dynamic weather (9.5.2)** adds ten starts in **Planets & Terrain →
Clouds and weather**. Fly between Elysium's sunlit cloud banks, turn toward
the storm at sunset or hold V over Thalassa to descend through the rain. Cloud detail
follows the graphics preset and adapts to sustained frame pressure. See the
[flight comparisons, measurements and limits](milestones/milestone-9.5.2.md).

[Environmental streaming](environment-streaming.md) extends canopy and geological coverage
through atmospheric approach. Planet-local ownership is shared by regional and local scenery.
Projected size, motion lookahead and dithered handovers govern how much geometry the pilot sees.
The [seamless rendering guide](seamless-rendering.md) covers terrain, atmospheres, city blocks,
orbital assets, hyperspace readiness, diagnostics, and the measured before-and-after results.

**Multiplayer requires matching client and authority builds. Restart both after updating.**
The protocol gates the shared flight state, catalogue and collision geometry.
No terrain meshes or decorative scenery are sent over the network. Vegetation and small rocks are
visual scenery; they do not add flight collisions. Buildings and terrain remain authoritative.

<a id="planetary-flight-and-docking"></a>

## Landing and takeoff

The flight phases are **Flying → Landing → Landed → Taking off → Flying** on terrain,
at city spaceports, in orbital hangars and on external station pads. A port reserves one pad for
your ship. Its services become available after you settle on that pad. Landing in the
countryside or at a marked survey zone gives you no port services.

Start in Solara and select **Pelagos Survey Base** or **Solara Orbital** with a map or the reticle.
Reduce throttle with S when approaching the surface or a facility. Terrain, facility and ship
contacts still use continuous collision checks and can damage the ship.

For a nearby landing, clear any route lock with **X**. Slow down and release the steering
keys. Near a station, **Tab** requests the named spot after checking hull fit, occupancy
and the approach corridor. Over dry, gentle ground, look for **Land here** once the gear
lowers at 40 m. Approach at 15 m/s or less relative to the rotating surface. The limit
tightens closer to the ground. Press **Tab** to let the ship level, brake and descend.
Press **Tab** again or steer to cancel before touchdown. Once settled, **Tab** launches
the ship. A selected destination keeps priority for autopilot.

When you target a landable world, autopilot follows the spot beneath your ship as the world
rotates. At about 100 m it checks the surface and begins the final descent. Over water,
steep slopes or an obstructed site, it holds and shows the reason. Pick another destination
or steer to take over.

Landing gear works automatically in manual flight and on autopilot. **Gear ↓** appears as the
legs start extending at 40 m of ground clearance. They stay down through touchdown and
liftoff and retract at 60 m. An assigned pad also triggers gear extension on final approach.

To land manually, reduce forward speed, level the ship over dry, gentle terrain and use **V** to
descend or **R** to rise. Touchdown requires at most 3 m/s vertical speed and 5 m/s ground speed, a
level attitude and clearance from nearby ships. Survey zones remain navigation targets. The
planetary HUD shows approach limits and an estimated time for a continuing descent. On final
approach, check hull clearance separately from AGL. The amber mark on the
vertical-speed tape shows the current descent limit. Over the last four metres, the ship
eases down toward the ground or pad. Hold **V** through a manual descent. At **Touchdown**,
let the gear settle. Once **Landed** appears, press **Tab** to take off.
With a destination selected, the same key starts the entire route.

Orbital stations have multiple berths. City spaceports have three pads at capitals, two at
regional centres and one at outposts. Target a city or its spaceport. Cyan deck lights indicate a
free berth, green marks yours and orange marks another pilot's reservation. See the
[approach screenshots and landing checks](ports.md).

Autopilot starts leveling with the local horizon at 16 km above terrain or water and applies
full leveling guidance below 400 m. This works even on long routes to distant cities.
Braking still follows the distance left to fly. On the final leg, the ship starts matching
the berth heading and tilt within 7.2 km of the pad approach target.
Manual flight keeps full control of pitch, yaw and roll.

### Instrument approaches

Within 2.5 km of a free, compatible entrance and below 150 m/s relative speed, press
**Shift+Tab** or click **Manual clearance** to request a berth. Use **Tab** for the
displayed automatic landing or engage autopilot on a selected station. Both use the
same clearance and route. A ship behind a hangar may have to fly around the hull.
A ship already established in the entrance lane can continue inbound.

Follow the amber cross and the keys beside it. **W/S** command forward and aft in the
berth frame, **A/D** move left and right, and **R/V** raise and lower the ship.
The jets meter each pressed axis to the speed profile. Release the keys to match the
moving frame. You control attitude with the usual pitch, yaw and roll keys. Centre the
three angle errors before final.

**Handing over.** With **Cleared** showing, press **Shift+Tab** again for **Auto land**
or **Take control**. You can switch on intercept, during alignment or on final.
The ship keeps its berth, speed and current leg. The old controls release. Check
**MAN** or **AUTO** before pressing a movement key again. Online, wait for the
server to confirm the change. To keep descending manually, hold **V** once **MAN**
appears. **Tab** cancels clearance. Steering during automatic flight also cancels
the approach. A go-around has no clearance to transfer.

- **Intercept** points to the next turn or the entrance. The distance to the next fix
  can be shorter than the range to the berth.
- **Align** follows the centreline. **LOC** and **GS** show which side of the course
  you are on and whether you are high or low. In orbit read **LAT** and **VERT**.
  Compare speed with **TGT**. The surface display gives a crosswind correction and
  outlines the assigned pad through snow and darkness.
- **Final** requires alignment over the berth at 3 m/s or less. Arrest drift,
  check gear and hold **V** through the flare. **H** is height above the assigned
  berth. The surface height calls use the same reference. Wait for the ship to settle.
- **Go around** or **Withdraw** replaces the approach if clearance is lost. Follow
  the escape cue and hold clear. In manual flight, cancel and request a new clearance
  when ready. Autopilot retries after reaching safety. **Tab** or a diversion ends
  the retry. A collision warning takes priority. **Blocked** means no escape has
  passed the clearance checks.

Surface departures lift straight up. Orbital departures reverse until clear of the structure.

Port services repair the hull, recharge shields and refuel where available. Firing and flight
input are locked at the berth. Press **Tab** to take off or engage another route to depart automatically.
Landing preserves damage. Services update the authoritative ship state. Other guests see shared port
occupancy. Menus keep the server running. Landing instruments publish at 10 Hz.

#### Rime Survey in a whiteout

1. Select **Rime Survey** in Vesper. If the entrance is below the ridge, keep
   the flight path marker above the terrain profile. Use **R** for a climb warning.
   A red collision instruction takes priority over the amber steering cross.
2. Request clearance when in range. A climbing intercept can point well above the
   apron. Follow it until the next fix changes. In the verified night approach the
   turn came about 1 km from the start, with another 1.5 km to the entrance.
3. On **Align**, centre **LOC** and **GS**. Correct toward the letter beside **XW**.
   Watch **Drift** come down. Wind speed alone does not tell you how fast the ship
   is sliding over the pad.
4. On **Final**, follow the sink target with **V**. At the 10 m call, AGL can still
   read about 18 m because the pad is raised. Use **H**, gear and **Touchdown ready**.
   If clearance is revoked, follow the climb cue to **Hold**. Cancel the old
   guidance with **Tab** and request fresh clearance before returning manually.

#### Solara Orbital from behind the hangar

1. Select **Solara Orbital**. Check the berth name before lining up. An off-axis
   arrival can receive a different lane. The first cross can point away from the
   station as the route clears the outer hull.
2. Round the hull to the marked entrance. On **Align**, centre **LAT** and **VERT**
   and match pitch, yaw and roll. Compare **REL** with **TGT**. **Close** measures
   progress toward the next fix, which can differ from range to the berth.
3. At the overhead turn the ship slows for vertical capture. Wait for **Final**,
   descend with **V** and keep drift near zero through **Docking ready**. On a
   withdrawal follow the exit cue back out of the bay. Wait for a new clearance
   before turning back in. Services unlock only after the station confirms docking.

Terrain landings require an eligible solid world and suitable dry terrain. Scoria has solid terrain and
collision and is closed to landings. Press **M** and look under **Planet** to see capitals, regional
cities, outposts, spaceports, landmarks and restricted areas. Select a destination for ground range,
grid bearing and target elevation. Select a city and press **Enter** to fly to its spaceport.
Autopilot requests clearance and lands. The chart and flight warning use the same restricted airspace geometry and AGL ceiling.
City pads use the same landing limits, exclusive leases and services as orbital pads.
Weather and winds derive from shared seeds and simulation time. Nearby non-firing couriers cross
the local area and depart at its edge. Pelagos and the other inhabited worlds rotate through sunrise and sunset. Radio contacts use portraits. At selected ports you can also [meet crew on foot](#walking-at-a-port).
In the development realm [Story & Missions](playtesting/README.md#carrier-noise),
Socket may hail you near Solara Orbital. **Accept activity** takes the job.
**Decline** or keep flying to leave it for later. Find the signal again in
manual flight and choose **Review signal**.
City architecture is stylized, roads are selective, and weather/scattering are approximate. See the
[expansion guide and explicit verification limits](galaxy-expansion.md). Guests remain in memory.

### Seasonal weather

Open **Planet** (9) on approach in either view. The page shows the local
season beside weather and visibility. The opposite
hemisphere is half a year ahead. The label disappears near the equator and on worlds
without a seasonal temperature swing, including Pelagos.

Winter can turn rain to snow on temperate and oceanic worlds. Frozen worlds stay frozen,
with longer snow fronts in winter. Desert dust storms last longer in summer. Check the
actual temperature before stepping outside. The [climate calendar](milestones/milestone-17.md#172--seasonal-climate-changes)
runs independently of local sunrise and sunset.

### Tracking a storm

When a storm reaches you, **Planet** (9) shows the strongest local cell's ID and stage.
**Growing** and **fading** describe the cell as a whole. Visibility at your ship can
still get worse as a fading storm moves closer or a second cell takes over. Watch
**VIS** before committing to a landing.

On **Rime, Boreal, Hoarfrost and Hush**, heavy snow reduces visibility to 100–500 m.
A blizzard can cut it to **20 m**. Watch **VIS** and ground clearance on approach.
Blowing snow fades as you climb from 1.5 to 4.5 km above the terrain. At Rime Survey,
the weather board beside the café reports outdoor wind and visibility.

### Fresh snow

Below 2 km, open **Planet** (9) to see how much fresh snow lies on the terrain
beneath your ship. The reading appears from 0.1 cm. Wind can strip a ridge
and leave a deep drift on the sheltered side. A clear sky can still mean
fresh powder on the ground. Warm weather melts it, and older snow settles.

At Rime Survey, the board beside the café shows the local outdoor deposit.
Look for wind-blown streaks beside the boarding galleries. Landing rings,
approach lines and the paths into town stay clear. The reading excludes
permanent ice. It never changes landing clearance or walking height.

### Thunderstorms

**THUNDERSTORM** means the rain cell around you can produce lightning. Look for
forks in the clouds or strikes reaching the surface. About three seconds between
flash and thunder means the strike was roughly a kilometre away. You can hear
thunder within 12 km. The cockpit muffles it and enclosed station rooms block it.
Lightning does no damage.

**Reduce flash intensity** or your desktop's reduced motion setting hides the
bolt and its light. The weather readout stays visible. To silence thunder, turn off
**Engine audio** under **Audio**.

### Wind shear

**GUST** shows how much the current horizontal wind exceeds the local prevailing
speed when the difference reaches 5 m/s. Watch for **SHEAR** below the sight in
Chase or cockpit view. It appears
within 3 km of the ground when horizontal wind changes by at least 5 m/s across
300 m of altitude. A change in direction alone can trigger it. Near touchdown the
instrument compares the ground with 300 m AGL.

Check crosswind and vertical speed together. Gusts can push you off the pad centreline
or change your descent rate. If the approach becomes unstable, press **Tab** to cancel
automatic landing and hold **R** to climb away.

## Walking on open ground

In **solo or multiplayer Main**, land **any of the 12 fleet ships** on dry terrain on a landable planet
or moon. For an easy first walk, target **Pelagos** itself in the chart and press
**Enter**. Once the ship settles, wait for **F · Exit ship**. Leave dry, level ground
around the hull for the pilot to land on.

Press **F** to exit. The canopy opens and the pilot jumps down using the shape of the ship.
The Peregrine and Swift use a wing, the Harrow uses the gap between its cannons,
and the Gantry uses a pontoon as a stepping stone.
To board, stand near either wing, the nose or the tail and press **F**.
The pilot runs clear of the hull if needed, climbs aboard and waits for the canopy
to open before hopping into the seat. If the route is obstructed, move a little
farther from the obstacle and try again. Let the animation finish before pressing **F** again.

Use **WASD** to walk and hold **Shift** to run.
There is no distance limit from the ship. You can keep going across dry ground.
You can walk straight into a settlement and follow its roads and paved lots.
Steer around trunks, exposed roots, boulders and buildings. Water and steep slopes
still block the way. Only marked public rooms have interiors.

Once seated, **Tab** takes off.
Your ship stays where you landed as the planet rotates. In solo Main, reopening
the same system with browser storage available resumes the walk.

In [multiplayer](multiplayer.md#walking-together), look for **On foot** beside
another pilot’s callsign. You can only board your own ship. It remains vulnerable
while parked. Return to your seat for ship services, travel or takeoff. The
server keeps running when you open a menu or lose focus. A brief reconnect
can restore a walk in progress. Disconnecting ends the walk.
Repairs, refuelling and trade still require an occupied service berth.

### Surface conditions

Before pressing **F**, check the gravity, temperature, air and predicted damage
above **Exit ship**. Click a suit or press **H** to cycle through all four. You
can change gear aboard the landed ship or while standing on the ground. All four
are free. Your choice stays equipped until you change it.

| Gear       | Air supply | Heating and cooling | Running speed |
| ---------- | ---------- | ------------------- | ------------- |
| Flight     | Open       | No                  | 100%          |
| Thermal    | Open       | Yes                 | 95%           |
| Pressure   | Sealed     | No                  | 90%           |
| Expedition | Sealed     | Yes                 | 85%           |

You can exit in any gear. You have **100 HP** and each uncovered hazard costs
health every second outdoors. The HUD recommends the lightest safe option.

- Without a seal, vacuum costs 10 HP/s, toxic air 6, thin air 4 and heavy dust 2.
- Without insulation, temperatures below −10 °C cost 2 HP/s and above 38 °C cost 3.
- On a cold, airless moon, flight gear costs 12 HP/s. A pressure suit cuts that
  to 2 HP/s. The expedition suit stops both sources of damage.

Check again as you climb or the weather changes. Equipping the right gear or
entering a sheltered port room stops damage. Lost HP stays lost across gear
changes and solo reloads. Boarding restores full health. At zero HP you recover
aboard your parked ship at full health. The ship stays where you landed.
Normal walking speed and range are unchanged. Suits have no air timer.

**Space** uses the same push-off everywhere. On Lyra, a jump can last over four
seconds and carry you several metres high. Leave more space to land, especially
when running. Press **F** to board once your paws are back on the ground.

## Walking at a port

In **solo or multiplayer Main**, all 12 fleet ships support walking at every
player berth and surface pad. Wait for **F · Exit ship** after touchdown.
Choose a destination on the walking minimap for directions. At Rime, open the
weather seal with **E** first. Return to your ship and press **F** to board.
Other pilots' berths stay reserved.

At Nivalis Observatory, walk aft along the open landing arm into the glazed
arrivals gallery. Follow the centre line across the structural pod and bridge
to reach the orrery. All three berths share this level. At Solara Orbital and
Kharon Refinery, enclosed walks lead from the berths to the public rooms.
Smaller orbital stations have a shared exchange. The civilian gates are for
scheduled traffic. On a surface pad, check your suit before stepping outside.
The public apron leads down to local terrain. For the larger terminals and
their staffed services, try Port Helios, Pelagos Haven or Rime Survey.

In solo Main, choose **Esc → Operations → Pilot → Customize pilot** to preview your dog standing
or seated. **Save fitting** keeps the coat, ears, markings, harness, insignia and
optional flight cap with your offline fleet. The radio portrait stays independent.

| Key         | On foot                                                         |
| ----------- | --------------------------------------------------------------- |
| F           | Exit a parked ship or board from nearby                         |
| H           | Cycle protective gear on a planet or moon                       |
| WASD, Shift | Walk relative to the camera, hold Shift to run                  |
| Space       | Jump once from the ground, carrying your current momentum       |
| Arrows, C   | Look around, recenter behind the pilot                          |
| Click, Alt  | Capture the mouse for free look, release it for HUD controls    |
| Tab         | Tap to equip or stow, hold for the weapon wheel                 |
| 1           | Draw or holster the equipped sidearm                            |
| Right mouse | Aim, scope Horizon or guard in melee                            |
| Left mouse  | Fire, charge or attack in melee after mouse capture             |
| Scroll      | Zoom Horizon’s scope or cycle within a wheel sector             |
| R           | Reload the equipped firearm                                     |
| Q           | Switch shoulders while aiming                                   |
| E           | Talk, examine an object, open a pressure door or use a terminal |
| M, Esc      | Open the map, close a conversation or pause                     |

Indoors and outdoors, the camera follows at 3.4 m and eases back to 3.8 m as you run.
It moves closer when obstacles block the view. With reduced motion enabled,
running keeps the walking distance.

While aiming, **A/D** strafe and **S** backs up. Your pilot turns toward the
crosshair. Hold the right mouse button during a sprint to aim immediately.
Keep **Shift** held to resume running when you release aim. A jump interrupts
aim until landing.

The first click captures the mouse. Hold **Tab** for 200 ms, move left for
the pistol, right for the rifle or up for melee, then release Tab. The
equipped sector stays amber. A brighter fill and thicker outline show
which sector you’re previewing. Return to center or press **Esc** to
cancel. The wheel slows
solo time to 20%. Multiplayer continues at normal speed. The wheel is available
only on foot. Chapter I keeps its own Tab assist.

With melee equipped, click for a bite, click again after recovery for a scratch,
hold for a charged bite or click while running forward to leap. Hold the right
button to guard. With Horizon, scroll through **2×, 4× and 8×** while aiming.
Use the range readout and graduations to compensate for gravity.

Release aim to carry the pistol at **READY**.
In Ready, shots follow the pilot’s facing even if you orbit the camera. Sprinting
lowers the pistol and prevents firing. Boarding holsters it automatically.

**BLOCKED** means cover interrupts the shot. If the barrel touches cover, the
pistol cannot fire. If a wall lies ahead of a clear barrel, the round hits the
wall. Switch shoulders or strafe until the path clears.

Viper starts with 12/48 shots and Horizon with 5/25. Spectre and Lancer
hit instantly. Lead moving targets with pulse weapons and allow extra time
and drop for plasma. Hold fire with Wasp, Raptor or Vulcan. Hold Nova for
at least 0.42 seconds and release to shoot. Tempest fires up to three pulses
per click. Cerberus fires ten fragments for one charge. The other models
fire one shot per click.

**R** replaces a partial cell. The last shot starts a reload if reserve
charge remains. Switching before the transfer cancels it. Solo Main saves each weapon’s count
and your last selection. Under **Esc → Controls → Ground Combat**, adjust
auto-reload, wheel timing and sensitivity, solo slow motion, scope sensitivity,
toggle scope, sway and switching volume.

**Pelagos Survey patrol.** If you land on dry ground near the center of
Pelagos Survey Base, a hostile shepherd can patrol the clearing. Gunfire
and nearby footsteps attract attention. Break sight behind cover or in
smoke, then change direction while out of sight. Training restarts and
resupply are available only at the [Ground Combat facility](playtesting/README.md#ground-combat).

**Throwables.** Hold **Tab** and point straight down between the injectors.
Scroll either way to choose high explosive, fire, EMP, smoke, gravity or
flash. The count and rim marks show your position among stocked types.
The center shows the selected grenade’s icon, quantity, effect, trigger,
radius and duration. You carry all six types in the field.
Release Tab to ready one. Tap Tab to put it away without spending it.

Hold **right mouse** to see a dotted arc from the mouth. Aim down for a
short toss or farther out for a stronger throw. The marker shows where
the grenade will activate, including bounces. An amber warning means
you are inside its radius. Click **left mouse** once. Holding the button
does not change strength or repeat the throw. Your previous stance returns.

High explosive, smoke and flash have timed fuses. Fire, EMP and gravity
activate on impact. EMP interrupts energy weapons and sights for six
seconds. You can still use melee and injectors. In **Esc → Controls →
Ground Combat**, adjust blast shake or reduce flash intensity.

Press **E** beside a side display in a gun shop or at a training armory
supply point to refill all six types. The shop counter only gives directions.

**Injectors.** Point lower left for **MedShot** (up to 50 HP after 1 s)
or lower right for **Adrenaline** (15 s of faster sprinting and handling
and stronger melee after 0.6 s). Release **Tab** to use one dose. You can
walk during application. Your previous weapon or holstered stance returns
automatically. Press the trigger again to attack. Both injectors hold three
doses. They cool down independently for 10 and 30 s respectively. Press
**E** at clinic reception at Port Helios or Pelagos Haven to refill both.
Boarding restores health and leaves the dose counts alone.

**Changing the loadout.** Choose **Gun shop counter** in walking directions
at either port. The counter provides information only. Inside the shop or
at your own exterior boarding point, hold **Tab** and scroll over either
firearm sector. The arrows, position count and highlighted rim mark show
where you are in the list. The last choice is **None**. Scroll up once
from the first weapon to reach it, then release **Tab** to remove the
firearm and its holster or mount. You can leave both slots empty.
To equip a weapon again, scroll to its name and release **Tab**. Each
keeps its own cell. Reserves are shared within each class. Away from the shop or
ship, **1** only draws or stows the carried sidearm.

In the [training realm](playtesting/README.md#ground-combat), the armory
provides collection access. Press **E** at a rack to draw that class, at an
ammunition dispenser to refill both reserves or at First Aid to refill doses.
Other pilots, friendly crew and public facilities are protected.

Use **Esc → Controls → Mouse** for look sensitivity, relative aim sensitivity,
vertical inversion, smoothing, hold or toggle aim, preferred shoulder and
crosshair visibility. These preferences carry across visits and realms.

Release Space and press it again after landing for another jump. You can steer a little
in the air. Land before boarding, opening a door or talking to crew. Space still activates
a focused button. Move or turn the camera to return keyboard control to the pilot.

Press **E** or click the action at the bottom of the screen. If two people or objects
are close together, turn the camera toward the one you want. **Esc** closes the panel.

While seated at a berth that offers repairs, choose **Repair Ship**. Review the
price and confirm to repair the hull and installed fittings. Refuelling is separate.
If you are already outside, return to the ship and press **F** to board first.

At **Solara Orbital**, select **Gate 01 Lounge** from any pad. Follow the route
down the steps and across the hangar to the east lifts. Ride to the gallery.
Bram and Clover work beside the freight case inside the lounge. Choose
**Return to ship** for directions back to your own pad.

At **Port Helios** and **Pelagos Haven**, follow the cyan lights
and through the glass gallery to the terminal. At Haven, you can walk between
the conservatory trees.
Take the amber ramp from the pad to the public apron for clinic reception and
Haven's supply counter.

At **Port Helios**, **Pelagos Haven** and **Rime Survey**, turn onto the green
lane marked **STREETS** and follow it down to the road. You can leave the city
and keep walking. Your berth stays reserved.

### Crew radio

Press **Y** in flight or on foot. Click **Y COM** in a fitted cockpit or **Radio**
in the Chase header. Use **5** for Pip, **6** for Socket, **7** for Miso or **8** for Juniper.
You can keep steering or walking during a call.

| Key   | During a call                           |
| ----- | --------------------------------------- |
| 5 / 6 | Ask the first or second question        |
| 0     | Show the whole subtitle immediately     |
| 7     | Replay the current line                 |
| 8     | End the call and choose another contact |
| Y     | Close the radio                         |

Pip, Socket and Juniper also speak in person in **Port Helios Arrivals**. Approach
them and press **E**. With headphones, listen for the speaker's direction and the
reflections in the hall. Calls stay centered and have a filtered radio sound.

When a warning cuts in, the talking portrait and subtitle pause with the voice.
Keep the call open to pick up where you left off. Closing the call cancels the
rest of that line. A collision alarm holds the call until the alarm stops.
The ship also reports low route fuel, lost shields and critical hull integrity.

Listen for the public address system when you step onto a station deck or
surface apron. Calling someone takes priority over the announcement. Outside,
the pressure and expedition suits give incoming voices a helmet sound. If you
hear an exposure warning, check the hazard readout and use **H** to change
suits or return to shelter. A sealed suit alone might leave you exposed to cold.

Use **0** to read ahead while the voice continues or **7** to hear the current line again.
Use **Esc → Audio → NPC voices** to mute speech or adjust **Voice volume**.
This includes the ship, suit and PA. Collision and fuel chimes have their own switch.
After [publishing a replacement](milestones/milestone-13.9.md#publish-to-the-game),
press **7** during that line to hear the new take in the running local game.
A missing recording still shows the dialogue.

The subtitle stays visible after the portrait finishes speaking. Reduced motion
shows the whole line immediately. The radio closes when you open the map, pause,
start a transfer or begin an in-person conversation.
These are private NPC calls. Player messages remain under **Operations → Squadron**.

### Walking minimap

The upper-right map follows you on foot. The arrow shows the view direction.
The blue diamond marks the boarding point or its bearing beyond the map.
At Port Helios, Pip, Socket and Juniper appear as round portraits when nearby.
Select a portrait or a destination under the map to see the next turn and distance. Select **Choose route** to clear directions.

- **Solara Orbital** offers Gate 01 Lounge and a route back to your ship.
- **Port Helios** offers routes to Pip in west Arrivals, Socket in central
  Arrivals and Juniper in east Arrivals from all three pads. Open **Helios crew map**
  under the minimap. Hover over a portrait or use **Tab** to preview the route in
  amber. Click the portrait or press **Enter** for directions. **Esc** keeps your
  current route. The route menu also lists clinic reception and emergency lighting.
- **Pelagos Haven** offers clinic reception and a supply counter.
- **Rime Survey** offers a survey relay, antenna service notes in the workshop
  and the night relay receiver in the upstairs watch room.

Follow the boarding gallery from your pad to Arrivals. Use a walking route
to find the correct room or contact, then face it and press **E**. Each of these surface ports also lists the public apron, reached by the amber ramp.

At Helios, open the power panel and select **Test reserve lights**. Follow the
amber exit strips. Reopen the panel and select **Restore normal lights** when done.
The test applies to the apron and clinic for this visit. A reload resets the circuit.
The city grid and landing guidance keep running independently.

The arrow and distance at upper right point to the next turn. Press **E** at the pressure
door and again when facing the person or terminal. An offline parked visit saves the destination.

Your ship stays parked. Return to your ship, board with **F** and wait for the
canopy to close. **Tab** can then take off or start the selected route. Board before
switching ships or connecting to multiplayer. With browser storage available, opening
Main again resumes a supported visit. A reload during a transfer returns you to the
last stable position on foot or in the seat. If a saved walking position is blocked, you return to
the parked seat.

If you get stuck on foot in solo play, choose **Esc → Return to space**.
You resume flying your current ship at the same system’s arrival point. This clears the
parked visit and releases the pad. Your cargo, fuel, ship damage and career progress carry over.

## Hyperspace

Select another system in the galaxy map. The chart shows route distance in light years and estimated
jump time. Current-system, overlapping and cooldown requests remain unavailable.

| State        | Duration                  | Behavior                                                           |
| ------------ | ------------------------- | ------------------------------------------------------------------ |
| ALIGNMENT    | 0.5–11 s                  | Turn toward the clear departure lane and spool up the hyperdrive   |
| ACCELERATING | 3 s                       | Build charge during the last 1.0 s of the turn, then surge ahead   |
| HYPERSPACE   | 3.4 s + 0.12 s/light year | Distance-scaled transit under the opaque blue corridor             |
| EXITING      | 3.42 s                    | Mirrored beam contraction and fading white; braking follows reveal |
| COOLDOWN     | 4 s                       | Resume at fitted top speed while the hyperdrive recharges          |
| IDLE         | —                         | Ready for another course                                           |

Facing the departure lane shortens alignment. A larger turn or a ship with slower steering
takes longer. The turn lasts 1.5–12 seconds in total, with its last second overlapping acceleration.
Galactic coordinates supply both headings and light-year distances. The ETA includes
alignment, entry, transit and exit, excluding cooldown. Destination preparation or readiness
can extend it. The galaxy chart plots a course around other system markers. The tunnel bends
along that course. The compact lane display shows the route, destination and countdown and fades
for the crossings. Press **C** or click the camera control in the lower right to switch
views during alignment, acceleration, transit or exit. Your view carries over on arrival.
Press **L** to cycle the lane display between compact, cinematic (clear view)
and expanded (full chart with light-year distance and ETA). This choice lasts for the session.
The chart follows the ship at up to 24 FPS in compact mode and 60 FPS when expanded. Readouts
update at 10 Hz. Press **Esc** to open the flight menu.
Arrival waits show **HOLD**. In solo flight the flight menu pauses the jump, and switching tabs
pauses it only with **Pause when unfocused** enabled. Multiplayer travel continues with the
flight menu open.

For a remote destination, **GO** starts departure guidance, including takeoff. Autopilot seeks a clear launch lane and starts the jump once the lane is safe.
If you take over during a blocked departure, the HUD marks the launch waypoint with its distance.
The waypoint uses the shared Travel marker. Press **Tab** to lock the mint cue while
the course is blocked, then press **Tab** again to engage autopilot. Turquoise indicates the lock
and lime indicates autopilot. Engaged departure guidance rechecks the full launch lane
and starts the jump as soon as it clears, even before reaching the marker. Taking manual control cancels the automatic jump and
keeps the destination selected. While the lane is blocked, the lock follows the nearest safe
exit. Once the lane clears, the waypoint disappears. Press **Tab** or click **Engage hyperdrive**
to jump. If the lane becomes blocked again, press **Tab** to lock the new waypoint.

For a selected destination, the ship exits on the near side with room for its estimated
stopping distance plus 300 km outside the world's safety boundary. Heavier ships with
weaker braking exit farther out. If a body or station blocks the approach, the ship uses a parallel lane
and keeps the incoming heading. A manual jump after taking over keeps the plotted approach
and leaves you in control on arrival.

Clearance covers the entire bounded departure and arrival coast, including the lead-in behind the
multiplayer holding point and occupied-spawn offsets. Terrain, engineered foundations, physical
atmospheres, rings, ancestor orbital motion and moving/rotating facilities contribute conservative
bounds. Source checks cover transit/preparation waits; receiver checks also cover the remaining
transit before the destination scene becomes visible. No hyperspeed enters normal flight physics.

### Crossing effects

The engines carry their pitch and load into the turn. A rotary converter fades in under the
engines during alignment and winds up through early acceleration. Airframe vibration takes over
as the tunnel forms. Ignition begins 1.4 seconds into acceleration. At 1.8 seconds the
contactor sounds, the camera recoils, the exhaust flares and the stars stretch rapidly.
The lens reaches its widest angle around 2.1 seconds, leaving the lunge visible before whiteout.
Braking and settling hardware mark the arrival beat after the world is revealed.

The ship keeps moving as it banks onto the launch bearing. It picks up speed through the turn
and carries that speed into the two-second straight run. Near an obstruction, guidance tightens the
turn or sheds unsafe drift to stay inside the cleared departure lane.
Alignment selects a clear launch bearing beside obstructing bodies; the galactic arrival bearing
settles under the opaque tunnel. Exit covers its configured distance, coasting through the reveal
before heavy braking and a return to the configured normal-flight speed. Initial reentry speed is
derived from distance, timing and easing. The incoming path ends near the destination planet, so bodies grow and
sweep past as the ship slows. `HYPERSPACE_MOTION` exposes `entryDistanceM`, `exitDistanceM`, a shared
`easeExponent`, and `resumeSpeedMps`; changing the easing preserves both chosen distances. The
handoff speed comes from your fitted ship's top speed.

The persistent 12,000-star field produces soft white beams with pale cyan edges. Each beam starts
at its original star and extends only toward the viewer, outward from the vanishing point. The
source never slides along the ray, and no beam extends backward toward the center. Pixel-based
profiles keep the bright cores straight as beams flare around a shared vanishing point.
The white cores and cyan glow brighten in proportion to star stretch, then dim as the
trails retract on exit. The lines lengthen fastest during the lunge and broaden near the flash.
Planets and moons occlude the stretched stars until the crossing flash overexposes the scene.
The tunnel mask closes over 2.82–3 seconds.

The exhaust builds from its current thrust and keeps its current color. Contrails continue into
early acceleration as the nozzles heat through amber and crimson to white-hot cyan, with a stretching wake
and a surge of sparks before the crossing flash. The nozzles stay white-hot in the tunnel, with a bright
blue-white wake and active sparks. After the destination is visible,
braking sends one spray of sparks aft and outward and briefly lights the cockpit. The glow cools
toward the fitted cruise color, and the world-space contrail starts fresh at the flight handoff.

As the flash fades over the first 0.42 seconds of transit, blue clouds spiral around a bright
core. The brightest bank sweeps light across the wings and cockpit as it turns.
The ship banks into bends and drifts across the lane, trailing curved engine wakes.
As a bright cloud passes, the lit wing dips, the drive rumble deepens and the ship corrects
its course. The chase camera swings to one side, following slightly behind each turn,
then recenters before arrival. The cockpit view keeps the banking gentle.
The tunnel renders at a fraction of the canvas resolution while the ship and instruments stay
sharp. See [Milestone 10.2 recordings and measurements](milestones/milestone-10.2.md).

Entry and exit share one 3.42-second optical sequence. Exit runs it backward: the tunnel brightens
for 0.42 seconds, then beam contraction and recovery from white happen together over exactly
three seconds (0.42–3.42 seconds). Beams return beneath near-white at 0.42–0.48 seconds, and the
world mask clears over 0.42–0.6 seconds. Physical braking, engine release and the camera/audio
impulse begin at 0.72 seconds. Star heads stay fixed on the galactic sky. Both transitions reach
white only at their shared peak, with no plateau or separate fully extended beam hold.
The hull, cockpit and exhaust keep their foreground depth through the flashes.
Reduced-motion preferences
suppress trails, turbulence, recoil, animated clouds/light, exposure and dynamic FOV.

### Arrival and cancellation

Arrival preserves damage, fuel, trip distance and camera preference, then restores
keyboard flight at fitted top speed with matching throttle. Autopilot brakes for a plotted
approach. In manual flight, hold S to slow down or double-tap S to stop.
The flight menu's **Abort jump** action cancels safely. Before destination admission or activation,
the source remains active. After multiplayer admission or offline commit, the destination remains
active. Reset and unmount invalidate asynchronous work so late results cannot revive a cancelled
journey. The matching
arrival scene must report its first frame before the tunnel can reveal it.

The optional original hyperdrive samples and synthesized fallback run from gameplay phase cues.
Crossing cues follow the departure lunge and the arrival braking beat. Sound controls and source credits remain in the
galaxy map and [CREDITS.md](../CREDITS.md).

See [hyperspace controls, safety details and verification](hyperspace.md).

## Spacecraft and shipyards

Main Universe starts each fleet with a P-8 Peregrine named Kestrel and 12,500 credits.
Land at a port on autopilot, then open **Esc → Shipyard**. Compare and purchase
spacecraft at the dealership, retrieve stored ships, install owned parts, save a loadout,
preview paint, and pay for repairs, fuel, shields and ammunition. Each stored ship stays at
its facility. Patrol kills pay 620 credits. Practice targets and PvP do not award credits.

The shipyard lists each model by **class**, **role** and **specialty**. For example, the
M-42 Mule is a Single-seat freighter built for industrial hauling.

- **Single-seat** covers 12 flyable models from four manufacturers. Each has one pilot seat.
- **Multi-seat** ships carry multiple characters and have at least two pilot seats.
  The Foundry T-36 Tern is the first of these ships.
- **Capital** includes the Daybreak carrier and Halberd destroyer. Both are NPC ships in
  the fleet engagement.

**T-36 Tern crew controls**

In solo flight, press **B** to stand. The ship keeps flying, so set a safe course first.
Use **WASD** to walk and the **arrow keys** to look around. Press **E** when the seat you
want appears in the prompt. Both front seats have flight controls. The rear gun sits to
starboard beside the ramp. Use the arrows to aim, hold **Tab** to track a hostile in the
rear arc and press **Space** to fire. Press **B** to leave the gunner station.

While landed, use **F** from a flight seat for the usual boarding or disembarkation
sequence. The ramp opens and closes automatically. In Mission 01, KL-9 flies the
shuttle and you take the rear station automatically when you reach it. Online pilots
can fly and board their own Terns. Shared online crew stations are unavailable.

Flight, weapons, equipment, power and ballast all use shared simulation rules. Offline Main stores its fleet
in this browser. Multiplayer uses separate authoritative fleets. **Use persistent multiplayer
fleet** is selected by default in Main. Clear it to connect as a guest. The standalone
authority stores fleets at `data/fleet.sqlite`. Set `SERVER_FLEET_DB` to use another location.

In development, **Shipyard & Fleet** supplies disposable test fleets,
standardized flight and Pelagos scenarios for each hull, and optional loopback multiplayer.
Open **Asset Library → 3D Models** to inspect hulls, paint, LODs, weapons and landing gear.
See the [spacecraft guide and milestone verification](milestones/milestone-9.md).

The starter Kestrel uses the original Blender P-8 Peregrine. Owned ships use their model's
cockpit, physical sockets and fitting rules. Unfitted remote guests and hostile patrols still use
the bundled Quaternius Spitfire, Striker and Insurgent where applicable. See
[CREDITS.md](../CREDITS.md) for the original asset policy, the legacy CC0 release and its source recipe.

## Pilot operations

Open **Esc → Operations** in flight. Choose a callsign, portrait and affiliation in **Pilot**.
Land at an orbital or city port to trade in **Exchange**, pick up sealed freight in **Contracts**
or recruit a wing pilot in **Task force**. Loaded cargo affects handling. Main offline saves
and the server's persistent multiplayer pilots are separate. **Squadron** requires a connected
fleet pilot. Select another pilot to invite, save as a contact or send a direct message.

For a short sortie select **Shipyard & Fleet → Daybreak**, accept **Daybreak
escort** under Contracts, then **Task force → Answer fleet call**. Resume, aim at
Halberd, press **N** and hold **Space**. Stay near Daybreak, contribute fire and survive.
After victory, claim your reward in **Contracts**. You can then accept **Lifeboat run**
in flight and deliver the medical pod to any port in that system. See [operations, persistence and verification](operations.md).

## Combat Arena

Main Universe arrivals and resets leave the area clear of automatic patrols and asteroid fields.
For solo training, open **Combat Arena**. The first 900 m around the Patrol zones
start are clear of enemy patrols. Approach the scouts ahead, the interceptors on your left
or the squadron on your right. The zone markers show group sizes. The HUD counts nearby ships.
Clear your lock with **X** to find the return marker. There is no combat shortcut on **B**.

Open **Test controls → Scenario** to change your [training mode](playtesting/README.md#combat-arena)
or ship. Pick **Opponent · factory fit** to face a different model. **Duel** gives
you one opponent and **Dogfight** gives you three. Target practice, Duel, Dogfight
and Survival end when you destroy the final ship. Choose **Maximum cargo** in
either ship list to practice with a loaded hull. During a Duel, open **Test controls**
to see time on target, the last time it took to regain aim and damage dealt and taken.
You can also read the result after the fight, before resetting the scenario.
Select Custom or Asteroid field to stage a drone or a patrol of 1–10 ships from Test controls.

Destroyed patrol ships return after **12 seconds** with the same IDs and three seconds
of spawn protection. Zone fighters return to their posts. Custom patrols search for space
near the pilot. Blocked spawns retry after two seconds. Pausing freezes these timers.
Player respawn and reset restart the selected drill. Leaving cancels pending reinforcements.

Tab locks the hostile ship marked inside the reticle within sensor range. N cycles nearby
hostiles and X clears both targets.
In Chase, target status appears below the ship gauges. In a fitted cockpit the automatic
navigation display shows target condition, range, closure and tight turn speeds.
While charging the railgun, watch the amber bar below the sight.
**Closing** means the range is shrinking. **Opening** means it is growing. At the closest point of a crossing pass you can see
**Steady 0 m/s** even when both ships are moving fast.

Compare **Your speed** with **Tight turn**. The bright section of the bar marks the
suggested speeds for a close turn in clear space. The marker turns amber above the band.
For a tighter pass, brake before the turn and release **S** as the marker enters
the band. A factory Peregrine shows 127–154 m/s and a factory Mule shows 86–113 m/s.
Changing thrusters or cargo changes this advice. You can always fly faster to break away.

Weapon readiness and missile lock appear on the right.
Secondary planetary readouts dim in combat with active contacts, and descent and terrain warnings
stay visible. Tab still moves keyboard focus through buttons and map controls when those controls
have focus. Coral brackets follow the selected ship. Edge markers and **AFT / TURN** identify
off-screen or rear contacts. The gun's diamond is a constant-velocity lead cue:
bring it toward the center gunsight. A small **2.3°** aim-assist cone helps shots toward the selected
contact; it does not turn the ship or bypass obstacles. Gun bolts inherit ship velocity. Map
selections can still set celestial navigation contacts independently of the combat target.

The standard Peregrine has **100 shield / 100 hull**. Shields absorb hits before hull.
Your ship model sets the base values. Ceramic armor adds 24 hull points and mass.
Break away to recharge. Each new hit restarts the delay, and hull damage persists.

- **Aegis** regenerates 10 points/s after 4 seconds at full condition and balanced power.
- **Renew** holds 15% less charge but recovers 15.5 points/s after 2.8 seconds.
- **Bastion** holds 42% more charge and recovers 8.5 points/s after 5.2 seconds.

Defense power speeds recharge by 22%. Damaged screens recharge more slowly.
A laden hold makes it harder to evade fire without increasing protection.
Patrol craft have 45 shield / 55 hull and slower, weaker guns.
The default gun has a cooldown, a
2-second lifetime and a separate 2 km relative-travel limit; fitted ships also track ammunition. Its
two configured hardpoints alternate by default, with synchronized firing available in configuration.
Hold Space to keep firing the cannon at its configured cadence. The HUD displays incoming damage.
Friendly fire is disabled offline, and multiplayer enables PvP. Ships, asteroids and non-landable
celestial bodies use solid spheres. Landable worlds use terrain sweeps and stations use oriented
box sweeps. Lasers stop at the first solid contact. Impact damage scales with mass and closing
speed, and low-speed contacts are harmless. Rings, atmospheres and reference beacons remain visual
effects.

### Weapons

Weapon ratings below are before protection. Fleet ships and the guest Kestrel take
18.75% of rated damage, Corsairs take 25%, and capital ships and practice drones
take the full rating. A P12 hit costs your ship 3 points and a railgun strike costs
22.5. Collision damage follows its own rules.

Select weapons with **1–4** on the number row or numpad, or open **Weapons** (7) and select a weapon by name.

| Key   | Weapon           | Behavior                                                                                                                                                     |
| ----- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **1** | P12 Pulse Cannon | Alternating bolts deal 16 damage at 1,000 m/s with a 0.07 s cooldown. Selected-target aim assist and lead cue.                                               |
| **2** | Homing missiles  | 85 damage, 320 m/s, 0.933 s cooldown, seven-second lifetime. Bright amber exhaust flare.                                                                     |
| **3** | Railgun          | Hold Space to charge for 0.8 s, then fire a precise 120-damage shot out to 3.5 km. Central emitter, straight blue-white tracer lasting 0.25 s, 0.8 s reload. |
| **4** | Flak scattergun  | 12 pellets × 10 damage in an 8° cone, 650 m/s, 0.5 s cooldown. Amber scatter burst; pellets expire after 0.5 s (325 m relative travel).                      |

With balanced power and intact equipment, the P12 fires 14.29 shots per second, the I6 Beam
Repeater fires 17.65 and the H24 Arc Cannon fires 4.41. The repeater deals 14 damage
per hit and reaches 1.74 km. It rewards a short pass but builds heat faster than the
pulse cannon. The heavy cannon deals 34 damage per hit and reaches 2.55 km.
Weapon condition, power allocation and cooling affect how much fire you can sustain.

Missiles acquire the N-selected hostile within **2.2 km** and **60° of the nose**; the HUD shows
**TARGET LOCKED**. They turn gradually toward that launch target and keep it when selection changes.
Without a lock, or after losing the target, they fly unguided until impact or expiry. The railgun
hits the first solid contact immediately on completing its charge. Its charge meter and central coil
show progress; releasing Space, switching weapons or pausing discards a partial charge. Holding Space
repeats the reload/charge cycle. The brief tracer is cosmetic and applies damage once. Flak spreads
without aim assist, inherits ship velocity, and is strongest on close passes.

All weapons obey environment collisions and share a reload timer, so switching does not bypass
cooldowns. Selection survives pause and hyperspace; reset/respawn selects the default gun. AI patrols
use the default gun. Reduced motion keeps the railgun coil stationary while retaining charge feedback
and the tracer's fade.

A fighter leads your path to catch you and aims its gun separately. A slow, straight
run gives it time to settle behind you. Strafe or change speed to spoil the shot.
A heavy hauler needs to start a break earlier than an agile interceptor. A fast
crossing with room to spare can leave the opponent free to keep firing.
Fighters react every 0.15 seconds, avoid nearby obstacles and retreat at 25% hull.
To escape a patrol, open the range and keep going. Patrols leave room to brake
before reaching 2.8 km from their posts.

Destroyed enemies are removed immediately. Player destruction releases flight
controls and frames the wreck for 2.3 seconds of visible playback. The **DESTROYED** screen then
desaturates the wreck view and reveals **Respawn**. Reduced motion keeps the reveal static. Offline
combat pauses on impact. Respawning at a safe arrival restores hull, shields and fuel with three
seconds of protection. Opening a map clears held fire. The offline fight pauses when you open
the Escape menu and follows your [background flight](#background-flight) setting. Jumping leaves the encounter behind
and preserves player damage.

Combat effects use bounded instance buffers. Ship destruction and missile detonations roll from a
hot flash into billowing smoke with a soft shock front and fading embers. Hull impacts kick out
short spark bursts, shields show blue ripples, and weapons have distinct muzzle flashes. Reduced
motion holds the wreck camera still and suppresses impact shake, blast shockwaves and moving sparks.
**Combat audio on/off** in the briefing controls fire, hit and blast sounds, including the player's
explosion at the start of wreck playback. The **DESTROYED** reveal follows with a low impact,
falling tone and fading echoes. Hyperdrive audio retains its separate map setting. Sound unlocks
through a flight-start gesture.

Ship mass/radius/handling, defenses, gun/missile/railgun/flak stats, AI thresholds and encounter size live in
`src/engine/combat/config.ts` (re-exported by the feature configuration). The default is five enemies; configuration supports up to ten.
The shared simulation exposes detached JSON snapshots and bounded, attributed spawn/fire/impact/
damage/destruction events. The multiplayer room consumes these same authority rules. Pilot careers track confirmed kills and contract progress. Live encounters are transient. See the [combat acceptance record](milestones/milestone-4.md) and
[weapon/enemy extension instructions](architecture.md#adding-weapons-and-enemy-configurations).

### Engine effects

Small blue-white reaction control jets fire in pairs as you pitch, yaw or roll. Watch the
opposite ports fire as the ship steadies. The jets also show strafing, lift, braking and
reverse thrust. When you release the controls, the first counter-burst fades into short,
faint corrections as the stabilizer takes over. Several jets firing together share the glow.
Each burst lights the surrounding panels, then the gas drifts away as the nozzle cools.
Reduced motion keeps the jets steady during a burn.

Listen for Meridian's short puffs, Aster's soft hiss, Cinder's low thump and Foundry's longer
pressure release. Each ship has its own pitch and rhythm. In the cockpit you hear more hull
vibration and less hiss. The jets quiet down as soon as you release the controls, even while
the ship is still correcting drift. J5 Control Thrusters pulse faster and sound higher.

At idle, a faint blue glow reveals the recessed rings and segmented baffles. Ignition and acceleration
throw a brief spray of sparks. In cruise, a bright core runs through a softer, turbulent plume.
Higher power lengthens the jet and adds bands of compression. The exhaust lights nearby hull panels
and engine housings. When you cut thrust, the jet collapses and the hot rings fade back to blue.
The flame, nozzle glow and fresh exhaust change from blue through amber to crimson
as the ship approaches its fitted top speed. Fresh trail particles get a stronger
rearward kick at high speed. They keep drifting as you bank or brake, retaining their original
color while the bright core fades into wisps. High speed leaves a wider, brighter trail. In dense air
the trail spreads and drifts with the wind. Exhaust can linger for up to three seconds.
Faster ships leave more closely spaced trail samples to smooth sharp turns. Nose, wing and dorsal running lights, colored light spill and a restrained
hull rim keep ships visible against dark space. Player lamps are cyan and enemy lamps are amber.
Effects use the world clock. Reduced motion keeps steady lights and flame shapes and suppresses flame
animation, sparks and contrails.
Solid objects occlude the effects, and the small running-light glow stays readable at combat ranges.

## Spacecraft audio

Open **Esc → Audio → Flight computer voice** to select and preview **SERENA** (default),
**ATHENA**, **ATLAS** or **ECHO**. Each realm remembers its own selection. All four use
short warnings such as “Collision!” and “Hull critical.” The cockpit gives you a close,
clear voice. Chase, rear and cinematic views use a slightly quieter radio feed. **NPC voices**
and **Voice volume** also control the computer. Muting speech keeps the captions.

Listen for incoming missiles, shield collapse, half and critical hull, confirmed kills,
shield restart and full charge. Combat audio controls these calls. Collision and fuel
warnings follow their own audio switch. Urgent warnings can interrupt routine confirmations.

**Engine audio on/off** in the flight menu controls machinery and airflow. Hold W to hear
Perihelion build from a low pulse to a full exhaust roar. Release W to cruise at a quieter
level. Hold S and the engine note falls with your speed. Chase view emphasizes Caldera's
exhaust. In the cockpit, Eclipse's hum comes forward and the canopy muffles the wind.
Airflow responds to atmospheric density and air-relative speed.

Redshift takes over from Perihelion as the hyperdrive charges. In chase view, listen for
the tunnel currents sweeping past the ship. The cockpit softens the crossing impacts and
brings out the hull vibration. On arrival, the engine note returns under the braking sound
and continues as you regain control. The map has a separate hyperdrive sound setting.

**Combat audio on/off** controls weapon cues and nearby ships. Corona gives the pulse cannon a
quick descending zap and the flak scattergun a wide spray of brittle cracks. The Anvil railgun's
coils wind up through the live 0.8-second charge. Release early to cut the buildup short. Rift
missiles launch with a hollow thump. Their motor howl follows the projectile, changing direction,
volume and pitch until it hits, expires or leaves audible range.

Chase view keeps your weapons bright and wide. The cockpit softens the highs, narrows the stereo
image and emphasizes recoil through the hull. Switch views during a charge or discharge to hear
the change. Confirmed shots play even if their muzzle flash expires between multiplayer snapshots.

Listen for a bright Quartz ripple when a shield catches a shot. The Hammer power-down plays
once when the last shield energy goes. If the shot punches through, the sound of tearing armor
follows immediately. Inside the cockpit, shield hits resonate around the canopy and armor hits
carry through the hull. Chase view opens up the debris spray. Enemy damage comes from the
struck ship, so you can hear when to follow up against exposed armor. The deep Abyss implosion
marks ship destruction. Missile detonations remain distinct from that final blast.
The mix tracks up to three nearby missiles and three moving ships.

After a collapse, Dynamo's coils spin up as soon as your shield starts protecting you again.
Tide's two softer pulses mean you've reached full charge. If you still had some shield left,
you'll only hear Tide. A fresh hit fades either sound and delays the full-charge signal until
you finish recharging. The cockpit brings the relay clicks forward. Chase view spreads the
field sound around the ship.

Flight and combat share a gesture-unlocked mix. Player fire and close hits briefly lower the
continuous beds. Opening the map keeps flight audio at its normal level. Pausing, resetting and
destruction silence normal-flight audio. The samples are bundled and optional. Loading and
decoding are independent of flight.
See [CREDITS.md](../CREDITS.md) for the mastering recipe and offline audition command.

## Start multiplayer

```bash
npm ci
npm run server  # terminal one, default ws://127.0.0.1:43172
npm run dev     # terminal two, http://127.0.0.1:43170
```

Open the Vite URL in two tabs or windows. Select **Main Universe** in each, then open
**Esc → Multiplayer**. Enter different callsigns and clear **Use persistent multiplayer fleet**
to fly as guests. Choose **Connect multiplayer** and press **Esc** again to fly.
Guests in the same public system instance share PvP and AI encounters.
Menus release controls while the server keeps simulating; other ships can still damage you.
Use the galaxy map for authoritative cinematic transfers between rooms. Reconnection restores a
guest within the default 15-second grace; expired guests cleanly rejoin with a new identity.

Optional settings are listed in `.env.example`. `VITE_MULTIPLAYER_URL` is the public endpoint;
Node settings control host/port, tick/snapshot rates, capacity, relevance and reconnection grace.
When overriding `SERVER_PORT` in `.env`, update `VITE_MULTIPLAYER_URL` to the matching address and
restart the server and Vite. Existing `.env` files may still contain the previous port `2567`.
With `SERVER_TEST_REALMS=true` on a loopback server, Hyperspace & Multiplayer and
Shipyard & Fleet support named test instances and simulated network conditions.
See [multiplayer setup, protocol and architecture](multiplayer.md) and the
[Milestone 5 verification record](milestones/milestone-5.md) for measured limits and remaining caveats.

## Realms and playtesting

The desktop launcher opens before the flight deck. **Main Universe** contains the
existing ten-system galaxy and resumes the last settled system on this browser. In a development
build, **Test Realms** provides isolated flight, planetary, city/weather, pad landing, combat/debris,
hyperspace/multiplayer and sandbox scenarios. Start, reset or benchmark a test from **Esc →
Laboratory**. Leave a flight realm with **Esc → Return to realm selection**.

To try a passenger corridor on foot, choose **[Asset Library → Architecture](playtesting/README.md#architecture)**
from the development launcher. **Layout** lets you configure the bays and the end gate.
Choose **Explore on foot** to enter, press **H** to hide the controls and use **Exit library** to leave.

See the [playtesting guide](playtesting/README.md) for scenario selection, scripted flight,
rendering diagnostics, artifact exports and isolated multiplayer.
The [extended playtest report](playtesting/extended-playtest.md) records the long Main flight,
controlled reproductions and performance measurements.
`npm run dev` uses a playtesting-friendly configuration that releases WebGL roots between realms.
Use `npm run dev -- --mode editing` for React Fast Refresh while editing UI.

## Port Helios

Fly **Cities & Weather** city plan, waterfront, skyline and district streaming
starts. The **Vesper occupation** start shows the same waterfront after loss of the command
tower and part of the civic district. Return to a normal start to compare the intact city.
Choose **Cities & Weather → Port Helios · terminal and shipyard** for
a low approach facing the three pads, control tower and maintenance bay.
Use **Landing & Docking → Port Helios · spaceport apron** to inspect the pads up close.
In flight near Pelagos press **M**, choose **Port Helios → GO** and use **Tab**
to take off. See [city architecture, screenshots and measurements](milestones/milestone-10.md).

Main uses the new city plan. Combat-driven destruction, live sieges and persistent city
ownership remain future work. Use matching protocol 34 clients and servers for moving surface targets.

## Night flight

In **Cities & Weather**, press **Escape → Laboratory**, select a scenario and
choose **Start scenario**. These starts use the same lighting and flight controls as Main.

- **Port Helios · orbital descent** starts above the night cloud layer. Open **M** and
  choose **Port Helios → GO**. Follow the cyan approach lights down to a free
  pad and press **Tab** to take off.
- **Western Ridge · first light** starts facing the sunrise. Hold **W** for about one
  second, release, and steer over the ridge.
- **Port Helios · grid failure at 9 seconds** shows a staged outage from 2.5 km up.
  Watch the districts go dark, then recover by 29 seconds. This drill is local to the lab.

The flight HUD reports local solar elevation. Pelagos takes about 29 hours of simulation
time per rotation. See [night flight comparisons, timing and limitations](milestones/milestone-10.1.md).

## Blender asset pipeline

Milestone 8.9 adds an original Blender reference collection, compressed GLBs, typed manifests,
automated validation, and the development-only Asset Library. Playing and building
the game use the checked-in assets. Use `npm run assets:doctor` and the
[asset authoring guide](asset-pipeline.md) to create and inspect new models.

## Stack and commands

React 19, strict TypeScript 7, Vite 8, Three.js r182, React Three Fiber 9, Drei 10, Zustand 5,
Tailwind CSS 4, Biome 2, Vitest 5, Colyseus 0.18, Zod 4 and the tsx Node runner. Resolved versions are in `package-lock.json`. Three is pinned to
r182 because Fiber 9 constructs `Clock`, deprecated in later Three releases; update the matching types
and verify Fiber compatibility before changing that pin.

Local ports are `43170` for development, `43171` for `npm run preview` after a build, and `43172`
for the multiplayer authority. Vite exits if its selected port is occupied. To choose another web
port, use `npm run dev -- --port 43270` or `npm run preview -- --port 43271`.

| Command                     | Behavior                                                             |
| --------------------------- | -------------------------------------------------------------------- |
| `npm run server`            | Start the Node multiplayer authority                                 |
| `npm run server:dev`        | Watch authority/shared source changes                                |
| `npm run test:integration`  | Real server/client lifecycle and combat tests                        |
| `npm run test:load`         | Simulated 2/8/16-client measurements                                 |
| `npm run benchmark:fleet`   | Pilot, market and roster timings in a disposable SQLite database     |
| `npm run verify:realms`     | Optional Playwright realm and benchmark suites                       |
| `npm run assets:characters` | Validate portrait assets and rebuild the crew roster                 |
| `npm run verify:operations` | Browser fleet battle, market, squadron and travel checks (see guide) |
| `npm run verify:fleet`      | Browser shipyard, flight and multiplayer checks                      |
| `npm run dev`               | Vite development server                                              |
| `npm run build`             | Strict type check and production build to `dist/`                    |
| `npm run preview`           | Serve the built `dist/` locally                                      |
| `npm run lint`              | Biome formatting/import/lint checks                                  |
| `npm run format`            | Apply formatting, import organization, safe fixes                    |
| `npm run typecheck`         | Check client, authority, tests and scripts                           |
| `npm test`                  | Run unit and real-server integration tests                           |
| `npm run check`             | Lint, tests, type-checked production build                           |

CI runs npm ci, asset validation, lint, tests and build. Hosting is not configured; `dist/` can be served as static
files. Defaults work without an environment file. `.env.example` documents optional client/server settings;
`VITE_` values are public client configuration, never secrets.

## Architecture and coordinates

```text
src/engine/
  math/                   Renderer-independent vector/quaternion operations
  network/                Validated protocol, authoritative world, prediction and interpolation
  input/                  Active-flight keyboard adapter
  simulation/             Fixed-step flight physics and scalar telemetry
  physics/                Continuous sphere sweeps and mass-weighted impact response
  planetary/              Shared terrain queries, reference frames, gravity and flight tuning
  stations/               Definitions, oriented sweeps, exclusive pad leases and services
  fleet/                  Ownership, equipment, careers, contracts and trade
  combat/                 Shared ships/commands, health, lasers, targeting and deterministic AI
  world/                  Serializable definitions, validation, analytical orbits, render origin
  navigation/             Pure target/bearing calculations and hyperspace state machine
src/features/
  fleet/                  Shipyard, operations and pilot interface
  multiplayer/            Guest transport, prediction adapter, remote presentation and UI
  combat/                 Encounter/world adapter, bounded effects, HUD and optional audio
  exploration/
    data/systems.ts       Compatibility export of the shared engine/world catalogue
    ExplorationSession.ts Preparation, jump lifecycle, system commit, navigation publication
    HyperdriveAudio.ts    Gesture-started layered jump audio and cleanup
    audio/                Local stems, cached decoding and synthesized fallback
    components/           Galaxy and local maps, planetary globe, target HUD, journey status
    rendering/            System scene composition and GPU hyperspace effect
  flight/                 Input/session lifetime, interpolation, camera, HUD, tuning
  planets/                Worker terrain LOD, atmospheres, landing presentation and telemetry
  stations/               Modular facilities and pad guidance
  spacecraft/             Authored hull presentation, fitted components and engine effects
  space/                  Seeded stars, nebula backdrop, periodic dust and approach beacons
server/                   Colyseus system rooms, guest/travel lifecycle and fixed authority loop
scripts/loadTest.ts       Real-client load and bandwidth measurements
src/stores/               Discrete choices and detached HUD read models
```

Logical positions use JavaScript double-precision metres within a system; time is in seconds and
angles in radians. Astronomy uses gameplay scaling: 138–405 km planets and 25.5–54 km moons. Local forward is **-Z**, up
**+Y**, right **+X**. A body's position is relative to its parent; moon orbits are evaluated from an
explicit shared simulation time, independently of the order of definitions or frame history.

`FlightController` retains the normal-flight logical pose; a bounded analytical journey supplies the
presented pose during jumps. A 1024-metre grid origin near the player converts that pose into
render space without moving simulation coordinates. The camera follows ship translation immediately at any speed and translates by each origin change
before applying follow damping. Celestial transforms subtract the same origin; distant bodies are
culled before large transforms reach the GPU. The sky and hyperdrive are camera-relative, and local
dust wraps through a bounded periodic field. HUD distances always use logical coordinates.

Offline flight remains fixed at **120 Hz**, bounded to **0.1 seconds / 12 catch-up ticks**.
The server defaults to **30 Hz inputs / 20 Hz snapshots**, with four shared physics substeps per
authority tick. Local prediction restores acknowledged state and replays newer inputs; remote poses
use quaternion interpolation and bounded extrapolation. Flight/combat HUD telemetry publishes at
**10 Hz**. Authoritative rules use shared math without React, Three.js, DOM, features or stores.

See the [architecture and extension guide](architecture.md), including how to add a system or moon.

## Verification and limitations

See the [planetary flight guide](planetary-exploration.md) for terrain and pad landing examples.
The [Milestones 6–7 completion record](galaxy-expansion.md#milestones-67-completion)
describes the added orbital roles, planetary overrides, roads and finite courier routes with current
test and profiling results.

The [hyperspace iteration](hyperspace.md) records a 583-test run, browser journey,
launch-guidance and tunnel-lighting checks, a 60-second renderer sample, and earlier short
2/8/16-client measurements with explicit verification limits.

The [2 November expansion record](galaxy-expansion.md#verification-and-measurements) documents
499 tests, two-browser capital services/occupancy, expanded real-socket transfers, load measurements
and the limits of those checks. The earlier evidence below refers to its original build.

The [planetary approach record](planetary-approach.md) covers current pacing, controls and checks.
[Milestones 6–7 acceptance](milestones/milestones-6-7.md) retains the original implementation evidence.
Historical evidence below remains dated to its run.

Automated tests cover flight/input behavior plus definitions, invalid parents/cycles/duplicates,
orbits, coordinate round-trips/rebases, target selection/bearings/distances, safe arrival selection,
all jump phases, invalid destinations, cancellation, async failure/late completion, timeout,
focus/visibility, reset/disposal, camera independence and bounded recoil, arrival state, keyboard
restoration, audio cue timing/suspension/cleanup, async audio cancellation/cache reuse and bundled
PCM levels/loop boundaries. Combat tests cover shield absorption/regeneration, cooldowns/lifetimes,
relative-motion projectile hits, fast ship sweeps, moving moon boundaries, mass-weighted impacts,
AI transitions, 30/60/144 FPS command replay, complete moving dogfights, bounded ten-enemy runs,
arena-only encounter controls, spawn clearance across systems, safe timed enemy respawn, sustained cannon fire,
synchronized/alternating hardpoints, acquire/cycle/clear targeting, detached JSON state and attributed
events, keyboard fire, map/fire suppression, respawn, departure cleanup and audio lifetime.
Weapon tests cover all four slots, reload preservation, bounded missile steering/lock loss,
railgun charge/cancellation, central emission under rotation, nearest-hit/range rules, tracer expiry,
flak spread/inherited velocity, short-range damage, complete-salvo capacity and frame-rate replay.

The historical Milestone 4 consolidation run passed **295 tests across 28 files**, TypeScript checking, Biome linting
and the production build. Earlier browser playtesting covered practice kills in the original three systems, keyboard
and left-mouse fire, live patrol kills, incoming damage, player destruction/respawn,
chase/cockpit cameras, maps, the complete Solara → Vesper → Aether → Solara journey and the opaque
tunnel mask. Compact 390 × 844 and 390 × 600 layouts were inspected and instrument overlap corrected.
Console inspection returned no warnings/errors. The embedded browser rejected pointer capture;
keyboard flight resumed successfully. Native mouse capture, audio perception, reduced-motion hardware
coverage and formal GPU frame-time profiling remain manual verification limits. Enemy replacement
and exact regeneration timing are covered by headless tests. See the
[dated acceptance record](milestones/milestone-4.md) for ownership, evidence and remaining verification limits.

- Arcade flight with gravity, atmospheric handling and multiple landable worlds. Spherical colliders are
  conservative around ship wings and asteroid edges. There is no contact torque, friction, mesh
  damage or rigid-body debris. Dense pileups use a conservative bounded solver that may drop the
  rest of a tick's travel. Moving projectiles/ships/moons use linear sweeps within a 120 Hz tick.
- Rapier was evaluated for CCD and deterministic rigid-body support. This milestone extends the
  existing double-precision movement model with an analytical sphere solver instead of adding a
  second integrator and WASM dependency. See the architecture notes for the tradeoff.
- Manual patrols and practice targets are available in Combat Arena.
  Practice ends when the target is destroyed. AI uses simple steering and obstacle avoidance.
  It has no tactical planning or pathfinding. Aim leading assumes constant target velocity.
- Bundled procedural systems are prepared in memory. The Main Universe remembers the last settled
  system in this browser and starts in Solara on a fresh profile. Multiplayer can recover a guest
  in its current room. Gamepad piloting is unavailable.
- Hyperdrive uses bundled samples and synthesized fallback. Broader environmental sound and
  post-processing remain future work.
- Rendering continues while paused. Pixel ratio is bounded; geometry, buffers, and scratch vectors
  are reused. Approximately 60 FPS remains the reference target. Adaptive quality is available,
  and wider hardware profiling is pending.
- Vite retains its large-chunk advisory for Three.js application and scene bundles. Unsupported WebGL
  browsers receive a fallback. If the graphics context is lost in flight, the game clears flight
  controls and returns to realm selection for a new flight.
- Multiplayer keeps rooms in memory. SQLite can persist fleet profiles and squadrons across
  restarts. Local tests reached 16 clients. Snapshot bandwidth increases with close combat.
  Combat rewind, distributed hosting and larger-scale verification remain open.
  Cross-platform bitwise determinism is not promised. See the measured
  [network limitations](multiplayer.md#extension-rules-and-remaining-limits).
