// Run Sherpa's synchronous WASM inference away from Flutter's UI thread.
let engine;

self.onmessage = async ({data: message}) => {
  const {id, type} = message;
  try {
    if (type === 'open') {
      const base = message.sherpaBase;
      const runtime = message.runtimeBase;
      importScripts(runtime + 'sherpa-onnx-wasm-web.js', base + 'sherpa-onnx-tts.js');
      const response = await fetch(runtime + 'sherpa-onnx-wasm-web.wasm');
      if (!response.ok) throw new Error('WASM download failed: ' + response.status);
      const wasmBinary = new Uint8Array(await response.arrayBuffer());
      const Module = await SherpaOnnx({
        wasmBinary,
        locateFile: name => runtime + name,
        mainScriptUrlOrBlob: runtime + 'sherpa-onnx-wasm-web.js',
      });
      const dir = '/supertonic';
      Module.FS.mkdir(dir);
      for (const [name, bytes] of Object.entries(message.files)) {
        Module.FS.writeFile(dir + '/' + name, bytes);
      }
      engine = createOfflineTts(Module, {
        model: {
          numThreads: message.threads,
          provider: 'cpu',
          supertonic: {
            durationPredictor: dir + '/duration_predictor.int8.onnx',
            textEncoder: dir + '/text_encoder.int8.onnx',
            vectorEstimator: dir + '/vector_estimator.int8.onnx',
            vocoder: dir + '/vocoder.int8.onnx',
            ttsJson: dir + '/tts.json',
            unicodeIndexer: dir + '/unicode_indexer.bin',
            voiceStyle: dir + '/voice.bin',
          },
        },
      });
      self.postMessage({id});
    } else if (type === 'generate') {
      if (!engine) throw new Error('TTS engine is not initialized');
      const audio = engine.generateWithConfig(message.text, {
        sid: message.sid, speed: 1, numSteps: message.steps,
        extra: {lang: message.language},
      });
      self.postMessage({id, samples: audio.samples, sampleRate: audio.sampleRate},
                       [audio.samples.buffer]);
    } else if (type === 'close') {
      engine?.free();
      engine = null;
      self.postMessage({id});
    }
  } catch (error) {
    self.postMessage({id, error: String(error?.stack || error)});
  }
};
