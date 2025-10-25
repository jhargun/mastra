'use strict';

var stream = require('stream');
var voice = require('@mastra/core/voice');

// src/index.ts
var BosonVoice = class extends voice.MastraVoice {
  apiKey;
  baseUrl = "https://hackathon.boson.ai/v1";
  /**
   * Constructs an instance of BosonVoice with configuration for speech and listening.
   *
   * @param {Object} [config] - Configuration options for the BosonVoice instance.
   * @param {BosonConfig} [config.speechModel] - Configuration for the speech model, including model name and API key.
   * @param {string} [config.speaker] - The default speaker's voice to use for speech synthesis.
   * @throws {Error} - Throws an error if no API key is provided for either the speech or listening model.
   */
  constructor({
    speaker
    // }: { speechModel?: BosonConfig; listeningModel?: BosonConfig; speaker?: BosonVoiceId } = {}) {
  } = {}) {
    const defaultApiKey = process.env.BOSON_API_KEY;
    const defaultSpeechModel = {
      name: "higgs-audio-generation-Hackathon",
      apiKey: defaultApiKey
    };
    const defaultListeningModel = {
      name: "higgs-audio-understanding-Hackathon",
      apiKey: defaultApiKey
    };
    super({
      speechModel: defaultSpeechModel,
      listeningModel: defaultListeningModel,
      speaker: speaker ?? "belinda"
    });
    this.apiKey = defaultApiKey;
  }
  /**
   * Retrieves a list of available speakers for the speech model.
   *
   * @returns {Promise<Array<{ voiceId: OpenAIVoiceId }>>} - A promise that resolves to an array of objects,
   * each containing a `voiceId` representing an available speaker.
   * @throws {Error} - Throws an error if the speech model is not configured.
   */
  async getSpeakers() {
    if (!this.speechModel) {
      throw new Error("Speech model not configured");
    }
    return [
      { voiceId: "belinda" },
      { voiceId: "broom_salesman" },
      { voiceId: "chadwick" },
      { voiceId: "en_man" },
      { voiceId: "en_woman" },
      { voiceId: "mabel" },
      { voiceId: "vex" },
      { voiceId: "zh_man_sichuan" }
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
  async speak(input, options) {
    if (!this.apiKey) {
      throw new Error("Boson API key not configured");
    }
    if (typeof input !== "string") {
      const chunks = [];
      for await (const chunk of input) {
        if (typeof chunk === "string") {
          chunks.push(Buffer.from(chunk));
        } else {
          chunks.push(chunk);
        }
      }
      input = Buffer.concat(chunks).toString("utf-8");
    }
    if (input.trim().length === 0) {
      throw new Error("Input text is empty");
    }
    const voice = options?.speaker || this.speaker || "belinda";
    const audio = await this.traced(async () => {
      const res = await fetch(`${this.baseUrl}/audio/speech`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.speechModel?.name ?? "higgs-audio-generation-Hackathon",
          voice,
          input,
          response_format: "pcm"
        })
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Boson TTS request failed: ${res.status} ${res.statusText} ${errText}`);
      }
      const passThrough = new stream.PassThrough();
      const buffer = Buffer.from(await res.arrayBuffer());
      passThrough.end(buffer);
      return passThrough;
    }, "voice.boson.speak")();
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
  async listen(audioStream, options) {
    const apiKey = this.apiKey || this.listeningModel?.apiKey;
    if (!apiKey) {
      throw new Error("Boson API key not configured for listening (set BOSON_API_KEY or listeningModel.apiKey)");
    }
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const audioBuffer = Buffer.concat(chunks);
    const audioB64 = audioBuffer.toString("base64");
    const fileFormat = options?.filetype || "wav";
    const system = options?.systemPrompt ?? "Transcribe the audio.";
    const temperature = options?.temperature ?? 0;
    const maxTokens = options?.maxTokens ?? 256;
    return this.traced(async () => {
      const res = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: this.listeningModel?.name || "higgs-audio-understanding-Hackathon",
          messages: [
            { role: "system", content: system },
            {
              role: "user",
              content: [
                {
                  type: "input_audio",
                  input_audio: { data: audioB64, format: fileFormat }
                }
              ]
            }
          ],
          max_completion_tokens: maxTokens,
          temperature
        })
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`Boson STT request failed: ${res.status} ${res.statusText} ${errText}`);
      }
      const json = await res.json();
      const choice = json?.choices?.[0]?.message;
      if (!choice) {
        throw new Error("Invalid response from Boson STT");
      }
      const content = choice.content;
      if (typeof content === "string") return content;
      if (Array.isArray(content)) {
        const text = content.filter((part) => typeof part?.text === "string").map((part) => part.text).join(" ");
        if (text) return text;
      }
      if (typeof choice?.text === "string") return choice.text;
      if (typeof json?.choices?.[0]?.text === "string") return json.choices[0].text;
      throw new Error("No transcript text found in Boson STT response");
    }, "voice.boson.listen")();
  }
};

exports.BosonVoice = BosonVoice;
//# sourceMappingURL=index.cjs.map
//# sourceMappingURL=index.cjs.map