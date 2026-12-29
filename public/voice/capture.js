// Buffer 100 ms at a time on the audio thread. No audio is played back.
class LocalVoice extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buffer = new Float32Array(1600)
    this.used = 0
    this.ended = false
    this.port.onmessage = () => {
      this.ended = true
      if (this.used) this.port.postMessage(this.buffer.slice(0, this.used))
      this.port.postMessage(null)
    }
  }
  process(inputs) {
    if (this.ended) return false
    const channel = inputs[0]?.[0]
    if (channel)
      for (const x of channel) {
        this.buffer[this.used++] = x
        if (this.used === this.buffer.length) {
          this.port.postMessage(this.buffer)
          this.used = 0
        }
      }
    return true
  }
}
registerProcessor('local-voice', LocalVoice)
