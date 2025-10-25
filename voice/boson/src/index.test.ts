import { PassThrough } from 'stream';
import { describe, expect, it } from 'vitest';
import { BosonVoice } from './index.js';

describe('BosonVoice (unit)', () => {
  it('requires BOSON_API_KEY (or explicit apiKey) for construction', () => {
    const original = process.env.BOSON_API_KEY;
    delete (process.env as any).BOSON_API_KEY;
    expect(() => new BosonVoice()).toThrowError(/BOSON_API_KEY|Boson API key/);
    if (original) process.env.BOSON_API_KEY = original;
  });

  it('lists supported speakers', async () => {
    const voice = new BosonVoice({ speechModel: { apiKey: 'test', name: 'higgs-audio-generation-Hackathon' } });
    const speakers = await voice.getSpeakers();
    expect(speakers.map(s => s.voiceId)).toEqual([
      'belinda',
      'broom_salesman',
      'chadwick',
      'en_man',
      'en_woman',
      'mabel',
      'vex',
      'zh_man_sichuan',
    ]);
  });

  it('getListener indicates enabled when listening API key is configured', async () => {
    const voice = new BosonVoice({ listeningModel: { apiKey: 'test' } });
    const listener = await voice.getListener();
    expect(listener.enabled).toBe(true);
  });

  it('listen requires API key when called', async () => {
    const original = process.env.BOSON_API_KEY;
    delete (process.env as any).BOSON_API_KEY;
    const voice = new BosonVoice({ speechModel: { apiKey: 'only-speech' } });
    const s = new PassThrough();
    s.end(Buffer.from('dummy'));
    await expect(voice.listen(s)).rejects.toThrow(/listening/);
    if (original) process.env.BOSON_API_KEY = original;
  });
});
