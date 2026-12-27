// Isolate the native recognizer from the loopback server and game.
import sherpa from 'sherpa-onnx-node';

const [, , model, clip] = process.argv;
const extractor = new sherpa.SpeakerEmbeddingExtractor({ model, numThreads: 2, provider: 'cpu' });
const { samples, sampleRate } = sherpa.readWave(clip);
const pcm =
  sampleRate === 16000 ? samples : new sherpa.LinearResampler(sampleRate, 16000).flush(samples);
const stream = extractor.createStream();
stream.acceptWaveform({ samples: pcm, sampleRate: 16000 });
stream.inputFinished();
if (!extractor.isReady(stream)) throw new Error('Insufficient speech for speaker comparison.');
const values = extractor.compute(stream);
if (!values.length || !values.every(Number.isFinite)) throw new Error('Invalid speaker embedding.');
process.stdout.write(JSON.stringify([...values]));
