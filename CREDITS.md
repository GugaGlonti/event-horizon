# Asset credits

## Spacecraft models

The bundled Spitfire, Striker and Insurgent hulls are by **Quaternius**, from the May 2021
[Ultimate Spaceships Pack](https://quaternius.com/packs/ultimatespaceships.html). The
[original release announcement](https://www.patreon.com/quaternius/posts/ultimate-pack-51541119)
and the included `src/features/spacecraft/assets/License-Quaternius.txt` identify this release as
**CC0 1.0 Universal**. These model derivatives retain CC0; project code remains MIT.

The creator's Google Drive download was quota-limited on 2026-11-01. Originals were obtained from
the [archived release mirror](https://github.com/yolanother/QuaterniusUltimateSpaceships/tree/c005a95cd2166989a3a8a115e2f401d69fab580e),
pinned to commit `c005a95cd2166989a3a8a115e2f401d69fab580e`, with its original CC0 license.
This attribution applies specifically to that archived release, not newer Quaternius assets.

| Hull      | Paint source                           | Triangles | In-game use             |
| --------- | -------------------------------------- | --------- | ----------------------- |
| Spitfire  | `Spitfire/Textures/Spitfire_Blue.png`  | 3,512     | Kestrel player exterior |
| Striker   | `Striker/Textures/Striker_Red.png`     | 4,530     | Enemy fighter           |
| Insurgent | `Insurgent/Textures/Insurgent_Red.png` | 8,292     | Alternate enemy hull    |

`scripts/build-spacecraft-assets.mjs` bakes the original glTF vertices/normals into the game's -Z
forward frame, centers each hull inside a 4.8m sphere and transforms measured exhaust mounts.
It packs the unchanged topology/UVs and selected paint into self-contained GLB files, using opaque
materials with modest metallic/roughness values and a restrained emissive texture lift for readability.
The three GLBs total about 1.6 MB. `assets/manifest.json` records source/output SHA-256 hashes,
triangle counts and transformed nozzle anchors. Original downloads are not bundled.

To reproduce, download each hull's `glTF/NAME.gltf` and paint PNG from the pinned mirror, plus
`License.txt`, into one source directory. Prepare `Spitfire.jpg`, `Striker.jpg` and `Insurgent.jpg`
as 1024px JPEGs at quality 85. The initial conversion used macOS `sips`, for example:

```sh
sips -Z 1024 -s format jpeg -s formatOptions 85 Spitfire_Blue.png --out Spitfire.jpg
node scripts/build-spacecraft-assets.mjs /path/to/spacecraft-sources
```

Repeat the image conversion with `Striker_Red.png` and `Insurgent_Red.png`. The packing script uses
only Node built-ins. The license, model buffers and textures ship locally; no runtime asset services
or external decoder downloads are needed.

## Temporary crew voices

The sample recordings in `public/assets/voices` use the project's dialogue
and synthetic Qwen3-TTS 1.7B VoiceDesign references. The local Voice Lab rendered
the lines with Qwen3-TTS 1.7B Base via MLX, using seed 139304. The test cast used
Pip audition 2, Socket 1, Miso 3 and Juniper 1. These samples are for playback
review. Final casting remains open. See the [voice lab](docs/milestones/milestone-13.9.md)
for the regeneration and publishing workflow.

## Flight computer, suit and station announcements

The original SERENA flight computer pack uses nine mono PCM16 recordings at 24 kHz. The local
Voice Lab rendered Serena with Qwen3-TTS 1.7B CustomVoice BF16 via MLX, seed 139401.
The selected takes use a calm, authoritative delivery with a 3.6 dB gain adjustment.

The ATHENA, ATLAS and ECHO flight computer packs in `public/assets/comms` use
OpenAI AudioGen speech edited for Event Horizon. Each includes nine stereo PCM16
recordings at 32 kHz. ECHO includes layered harmonics and short delays.

Each computer also has ten proximity and landing calls in mono PCM16 at 24 kHz.
The local Voice Lab rendered SERENA with the same CustomVoice preset and seed.
For ATHENA, ATLAS and ECHO, Qwen3-TTS 1.7B Base BF16 used the corresponding pack's
existing synthetic speech as a reference. The new lines use seed 139401 and levels
matched to each pack, with short edge fades.

The suit and station prompts were rendered locally through the Voice Lab with
Qwen3-TTS 1.7B CustomVoice BF16 via MLX. Serena reads the suit prompts.
Ryan reads the station announcement. The seed
was 139401 except for the surface port announcement, which used 139407.
The four Solara gate calls use the same local Ryan preset and seed 139401.
The game applies the loudspeaker and helmet effects during playback.

## Spacecraft sound

The machinery, weapon, airflow and hyperdrive source clips were generated for Event Horizon with
OpenAI AudioGen. The game serves edited PCM16 WAVs at 32 kHz. The adjacent `assets/manifest.json`
files record source and output SHA-256 hashes, durations, levels and loop settings. The original
source reels are kept outside the repository.

- Perihelion combines Ironclad's mechanical pulse, Eclipse's magnetic hum and Caldera's
  exhaust and low rumble. Foundry supplies the turbine for nearby ships.
  Canopy airflow comes from its own source reel.
- Reaction control uses three crossfaded loops and two pressure surges from the pneumatic
  thruster audition reel. Each hull mixes the gas and hull resonance differently.
- Redshift combines Gravity Well's pressure transients, Prism's resonances and Stormfront's
  turbulence. The isolated drive master omits the preview's Perihelion layer so the live
  ship can supply its own departure and arrival audio.
- Corona supplies the pulse cannon's pitch dive and the flak scattergun's stereo fragment spray.
  Anvil pairs a separate 0.8-second coil charge with a railgun discharge reinforced by a
  pitched-down cannon transient. Rift pairs stereo missile ignition with a crossfaded mono
  motor loop for spatial playback. The game applies cockpit filtering and stereo narrowing
  to the pilot's weapon recordings as the camera changes.
- Quartz supplies shield deflections. Hammer supplies the shield power-down and tearing armor.
  Abyss combines reactor implosion with buckling metal for ship destruction.
- Dynamo supplies the coil restart when the shield returns. Tide supplies the two sonar
  pulses at full charge.
- Scenery impacts, missile detonations, the wreck reveal and fallback combat sounds use
  deterministic procedural synthesis. The hyperdrive also has synthesized fallback beds and one-shots.

To remaster airflow and hyperdrive, pass the directory containing the approved `airflow.wav`
and `Redshift-drive.wav` reels. Append `--hyperdrive-only` to process just Redshift.

```sh
node scripts/build-flight-audio.mjs /path/to/source-reels
```

To render an offline audition of the normal-flight palette:

```sh
npm exec -- tsx scripts/preview-flight-soundscape.mjs /tmp/kestrel-soundscape.wav
```

The audition approximates the live gain envelopes and uses stereo panning and soft saturation.
Browser HRTF, cockpit filtering and the live compressor are audible in the game.

## Interface font

Share Tech Mono is bundled in `public/assets/fonts/`. Its SIL Open Font License is included there.


## Original Blender assets

The Milestone 8.9 reference collection, Milestone 9 fleet, aftermarket assemblies and baked
material maps are original to Event Horizon and use the repository's MIT license. Their recipes
and editable Blender scenes are in `assets-source/`.
