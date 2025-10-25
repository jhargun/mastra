# @mastra/voice-boson

Boson AI Voice integration for Mastra providing Text-to-Speech (TTS) using the Higgs Audio Generation model.

## Installation

```bash
npm install @mastra/voice-boson
```

## Configuration

The module requires a Boson API key, which can be provided through environment variables or directly in the configuration:

```bash
BOSON_API_KEY=your_api_key
```

## Usage

```typescript
import { BosonVoice } from '@mastra/voice-boson';

// Create a Boson TTS-only voice
const voice = new BosonVoice({
  speechModel: {
    name: 'higgs-audio-generation-Hackathon',
    apiKey: process.env.BOSON_API_KEY,
  },
  speaker: 'belinda',
});

// List available voices
const speakers = await voice.getSpeakers();

// Generate speech (PCM 24kHz, s16le)
const audioStream = await voice.speak('Hello from Mastra x Boson!', {
  speaker: 'en_woman', // Optional: override default speaker
});

// Pipe the PCM stream to a file or player
```

### Speech-to-Text (STT)

Use the `higgs-audio-understanding-Hackathon` model via the OpenAI-compatible chat completions endpoint under the hood.

```typescript
import { createReadStream } from 'fs';

const sttVoice = new BosonVoice({
  listeningModel: {
    name: 'higgs-audio-understanding-Hackathon',
    apiKey: process.env.BOSON_API_KEY,
  },
});

const audio = createReadStream('./sample.wav');
const transcript = await sttVoice.listen(audio, { filetype: 'wav' });
console.log(transcript);
```

## Features

- High-quality Text-to-Speech synthesis
- Multiple voice options
- Natural and expressive speech output
- Fast processing times
- Output format: PCM (s16le, 24kHz)
- STT via `higgs-audio-understanding-Hackathon`

## Voice Options

Boson provides the following reference voices for simple generation:

- belinda
- broom_salesman
- chadwick
- en_man
- en_woman
- mabel
- vex
- zh_man_sichuan

Note: The simple generation endpoint currently returns raw PCM. If you need a WAV container, wrap the PCM with a 24kHz mono 16-bit WAV header before saving.
