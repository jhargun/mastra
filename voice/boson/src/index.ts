import { PassThrough } from 'stream';

import { MastraVoice } from '@mastra/core/voice';

type BosonVoiceId =
  | 'belinda'
  | 'broom_salesman'
  | 'chadwick'
  | 'en_man'
  | 'en_woman'
  | 'mabel'
  | 'vex'
  | 'zh_man_sichuan';

// TODO: Consider adding other model here?
type BosonModel = 'higgs-audio-generation-Hackathon';

export interface BosonConfig {
  name?: BosonModel;
  apiKey?: string;
}

// export interface OpenAIVoiceConfig {
//   speech?: {
//     model: 'tts-1' | 'tts-1-hd';
//     apiKey?: string;
//     speaker?: OpenAIVoiceId;
//   };
//   listening?: {
//     model: 'whisper-1';
//     apiKey?: string;
//   };
// }

// export class OpenAIVoice extends MastraVoice {
//   speechClient?: OpenAI;
//   listeningClient?: OpenAI;

export class BosonVoice extends MastraVoice {
  private apiKey?: string;
  private baseUrl = 'https://hackathon.boson.ai/v1';

  /**
   * Constructs an instance of BosonVoice with configuration for speech and listening.
   *
   * @param {Object} [config] - Configuration options for the BosonVoice instance.
   * @param {BosonConfig} [config.speechModel] - Configuration for the speech model, including model name and API key.
   * @param {string} [config.speaker] - The default speaker's voice to use for speech synthesis.
   * @throws {Error} - Throws an error if no API key is provided for either the speech or listening model.
   */
  constructor({
    speaker,
    // }: { speechModel?: BosonConfig; listeningModel?: BosonConfig; speaker?: BosonVoiceId } = {}) {
  }: { speechModel?: BosonConfig; listeningModel?: BosonConfig; speaker?: string } = {}) {
    const defaultApiKey = process.env.BOSON_API_KEY;
    const defaultSpeechModel = {
      name: 'higgs-audio-generation-Hackathon' as const,
      apiKey: defaultApiKey,
    };
    const defaultListeningModel = {
      name: 'higgs-audio-understanding-Hackathon' as const,
      apiKey: defaultApiKey,
    };

    super({
      speechModel: defaultSpeechModel,
      listeningModel: defaultListeningModel,
      speaker: (speaker ?? 'belinda') as string,
    });

    // TODO: Make API key configurable
    this.apiKey = defaultApiKey;
  }

  /**
   * Retrieves a list of available speakers for the speech model.
   *
   * @returns {Promise<Array<{ voiceId: OpenAIVoiceId }>>} - A promise that resolves to an array of objects,
   * each containing a `voiceId` representing an available speaker.
   * @throws {Error} - Throws an error if the speech model is not configured.
   */
  async getSpeakers(): Promise<Array<{ voiceId: BosonVoiceId }>> {
    if (!this.speechModel) {
      throw new Error('Speech model not configured');
    }

    return [
      { voiceId: 'belinda' },
      { voiceId: 'broom_salesman' },
      { voiceId: 'chadwick' },
      { voiceId: 'en_man' },
      { voiceId: 'en_woman' },
      { voiceId: 'mabel' },
      { voiceId: 'vex' },
      { voiceId: 'zh_man_sichuan' },
    ];
  }

