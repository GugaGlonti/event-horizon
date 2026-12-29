# Milestone 13.9 — NPC Voice & Dialogue Framework

**Complete.** The [local voice lab](#local-voice-lab) follows [13.8](milestone-13.md#zero-gravity-practice) and precedes
[14 · Mission Framework & Real-Time Cinematics](milestone-14.md).

**Goal.** Make a line easy to change. Rewrite a short reply from Pip, regenerate
its audio and hear the new version in the hangar and over the radio. The interaction
and playback code should stay untouched. Milestone 14 owns the scripts, casting
and final performances.

## Time for experimentation

Reserve **10–14 weeks for the first two phases**. Use this time to test editing,
local models and reliable regeneration. These estimates leave room to experiment.
Move on once the workflow passes review.

| Phase                                                | Proposed time | Decision at review                                              |
| ---------------------------------------------------- | ------------- | --------------------------------------------------------------- |
| 13.9.1 · Dialogue files and voice profiles           | 4–6 weeks     | Can we change a line or swap a voice without editing game code? |
| 13.9.2 · Casting, identity checks and generation     | 6–8 weeks     | Can we regenerate just the changed line and detect stale audio? |
| 13.9.3 · Playback, portraits and subtitles           | 2 weeks       | Does each line work with speech on, off or unavailable?         |
| 13.9.4 · Spatial audio, radio effects and priorities | 2 weeks       | Can the player locate a speaker and hear urgent warnings?       |

Use **Characters & Interiors** for the same small test set throughout. Reuse a
brief exchange with Pip, a recorded warning and a subtitle-only line.
Temporary voices are fine. Keep the tests isolated from Main saves, squadron
radio and the multiplayer protocol.

## 13.9.1 — Dialogue files and voice profiles

**Implemented for the sample exchanges.** Pip’s radio call, Survey Hangar 1 visit
and Port Helios warning use one script. A resident with a scheduled route uses an
editable shift reply. Other dialogue continues to use the existing crew and resident
scripts. The game pairs the current lines with matching recordings when available.

### Edit the dialogue

1. Open [pip.json](../../src/engine/characters/dialogue/pip.json). Under the top-level
   `replies` list, find `pip.clocks`. Edit `question` for the pilot’s button and
   `text` for Pip’s response. Both the hangar and the radio use that response.
2. Keep the speaker and IDs stable. Choose `neutral`, `serious`, `happy`, `angry` or
   `stressed` for the portrait mood. An optional `audio` key can name a future clip.
   Use lowercase letters, digits and hyphens, beginning with a letter.
3. To swap the radio choices, reverse the two IDs in `radio.replies`. Their order
   sets keys **5** and **6**. Each local greeting has one reply. The hangar reply
   must also be on the radio. Replay and End call keep keys **7** and **8**.
4. In [resident.json](../../src/engine/characters/dialogue/resident.json), use
   `{start}`, `{end}` and `{meal}` exactly once each, in any order. For example,
   `Break at {meal}. I work from {start} until {end}.` The resident’s actual shift
   supplies the times, including across midnight.

### Try a different voice

In [voices.json](../../src/engine/characters/dialogue/voices.json), change Pip’s
assignment under `speakers` from `quick-courier` to `calm-courier`. Several speakers
can reuse a profile. Omit a speaker or set its assignment to `null` for captions
alone. Use a [roster ID](../../src/engine/fleet/roster.json) or `resident` for the
scheduled speaker.

To try a new profile, duplicate one in `profiles` and give it a unique lowercase
ID. Set `delivery` to a short direction, `pace` to a positive multiplier (1 is
normal speed), and `pronunciations` to a list of spellings and spoken forms.
The visible caption keeps its original spelling. Publish a new recording to update
the timing after a change to delivery, pace or pronunciation.

### Check the edits

Run `npm run dialogue:check` from the repository root. It validates the files and
prints the selected voices, questions, IDs, moods, captions and an example shift.
Fix any reported file or reference errors before launching the game.

Run `npm run dev`, refresh the browser after editing and open **Characters & Interiors
→ Worn P-8**. Press **Y**, then **5** to call Pip. Pick the edited question.
Close the radio, leave the ship and talk to Pip beside the crate. The two versions
should match. Use **Your schedule?** with a patrolling resident to check the live
times. Production copies include the JSON at build time, so rebuild to publish edits.

**Verification.** In an isolated copy, the radio and hangar browser replays used
a rewritten reply, reversed radio choices, a changed mood and the second temporary
profile. The radio recorded `pip.clocks` once. The residents replay used reordered
time placeholders. No audio assets or voice model were needed.

## 13.9.2 — Local model trials and clip generation

### Local voice lab

**Available for auditions.** Run `npm ci` after pulling the dependency update.
Use Node 22.13+ or 24+ with the platform’s native npm dependencies and a `tar`
command that supports bzip2. Start the lab with `npm run voices` and open
[Voice lab](http://127.0.0.1:43179). Use **Ctrl+C** in that terminal to stop it.
**Casting** opens with the speaker, voice references and auditions. Use **Library**
to search the roster or compare two voices. **Production** manages regeneration,
review and game publishing. **Experimental** holds the full model comparison,
voice design, acting direction, pace and free-text audition controls.

Production rechecks the editable dialogue and profile JSON while the lab runs.
A running batch keeps its original script until it finishes. Restart after changing
TypeScript dialogue, renderer code or model definitions.

To compare cached auditions with current captions, open the
[character tracker](../character-tracker.html), select **Voices & dialogue** and choose
the lab’s `takes` folder. Open a named speaker to play the matching takes. The tracker
pairs WAV files with their JSON metadata by filename and checks the speaker, line ID,
file size and caption. Choose the folder again to refresh after generating more takes.
Personal auditions stay outside the shared inventory.

**Qwen3-TTS and Chatterbox Turbo** use MLX on Apple Silicon with macOS 15 or
newer. Install Python 3.12 with `python3.12` on PATH. The first MLX download
creates a shared, isolated Python environment under the voice cache. Allow around
3 GB for the 4-bit Qwen3-TTS 0.6B and Chatterbox models and runtime, plus 3.08 GB
per 8-bit 1.7B model. All three BF16 models and Whisper add about 14.1 GB.
Allow additional space for recordings and temporary downloads. Other platforms can use
the three ONNX models without Python.

1. Choose Pip and `pip.clocks`, or pick a line from another speaker. Edit the
   audition text freely. **Restore script** returns to the game text. Changes here
   never edit the script, pilot profile or roster. The resident uses an example shift.
2. Select a model. **Download** appears for a missing model. The lab checks the
   size and SHA-256 digest of the pinned [sherpa-onnx archives](https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models)
   and verifies the files from the pinned Hugging Face revisions for the MLX models.
   Each download is explicit. Once installed, synthesis works offline.
3. Pick a voice and profile, adjust pace and select **Generate take**. The profile’s
   pronunciation hints affect the spoken input while the original subtitle stays intact.
   A profile is optional. For 1.7B VoiceDesign and CustomVoice you can [direct the performance](#direct-a-performance).
   The other models use mood and delivery as casting notes. All clips are dry.
4. Choose a voice for each model, then select **Compare 9 models**. The count follows
   the number installed. Each gets one take with the same text, profile and pace. The lab remembers
   the voice choices until you reload. Takes run sequentially to limit memory use.
   Identical takes come from the cache. Use **Hide voices** to compare without
   labels. Play one take at a time and use **WAV** to save a copy. The lab uses a
   constant gain per clip to approximate equal levels and prevent clipping.
   Browse 50 takes at a time. Clear **Current line** to see other lines.

| Model                                                                                               | Download | Presets | Source and usage notes                                                                        |
| --------------------------------------------------------------------------------------------------- | -------: | ------: | --------------------------------------------------------------------------------------------- |
| [Kokoro 82M](https://huggingface.co/hexgrad/Kokoro-82M)                                             | 132.4 MB |      28 | v1.0 INT8. Review the model card and voice credits.                                           |
| [KittenTTS Nano](https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8)                          |  31.2 MB |       8 | v0.8 INT8. Archive includes the Apache 2.0 license.                                           |
| [Piper Ryan](https://huggingface.co/rhasspy/piper-voices/blob/main/en/en_US/ryan/medium/MODEL_CARD) |  21.1 MB |       1 | Medium INT8. The card identifies a CC BY-NC-SA 4.0 dataset. Keep these takes for auditioning. |
| [Qwen3-TTS](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-0.6B-CustomVoice-4bit)              |  1.69 GB |       9 | CustomVoice 0.6B. English input. Start with Aiden or Ryan.                                    |
| [Qwen3-TTS VoiceDesign](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-8bit)  |  3.08 GB |       — | Describe the speaker and the performance in English.                                          |
| [Qwen3-TTS CustomVoice](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit)  |  3.08 GB |       9 | Choose a preset and direct the delivery.                                                      |
| [VoiceDesign BF16](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-VoiceDesign-bf16)       |  4.52 GB |       — | Design and audition candidate voices.                                                         |
| [CustomVoice BF16](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-bf16)       |  4.52 GB |       9 | Compare directed presets at higher precision.                                                 |
| [Qwen3 Base BF16](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-Base-bf16)               |  4.54 GB |       — | Render scripted lines from the selected local voice.                                          |
| [CAM++](https://github.com/k2-fsa/sherpa-onnx/releases/tag/speaker-recongition-models)              |  29.6 MB |       — | English speaker embeddings for casting and automatic identity checks.                         |
| [Whisper small.en](https://huggingface.co/mlx-community/whisper-small.en-asr-fp16)                  |   485 MB |       — | Optional English transcript checks.                                                           |
| [Chatterbox Turbo](https://huggingface.co/mlx-community/chatterbox-turbo-4bit)                      | 416.9 MB |       1 | Uses the supplied default speaker.                                                            |

These models are trial options. Review model, voice and output terms before publishing
anything. Base, CAM++ and Whisper are available under **Production**.

### Direct a performance

1. Select **Qwen3 CustomVoice 1.7B** and a speaker like Aiden to keep a recurring
   voice. For casting, try **Qwen3 VoiceDesign 1.7B** and describe a speaker in
   **Voice description**. For example, try “A warm, slightly raspy alto with
   a light Scottish accent.” VoiceDesign can change the voice between takes.
2. **Acting direction** starts with the line’s mood and profile delivery. For
   `pip.clocks`, try “Barely holding back a laugh. Pause after clocks, then
   stress the word all.” The instruction stays separate from the spoken text.
   Changing the profile or line restores suggested direction.
3. Choose **1–50 takes** and **Generate**. Leave **Batch seed** blank for fresh
   variations. **Stop after this take** keeps completed recordings. Open
   **Direction** on a saved take and choose **Load settings** to restore the
   audition through that take number. Clear the seed to try new deliveries.
   Matching settings and seed reuse the cached audio. **Compare** always runs
   one take per model, using the current direction for all directed models.

### Voice casting library

Open **Library** to search the 96 named characters and the resident voice.
Characters without scripted dialogue use their existing roster sample for auditions.
These samples stay in the lab. Characters with dialogue keep their existing scripts.

When a local shortlist is present, **Role auditions** opens with the selected
character's candidates in listening order. Each reads the same line with a
different voice description. Expand a description to see the acting direction.
**Load settings** prepares a fresh reading. Use **Cast** to keep the exact voice.
Select **All takes** for earlier experiments or **Last batch** for production.
The local `auditions.json` maps line IDs to ordered take IDs in the lab cache.
It is separate from the cast, approvals and batch history.

1. Choose **Open** by a character. Generate directed takes or use an earlier
   audition. Choose **A/B** on a take to compare it with a main or mood
   reference or another loaded take. Switch between the two players to listen.
2. Select **Cast** on a directed recording. A main voice must come first. Add
   mood references before locking. CAM++ compares each mood to the main voice
   and rejects a score below 0.62. The same check applies when replacing the
   main voice while keeping moods. Two characters cannot share identical WAV
   bytes. Similar voices and reused CustomVoice presets raise review warnings.
3. Choose **Lock voice** in the library or **Casting**. This saves the
   main and mood assignments on this computer. Use **Unlock** before adding,
   replacing or releasing references. You can still audition alternatives.
   While locked, approval and export require the selected reference for the
   line’s mood or a take generated from that reference. An incompatible old
   approval must be replaced or unapproved before export.
4. Every batch checks identity, including cached takes, even with Whisper
   disabled. **Batch flags** includes identity and optional transcript alerts.
   Use **Check voice** on individual recordings and **Recheck** after changing
   the cast. Batch totals describe the original run. **Hide voices** conceals
   identity information on the audition cards until you finish listening.

The lab compares normalized speaker embeddings using cosine similarity. Higher
scores mean more alike. These initial review thresholds are heuristics for short
English dialogue. A voice alert appears when a recording scores below 0.62
against its character’s main voice, reaches 0.70 against any other character’s
main or mood reference, or beats the closest other character by less than 0.08.
Reusing a known preset also raises an alert. The main reference stays the
consistency target even when a mood recording supplies the performance. A missing
main voice or missing second character leaves that comparison unavailable.
Uncast characters have no reference to compare. Listen before approving.
A score cannot guarantee that players will hear two voices as distinct.

### Cast Pip and run a batch

Download **CAM++ speaker check** under **Casting** before pinning a
voice or queuing a job. This is a one-time local download.

1. Select **Pip → pip.clocks** in **Experimental**. Try **Qwen3 VoiceDesign BF16**
   at 1×. Describe the speaker, give acting direction and select 1–50 takes.
   **Queue these auditions in the background** keeps generating after you close
   the tab and checks the words if Whisper is installed. **Generate** runs
   auditions with the tab open. Compare BF16 and 8-bit at the same seed,
   description and pace. Judge the recordings by ear.
2. Select **Review last batch** to hear the candidates. Turn off **Hide voices**
   to choose **Cast Pip** on your favorite. The lab pins that recording and
   its spoken transcript. This opens **Casting**. You can also use
   a directed CustomVoice take. A new choice replaces that slot and keeps the
   previous recording in the library.
3. For an optional emotional reference, choose **happy**, **stressed** or
   **serious** under **Assign next recording to** and pick a matching audition.
   Listen for a consistent identity. Qwen Base uses one recording per line.
   A mood selection replaces the main recording for that mood. It does not
   blend voices or accept a separate direction. **Release** removes the
   selection. Other moods fall back to the main voice. Choose **Lock voice**
   to protect the assignments. See the [voice casting library](#voice-casting-library).
4. In **Production**, download **Qwen3 Base BF16** and, for automatic checks, **Whisper small.en**.
   Start with **Current line** and two takes. Then select **All lines** and
   20 takes for a 120-take job across six distinct lines. The lab uses the saved
   script, pronunciation hints and natural speed. The audition text and pace
   sliders only affect auditions. A fixed batch seed lets unchanged takes come
   from the cache. Leave the seed empty to get new variations.
5. Select **Start batch** before leaving the computer. Work starts immediately.
   Keep the server running, the laptop open and connected to power. The server
   uses macOS `caffeinate` to prevent idle system sleep during a job. You can
   close the browser. One job runs at a time. **Pause after take** finishes
   the current recording and review. If the server exits, restart it with
   `npm run voices` and choose **Resume**. The lab rechecks the files and
   reuses complete work. If the script, renderer or reference changed,
   **Discard job** keeps the audio and lets you start a fresh job.
6. In **Review last batch**, filter to **Current line** or choose **Batch flags**.
   Whisper compares an English transcript with the caption and spoken form.
   Wording changes, repeated phrases, long silence, unusual speech rates and
   abrupt endings are prompts to listen. A name like Pelagos can trigger a false
   alarm. No take gets approved or deleted automatically.
7. Select **Approve** for one recording per line. **Approved** shows your
   current choices. **Export approved WAVs** writes the selected speaker’s
   approved subset and a `manifest.json` into a new folder under `exports`.
   It checks the recording checksum, speaker, line, caption and mood. Draft
   text cannot be approved. A changed cast does not revoke previous approvals.
   Review them before export. This private export leaves game files unchanged.

The local files `library.json` and `batch.json` store selections and the latest
job under the voice cache. Keep the matching take pairs there while using them.
The lab supports its own directed recordings as references. It accepts no
external audio uploads.

### Command line and files

```sh
npm run voices -- list
npm run voices -- download kokoro
npm run voices -- generate pip.clocks kokoro am_puck
npm run voices -- download kitten
npm run voices -- generate pip.clocks kitten 2-m
npm run voices -- download qwen3
npm run voices -- generate pip.clocks qwen3 aiden
npm run voices -- download qwen3-design
npm run voices -- generate pip.clocks qwen3-design design --description "A warm baritone." --direction "Quietly amused." --takes 3
npm run voices -- download qwen3-custom
npm run voices -- generate pip.clocks qwen3-custom aiden --direction "Barely holding back a laugh." --takes 5 --seed 1392
npm run voices -- download qwen3-design-bf16
npm run voices -- download qwen3-custom-bf16
npm run voices -- download qwen3-base
npm run voices -- download whisper
npm run voices -- download campplus
# With the lab server running, Base, CAM++ and Whisper installed and Pip cast
npm run voices -- batch pip --takes 20 --seed 1392
npm run voices -- download chatterbox
npm run voices -- generate pip.clocks chatterbox default
```

Set `EH_VOICE_HOME` to an external directory to change the default
`~/.cache/event-horizon/voices`. The `models` directory holds verified downloads.
Each audition in `takes` has a mono PCM WAV and a matching JSON file with the
source, revision, line ID, original and spoken text, voice, speed, profile, metrics,
checksum and a single caption interval. Identical settings reuse the checked WAV.
Changed settings create a separate take. Move favorite pairs out of the cache
before clearing it. Only explicit publication writes to the project.

### First listening test

On an Apple M2 Pro with 32 GiB RAM and Node 22.20, each ONNX model spoke Pip’s clock
reply at 1.08× in a fresh two-thread process using sherpa-onnx-node 1.13.8.
These are individual measurements, excluding download time. Peak memory covers
the renderer process. The three readings differed noticeably in pacing.

| Voice            | Model load | Synthesis |   Clip | Peak memory |
| ---------------- | ---------: | --------: | -----: | ----------: |
| Kokoro · am_puck |     619 ms |  3,593 ms | 4.43 s |     457 MiB |
| Kitten · 2-m     |     404 ms |  1,341 ms | 5.79 s |     211 MiB |
| Piper · ryan     |     917 ms |    681 ms | 4.33 s |     168 MiB |

### Five-model comparison

The browser comparison reused the three earlier takes and generated the two MLX
takes on the same Mac. Qwen3-TTS with Aiden produced a 5.63 s clip and Chatterbox
Turbo produced a 4.29 s clip. Both read `pip.clocks` at 1.08×. The MLX renderer
applies a pitch-preserving tempo adjustment after synthesis. It uses seed 123
and temperature 0.65. The MLX runtime runs with Hugging Face offline mode enabled.

The cards report generation time and peak resident memory of the worker.
MLX additionally records its own peak device allocation as `metalPeakBytes`
in the JSON file. It reached 5.22 GB for Qwen and 1.30 GB for Chatterbox on this
run. These figures can overlap with resident memory on Apple Silicon.

### Directed trial

On the same Mac, two takes per 1.7B model of `pip.clocks` at 1.08× with batch
seed 1392 produced four distinct WAVs. Repeating the settings reused all four.
The directed 1.7B worker uses temperature 0.85. For takes one through five it uses sampling seed
`5 × batch seed + take number − 1`. Aiden kept a similar voice across the two
amused takes. VoiceDesign varied more in breath and timbre. The browser also
compared all seven models and stopped a five-take run after the first clip.
These are listening observations for one line. Review delivery and pronunciation
before choosing a take for a character.

### Casting and batch trial

A local test library used one generated VoiceDesign recording of `pip.clocks`
to synthesize two Qwen Base BF16 takes per line. All 12 completed. Whisper
marked five for review, including variant spellings of Pelagos. The same plan
ran again through the checked cache. A separate two-take BF16 candidate job
paused after the first recording and resumed after a browser reload. The
browser also exercised a mood override, release, approval and one WAV export.
A four-candidate job finished after the browser closed. A full unattended night
and final character casting remain unverified.

### Voice identity trial

In an isolated library, Pip, Socket and Miso had separate main references and
Socket had an additional serious take. Twelve cached Pip performances scored
0.82–0.92 against Pip’s reference. None raised identity alerts. Two deliberately
mismatched Pip auditions used Socket’s Aiden preset. Both raised voice alerts,
scoring 0.21–0.24 against Pip and 0.80–0.82 against Socket’s serious take.
Both passed the separate Whisper check. The desktop browser exercised playback,
character search, a saved lock across reload, unlocking and blind audition cards.
This small test does not establish accuracy across the full roster.

### Publish to the game

1. In **Casting**, choose a main voice. Add mood references as needed. Locking
   is optional. Every game clip must use the current reference for its mood,
   including when the cast is unlocked.
2. Open **Production**. Choose a line to see the current caption and its takes.
   **Missing & outdated** builds the lines that need audio for this speaker.
   **Outdated only** skips untouched lines. **Current line** and **All lines**
   let you request more takes even when a recording is current.
3. Enable **Automatically regenerate outdated lines** separately for any cast
   speaker with scripted dialogue. The local server checks every five seconds,
   even with the browser closed. It creates one replacement per affected line
   with CAM++ and, if installed, Whisper. The switch resets on server restart.
   A running, paused or failed batch keeps its place. Resume or discard it
   before another job starts.
4. Save an edit to Pip's JSON, change a voice profile, or change a reference.
   A line with an old approval or completed render becomes **Outdated**.
   The comparison includes the spoken text, mood, profile, applicable main or
   mood reference, model revision and generation settings. Missing or damaged
   references require recasting. An invalid edit stops new jobs until corrected.
5. **Review** means a current take awaits your decision. **Production takes**
   includes the latest completed batch for each line along with the cast and
   approval for comparison. Review choices survive other batches in the local
   `review.json`. Choose **Approve** or **Replace approval**. The previous WAV
   stays in the private cache. **Ready** means the approval can be published.
6. Use **Publish this line** on a **Ready** line to replace just that recording.
   **Publish to game** updates all of the selected speaker's fixed lines in
   `public/assets/voices/manifest.json`. Review the listed removals before
   confirming a change that drops old or unapproved entries. Other speakers
   keep their entries. A **Published** clip with a damaged public copy returns
   to **Ready** and can be repaired from its verified local take.
7. When Whisper is installed, publishing aligns the script with the selected WAV
   locally. The result shows **Word timing** or **Waveform timing**. If Whisper
   is unavailable or the alignment fails validation, the waveform still drives
   playback. To add timings to an earlier published approval, install Whisper,
   select its line and choose **Add word timing**.
8. With the local game running, press **7** during the matching exchange. The new
   recording plays on replay or on the next visit. An already playing line finishes
   normally. Refresh the game after editing dialogue or profiles, and rebuild
   packaged games to include the updated recordings.
9. Run `npm run voices -- verify` to check the published manifest, source
   captions and profiles, timing and WAV checksums without installed models.
   Include the manifest and referenced WAV files when sharing a game build.
   Check the model and voice terms before distributing audio.

The version 1 manifest records each line's stable ID, speaker, language, caption,
mood, duration in seconds, caption interval, optional word end times in seconds,
model revision and checksums for
the source, recipe, reference and file. The lab writes dry mono PCM16 WAVs named
by content checksum before atomically replacing the manifest. Existing audio
files remain available for older manifests. Private prompts, hardware details,
transcripts and voiceprints stay outside the game. Roster sample lines and the
example resident shift are for auditions only. The game revalidates the manifest on each line and replay.

**Verification.** In an isolated project with a separate cast, changing only
`pip.clocks` invalidated its published clip. Automatic rendering queued one
replacement, preserved the approval for review and left the other five lines
alone. The replacement passed the voice check and received a Whisper wording
flag. Browser approval and publication restored a valid manifest. A separate
two-line job paused after its first take, resumed across a server restart and
finished both lines. These were short local trials, not an overnight endurance run.

## 13.9.3 — Playback, portraits and subtitles

**Complete.** [Watch Socket on the radio and Pip in the hangar](../verification/milestone-13/crew-voices.mp4)
with the in-game audio mix. Start **Characters & Interiors → Worn P-8**. Press **Y** then
**5** to call Pip. Ask about the crate. Close with **Y**, press **F** to exit,
walk to Pip and press **E**. The same answer plays in person. Socket is by the
workbench. Miso and Juniper are available over the radio.

The 18 fixed lines use temporary Qwen3-TTS recordings from a separate test library.
Before casting, **In game** indicates that a matching recording is playable.
**Published** indicates that the recording matches your local approval and
current cast. The sample library leaves personal casting and approvals untouched.
Variable resident replies still use text.

All 18 sample clips have word timing. The typewriter advances through audible
parts of each word. The portrait uses the speaker's animated expression while
talking and rests during pauses. Individual mouth shapes are not phoneme-aligned.
**0** reveals the whole line without cutting off speech. **7** replays
it without accepting a choice twice. Reduced motion shows the complete caption
and a still portrait. Screen readers get the complete line. Muted, unavailable,
stale or damaged clips use timed captions. Use **Esc → Audio** to adjust volume.

**Review.** The [radio and hangar replays](../playtesting/README.md#crew-radio)
passed in Chromium with speech on, muted and an empty manifest. Checks included
interruptions, replay without duplicate acceptance, instant reveal and reduced
motion. The video captures the shared browser mix. In a separate library,
Production replaced Pip's 5.04 s answer about the clocks with a 5.20 s take.
The running browser used the new recording on radio replay and in the hangar.
The other 17 entries stayed unchanged. In that run, all 17 words finished
printing within about 60 ms of their published boundaries. This measures display
timing against the local alignment. The model's word estimates can vary.

## 13.9.4 — Spatial audio, radio effects and priorities

**Complete.** [Hear the same recording twice](../verification/milestone-13/voice-acoustics.mp4),
first on the radio and then beside Pip's crate. Both use the published
`pip.clocks` take. Put on headphones and try **Y → 5 → 5** from the Worn P-8.
Close the call with **Y**, disembark with **F**, approach Pip and press **E**.
Ask what's inside. The radio stays centered, with a restricted frequency range
and soft distortion. In person, direction and distance follow the speaker
relative to the pilot. Survey Hangar 1 has a longer reflection than the Helios
lounge or Rime relay workshop. Open air adds no room reflections. No extra
voice renders or changes to Voice Lab approvals are needed.

**Verification.** In Chromium, the 1366 × 768 gameplay capture used the radio
processor and then the hangar panner and reverb. A separate 48 kHz offline
Web Audio check rendered one second of Pip's line with the source 1 m to either
side and 0.7 m ahead. The near ear was about 4.6 dB louder on each side in
the hangar. The radio channels matched. The residual sound after the source
stopped was strongest in the hangar, then the workshop, then the lounge.
These are synthetic room responses. The close-up still holds walking controls.

### Emergency calls, station announcements and suits

[Watch a station arrival and a suit warning during Pip’s call](../verification/milestone-13/voice-priority.mp4).
Eight short, prerecorded system lines live in `public/assets/comms`.

- Collision and exposure alerts outrank critical hull, shields down and insufficient
  route fuel. The existing collision and fuel chimes keep their own timing.
  A repeating danger chime keeps the conversation on hold. One-shot warnings
  release the line when the message finishes, even if the pilot is still exposed.
- A warning holds the current recording, typewriter and portrait together. Resuming
  uses the same take and playback offset. Closing the conversation cancels it.
  The controls and interaction log are independent of playback.
- A sealed pressure or expedition suit adds helmet filtering outside. The suit
  reports a safe seal when the channel is free. Exposure uses the same calculation
  as pilot damage. Returning to shelter or correcting the suit clears the warning.
- Survey Hangar 1 and surface ports have separate arrivals with loudspeaker
  filtering and reflections. A call cuts off the PA. At most one unplayed arrival
  can wait for up to six seconds while the pilot stays in the area.
- Speech lowers engine and traffic levels. The game has no background music
  channel. Future mission conversations can use the current foreground cue.

**Verification.** In isolated Chromium profiles, the radio replay cut off the
hangar welcome with a call at 980 × 600. It passed with speech enabled, muted
and unavailable. In the production preview on Lyra, changing out of the
expedition suit held Pip’s subtitle at “Pip here.” during the exposure warning.
The same call resumed and finished. After restoring protection, the pilot
walked 95 m, reloaded on foot, returned to the P-8 and took off. These checks
covered solo play. Ship warning priority was checked with simulated audio nodes.
See the [replay guide](../playtesting/README.md#crew-radio) for the controls.
Unit tests cover simultaneous warnings, late audio, cancelled calls, muted
captions, stale announcements and resumption from a saved offset.

## Handoff to Milestone 14

Demonstrate a rewritten reply in person, over the radio and with subtitles alone.
Give [14.2](milestone-14.md#142--dialogue-and-radio) the validated format, sample
files, editing guide, generation command and playback controls. The samples can
be replaced freely. No cast approvals, full dialogue migration or finished voice
library are required.

Write all NPC dialogue in advance, including radio calls, combat chatter and
mission branches. Publish approved recordings through the Voice Lab. A missing
recording leaves the authored subtitle available.

Milestone 14 writes and revises the conversations, selects voices and produces
campaign clips as scenes take shape. It owns branching, objectives, story saves
and rewards. The [interaction log](../../src/engine/characters/interactionLog.ts)
supplies the choice regardless of how much audio played.
