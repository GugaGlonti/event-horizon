<h1 align="center">Event Horizon</h1>

<p align="center">
  A space flight and combat game for desktop browsers. Fly solo or join a multiplayer squadron.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#controls">Controls</a> ·
  <a href="#multiplayer">Multiplayer</a> ·
  <a href="docs/flight-manual.md">Flight manual</a> ·
  <a href="docs/roadmap.html">Milestone tracker</a> ·
  <a href="docs/character-tracker.html">Character tracker</a> ·
  <a href="#development">Development</a>
</p>

![Kestrel trails twin blue jets through the hyperspace tunnel to Vesper](docs/screenshots/hyperspace.jpg)

<p align="center">
  <strong>10</strong> star systems &nbsp; · &nbsp; <strong>48</strong> landable worlds and moons
  &nbsp; · &nbsp; <strong>46</strong> settlements &nbsp; · &nbsp; <strong>12</strong> flyable ships
</p>

## Quick start

Use a **desktop browser with WebGL 2** and a keyboard. Phones and tablets are unsupported.
Install Node.js (22.x from 22.13 onward, or 24+) and npm 10+. If you use nvm, run `nvm use` first.

```bash
npm ci
npm run dev
```

Open [127.0.0.1:43170](http://127.0.0.1:43170) and click the **Main Universe** card.
Single-player flight runs locally with bundled assets. No API keys or game server required.

You start above Pelagos in the Solara system with 12,500 credits and a P-8 Peregrine named
**Kestrel**. To fly the jump pictured above, press <kbd>M</kbd> and choose
**Vesper** in **Galaxy**. Click **GO** or press <kbd>Enter</kbd>. Press <kbd>L</kbd> during the jump to hide the chart.
You'll arrive at your fitted top speed (100,000 m/s in the starter Kestrel). Double-tap <kbd>S</kbd> to slow to a stop.

Use <kbd>1</kbd>–<kbd>4</kbd> to select the fitted gun, missiles, railgun or flak.
Hold <kbd>Space</kbd> to fire. Press <kbd>C</kbd> to switch views. The P12 fires green pulses,
the I6 fires narrow cyan bursts and the H24 throws violet arcs. Muzzle flashes and impacts
light nearby hulls and cockpit panels. Shield waves spread from each hit. On nearby ships,
armour dents and cools around the strike. Railguns cut deep channels, flak pits the paint
and heavy cannon hits leave branching burns. Repairs clear the marks. A fatal shot can tear
the ship apart from the point of impact. Reduced motion softens flashes and suppresses debris.

The map opens with **Galaxy**, **Local system** and **Planet** side by side. Use the
diagonal arrows to expand a chart. **Overview** restores all three and keeps your selection.

For a trip all the way to a port, press <kbd>M</kbd> and type **Rime Survey**.
Press <kbd>Enter</kbd> to select the result. Check the flight plan, then press
<kbd>Enter</kbd> again to go. Press <kbd>/</kbd> to return to search from any chart.
The ship exits hyperspace on the Solara side of Rime and lands on a reserved pad at the port.

## Screenshots

|         [Peregrine cockpit](docs/flight-manual.md#instruments-and-collision-warnings)          |                                 [Arrival in Vesper](docs/flight-manual.md#hyperspace)                                 |
| :--------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------: |
| ![Solara Orbital above Pelagos through the P-8 canopy](docs/screenshots/peregrine-cockpit.jpg) |   ![Kestrel emerging from hyperspace between ringed Nacre and the star Vesper](docs/screenshots/vesper-arrival.jpg)   |
|                 **[Sunset over Elysium](docs/milestones/milestone-9.5.2.md)**                  |                              **[Silver Run, Pelagos](docs/milestones/milestone-9.5.md)**                              |
|  ![A Peregrine flying through pink storm clouds at dusk](docs/screenshots/elysium-sunset.jpg)  |              ![Low flight along a river winding through forested hills](docs/screenshots/silver-run.jpg)              |
|                   **[Daybreak escort](docs/operations.md#a-flight-to-try)**                    |                      **[On foot beside the Peregrine](docs/flight-manual.md#walking-at-a-port)**                      |
| ![Kestrel firing at a Halberd alongside Daybreak above Pelagos](docs/screenshots/daybreak.jpg) | ![The canine pilot beside the parked Peregrine on Manta Pad 01 at Solara Orbital](docs/screenshots/solara-hangar.jpg) |

[Watch the hyperspace comparison](docs/verification/tunnel/comparison.mp4) ·
[Browse the ten systems](docs/flight-manual.md#the-charted-reaches) ·
[Explore the Test Realm scenarios](docs/playtesting/README.md)

Visit [Rime Survey and the Listening Post](docs/rime-survey.md) in Vesper.

Choose **Main Universe** or **Chapter I** under **Play**. Development builds also
offer **Test Realms** and **Development Tools**. Search for **walking** to choose a
scenario or **wardrobe** to fit the pilot. Bookmark or refresh a
[Test Realm](docs/playtesting/README.md#test-realm-links) to reopen a scenario or
asset. Inspection cameras stay in the current tab.

[Combat Arena](docs/playtesting/README.md#combat-arena) opens in clear space.
Follow the scout, interceptor or squadron marker to engage a patrol. Open **Test controls**
to change ships or switch to target practice, duel, dogfight, survival, custom encounters or asteroids.
Flight Range stays clear for handling and weapon tests.

[Ground Combat](docs/playtesting/README.md#ground-combat) starts on foot outside the armory
on Pelagos. Follow amber arrows to the obstacle course or mint lines back to your P-8.
Click the view to capture the mouse. On foot, tap **Tab** to draw or holster.
Hold **Tab**, move left for the pistol, right for the rifle or up for melee,
then release. Hold right mouse to aim and scroll to zoom the rifle scope.
Left-click to attack. **R** reloads and **E** refills both reserves at an
armory dispenser. Try **Sniper range** or **Melee practice** in **Esc → Laboratory**.

The read-only [Performance](docs/playtesting/README.md#performance) view compares saved
rendering results, frame profiles and screenshots. Its [3D trajectories](docs/playtesting/README.md#3d-trajectories)
map recorded timings or geometry counts onto saved flight paths.

The [Asset Library](docs/playtesting/README.md#asset-library) opens **All Assets** with
search focused. Press ↓ to select a result and Enter to inspect it. Back restores
the list and its filters. Use the top row to switch tools. The
[old-to-new navigation guide](docs/playtesting/README.md#finding-a-former-tab-or-scenario)
lists the inspector and test paths. Existing scenario and inspector bookmarks still work.
**Usage & Statistics** shows unused models, variant coverage and reuse across destinations.
Choose **Characters & Interiors** for actor lineups, rigs, animations, wardrobe, equipment and walking
scenarios. [Compare motion](docs/playtesting/README.md#comparing-character-motion) shows
the original and in-game animations side by side for all 98 named characters and the flight pilot.
Open **3D Models** for the production showroom, LODs, materials and stress tests.
Select Pip and Walk, then choose **Compare motion** to see the original and revised
animation. **Return to stage** keeps the actor and motion you just reviewed.
**Architecture** includes interiors, furniture and props, 26 kits and 11 assemblies including the
[habitation wheel](docs/destination-construction.md#integrated-examples). Cities
and Space Stations open the real ports and their surroundings in disposable sessions.
Select a district or facility to isolate it, compare lighting or walk its public decks.
Open [Search Assets](docs/structure-laboratory.md#usage-counters) to find unused parts, compare
placements and highlight an installation at its destination. **Open Kit** selects
the source variant and part when the highlighted placements share a part.
Choose **Noclip** for a free camera or **Flight** to pilot a Peregrine from the port.
Press **Tab** to take off. [Landing Spots](docs/structure-laboratory.md#landing-spots)
lets you test an approach, exit and reboarding with any fleet hull, on the real port
or on an empty inspection grid. In [Kit 26 · Elevators](docs/structure-laboratory.md#kit-26--elevators),
configure a cabin or choose **Vertical Access**, **Cargo**, **Solara Orbital**
or **Rime Survey** in **Layout**, then enter **Explore on foot** to ride it.

## Controls

Press **C** from chase view to see your ship’s [cockpit instruments](docs/flight-manual.md#instruments-and-collision-warnings).
The 13 flyable ships include the **Foundry T-36 Tern**, the first Multi-seat shuttle.
In solo flight, press **B** to leave your seat, use **WASD** and the arrows to explore the cabin,
and press **E** near either flight station or the rear gun.
Move the pointer to the top of the cockpit
to reveal the panel controls. Use **5–9** to inspect a page, **Page Up / Page Down**
to cycle cockpit readings and **0** to return to flight.

| Keys                        | Flying                             | Keys                      | Actions                      |
| --------------------------- | ---------------------------------- | ------------------------- | ---------------------------- |
| <kbd>W</kbd> / <kbd>S</kbd> | Throttle up / down                 | <kbd>M</kbd>              | Open or close the map        |
| <kbd>S</kbd> twice          | Stop or hold on autopilot          | <kbd>Tab</kbd>            | Confirm the displayed action |
| <kbd>↑</kbd> / <kbd>↓</kbd> | Pitch nose down / up               | <kbd>X</kbd>              | Clear targets                |
| <kbd>←</kbd> / <kbd>→</kbd> | Roll left / right                  | <kbd>Y</kbd>              | Call the crew                |
| <kbd>Q</kbd> / <kbd>E</kbd> | Yaw left / right                   | <kbd>F</kbd>              | Exit or board a landed ship  |
| <kbd>A</kbd> / <kbd>D</kbd> | Strafe left / right                | <kbd>N</kbd>              | Cycle hostile targets        |
| <kbd>R</kbd> / <kbd>V</kbd> | Rise / descend                     | <kbd>1</kbd>–<kbd>4</kbd> | Select a weapon              |
| <kbd>C</kbd>                | Chase → Cockpit → Rear → Cinematic | <kbd>Space</kbd>          | Hold to fire                 |

Click the game view to capture the mouse in **Chase** or on foot. Move the mouse to
look around. Press **Alt** to use the cursor or **Esc** to pause. **Home** recenters
Chase. Configure sensitivity, aim behavior and automatic return in **Esc → Controls → Mouse**.

In chase view the [Slipstream HUD](docs/flight-manual.md#instruments-and-collision-warnings) puts throttle
and speed on the left, radar in the centre and navigation on the right. Select a planet to
see where braking must begin along your flight path. You control when to brake or turn.
Combat, descent and docking readouts appear as needed. Select **Drive** (5), **Route** (6),
**Weapons** (7), **Ops** (8) or **Planet** (9) above the ship gauges. Select the same
page again or press **0** to close it. Crew radio keeps its number keys while open.

Press **Esc** to see your ship, target and gauges, open Operations or Shipyard, or change
settings. **Map** opens the same charts as **M** inside the menu. Close the map to
return to the menu and choose **Resume** to fly. Solo flight pauses in the menu. Online
flight continues.

Press <kbd>Alt</kbd>+<kbd>Enter</kbd> to toggle fullscreen, or use **Fullscreen** on the
realm selector or in the **Esc** menu footer. While piloting, Shift+Tab requests manual clearance
or transfers control of a cleared approach. A fresh Tab press confirms the HUD action. In menus and maps, Tab and Shift+Tab
move between controls.

Hold <kbd>W</kbd> to accelerate, then release to hold speed. Hold <kbd>S</kbd> to brake.
Hold <kbd>Shift</kbd> with either key for 2× acceleration or braking at the same top speed.
Double-tap <kbd>W</kbd> to accelerate to top speed automatically. Press <kbd>S</kbd> to cancel
or double-tap it to stop. Tap <kbd>Shift</kbd> during either automatic maneuver to toggle 1× and 2×.
Press <kbd>S</kbd> again from rest to reverse. Weapons work throughout flight.
Open **Esc → Controls** in flight or see the
[full keyboard reference](docs/flight-manual.md#controls).

Flight, autopilot and combat continue when you switch windows or tabs. The game releases held
controls and mutes audio. To pause solo flight automatically, enable **Esc → Pause
when unfocused**. Your browser saves this choice separately for each realm.

<a id="planetary-flight-and-docking"></a>

## Landing and takeoff

In Solara, press <kbd>M</kbd> and select **Pelagos** on the local chart.
Select **Port Helios** in **Planet** and click **GO** to fly down to the capital. Watch for the green
lights marking your reserved pad. The HUD shows **Landed** on terrain, at spaceports and
in orbital hangars. Press <kbd>Tab</kbd> to take off. Your pad stays reserved until you clear it.

At any player berth or surface pad in Main, wait for **F · Exit ship**.
While seated at a service berth, select **Repair Ship** to review the price and
confirm repairs to the hull and installed fittings. At **Solara Orbital**, all thirteen
pads lead to the hangar floor. On foot, choose **Gate 01 Lounge** on the minimap
for directions to the east lifts, freight crew and crate.

At **Port Helios**, look for the three numbered pads between the control tower and
the shipyard crane. At **Pelagos Haven**, look for two pads beneath the glass
conservatory, between the clinic and supply depot. After landing at either port,
press <kbd>F</kbd> to leave the ship. Use the
[walking minimap](docs/flight-manual.md#walking-minimap) and follow the cyan lights
through the glass gallery to the terminal.

- **Land on autopilot.** Select **Pelagos** itself and press <kbd>Enter</kbd>. Autopilot aims
  for the ground directly below your ship when the approach starts. It holds if touchdown is
  unsafe. Landing gear lowers automatically at 40 m of clearance and retracts at 60 m on climb.
- **Land nearby.** With no destination locked, slow down near a free landing spot or fly
  within 40 m of suitable dry ground. Press <kbd>Tab</kbd> when the HUD names a pad or
  shows **Land here**. Press it again to cancel the approach or take off once landed.
- **Land by hand.** Find level, dry ground away from buildings. Slow down, level the ship and
  hold <kbd>V</kbd> to descend. [Check the touchdown limits](docs/flight-manual.md#landing-and-takeoff).
- **Walk after landing.** In solo Main, settle any of the 13 ships on terrain with dry, level
  ground around the ship. Check gravity, air and temperature before pressing
  **F**. Click a [suit](docs/flight-manual.md#surface-conditions) or press **H** to cycle
  gear. Missing protection costs pilot health outside. Press **F** near the hull to board and heal.
  Approach from either side, the nose or the tail. The pilot finds a foothold and climbs into the cockpit.
  A pad is only needed for port services.
- **Earn credits.** After landing at a port, open **Esc → Operations** to trade or take a freight contract.
  Spend your earnings on a new hull or equipment in the [shipyard](docs/milestones/milestone-9.md).
- **Defend Daybreak.** Recruit a wing pilot and take the escort contract. The
  [mission walkthrough](docs/operations.md#a-flight-to-try) covers the fleet call, the
  fight against Halberd and the medical evacuation contract.

## Multiplayer

Keep the development server running. In a second terminal, start the multiplayer server.

```bash
npm run server
```

1. Open the game in two desktop tabs and enter **Main Universe** in each.
2. Open **Esc → Multiplayer**, enter different callsigns and clear **Use persistent multiplayer
   fleet** in both tabs for a guest session.
3. Choose **Connect multiplayer** and press <kbd>Esc</kbd> to fly. Use <kbd>N</kbd> to target a hostile and <kbd>Space</kbd> to fire.
4. To meet on foot, land near each other on dry ground or use separate pads at
   [Port Helios](docs/flight-manual.md#walking-at-a-port). Press **F** to exit.
   Follow the **On foot** marker to the other pilot. Press **F** near your ship to board.

**PvP is enabled.** Menus release your controls while the server keeps running. For a saved
online career and squadron access, leave the fleet option enabled. The server stores online
fleets separately from your offline save. See the [multiplayer guide](docs/multiplayer.md).

## Development

The client uses TypeScript, React, Three.js r182 and React Three Fiber. The browser and the
Colyseus server share flight physics, collision detection and combat rules.

| Command                             | Purpose                                              |
| ----------------------------------- | ---------------------------------------------------- |
| `npm run dev -- --mode editing`     | Enable React Fast Refresh for UI work.               |
| `npm run check`                     | Run lint, tests and a type-checked production build. |
| `npm run build` · `npm run preview` | Build to `dist/`, then preview on port `43171`.      |
| `npm run assets:validate`           | Check the bundled production assets.                 |

Use [`.env.example`](.env.example) for optional settings. The multiplayer endpoint defaults
to `ws://127.0.0.1:43172`. Keep client and server builds in sync.

[Command reference](docs/flight-manual.md#stack-and-commands) · [Architecture](docs/architecture.md) ·
[Playtesting](docs/playtesting/README.md) · [Blender pipeline](docs/asset-pipeline.md)

## Roadmap and limits

Browse the [milestone index](docs/milestones/README.md) for plans, status and acceptance records.
Open the [interactive milestone tracker](docs/roadmap.html) in a browser from your checkout
or [view it on the dev server](http://127.0.0.1:43170/docs/roadmap.html) with `npm run dev`.
Phase checklists and progress bars save locally in your browser.

Open the [character tracker](docs/character-tracker.html) to browse 98 named characters
across six factions. Filter by faction or search by name, species, role or disposition.
In Main, open **Esc → Operations → Pilot**, select a portrait and choose **View in 3D**.
Try [Kulula](docs/character-tracker.html#kulula), the red-haired survey pilot, in
**Walk** and **Run**. Previewing a crew member leaves the flight pilot’s fittings intact.
Each profile includes a rigged 3D model, a portrait, five expressions and seven loops.
Choose **Compare artwork** to see the [portrait and model sheets](docs/milestones/milestone-13.md#full-crew-lineups)
offline. Select **Flight pilot** for the separate
wardrobe and boarding inventory. To orbit a model or scrub a clip, run `npm run dev` and
open the [live tracker](http://127.0.0.1:43170/docs/character-tracker.html). Choose a clip,
then **Compare portrait** to follow the animated face beside the original artwork.
Under **Voices & dialogue**, choose the [voice lab](docs/milestones/milestone-13.9.md)
`takes` directory to audition local WAV files. Files stay in the tab.
Personal reviews and notes stay in browser storage and never affect production totals.

Starting the dev server or running `npm run assets:characters` refreshes the tracker.
Run `npm run characters:sync` to refresh it during development and `npm run characters:check`
for the read-only CI check. The inventory includes validated portrait sets, embedded GLB
clips and joints, crew calls, port contacts, fleet roles and voice profiles. Equipment notes
and species movement plans live in [characterCoverage.ts](scripts/characterCoverage.ts).
Plans for species without a model are provisional. A present clip still needs visual review.

- **Playable today** — Planetary exploration, night flight, hyperspace, shipyards, trade,
  contracts, squadrons and the Daybreak engagement.
- **In progress** — [13 · Characters & On-Foot Exploration](docs/milestones/milestone-13.md).
  [Planetary exploration, Phase 4](docs/milestones/milestone-13.md#phase-4-fleet-boarding)
  supports all 13 ships in solo and multiplayer Main. Choose protective gear, jump in
  local gravity and walk as far as the terrain allows after landing.
  Walk around trees and rocks, follow a road into town and resume on foot even
  kilometres from the ship. At [surface ports](docs/flight-manual.md#walking-at-a-port),
  follow the green lane from the public apron to the streets.
  Meet [residents](docs/milestones/milestone-13.md#resident-routines) on station decks
  and in settlements. Face a passerby and press **E** to ask about work, shifts
  and directions. Press **Esc** to let them continue their rounds.
  Press **Y** in flight or on foot to [call the crew](docs/flight-manual.md#crew-radio).
  [Hear Socket on the radio and Pip in the hangar](docs/verification/milestone-13/crew-voices.mp4).
  Visit the [clinics and relay workshop](docs/milestones/milestone-13.md#stage-8-review).
  [Watch the dogs in motion](docs/verification/milestone-13/canine-motion.mp4) or
  [inspect the new canine models, expressions and gaits](docs/milestones/milestone-13.md#stage-10-review).
  **F** exits or boards your ship. On foot, use **WASD** to walk, hold **Shift** to run and press **Space**
  to jump. [Preview the gallop and jump](docs/verification/milestone-13/run-jump.mp4).
  Press **E** or click the [on-foot prompt](docs/milestones/milestone-13.md#on-foot-prompt)
  to talk, inspect the freight crate, use a terminal or open a pressure door.
  Choose walking directions on the [minimap](docs/flight-manual.md#walking-minimap). The offline fleet resumes a parked visit and its route.
  Compare [body profiles](docs/verification/milestone-13/crew-side.jpg),
  [match the crew to their portraits](docs/verification/milestone-13/crew-comparison.jpg)
  or [watch the lineups](docs/verification/milestone-13/crew-lineups.mp4). In **Asset Library → Characters & Interiors**,
  choose any of the six factions and switch lineups to inspect the whole crew.
  **Bears → Play motion study** compares four bears at a time.
  In development, open **Characters & Interiors → Sealed chamber** and press **E** for
  [zero-gravity practice](docs/milestones/milestone-13.md#zero-gravity-practice).
  Use **WASD** and **R/V** to reach the cyan hoop, then hold **Space** to brake.
  From the blue ring, **B** clips the tether and **G** cuts gravity. Try the
  [tether and airlock drills](docs/milestones/milestone-13.md#sealed-chamber-drills).
  Try **Worn P-8** for a paid cockpit repair
  or **Hangar approach** to fly in first. The [other lab starts](docs/milestones/milestone-13.md#stage-5-review)
  include a crowded room, Silver Run and Port Helios by day or night.
- **Complete** — [13.9 · NPC Voice & Dialogue Framework](docs/milestones/milestone-13.9.md).
  [Edit Pip’s dialogue, the resident shift reply and voice profiles](docs/milestones/milestone-13.9.md#edit-the-dialogue)
  in JSON and preview with `npm run dialogue:check`. Start the [local voice lab](docs/milestones/milestone-13.9.md#local-voice-lab)
  with `npm run voices` to compare NPC takes across Kokoro, KittenTTS and Piper.
  Apple Silicon with macOS 15+ and Python 3.12 also supports Chatterbox Turbo,
  Qwen3-TTS 0.6B and 1.7B. [Cast Pip and run an overnight batch](docs/milestones/milestone-13.9.md#cast-pip-and-run-a-batch)
  with 1–50 takes per line, optional Whisper checks and approved WAV export.
  The [voice casting library](docs/milestones/milestone-13.9.md#voice-casting-library)
  locks character voices, compares auditions side by side and checks each batch
  for voice changes and overlap with other characters.
  **Production** can regenerate outdated lines automatically and
  [publish approved audio](docs/milestones/milestone-13.9.md#publish-to-the-game)
  under `public/assets/voices`. Run `npm run voices -- verify` to check the manifest.
  Choose **Publish this line** in Production and press **7**
  during that exchange to replay the new voice. Publishing with local Whisper adds
  word timing. The sample recordings include animated portraits and
  [timed subtitles](docs/flight-manual.md#crew-radio). Press **Y** then **5** for Pip
  or approach Pip in Helios Arrivals and press **E**. **Esc → Audio** controls speech and
  lets you preview and select the flight computer voice for each realm. SERENA gives short,
  calm warnings by default. You can also choose ATHENA, ATLAS or ECHO.
  [Compare the same line on the radio and in the hangar](docs/verification/milestone-13/voice-acoustics.mp4).
  Local voices follow the speaker with room reflections. Radio calls stay centered
  and use a narrow frequency range with mild distortion. Emergency warnings pause
  the voice, portrait and subtitle together. Listen for station announcements
  after disembarking and a helmet intercom when wearing a sealed suit outside.
  Missing recordings fall back to the authored subtitles.
- **Rendering** — [13.10 · Galaxy-Wide Lighting](docs/milestones/milestone-13.10.md).
  See the [release checks](docs/benchmarks/lighting-13.10-release.md) and
  [Solara and Helios frame times](docs/benchmarks/lighting-frame-times.md).
  Station shells, streets and ships share
  [stellar illumination](docs/benchmarks/lighting-13.10.1.md),
  [dynamic shadows](docs/benchmarks/lighting-13.10.2.md),
  [artificial lighting](docs/benchmarks/lighting-13.10.3.md),
  [indirect lighting](docs/benchmarks/lighting-13.10.4.md) and
  [atmosphere and exposure](docs/benchmarks/lighting-13.10.5.md). Exposure follows
  local sky, shelter and powered fixtures as you fly or walk.
  In Asset Library → Architecture → Lighting, toggle **Fixture spill** at Solara Orbital’s
  Pad 01 and in the Port Helios boarding gallery.
- **In progress** — [13.11 · Galaxy-Wide Rendering Performance](docs/milestones/milestone-13.11.md).
  Target consistent 60 FPS at fixed High through docking, walking, flight and combat.
  [Phase 13.11.1 verified](docs/benchmarks/rendering-13.11.1-ac.md) in Test Realms on AC
  power. [Phase 13.11.2 verified](docs/benchmarks/rendering-13.11.2-review.md)
  with 54% fewer submitted triangles during the median Solara visit frame and
  22% fewer in Helios Arrivals. The [surface retest](docs/benchmarks/rendering-13.11.2-ac.md)
  improved docking from 49.54 to 53.34 FPS.
  [Phase 13.11.3 verified](docs/benchmarks/rendering-13.11.3-alignment.md)
  with [26,464 fewer triangles](docs/benchmarks/rendering-13.11.3.md) on Solara
  approach. Alignment held 60 FPS with no frames over 33.4 ms across three
  runs. The full visit improved from 58.73 to 59.08 FPS. Helios Arrivals and
  walking held 60 FPS. Surface landing reached 54.28 FPS.
  [Phase 13.11.4 verified](docs/benchmarks/rendering-13.11.4.md) on AC power.
  Terrain batching brought all seven routes under 180 draws. Peak calls fell
  from 185 to 155 during the Solara visit and from 200 to 162 during Helios
  docking. The batching runs reached 58.97 and 53.66 FPS respectively.
  [Phase 13.11.5 results](docs/benchmarks/rendering-13.11.5-hitches.md). Further tuning is deferred.
  The full AC retest recorded 192 → 121 frames over 33.4 ms across 45 minutes
  per build. Combat had none in the three revised scored runs. Hyperspace
  peaked at 43.6 ms. Helios docking reached 56.46 FPS at the median and one
  Solara visit still had 16 long frames. Frame delivery, geometry, scenery
  coverage and GPU timing remain open.
- **Planned · Deferred until the world grows** — [13.12 · WebGPU Evaluation](docs/milestones/milestone-13.12.md).
  Keep WebGL 2 in Main. Once a busier city, station or battle is playable, use a
  dedicated Test Realm to compare WebGL 2 and WebGPU there, at Solara Orbital and
  at Port Helios. Require matched visuals and repeatable frame-time gains before
  proposing a migration. World and mission development can proceed independently.
- **In Main** — [13.13 · Flight Model Overhaul](docs/milestones/milestone-13.13.md).
  One throttle covers close maneuvering and interplanetary flight. Autopilot and manual
  braking guidance account for the fitted ship. Compare factory hulls on the same Solara
  route in [Flight Range](docs/playtesting/README.md#flight-range).
- **Planned** — [13.14 · Flight Computer & Voice Integration](docs/milestones/milestone-13.14.md).
  Start with an [ATHENA journey audition](docs/milestones/milestone-13.14.md#first-listening-review)
  from Port Helios to Rime Survey. Expand the flight computer voices with separate volume
  and verbosity controls, travel guidance, combat warnings and individual personalities.
- **In Main** — [13.15 · Cockpit Craft & Flight Instruments](docs/milestones/milestone-13.15.md).
  Press **C** to fly from any of thirteen retro cockpits. Each ship has a working stick,
  throttle, annunciators and [instruments matched to its role](docs/flight-manual.md#instruments-and-collision-warnings).
- **In progress** — [13.16 · Dogfighting & Combat Maneuvering](docs/milestones/milestone-13.16.md).
  Lock a fighter with **N** to see how quickly the range changes. Compare your speed
  with the **Tight turn** band in chase or cockpit view. Hull agility, thrusters
  and cargo mass affect the suggested speeds. AI pilots use their own fitted
  handling for pursuit and breakaways. Compare one opponent in **Duel** with
  three in **Dogfight** in the [Combat Arena](docs/playtesting/README.md#combat-arena).
  Choose **Maximum cargo** to compare loads. Open **Duel review** in Test controls
  to check aim recovery and damage. Hull and armor determine how much punishment
  you can take. Compare shield capacity and recharge after breaking away.
  Run `npm run benchmark:dogfight` to compare fitted ships with and without
  simulated network delay. Pilot review remains open.
- **In Main** — [13.17 · Slipstream Flight Instruments](docs/milestones/milestone-13.17.md).
  Chase and cockpit share a segmented speed display, aiming cues and manufacturer colors.
  Open a page at the top left to switch the fitted navigation display.
  **Return to flight** restores automatic selection.
  Click **Y COM** on the left switch panel for the crew radio. The right switch panel
  carries station approach commands. Once parked, use the navigation display for berth services.
- **Integration pending** — [14 · Mission Framework & Real-Time Cinematics](docs/milestones/milestone-14.md).
  Phases 14.0 through [14.7 · Open-world activities](docs/milestones/milestone-14.md#147--open-world-activities)
  passed in the lab. [Shared simulation integration](docs/milestones/milestone-14.md#shared-simulation-integration)
  is mandatory before final cinematic production and release. Missions direct live entities
  through the same gameplay systems as free roam. In [Story & Missions](docs/playtesting/README.md#story--missions),
  play [Dead Air](docs/playtesting/README.md#dead-air) for a seven-shot scene rendered
  live at Port Helios. Press Enter to start or skip, E to cut power and R to retry.
  Edit and export live shots in the [Cinematic Laboratory](docs/playtesting/mission-production.md#cinematic-laboratory).
  Fly [Last Contact](docs/playtesting/mission-production.md#last-contact) in a Peregrine
  or a Mule and choose who receives the missing keeper’s position. Use
  `npm run story:report` for current shot, subtitle and audio sheets.
  Finish Calibration run and keep the same trial. Broadcast the readings to get
  Pip’s help or keep them private to earn Socket’s trust. Visit them in Arrivals
  for a different briefing and a shorter flight objective.
  Try [Carrier noise](docs/playtesting/README.md#carrier-noise) near Solara Orbital.
  Ignore Socket’s call, decline or take the job and send an engine trace for 260 CR.
  The [cast rehearsal](docs/playtesting/README.md#cast-rehearsal) tests close-ups, a blocked
  meeting point and the return to your ship. Listen to the
  flight radio, then open the transmitter with Enter and confirm a reply. Open Esc →
  Operations → Story for checkpoints, transcripts and receipts. Main has no campaign offer yet.
- **Playable prototype** — [14.8 · Mission 01](docs/milestones/milestone-14.8.md).
  Choose **Chapter I** in the desktop launcher for the offline story through blackout.
  Use **E** to counter, **WASD** to move, **Space** to shoot and hold **Tab** for
  aim or steering assistance. [Controls and lab starts](docs/playtesting/README.md#chapter-i)
  cover retries, checkpoints and the emergency jump. Cast, sets, combat and sound are provisional.
  The [Chapter I prototype](docs/story/mission-01/README.md) still runs a separate session.
  The [integration plan](docs/milestones/milestone-14.8.md#shared-simulation-integration)
  calls for ground combat, crew movement aboard moving ships and independent gunnery
  to work both in Chapter I and in free roam.
- **In progress** — [15 · Ground Combat](docs/milestones/milestone-15.md).
  The [15.1 Ground Combat Realm](docs/milestones/milestone-15.md#151--ground-combat-realm)
  opens on foot at a Pelagos training facility with six firing lanes, an obstacle
  course, an armory and a parked P-8.
  [15.2 · Mouse controls and aiming](docs/milestones/milestone-15.md#152--mouse-controls-and-aiming)
  adds free look, over-the-shoulder aiming with the flight crosshair, strafing,
  cover checks and Chase camera mouse panning. Hold right-click during a run to
  aim. Release it with Shift held to resume running.
  [15.3 · Basic pistol](docs/milestones/milestone-15.md#153--basic-pistol)
  adds a playable jaw-held sidearm in Main, scored practice on Pelagos and the
  same pistol in the Chapter I escape. Animation, audio and integration checks
  remain open.
  [15.4 · Weapon selection and arsenal](docs/milestones/milestone-15.md#154--weapon-selection-and-arsenal)
  adds a playable on-foot wheel, canine melee, a scoped sniper rifle and
  automatic reloads.
  [15.5 · Medical injectors](docs/milestones/milestone-15.md#155--medical-injectors)
  adds MedShot at lower left and Adrenaline at lower right. Release Tab to
  inject once. Refill at clinic reception in Port Helios or Pelagos Haven.
  [15.6 · Weapon ownership](docs/milestones/milestone-15.md#156--weapon-ownership)
  adds walk-in gun shops beside those clinics. Hold Tab and scroll over
  a firearm slot in a shop or at your ship’s boarding point to change
  what you carry. Reception is informational. Trading is deferred.
  [15.7 · Advanced arsenal and combat overhaul](docs/milestones/milestone-15.md#157--advanced-arsenal-and-combat-overhaul)
  adds five sidearms and six longarms with replaceable cells, new models,
  canine handling, effects and sound. Compare laser, plasma and pulse fire
  at the [spread board](http://127.0.0.1:43170/?realm=ground-combat&scenario=energy)
  or press E at the [turntable](http://127.0.0.1:43170/?realm=ground-combat&scenario=inspection).
  [15.8 · Throwables](docs/milestones/milestone-15.md#158--throwables)
  adds six grenade types. Hold Tab, point down and scroll anywhere on
  foot. Release Tab, hold right mouse to aim along the arc and click
  once to throw from the pilot’s mouth. Try the
  [distance rings](http://127.0.0.1:43170/?realm=ground-combat&scenario=throwables).
  [15.9 · Ground PvE and enemy AI](docs/milestones/milestone-15.md#159--ground-pve-and-enemy-ai)
  adds six combat sections on Pelagos. [Launch Duel](http://127.0.0.1:43170/?realm=ground-combat&scenario=duel)
  and shoot **Ready** to fight one animal opponent. Each section has its own
  **Abort** button and results board. Try the [Raven flyby](http://127.0.0.1:43170/?realm=ground-combat&scenario=raven)
  or [watch all 11 weapons in flight](docs/verification/milestone-15/bird-flight.mp4).
  [Animal traversal](http://127.0.0.1:43170/?realm=ground-combat&scenario=traversal)
  follows an armed patrol through a doorway, under cover and across ramps
  and uneven paving. Change **Species** and **Loadout** in the Laboratory.
  [15.10 · Weapon models, holsters and equipment overhaul](docs/milestones/milestone-15.md#1510--weapon-models-holsters-and-equipment-overhaul)
  is complete for the eight standard rigs. Compare the [eleven weapons](docs/verification/milestone-15/equipment-arsenal.jpg)
  and [fitted carriers](docs/verification/milestone-15/equipment-mounts.jpg), or
  [watch all 88 combinations in motion](docs/verification/milestone-15/equipment-combat.mp4).
  [Fit measurements](docs/verification/milestone-15/equipment-fit.csv) cover the draw, firing,
  reload, switching and traversal. Suit-specific fitting is deferred.
- **In progress** — [16 · Realm Launcher & Unified Asset Library](docs/milestones/milestone-16.md).
  The [16.1 baseline](docs/verification/milestone-16/README.md) captures 229 scenario
  starts, 137 production models and 2,949 usage records. [16.2](docs/milestones/milestone-16.md#162--separate-destinations-from-simulation-scopes)
  separates tool entry from flight. The library and Performance open without a pilot
  or a room. Existing scenario links and private visit scopes are preserved. Run
  `npm run benchmark:realms` to compare against the baseline.
  [16.3](docs/milestones/milestone-16.md#163--group-the-launcher-and-route-search-results)
  groups the launcher and sends task searches to their tools.
  [16.4](docs/milestones/milestone-16.md#164--build-one-searchable-catalogue)
  unifies **Search Assets** across inspectors. Models, characters and walking starts
  remain available while placements load or if the survey fails.
  [16.5](docs/milestones/milestone-16.md#165--own-selection-history-and-deep-links-in-one-place)
  adds All Assets, shared selection and browser history. Switching between Characters
  and 3D Models keeps the actor and compatible animation.
  [16.6](docs/milestones/milestone-16.md#166--integrate-production-models-and-the-character-stage)
  connects both inspectors and motion review to shared results.
  [16.7](docs/milestones/milestone-16.md#167--integrate-architecture-sites-and-landing-tools)
  connects kits, assemblies, areas and berths to the catalogue.
  [16.8](docs/milestones/milestone-16.md#168--connect-inspections-to-playable-tests-and-back)
  adds **Test in Game** for compatible assets. Check the actor, hull and destination,
  then return to the same selection and search.
  [16.9](docs/milestones/milestone-16.md#169--reconcile-usage-reuse-and-statistics)
  keeps one usage survey across previews and game tests. **Back to ranking** restores
  the filtered list and selected row. All 252 ranking orders match the baseline.
  [16.10](docs/milestones/milestone-16.md#1610--verify-parity-and-retire-superseded-navigation)
  consolidates picker actions and catalogue lookups. The character tracker now opens
  the selected actor and clip in the library. See [where former tabs and starts moved](docs/playtesting/README.md#finding-a-former-tab-or-scenario).
  Nine of ten phases are verified. The [release record](docs/milestones/milestone-16.md#acceptance-record)
  lists the remaining crew frame gaps and repository check failures.
- **In progress** — [17 · Advanced Weather](docs/milestones/milestone-17.md).
  Rime, Boreal, Hoarfrost and Hush now have heavy snow and blizzards with visibility
  down to 20 m. [Try the Rime Survey approach](docs/playtesting/README.md#clouds-and-weather).
  [17.2 · Seasonal climate changes](docs/milestones/milestone-17.md#172--seasonal-climate-changes)
  is verified in Main. Open **Planet** on approach to see the local season. Winters
  bring longer snow fronts on frozen planets and summers bring more dust on desert worlds.
  [17.3 · Persistent storms](docs/milestones/milestone-17.md#173--persistent-independently-evolving-storms)
  lets you follow the same storm after a jump. **Planet** identifies the strongest local
  cell and shows whether it is growing, at peak strength or fading.
  [17.4 · Gusts, turbulence and wind shear](docs/milestones/milestone-17.md#174--gusts-turbulence-and-wind-shear)
  affect manual and automatic approaches. Watch for **WIND SHEAR** beside ground speed
  in chase and cockpit views.
  [17.5 · Thunderstorms and lightning](docs/milestones/milestone-17.md#175--thunderstorms-and-lightning)
  adds cloud and ground strikes to strong rain cells. Listen for thunder about three
  seconds per kilometre after the flash. [Try a storm over Silver Run](docs/playtesting/README.md#clouds-and-weather).
  [17.6 · Snow accumulation, drifting and melting](docs/milestones/milestone-17.md#176--snow-accumulation-drifting-and-melting)
  adds fresh powder to cold ground. Open **Planet** below 2 km for depth in centimetres.
  [Compare Rime before and after the storm](docs/playtesting/README.md#clouds-and-weather).
  [17.7 · Weather radar and forecasts](docs/milestones/milestone-17.md#177--weather-radar-and-forecasts)
  adds storm tracks to **M → Planet → Weather**. Check shear and visibility at ETA,
  compare the next ten minutes and select an alternate before engaging autopilot.
  [17.8 · Main, multiplayer and performance verification](docs/milestones/milestone-17.md#178--main-multiplayer-and-performance-verification)
  covers the Rime landing, reconnect and departure with two pilots and compares clear
  and blizzard frame times over Boreal. Seven of eight phases are verified.
- **Delivered** — [18 · Instrument Flight & Terrain Awareness](docs/milestones/milestone-18.md).
  [18.1 · Primary flight instruments](docs/milestones/milestone-18.md#181--primary-flight-instruments-in-chase-and-cockpit)
  keeps AGL, vertical speed, ground speed, local heading, attitude and the flight path
  visible in Chase and cockpit. Check the wind strip for visibility and crosswind.
  [Try a whiteout at Rime Survey](http://127.0.0.1:43170/?realm=character-lab&scenario=rime-survey-approach-snow&time=985618).
  [18.2 · Automatic modes](docs/milestones/milestone-18.md#182--automatic-modes-and-manual-instrument-selection)
  follow visibility, daylight, approach and landing in both views. Press **Z** to pin
  instrument flight or return to automatic selection.
  [18.3 · Terrain radar](docs/milestones/milestone-18.md#183--forward-looking-terrain-radar-and-collision-prediction)
  puts terrain, predicted impact and stopping distance on one scale in Chase and
  on the fitted cockpit screen or glass. [Shared collision guidance](docs/milestones/milestone-18.md#shared-collision-guidance)
  gives Chase, cockpit and the map one warning for the first hazard, with **R · Climb**
  or **S · Brake** when the maneuver check finds room.
  [18.4 · Synthetic vision](docs/milestones/milestone-18.md#184--synthetic-vision)
  traces terrain in green and water in cyan through darkness and whiteouts.
  Press **T** or click **SV** to toggle the grid without hiding warnings.
  [18.5 · Proximity warnings and altitude callouts](docs/milestones/milestone-18.md#185--proximity-warnings-and-altitude-callouts)
  adds spoken warnings and landing heights from 500 to 10 m in all four computer
  voices. Chase and cockpit share the same captions and collision guidance.
  [18.6 · Instrument approaches and automatic landing](docs/milestones/milestone-18.md#186--instrument-approaches-and-automatic-landing)
  gives surface ports and orbital stations one approach director. Use **Shift+Tab**
  for manual clearance or **Tab** for the displayed automatic approach. Both follow
  the same entrance, speed targets and escape cues. From space, autopilot approaches
  a hidden destination along a tangent to the planet’s terrain envelope.
  [18.7 · Blind flight, multiplayer and performance verification](docs/milestones/milestone-18.md#187--blind-flight-multiplayer-and-performance-verification)
  records 12 successful Main arrivals, including manual whiteout landings and
  orbital docking from behind the hull. Press **Shift+Tab** during a cleared
  approach to hand over without releasing the berth.
- **In progress** — [19 · HUD & Cockpit Redesign](docs/milestones/milestone-19.md).
  [19.1 · Shared display priorities](docs/milestones/milestone-19.md#191--shared-display-priorities-and-visual-language)
  gives collision guidance priority in Chase and the fitted cockpit. Braking clear
  restores the current task without losing the target or instrument pin.
  [19.2 · Adaptive sight](docs/milestones/milestone-19.md#192--adaptive-sight-and-protected-center)
  keeps the center clear as the nose, velocity and impact marks converge. See the
  [text-free comparisons](docs/milestones/milestone-19.md#192--main-verification) for both cameras.
  [19.3 · Open flight instruments](docs/milestones/milestone-19.md#193--main-verification)
  puts the course on the heading tape and shows speed, height and descent beside
  the horizon. On pad final, follow the moving deck’s height and vertical speed target.
  [19.4 · Contextual instruments](docs/milestones/milestone-19.md#194--main-verification)
  keeps routine combat statistics off the HUD and gives Chase and cockpit pilots direct
  access to five instrument pages.
  [19.5 · Fitted cockpits](docs/milestones/milestone-19.md#195--main-verification)
  places the terrain trace on the navigation screen when it fits. The trace moves to
  the glass during other screen tasks. The approach cross and recovery cues stay ahead.
  [19.6 · One warning and one flight path profile](docs/milestones/milestone-19.md#196--main-verification)
  combines the hazard, maneuver and countdown above the sight. Chase, the fitted
  cockpit and the map use the same forecast. Press **6** to inspect braking margins.
  [19.7 · Flight verification](docs/milestones/milestone-19.md#197--flight-results)
  covers solo and two-client arrivals, all 13 fitted hulls and timed whiteout runs.
  The [sight comparisons and blind flights](docs/verification/milestone-19/review/index.html)
  await pilot review.
- [999 · Unscheduled Features](docs/milestones/milestone-999.md) collects
  ideas for future milestones, starting with optional throwable features.

<details>
<summary>Explore completed milestones</summary>

| Milestone                                  | What changed                                                                                                     |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| 1–3                                        | Renderer, flight controls, cameras, orbital navigation and the first three systems                               |
| [4](docs/milestones/milestone-4.md)        | Weapons, collisions, AI patrols and PvE combat                                                                   |
| [5](docs/milestones/milestone-5.md)        | Multiplayer PvP, cooperative encounters, reconnects and travel between rooms                                     |
| [6–7](docs/galaxy-expansion.md)            | Ten systems, atmospheric flight, landing, settlements, spaceports and traffic                                    |
| [8.9](docs/asset-pipeline.md)              | Blender production pipeline and asset laboratories                                                               |
| [9](docs/milestones/milestone-9.md)        | Original spacecraft, persistent fleets, shipyards and equipment                                                  |
| [9.5](docs/milestones/milestone-9.5.md)    | Landscapes, [aerial views](docs/milestones/milestone-9.5.1.md) and [weather](docs/milestones/milestone-9.5.2.md) |
| [10.0](docs/milestones/milestone-10.md)    | Port Helios and procedural city districts                                                                        |
| [10.1](docs/milestones/milestone-10.1.md)  | Night flight, mountain sunrise and city lighting                                                                 |
| [10.2](docs/milestones/milestone-10.2.md)  | Hyperspace tunnel and cinematic camera                                                                           |
| [10–12 playable slice](docs/operations.md) | Pilot records, squadrons, Daybreak, contracts and trade                                                          |

</details>

Local multiplayer testing has covered up to 16 clients. Larger deployments and performance
across a wider range of GPUs remain unverified. See the
[verification notes](docs/flight-manual.md#verification-and-limitations).

---

[MIT license](LICENSE) · [Asset credits and licenses](CREDITS.md) · [Back to top](#event-horizon)
