import { micWatch } from './micWatch'
import { fromPcm, toPcm } from './pcm'

const MIC = `registerProcessor('mic', class extends AudioWorkletProcessor {
  chunk = []
  size = 0
  process([input]) {
    if (input[0]) {
      this.chunk.push(input[0].slice())
      this.size += input[0].length
      if (this.size >= sampleRate / 25) {
        const all = new Float32Array(this.size)
        this.chunk.reduce((at, part) => (all.set(part, at), at + part.length), 0)
        this.port.postMessage(all, [all.buffer])
        this.chunk = []
        this.size = 0
      }
    }
    return true
  }
})`

/** Newer iPhones let a page say it records and plays at once; elsewhere this does nothing. */
function audioSession(type: 'auto' | 'play-and-record') {
  const session = (navigator as { audioSession?: { type: string } }).audioSession
  if (session) session.type = type
}

/** Microphone in and the model's voice out. `listen` starts sending, 40ms at a time. */
export async function openAudio() {
  // made and woken before anything is awaited, while the tap on the call button still counts (iPhone asks for that)
  audioSession('play-and-record')
  let context = new AudioContext()
  void context.resume().catch(() => undefined)
  const openMic = () =>
    navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  let stream = await openMic().catch((e: unknown) => {
    void context.close()
    audioSession('auto')
    throw e
  })
  const playing = new Set<AudioBufferSourceNode>()
  let next = 0
  let closed = false
  // loaded while the call is still connecting, so the microphone starts the moment it opens
  const url = URL.createObjectURL(new Blob([MIC], { type: 'text/javascript' }))
  const loaded = context.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url))
  loaded.catch(() => undefined) // reported by `listen`

  const wake = () => {
    if (!closed && context.state !== 'running') void context.resume().catch(() => undefined)
  }

  const watch = micWatch()
  let deliver: ((pcm: string, peak: number) => void) | null = null
  let dead = false
  let reopening = false
  // both ends are kept: a browser may drop a node nothing points to, and the microphone goes silent
  let unplug = () => {}

  const take = (samples: Float32Array) => {
    const peak = samples.reduce((top, v) => Math.max(top, Math.abs(v)), 0)
    watch.piece(peak)
    deliver?.(toPcm(samples, context.sampleRate), peak)
  }

  /** `simple`: the older way of reading the microphone, for a phone where the newer one gives nothing */
  function plug(simple: boolean) {
    const source = context.createMediaStreamSource(stream)
    let node: AudioNode
    if (simple) {
      const old = context.createScriptProcessor(2048, 1, 1)
      old.onaudioprocess = (e) => take(e.inputBuffer.getChannelData(0).slice())
      node = old
    } else {
      const worklet = new AudioWorkletNode(context, 'mic')
      worklet.port.onmessage = (e: MessageEvent<Float32Array>) => take(e.data)
      node = worklet
    }
    source.connect(node)
    node.connect(context.destination) // it plays nothing; connected so the browser keeps running it
    unplug = () => {
      if (node instanceof AudioWorkletNode) node.port.onmessage = null
      else (node as ScriptProcessorNode).onaudioprocess = null
      source.disconnect()
      node.disconnect()
    }
    watch.opened()
  }

  /**
   * Closes the microphone and opens it again, without ending the call. The audio engine is made again too, after the
   * microphone: an iPhone can leave an older engine saying it runs while nothing goes through it.
   */
  async function reopen() {
    reopening = true
    try {
      unplug()
      stream.getTracks().forEach((t) => t.stop())
      const fresh = await openMic()
      if (closed) return fresh.getTracks().forEach((t) => t.stop())
      stream = fresh
      void context.close()
      context = new AudioContext()
      playing.clear()
      next = 0
      await context.resume()
      if (!closed) plug(true)
    } catch {
      watch.opened() // the next look tries again, until the tries run out
    } finally {
      reopening = false
    }
  }

  return {
    /** The engine's state; a stopped one is woken again, and a silent microphone is opened again. */
    check() {
      wake()
      if (!closed && !reopening) {
        const step = watch.next()
        if (step === 'reopen') void reopen()
        dead = step === 'dead'
      }
      return context.state as string
    },
    /** The microphone gave nothing even after being opened again. */
    isDead: () => dead,
    /** A short technical line for a screenshot: where the sound stopped. */
    describe() {
      const track = stream.getAudioTracks()[0]
      const mic = track ? `${track.readyState}${track.muted ? ' muted' : ''}` : 'none'
      return `engine ${context.state} ${context.sampleRate} t=${context.currentTime.toFixed(1)} · mic ${mic}`
    },
    async listen(send: (pcm: string, peak: number) => void) {
      await loaded
      await context.resume()
      if (closed) return
      deliver = send
      plug(false)
    },
    play(data: string) {
      const samples = fromPcm(data)
      if (closed || !samples.length) return
      const buffer = context.createBuffer(1, samples.length, 24_000)
      buffer.copyToChannel(samples, 0)
      const source = context.createBufferSource()
      source.buffer = buffer
      source.connect(context.destination)
      source.onended = () => playing.delete(source)
      next = Math.max(next, context.currentTime)
      source.start(next)
      next += buffer.duration
      playing.add(source)
    },
    /** The person spoke over the model: stop its voice at once. */
    hush() {
      playing.forEach((s) => s.stop())
      playing.clear()
      next = 0
    },
    close() {
      if (closed) return
      closed = true
      stream.getTracks().forEach((t) => t.stop())
      void context.close()
      audioSession('auto')
    },
  }
}
