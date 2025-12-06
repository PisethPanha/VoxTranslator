export const VoiceName = {
  Kore: 'Kore',
  Puck: 'Puck',
  Fenrir: 'Fenrir',
  Zephyr: 'Zephyr',
  Charon: 'Charon'
};

export const AVAILABLE_VOICES = [
  { name: VoiceName.Puck, label: 'Puck (Neutral, Soft, Male)', gender: 'Male' },
  { name: VoiceName.Kore, label: 'Kore (Calm, Clear, Female)', gender: 'Female' },
  { name: VoiceName.Fenrir, label: 'Fenrir (Deep, Authoritative, Male)', gender: 'Male' },
  { name: VoiceName.Zephyr, label: 'Zephyr (Warm, Friendly, Female)', gender: 'Female' },
  { name: VoiceName.Charon, label: 'Charon (Steady, Narrative, Male)', gender: 'Male' },
];

export const DEFAULT_SINGLE_PROMPT = "The quick brown fox jumps over the lazy dog. Gemini TTS brings text to life with remarkable clarity.";

export const DEFAULT_MULTI_PROMPT = `TTS the following conversation between Speaker A and Speaker B:

Speaker A: Have you heard the new Gemini voices?
Speaker B: Yes, they sound incredibly natural!
Speaker A: I know, right? It's amazing how far technology has come.`;

export const DEFAULT_MULTI_PROMPT_3 = `TTS the following conversation between Speaker A, Speaker B, and Speaker C:

Speaker A: What do you think about the new project timeline?
Speaker B: I think it's ambitious, but we can make it work.
Speaker C: I agree with B, but we need to prioritize the core features first.
Speaker A: Good point. Let's sync up on priorities tomorrow.`;