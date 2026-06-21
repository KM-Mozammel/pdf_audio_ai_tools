# Implementation Plan - Music AI DAW & Vocal Alignment System

This plan outlines the design and implementation details to upgrade the basic PDF/Audio extraction pipeline into a fully-featured, premium, FL Studio-like **Music AI Engine & DAW System**.

## User Review Required

> [!IMPORTANT]
> The DAW UI will be built as a single-page web app in the existing Flask server templates (`templates/index.html` and `static/css/style.css`), powered by a custom Web Audio API synthesizer engine and a canvas particle/frequency visualizer.
>
> We will use `librosa` on the Flask backend to perform actual audio intelligence (beat tracking, vocal onset detection, and zero-crossing speech segment analysis) to align text lyrics to the audio.

> [!NOTE]
> For the "Auto music generation from text", we will implement a rules-based procedural generative music engine in Python. It parses text prompts (for mood, tempo, scale, density) and generates a multi-track MIDI-like song arrangement (Kick, Snare, Hi-hat, Bass, Chords, Melody). The client-side Web Audio API synthesizer will then load this project into the piano roll and play it back in real-time, giving the user a fully interactive, editable AI-generated track.

---

## Proposed Changes

### Backend Components

#### [NEW] [music_generation_service.py](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/services/music_generation_service.py)
A service that parses text prompts to generate procedural song arrangements.
- **Prompt parsing**: Regex/keyword matching for BPM, scale (Major vs Minor), energy (density of notes), and style (lo-fi, techno, synthwave, ambient, hip-hop).
- **Structure Generator**: Generates 4-bar or 8-bar loop arrangements for:
  - Drum patterns (Kick, Snare, Hi-Hat, Clap sequence).
  - Chord progression (4 chords, e.g., i-VI-III-VII for minor, I-V-vi-IV for major).
  - Bassline (roots of chords, rhythm matching the kick).
  - Lead melody (notes selected from the scale that dance over the chords).
- Returns a structured JSON project structure that the frontend DAW can parse and load into the Playlist, Step Sequencer, and Piano Roll.

#### [NEW] [generation_routes.py](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/routes/generation_routes.py)
Exposes the endpoint `/api/generate-music` (POST), which accepts a JSON payload with `prompt` and returns the generated song project.

#### [MODIFY] [server.py](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/server.py)
- Register the new `generation_routes` blueprint at `/api`.

#### [MODIFY] [alignment_service.py](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/services/alignment_service.py)
Enhance the alignment engine to perform actual AI-driven vocal/beat alignment rather than dummy linear spacing.
- Accept an optional audio file path.
- Load audio using `librosa`.
- Extract **onset strength envelope** and **zero-crossing rate (ZCR)**.
- Identify voiced/speech parts (high energy, moderate-high ZCR) and beats (onset peaks).
- Segment the text into individual words, and perform a dynamic distribution algorithm:
  - Find all vocal onset peaks (likely syllables or word starts).
  - Snap the start/end timestamps of words to these peak frames.
  - Return `{ word, start, end, confidence }` timestamps.

#### [MODIFY] [align_routes.py](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/routes/align_routes.py)
- Update `/api/align` to accept an optional `audio_filename` parameter to let users align lyrics directly to their uploaded vocal track.

---

### Frontend Components (DAW-style UI)