  /**
   * Converts text or audio input into speech using the configured speech model.
   *
   * @param {string | NodeJS.ReadableStream} input - The text or audio stream to be converted into speech.
   * @param {Object} [options] - Optional parameters for the speech synthesis.
   * @param {string} [options.speaker] - The speaker's voice to use for the speech synthesis.
   * @param {number} [options.speed] - The speed at which the speech should be synthesized.
   * @returns {Promise<NodeJS.ReadableStream>} - A promise that resolves to a readable stream of the synthesized audio.
   * @throws {Error} - Throws an error if the speech model is not configured or if the input text is empty.
   */
  async speak(
    input: string | NodeJS.ReadableStream,
    options?: {
      speaker?: BosonVoiceId;
      // Boson simple generation currently supports PCM output only
      responseFormat?: 'pcm';
      [key: string]: any;
    },
  ): Promise<NodeJS.ReadableStream> {
    if (!this.apiKey) {
      throw new Error('Boson API key not configured');
    }

    // Normalize input to string
    if (typeof input !== 'string') {
      const chunks: Buffer[] = [];
      for await (const chunk of input) {
        if (typeof chunk === 'string') {
          chunks.push(Buffer.from(chunk));
        } else {
          chunks.push(chunk);
        }
      }
      input = Buffer.concat(chunks).toString('utf-8');
    }

    if (input.trim().length === 0) {
      throw new Error('Input text is empty');
    }

    const voice = (options?.speaker || (this.speaker as BosonVoiceId) || 'belinda') as BosonVoiceId;

    const audio = await this.traced(async () => {
      const res = await fetch(`${this.baseUrl}/audio/speech`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify({
          model: (this.speechModel?.name as BosonModel) ?? 'higgs-audio-generation-Hackathon',
          voice,
          input,
          response_format: 'pcm',
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Boson TTS request failed: ${res.status} ${res.statusText} ${errText}`);
      }

      const passThrough = new PassThrough();
      const buffer = Buffer.from(await res.arrayBuffer());
      passThrough.end(buffer);
      return passThrough;
    }, 'voice.boson.speak')();

    return audio;
  }

  /**
   * Checks if listening capabilities are enabled.
   *
   * @returns {Promise<{ enabled: boolean }>}
   */
  async getListener() {
    const enabled = Boolean(this.listeningModel?.apiKey || this.apiKey);
    return { enabled };
  }

  /**
   * Transcribes audio from a given stream using the configured listening model.
   *
   * @param {NodeJS.ReadableStream} audioStream - The audio stream to be transcribed.
   * @param {Object} [options] - Optional parameters for the transcription.
   * @param {string} [options.filetype] - The file type of the audio stream.
   *                                      Supported types include 'mp3', 'mp4', 'mpeg', 'mpga', 'm4a', 'wav', 'webm'.
   * @returns {Promise<string>} - A promise that resolves to the transcribed text.
   * @throws {Error} - Throws an error if the listening model is not configured.
   */
  async listen(
    audioStream: NodeJS.ReadableStream,
    options?: {
      filetype?: 'mp3' | 'wav' | 'm4a' | 'mp4' | 'webm' | 'ogg';
      systemPrompt?: string;
      temperature?: number;
      maxTokens?: number;
    },
  ): Promise<string> {
    const apiKey = this.apiKey || this.listeningModel?.apiKey;
    if (!apiKey) {
      throw new Error('Boson API key not configured for listening (set BOSON_API_KEY or listeningModel.apiKey)');
    }

    // Buffer the input stream
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      // if (typeof chunk === 'string') {
      //   chunks.push(Buffer.from(chunk));
      // } else {
      //   chunks.push(chunk);
      // }
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const audioBuffer = Buffer.concat(chunks);

    const audioB64 = audioBuffer.toString('base64');
    const fileFormat = options?.filetype || 'wav';
    const system = options?.systemPrompt ?? 'Transcribe the audio.';
    const temperature = options?.temperature ?? 0.0;
    const maxTokens = options?.maxTokens ?? 256;

    return this.traced(async () => {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: (this.listeningModel?.name as string) || 'higgs-audio-understanding-Hackathon',
          messages: [
            { role: 'system', content: system },
            {
              role: 'user',
              content: [
                {
                  type: 'input_audio',
                  input_audio: { data: audioB64, format: fileFormat },
                },
              ],
            },
          ],
          max_completion_tokens: maxTokens,
          temperature,
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Boson STT request failed: ${res.status} ${res.statusText} ${errText}`);
      }

      const json = (await res.json()) as any;
      // Try to extract text from OpenAI-style response
      const choice = json?.choices?.[0]?.message;
      if (!choice) {
        throw new Error('Invalid response from Boson STT');
      }

      const content = choice.content;
      if (typeof content === 'string') return content;
      if (Array.isArray(content)) {
        // concatenate any text parts
        const text = content
          .filter((part: any) => typeof part?.text === 'string')
          .map((part: any) => part.text)
          .join(' ');
        if (text) return text;
      }

      // Fallbacks
      if (typeof choice?.text === 'string') return choice.text;
      if (typeof json?.choices?.[0]?.text === 'string') return json.choices[0].text;

      throw new Error('No transcript text found in Boson STT response');
    }, 'voice.boson.listen')();
  }
}
