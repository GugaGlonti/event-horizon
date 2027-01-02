# Star Dogs character assets

The [character manifest](manifest.json) indexes 98 named characters across six factions, with
17 dogs, 17 bears and 16 portraits in each other faction. The Star Dogs roster lives under [dogs](dogs/manifest.json), alongside
[felines](felines/manifest.json), [primates](primates/manifest.json), [bears](bears/manifest.json),
[birds](birds/manifest.json), and [reptiles](reptiles/manifest.json).

Use the faction ID and character ID together to identify a character. A profile describes the
character's species, optional breed, role, disposition, short bio, and a sample radio line.
Dispositions describe how to write the character. Each faction has friendly, serious, ruffian, and
villainous characters. Dogs and bears generally use a warmer tone. Felines, primates, birds
and reptiles lean toward a more formal radio manner. Gameplay relationships and playability
are decided separately from these profiles.

Every image and animation is a 256 × 256 WebP with an opaque dark backdrop. The dialogue library
uses the same five moods for every character.

| Mood       | Dialogue use                      |
| ---------- | --------------------------------- |
| `neutral`  | Routine radio traffic             |
| `serious`  | Briefings and urgent instructions |
| `happy`    | Greetings and successful outcomes |
| `angry`    | Frustration or confrontation      |
| `stressed` | Trouble, uncertainty, or surprise |

Each mood has a `still` and a looping `talk` clip. Profiles also name an `idle` blink loop and a
`laugh` loop, each with a still fallback. The talk clips use a generic dialogue cadence.
The reduced-motion display uses the still from the same mood or action.

## Loading

Vite serves the version 2 catalogue at `assets/characters/manifest.json` relative to the app base URL.
Resolve faction manifest links against the catalogue URL, profile links against the faction manifest
URL, and media paths against the profile URL. For example, the `voss` profile's
`moods.serious.talk` resolves to `assets/characters/dogs/voss/animations/talk-serious.webp`.
An ordinary image element can display both the stills and the loops. Load clips as needed when a
conversation opens.

## Rigged crew

Characters & Interiors includes all 98 named characters.
Kulula's original concept portrait and dialogue atlas were generated with the built-in
image generator. Her [Blender recipe](../../../assets-source/kulula.py) uses the standard
poodle skeleton with two additional curl joints on each ear.
Guga's [Blender recipe](../../../assets-source/guga.py) pairs the grizzly gait with a
short cheek ruff, wire glasses and an open leather jacket. His portrait and dialogue
atlas were drawn with the built-in image generator.
The customizable pilot is a separate border collie. Choose **Portrait** to compare
a named actor with the artwork in this directory. The lab loads GLBs by lineup.
The [Blender recipes](../../../docs/asset-pipeline.md#character-prototypes) and editable
`assets-source/editable/crew-<id>.blend` scenes are original work under the MIT license.
The illustrations guide each animal's features, markings and equipment. Species anatomy
guides the body and movement below the portrait crop.
The portrait profiles and radio loops remain available independently.

## Extending the roster

Keep all animal characters non-humanoid. Preserve the natural silhouette, limb structure, gait
and resting posture of each species. Dogs and cats walk on four paws. Birds use wings, talons
and beaks. Design each animal's gear and controls around its own anatomy. Use these portraits
for facial markings, color, expression and identifying accessories.

The expressions were drawn with the built-in image generator using the original Star Dogs artwork
and existing faction portraits as style references. Each four-column, three-row atlas uses
square tiles with a species-specific head-and-shoulders design, a locked pose, fixed wardrobe
and lighting, dark backgrounds and magenta grid guides. The eyes and the mouth or beak change
while the body holds position.

| Row | Column 1       | Column 2        | Column 3      | Column 4       |
| --- | -------------- | --------------- | ------------- | -------------- |
| 1   | Neutral still  | Neutral speech  | Serious still | Serious speech |
| 2   | Happy still    | Happy speech    | Angry still   | Angry speech   |
| 3   | Stressed still | Stressed speech | Wide laugh    | Neutral blink  |

When adding a character, trim the guides before resizing the tiles. Sequence each still with its
speech drawing to make the talking clip. Use the happy and laugh drawings for the laugh, and the
neutral and blink drawings for idle. Keep a still available for each clip and register the
profile in its faction manifest. Add new faction manifests to the root catalogue.
Run `npm run characters:sync` to rebuild the fleet roster and tracker, then
`npm run characters:check` to verify both against the source files.
