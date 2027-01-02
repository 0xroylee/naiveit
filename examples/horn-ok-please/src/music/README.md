# Playing the route

Run `bun audio/build.ts` in the example. It writes the 60-second stereo track, beat grid and chart to `public/song/default/`. The page can preload `await loadSong()` from `songpack.ts` before a gesture. Pass `'default'` explicitly in scripted runs. The default has a 300 ms matra, a 900 ms preview and 93 notes. Its last nine notes are the tihai. For other songs use consecutive `song.matras` for the local beat period. All chart and input times use milliseconds from the start of playback.

## Live play

1. Resume an AudioContext in the start gesture. Create `const music = sequencer(context, pack)` and `const run = judge(pack.song.chart)`. Call `music.start()` once. The transport queues the backing track with 150 ms of initial lead. The visible clock holds at zero until playback.
2. Sample `music.eventMs(event.timeStamp)` on pointer or key down. Keep the original timestamp while resolving a 60 ms chord. Deliver presses in time order using `run.press(lane, ms)` with `left`, `right` or `horn`. Use `music.songMs()` for drawing. Call `run.advance(ms)` each frame, capped at the oldest unresolved input. Consume every returned verdict from both methods in order. Finish with `run.advance(Infinity)` at song end.
3. A verdict contains the chart index, lane, target `ms`, `grade` (perfect, good or miss) and actual `atMs`. Apply game rules then call `music.setRiders(count, verdict.atMs)`. This controls both radio and players on the next matra. A delayed input that has missed its boundary uses the next renderable matra.
4. The transport queues the authored strokes automatically every 20 ms. Horn cues always sound. Shoulder cues feed the khartal and dholak buses at three and eight riders. For an extra responsive hit use `music.strike('ti')` on successful input, including on an empty roof. It bypasses the buses and starts immediately. Avoid replaying a queued horn. Record extra strikes separately for film.
5. Dispose the transport on leaving a run. Replay with a new transport and judge. The page owns the context and closes it when finished.

## Film and sound-off play

Feed the same judge explicit song times without starting a live transport. Keep a chronological list of `changes` with `{ ms: verdict.atMs, riders: count }` after applying each verdict. Keep `hits` as `{ ms, voice }` for any extra immediate strikes. In the story's soundtrack callback return `soundtrack(pack, { changes, hits }, fromMs, toMs)` from `mix.ts`. The default range covers the full song. Use the full history for an excerpt so a seek retains earlier player state and stroke tails. The result is a 48 kHz stereo PCM WAV data URL.

## Local recording

The query `?song=owner` selects the ignored `public/song/owner/` folder. Keep private files out of public builds. Place a mono or stereo 16-bit PCM WAV there and run `bun audio/analyse.ts public/song/owner/track.wav` to write adjacent `beats.json`. The analyser estimates a steady 60–200 BPM pulse. Review its grid and downbeat by ear. The file field names the track, gridMs lists matras from file start and optional halfMs adds subdivision times.

This sample `chart.json` has one entry in its chronological chart.

```json
{"startMs": 0, "chart": [{"ms": 4800, "lane": "left"}]}
```

The example assumes a grid mark within 10 ms of 4800 ms. Optional startMs trims the recording. Chart times and optional strokes are relative to this trim. Allow space between notes for the 110 ms windows. Omitting strokes generates the overlay from the chart. Explicit strokes must be sorted `{ ms, voice }` entries covering every cue exactly. The validator checks authored sound events and grid alignment. It does not infer musical intent or detect silence in a recording.
