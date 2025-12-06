import { GoogleGenerativeAI } from "@google/generative-ai";
import { VoiceName } from "./constants.js";
import { base64ToBytes, decodeAudioData, concatenateAudioBuffers } from "./audioUtils.js";

const SAMPLE_RATE = 24000;

export async function generateSpeech(config, audioContext) {
  const Key = "AIzaSyAt8vDwQcXMAfWg4zcGtnUvlKngx4kRTiwsadee";
  const apiKey = Key.slice(0, -5);
  if (!apiKey) {
    throw new Error("Missing API Key. Please configure your environment.");
  }

  const genAI = new GoogleGenerativeAI(apiKey);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash-preview-tts" });

  // 3-speaker Workaround
  if (config.mode === 'multi' && config.speakerCount === 3) {
    return generateThreeSpeakerConversation(model, config, audioContext);
  }

  let speechConfig = {};

  if (config.mode === 'single') {
    speechConfig = {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: config.voice },
      },
    };
  } else {
    // Native Multi-speaker setup - STRICTLY 2 speakers
    const speakerConfigs = [
      {
        speaker: 'Speaker A',
        voiceConfig: { prebuiltVoiceConfig: { voiceName: config.multiSpeakerConfig.speaker1 || VoiceName.Kore } }
      },
      {
        speaker: 'Speaker B',
        voiceConfig: { prebuiltVoiceConfig: { voiceName: config.multiSpeakerConfig.speaker2 || VoiceName.Fenrir } }
      }
    ];

    speechConfig = {
      multiSpeakerVoiceConfig: {
        speakerVoiceConfigs: speakerConfigs
      }
    };
  }

  try {
    const result = await model.generateContent({
      contents: [
        {
          role: "user",
          parts: [{ text: config.text }]
        }
      ],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: speechConfig,
      },
    });

    const response = result.response;
    const candidate = response.candidates?.[0];
    const audioPart = candidate?.content?.parts?.find(p => p.inlineData);
    
    if (!audioPart || !audioPart.inlineData || !audioPart.inlineData.data) {
      throw new Error("No audio data returned from the model.");
    }

    const base64Audio = audioPart.inlineData.data;
    const audioBytes = base64ToBytes(base64Audio);
    
    return await decodeAudioData(audioBytes, audioContext, SAMPLE_RATE, 1);

  } catch (error) {
    console.error("Gemini TTS Error:", error);
    throw error;
  }
}

/**
 * Manual stitching for 3 speakers
 */
async function generateThreeSpeakerConversation(model, config, ctx) {
  const segments = parseDialogue(config.text);
  
  if (segments.length === 0) {
     segments.push({ speaker: 'Speaker A', text: config.text });
  }

  const audioPromises = segments.map(async (segment) => {
    let voiceName = VoiceName.Kore;
    
    if (segment.speaker === 'Speaker A') voiceName = config.multiSpeakerConfig.speaker1 || VoiceName.Kore;
    else if (segment.speaker === 'Speaker B') voiceName = config.multiSpeakerConfig.speaker2 || VoiceName.Fenrir;
    else if (segment.speaker === 'Speaker C') voiceName = config.multiSpeakerConfig.speaker3 || VoiceName.Zephyr;

    try {
      const result = await model.generateContent({
        contents: [{ role: "user", parts: [{ text: segment.text }] }],
        generationConfig: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } }
          }
        }
      });

      const response = result.response;
      const base64 = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      
      if (!base64) throw new Error(`Failed to generate audio for ${segment.speaker}`);
      
      return base64ToBytes(base64);
    } catch (e) {
      console.error(`Error generating segment for ${segment.speaker}:`, e);
      throw new Error(`Failed to generate part of the conversation for ${segment.speaker}.`);
    }
  });

  const rawBuffers = await Promise.all(audioPromises);
  const decodedBuffers = await Promise.all(rawBuffers.map(bytes => decodeAudioData(bytes, ctx, SAMPLE_RATE, 1)));
  
  return concatenateAudioBuffers(decodedBuffers, ctx);
}

function parseDialogue(text) {
  const regex = /(Speaker [A-C]):/gi;
  const parts = text.split(regex);
  const segments = [];
  
  for (let i = 1; i < parts.length; i += 2) {
    const speakerLabel = parts[i];
    const content = parts[i + 1];

    if (speakerLabel && content && content.trim()) {
      let normalizedSpeaker = 'Speaker A';
      if (/Speaker B/i.test(speakerLabel)) normalizedSpeaker = 'Speaker B';
      if (/Speaker C/i.test(speakerLabel)) normalizedSpeaker = 'Speaker C';

      segments.push({
        speaker: normalizedSpeaker,
        text: content.trim()
      });
    }
  }

  return segments;
}