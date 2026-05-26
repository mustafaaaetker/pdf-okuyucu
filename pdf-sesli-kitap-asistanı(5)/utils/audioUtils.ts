/**
 * Utility functions for audio manipulation in the browser.
 */

/**
 * Concat/Merge multiple AudioBuffers into a single continuous AudioBuffer.
 */
export function mergeAudioBuffers(buffers: AudioBuffer[], ctx: AudioContext): AudioBuffer {
  if (buffers.length === 0) {
    throw new Error("No audio buffers to merge.");
  }
  
  const totalLength = buffers.reduce((acc, buf) => acc + buf.length, 0);
  const numChannels = buffers[0].numberOfChannels;
  const sampleRate = buffers[0].sampleRate;
  
  const mergedBuffer = ctx.createBuffer(numChannels, totalLength, sampleRate);
  
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = mergedBuffer.getChannelData(channel);
    let offset = 0;
    for (const buf of buffers) {
      channelData.set(buf.getChannelData(channel), offset);
      offset += buf.length;
    }
  }
  
  return mergedBuffer;
}

/**
 * Encodes an AudioBuffer into a downloadable standard 16-bit PCM WAV Blob.
 */
export function bufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const bitsPerSample = 16;
  
  let interleavedSamples: Int16Array;
  if (numChannels === 1) {
    interleavedSamples = floatTo16BitPCM(buffer.getChannelData(0));
  } else {
    interleavedSamples = interleave(buffer.getChannelData(0), buffer.getChannelData(1));
  }
  
  return createWavBlob(interleavedSamples, numChannels, sampleRate, bitsPerSample);
}

function floatTo16BitPCM(output: Float32Array): Int16Array {
  const result = new Int16Array(output.length);
  for (let i = 0; i < output.length; i++) {
    let s = Math.max(-1, Math.min(1, output[i]));
    result[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return result;
}

function interleave(inputL: Float32Array, inputR: Float32Array): Int16Array {
  const length = inputL.length + inputR.length;
  const result = new Int16Array(length);
  let index = 0;
  let inputIndex = 0;
  while (index < length) {
    let sL = Math.max(-1, Math.min(1, inputL[inputIndex]));
    result[index++] = sL < 0 ? sL * 0x8000 : sL * 0x7FFF;
    let sR = Math.max(-1, Math.min(1, inputR[inputIndex]));
    result[index++] = sR < 0 ? sR * 0x8000 : sR * 0x7FFF;
    inputIndex++;
  }
  return result;
}

function createWavBlob(samples: Int16Array, numChannels: number, sampleRate: number, bitDepth: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  
  /* RIFF identifier */
  writeString(view, 0, 'RIFF');
  /* file length */
  view.setUint32(4, 36 + samples.length * 2, true);
  /* RIFF type */
  writeString(view, 8, 'WAVE');
  /* format chunk identifier */
  writeString(view, 12, 'fmt ');
  /* format chunk length */
  view.setUint32(16, 16, true);
  /* sample format (raw PCM = 1) */
  view.setUint16(20, 1, true);
  /* channel count */
  view.setUint16(22, numChannels, true);
  /* sample rate */
  view.setUint32(24, sampleRate, true);
  /* byte rate (sample rate * block align) */
  view.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true);
  /* block align (channel count * bytes per sample) */
  view.setUint16(32, numChannels * (bitDepth / 8), true);
  /* bits per sample */
  view.setUint16(34, bitDepth, true);
  /* data chunk identifier */
  writeString(view, 36, 'data');
  /* data chunk size */
  view.setUint32(40, samples.length * 2, true);
  
  // Write the actual 16-bit PCM amplitude values
  for (let i = 0; i < samples.length; i++) {
    view.setInt16(44 + i * 2, samples[i], true);
  }
  
  return new Blob([view], { type: 'audio/wav' });
}

function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

/**
 * Triggers a browser level download of an AudioBuffer as WAV.
 */
export function downloadAudioBufferAsWav(buffer: AudioBuffer, filename: string) {
  try {
    const wavBlob = bufferToWav(buffer);
    const url = URL.createObjectURL(wavBlob);
    const audioDownloadLink = document.createElement('a');
    audioDownloadLink.href = url;
    audioDownloadLink.download = filename;
    document.body.appendChild(audioDownloadLink);
    audioDownloadLink.click();
    document.body.removeChild(audioDownloadLink);
    URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Could not trigger WAV download:", error);
    alert("Ses dosyası indirilirken bir hata oluştu: " + (error as Error).message);
  }
}
