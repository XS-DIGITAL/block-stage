# Faceless Shorts Upgrade

This branch adds the first integration layer for the Faceless Shorts production system while preserving BlockStage's existing 3D scene editor, director, timeline, and export pipeline.

## Visual style registry

The six style definitions are available from `GET /api/faceless-shorts/styles`:

- `deep-dive` — cinematic 3D science/body explainers
- `night-file` — dark 3D mystery and case-file storytelling
- `inside-out` — flat 2D explainer language with x-ray cutaways
- `stick-story` — survival steps and stick-figure scenarios
- `paper-atlas` — cut-paper historical storytelling
- `tall-tale` — comedic cartoon characters in a sunny 3D world

## Narration provider order

`POST /api/tts/generate` uses this provider order:

1. **Groq Orpheus** — primary, when `GROQ_API_KEY` is configured.
2. **Cartesia Sonic 3.6** — first fallback, when one or more Cartesia keys are configured. It rotates through up to ten keys if a request fails, times out, or returns invalid/empty audio.
3. **AssemblyAI TTS** — final fallback, when `ASSEMBLYAI_API_KEY` is configured.

**xAI/Grok TTS is not used by this pipeline.** There is no Grok fallback.

Groq Orpheus supports the six voices Autumn, Diana, Hannah, Austin, Daniel and Troy. Long narration is split into safe-sized chunks and WAV chunks are joined before returning. Cartesia uses Sonic 3.6 and supports role-specific voice IDs. AssemblyAI uses its HTTP TTS endpoint and can also be configured with role-specific voice IDs.

## Server-side environment variables

Required only for providers you want enabled:

- `GROQ_API_KEY` — primary Orpheus provider.
- `CARTESIA_API_KEY_1` through `CARTESIA_API_KEY_10` — Cartesia key rotation.
- `CARTESIA_API_KEY` — legacy/single-key Cartesia configuration.
- `CARTESIA_MODEL_ID` — optional; defaults to `sonic-3.6`.
- `CARTESIA_VOICE_ID` — optional default voice; role-specific overrides use `CARTESIA_VOICE_ID_<ROLE>`.
- `ASSEMBLYAI_API_KEY` — AssemblyAI TTS fallback.
- `ASSEMBLYAI_TTS_URL` — optional endpoint override; defaults to the US endpoint.
- `ASSEMBLYAI_VOICE_ID` — optional default voice; role-specific overrides use `ASSEMBLYAI_VOICE_ID_<ROLE>`.

Keep all provider keys on the server. Never expose them to browser code.

## Architecture note

The uploaded skill includes independent local rendering projects, model downloads, and a headless Chrome + FFmpeg pipeline. Those components are not copied wholesale because BlockStage already has its own browser-based 3D renderer, timeline, audio engine, and export flow. The visual language is being adapted to that architecture rather than introducing a parallel renderer.
