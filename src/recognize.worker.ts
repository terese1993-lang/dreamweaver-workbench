import { createOnlineRecognizer, initASRModule, OnlineRecognizerTypes } from '@sherpaw/asr'

async function loadModel(base: string) {
  async function get(file: string) {
    const r = await fetch(new URL(file, base))
    if (!r.ok) throw Error('缺少语音模型文件')
    return new Uint8Array(await r.arrayBuffer())
  }
  const [module, model, tokens] = await Promise.all([
    initASRModule(),
    get('model.int8.onnx'),
    get('tokens.txt'),
  ])
  module.FS_createDataFile('/', 'encoder.onnx', model, true, false, true)
  module.FS_createDataFile('/', 'tokens.txt', tokens, true, false, true)
  const engine = createOnlineRecognizer(module, {
    type: OnlineRecognizerTypes.Zipformer2CTC,
    modelConfig: { debug: 0 },
    rule2MinTrailingSilence: 0.8,
    rule3MinUtteranceLength: 40,
  })
  if (!engine.handle) throw Error('模型初始化失败')
  return engine
}
type Engine = Awaited<ReturnType<typeof loadModel>>
let engine: Engine, stream: ReturnType<Engine['createStream']> | undefined
let segments: string[] = [],
  queue = Promise.resolve(),
  stopped = false
let sampleCount = 0,
  quiet = 0,
  peak = 0
function decode(pcm: Float32Array, final: boolean) {
  if (!stream || stopped) return
  stream.acceptWaveform(16000, pcm)
  if (final) stream.inputFinished()
  let changed = false
  while (engine.isReady(stream)) {
    engine.decode(stream)
    changed = true
  }
  if (!changed && !final) return
  const result = engine.getResult(stream).text as string
  const text = result.trim()
  const endpoint = engine.isEndpoint(stream)
  if (endpoint || final) {
    if (text) segments.push(text)
    if (!final) engine.reset(stream)
  }
  const current = endpoint || final || !text ? segments : [...segments, text]
  self.postMessage({ kind: final ? 'result' : 'live', segments: current })
  if (final) {
    stream.free()
    stream = undefined
    stopped = true
  }
}
type Incoming = { kind: 'start'; base: string } | { kind: 'audio'; pcm: Float32Array } | { kind: 'finish' }
self.onmessage = ({ data }: { data: Incoming }) => {
  queue = queue
    .then(async () => {
      if (data.kind === 'start') {
        engine ??= await loadModel(data.base)
        stream = engine.createStream()
        if (!stream.handle) throw Error()
        segments = []
        sampleCount = quiet = peak = 0
        stopped = false
        self.postMessage({ kind: 'ready' })
      } else if (data.kind === 'finish') {
        decode(new Float32Array(20000), true)
      } else if (!stopped && stream) {
        const pcm = data.pcm
        sampleCount += pcm.length
        const rms = Math.sqrt(pcm.reduce((sum, v) => sum + v * v, 0) / pcm.length)
        peak = Math.max(peak * 0.992, rms)
        quiet = rms < Math.max(0.004, peak * 0.075) ? quiet + pcm.length : 0
        decode(pcm, false)
        if ((segments.length && quiet >= 48000) || (sampleCount >= 192000 && quiet >= 160000))
          self.postMessage({ kind: 'silence' })
      }
    })
    .catch(() => {
      stopped = true
      self.postMessage({ kind: 'error' })
    })
}
