# Faceless Shorts Upgrade

This branch adds the first integration layer for the Faceless Shorts production system while preserving BlockStage's existing 3D scene editor, director, timeline, and export pipeline.

## Visual style registry

The six style definitions are available from:

`GET /api/faceless-shorts/styles`

- `deep-dive` — cinematic 3D science/body explainers
- `night-file` — dark 3D mystery and case-file storytelling
- `inside-out` — flat 2D explainer language with x-ray cutaways
- `stick-story` — survival steps and stick-figure scenarios
- `paper-atlas` — cut-paper historical storytelling
- `tall-tale` — comedic cartoon characters in a sunny 3D world

The registry supplies direction, pacing ranges, caption guidance and sound guidance. It intentionally does not replace BlockStage's current renderer with six separate applications. Styles should be mapped onto the existing scene/actor/camera system and exported through the current video workflow.

## Narration provider order

The studio narration endpoint `POST /api/tts/generate` now uses:

1. **Groq Orpheus** when `GROQ_API_KEY` is configured.
2. **Existing xAI Grok TTS** when Orpheus is unavailable or not configured and `XAI_API_KEY` (or `GROK_API_KEY`) is configured.

Orpheus uses `canopylabs/orpheus-v1-english`, supports the six documented English voices (Autumn, Diana, Hannah, Austin, Daniel and Troy), and accepts vocal direction tags. Its input limit is 200 characters, so narration is split at sentence/word boundaries and WAV chunks are joined into one valid WAV stream before being returned.

Existing BlockStage voice-role IDs are mapped to Orpheus voices so current character casting remains compatible. The Grok provider remains available as a fallback.

## Environment

Configure one or both server-side secrets:

- `GROQ_API_KEY` — preferred Orpheus narration.
- `XAI_API_KEY` or `GROK_API_KEY` — fallback to the existing Grok TTS integration.

Never expose these keys to browser code.

## Scope note

The uploaded skill includes independent local rendering projects, Kokoro/Whisper model downloads, and a headless Chrome + FFmpeg pipeline. Those components are not copied wholesale because BlockStage already has its own browser-based Three.js renderer, timeline, audio engine, and export flow. The visual language is being adapted to that architecture rather than introducing a parallel renderer that would fragment projects.
