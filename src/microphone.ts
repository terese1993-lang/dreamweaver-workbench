// Model and audio stay inside this browser. Only the model is reused between recordings.
let warm: Worker | undefined
type Callbacks = {
  status: (s: string) => void
  preview: (text: string) => void
  tick: (seconds: number, level: number) => void
  complete: (segments: string[]) => void
  failed: (why: string) => void
}
export class VoiceSession {
  private stream?: MediaStream
  private context?: AudioContext
  private capture?: AudioWorkletNode
  private worker?: Worker
  private clock = 0
  private timeout = 0
  private done = false
  private finishing = false
  private active = false
  private seconds = 0
  private level = 0
  constructor(private events: Callbacks) {}
  async start() {
    if (!isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.fail('请从本地启动脚本或 HTTPS 打开，并使用支持麦克风的浏览器。')
      return
    }
    try {
      const model = await fetch('./voice/model.int8.onnx', { method: 'HEAD' })
      if (this.done) return
      if (!model.ok || model.headers.get('Content-Type')?.includes('text/html')) {
        this.fail('未安装语音模型。请运行 npm run setup:voice 后重新构建，详见 README。')
        return
      }
      const context = (this.context = new AudioContext({ sampleRate: 16000 }))
      if (!context.audioWorklet) {
        this.fail('当前浏览器无法使用录音，请换用新版 Chrome 或 Edge。')
        return
      }
      const setup = Promise.all([context.resume(), context.audioWorklet.addModule('./voice/capture.js')])
      setup.catch(() => this.fail('录音组件加载失败，请检查静态文件是否完整。'))
      this.events.status('等待麦克风许可…')
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
        video: false,
      })
      if (this.done) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      this.stream = stream
      await setup
      if (this.done) return
      const worker = (this.worker =
        warm ?? new Worker(new URL('./recognize.worker.ts', import.meta.url), { type: 'module' }))
      warm = undefined
      const node = (this.capture = new AudioWorkletNode(context, 'local-voice', {
        channelCount: 1,
        channelCountMode: 'explicit',
        outputChannelCount: [1],
      }))
      this.events.status('正在听，载入本机模型…')
      this.timeout = window.setTimeout(
        () => this.fail('语音组件加载超时，请检查网络或本地文件后重试。'),
        90000,
      )
      worker.onerror = () => this.fail('识别组件未能启动，请重新加载页面再试。')
      worker.onmessage = ({ data }) => {
        if (this.done) return
        switch (data.kind) {
          case 'ready':
            if (!this.finishing) {
              clearTimeout(this.timeout)
              this.events.status('正在听…')
            }
            break
          case 'live':
            this.events.preview(data.segments.join(' '))
            break
          case 'silence':
            this.stop()
            break
          case 'result':
            worker.onmessage = worker.onerror = null
            warm = worker
            this.worker = undefined
            this.cancel()
            this.events.complete(data.segments)
            break
          case 'error':
            this.fail('本机模型载入或识别失败，请确认 voice 文件夹完整。')
            break
        }
      }
      worker.postMessage({ kind: 'start', base: new URL('./voice/', document.baseURI).href })
      node.port.onmessage = ({ data }: { data: Float32Array | null }) => {
        if (this.done) return
        if (!data) {
          worker.postMessage({ kind: 'finish' })
          this.releaseMic()
          return
        }
        this.level = Math.min(1, Math.sqrt(data.reduce((a, v) => a + v * v, 0) / data.length) * 9)
        this.events.tick(this.seconds, this.level)
        worker.postMessage({ kind: 'audio', pcm: data }, [data.buffer])
      }
      node.onprocessorerror = () => this.fail('麦克风处理失败，请重试。')
      stream.getAudioTracks()[0].onended = () => this.stop()
      context.createMediaStreamSource(stream).connect(node).connect(context.destination)
      this.active = true
      this.clock = window.setInterval(() => {
        this.events.tick(++this.seconds, this.level)
        if (this.seconds >= 300) this.stop()
      }, 1000)
    } catch (e) {
      const name = e instanceof DOMException ? e.name : ''
      this.fail(
        name === 'NotAllowedError'
          ? '麦克风权限未开启。请在地址栏的网站权限和系统设置中允许麦克风后重试。'
          : name === 'NotFoundError'
            ? '没有找到麦克风，请确认设备已连接。'
            : name === 'NotReadableError'
              ? '麦克风暂时不可用，请检查是否被占用。'
              : '无法开始录音，请检查浏览器和输入设备。',
      )
    }
  }
  private fail(why: string) {
    if (this.done) return
    this.cancel()
    this.events.failed(why)
  }
  private releaseMic() {
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = undefined
    this.capture?.disconnect()
    this.capture = undefined
    void this.context?.close().catch(() => {})
    this.context = undefined
  }
  stop() {
    if (this.finishing || this.done || !this.active) return
    this.finishing = true
    clearInterval(this.clock)
    clearTimeout(this.timeout)
    this.events.status('正在写入…')
    this.capture?.port.postMessage('flush')
    // If a backgrounded tab suspends its worklet, flush the chunks already received.
    window.setTimeout(() => {
      if (!this.done && this.capture) {
        this.capture.port.onmessage = null
        this.worker?.postMessage({ kind: 'finish' })
        this.releaseMic()
      }
    }, 350)
    this.timeout = window.setTimeout(() => this.fail('识别超时，请重试。'), 90000)
  }
  cancel() {
    this.done = true
    clearInterval(this.clock)
    clearTimeout(this.timeout)
    this.releaseMic()
    this.worker?.terminate()
    this.worker = undefined
  }
}
