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

In development, bookmark or refresh a [Test Realm](docs/playtesting/README.md#test-realm-links)
to reopen the selected scenario or asset. Inspection cameras stay in the current tab.
Main Universe still opens through the realm picker.

[Combat Arena](docs/playtesting/README.md#combat-arena) opens in clear space.
Follow the scout, interceptor or squadron marker to engage a patrol. Open **Test controls**
to change ships or switch to target practice, duel, dogfight, survival, custom encounters or asteroids.
Flight Range stays clear for handling and weapon tests.

The read-only [Performance](docs/playtesting/README.md#performance) view compares saved
rendering results, frame profiles and screenshots. Its [3D trajectories](docs/playtesting/README.md#3d-trajectories)
map recorded timings or geometry counts onto saved flight paths.

In the [Asset Library](docs/playtesting/README.md#asset-library),
**Usage & Statistics** shows unused models, variant coverage and reuse across destinations.
Choose **Characters & Interiors** for actor lineups, animations, wardrobe, equipment and walking
scenarios. [Compare motion](docs/playtesting/README.md#comparing-character-motion) shows
the original and in-game animations side by side for all 97 named characters and the flight pilot.
Open **3D Models** for the production showroom, LODs, materials and stress tests.
**Architecture** includes interiors, furniture and props, 26 kits and 11 assemblies including the
[habitation wheel](docs/destination-construction.md#integrated-examples). Cities
and Space Stations open the real ports and their surroundings in disposable sessions.
Select a district or facility to isolate it, compare lighting or walk its public decks.
Open [Search Assets](docs/structure-laboratory.md#usage-counters) to find unused parts, compare
placements and highlight an installation at its destination.
Choose **Noclip** for a free camera or **Flight** to pilot a Peregrine from the port.
Press **Tab** to take off. [Landing Spots](docs/structure-laboratory.md#landing-spots)
lets you test an approach, exit and reboarding with any fleet hull, on the real port
or on an empty inspection grid. In [Kit 26 · Elevators](docs/structure-laboratory.md#kit-26--elevators),
configure a cabin or choose **Vertical Access**, **Cargo**, **Solara Orbital**
or **Rime Survey** in **Layout**, then enter **Explore on foot** to ride it.

## Controls

Press **C** from chase view to see your ship’s [cockpit instruments](docs/flight-manual.md#instruments-and-collision-warnings).
All twelve ships have distinct flight decks. Move the pointer to the top of the cockpit
to reveal the panel controls. **Details** restores the full instrument overlay.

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

In **Chase**, hold the left mouse button and drag to orbit your ship. The camera returns
behind the ship two seconds after you release the button.

In chase view the [Slipstream HUD](docs/flight-manual.md#instruments-and-collision-warnings) puts throttle
and speed on the left, radar in the centre and navigation on the right. Select a planet to
see where braking must begin along your flight path. You control when to brake or turn.
Combat, descent and docking readouts appear as needed. Select **Details** beside the
ship name to expand the instruments.

Press **Esc** to see your ship, target and gauges, open Operations or Shipyard, or change
settings. **Map** opens the same charts as **M** inside the menu. Close the map to
return to the menu and choose **Resume** to fly. Solo flight pauses in the menu. Online
flight continues.

Press <kbd>Alt</kbd>+<kbd>Enter</kbd> to toggle fullscreen, or use **Fullscreen** on the
realm selector or in the **Esc** menu footer. While piloting, Shift+Tab and held Tab keep focus
on the ship. A fresh Tab press confirms the HUD action. In menus and maps, Tab and Shift+Tab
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
  In the cockpit, reveal **Details** at the top left to switch the physical instrument
  between **Drive**, **Route**, **Weapons** and **Ops**. **Return** restores automatic selection.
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
  [Replacing those shortcuts](docs/milestones/milestone-14.8.md#shared-simulation-integration)
  comes next. Ground combat, moving-ship crew movement and independent gunnery must also work
  outside the chapter.
- **Later** — [15 · Ground Combat & Advanced NPC Behavior](docs/milestones/milestone-13.md#proposed-roadmap).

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