#### [MODIFY] [index.html](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/templates/index.html)
A complete replacement of the basic layout with a premium FL Studio-style interface:
- **Upper Menu/Transport Bar**: play, pause, stop, BPM display, time count, master volume, and metronome indicator.
- **Layout Panels**:
  - **Left Sidebar**: AI Assistant panel (PDF text extraction, Lyrics input box, text-to-music prompt box).
  - **Center Area**:
    - **Multitrack Playlist**: Track names (Audio, Drums, Synth Bass, Chord Synth, Lead Melody) with mute/solo buttons, volume knobs, and visual blocks.
    - **Step Sequencer Grid**: A grid of buttons (16 steps) for 4 percussion tracks (Kick, Snare, Hi-hat, Clap).
    - **Piano Roll Editor**: Interactive note grid with virtual piano keys for editing synth melodies and chords.
  - **Right Visualizer Panel**:
    - Real-time Web Audio Canvas visualizer (multiple modes: circular bar pump, frequency grid, lyrics particle rain).
    - TikTok-style auto-caption overlay display.
  - **Bottom Panel**: Mixer & FX Console. 4 channels (Master, Drums, Bass, Synth) with vertical sliders, VU volume meters, and effect knobs (Reverb, Delay, Distortion, Filter).

#### [MODIFY] [style.css](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/static/css/style.css)
A custom style sheet implementing a dark-studio glassmorphic aesthetic:
- Color palette: Slate-black backgrounds (`#0d0e12`), dark grey panels (`#181a20`), subtle borders (`#2d313c`), and neon-accent elements (FL Orange `#ff6b00`, Synth Cyan `#00f3ff`, LED Green `#00ff66`).
- Responsive flexbox and grid layouts.
- Custom sliders, buttons, LED knobs, and scrollbars.
- Keyframe animations for bouncing TikTok captions and pulse glows.

#### [NEW] [daw_engine.js](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/static/js/daw_engine.js)
The Web Audio API synthesis and scheduling engine.
- Initialize `AudioContext` and configure node routing:
  - Instrument Nodes -> Channel Gain Nodes -> FX Nodes (Delay, Reverb, Lowpass) -> Master Gain -> AnalyserNode -> Destination.
- Built-in Synthesizers:
  - **Kick Synth**: Sine wave sweep with pitch decay.
  - **Snare/Hi-hat Synth**: White noise buffer with highpass filter.
  - **Synth Lead**: Sawtooth oscillators with a resonant filter.
  - **Synth Bass**: Square/triangle sub-oscillators.
- Playback Scheduler:
  - Uses `requestAnimationFrame` + `AudioContext.currentTime` scheduling lookahead to play notes precisely in time.
  - Keeps tracks in sync regardless of tab focus.

#### [NEW] [daw_ui.js](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/static/js/daw_ui.js)
Coordinates UI interactions, canvas drawings, and event handlers:
- Render and update playlist clips, step sequencer buttons, and piano roll grids.
- Handle mouse clicks on grids to add/remove notes.
- Map sliders to gain and filter parameters.
- Canvas animation loops for:
  - Live Audio Spectrum (FFT bars).
  - Circular Oscilloscope (pumps on bass beats).
  - TikTok-style caption rendering: overlays words in sync with the current playhead, animating them to scale up, shake, or glow when active.

#### [MODIFY] [pdf.js](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/static/js/pdf.js), [audio.js](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/static/js/audio.js), [align.js](file:///d:/Projects/AntigravityAiIntregration/pdf_audio_ai_tools/static/js/align.js)
- Update code to feed extracted data (extracted PDF text, uploaded audio, or alignment timestamps) directly into the DAW Engine and UI.

---

## Verification Plan

### Automated Tests
- We will start the Flask server and run verification scripts or use the Chrome DevTools browser subagent to interactively verify the application.

### Manual Verification
- Deploy and open the DAW in the browser.
- **Test PDF Extraction**: Upload a PDF, confirm the text appears in the DAW lyrics editor.
- **Test Auto-Music Prompt**: Type "chill ambient pads with slow techno drums", hit generate, and confirm it programs the step sequencer and piano roll and plays audio.
- **Test Beat/Vocal Alignment**: Upload an audio file and hit align lyrics, play the audio, and verify the TikTok-style lyrics highlight exactly when sound/beats occur.
- **Test Waveform/Canvas Visualizer**: Verify that the canvas draws beautiful neon graphs and pulses in response to playback.
- **Test DAW controls**: Move mixer faders, change BPM, toggle mute/solo, and draw notes manually on the piano roll.
