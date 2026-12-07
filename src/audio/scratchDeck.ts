const SCRATCH_SAMPLE_RATE = 32000;

export const SCRATCH_SECONDS_PER_WIDTH = 1.8;

export class ScratchDeck {
  private generation = 0;
  private request: AbortController | null = null;
  private source: string | AudioBuffer | null = null;
  private pcm: Int16Array[] | null = null;
  private context: AudioContext | null = null;
  private input: AudioNode | null = null;
  private node: AudioWorkletNode | null = null;
  private module: Promise<void> | null = null;
  private ready = false;

  public get isReady(): boolean {
    return this.ready;
  }

  public load(source: string | AudioBuffer | null): void {
    if (source === this.source) return;
    this.resetTrack();
    this.source = source;
    if (!source) return;
    const generation = this.generation;
    const controller = new AbortController();
    this.request = controller;
    void (async () => {
      const buffer = typeof source === 'string'
        ? await new OfflineAudioContext(2, 1, SCRATCH_SAMPLE_RATE).decodeAudioData(
            await (async () => {
              const response = await fetch(source, {signal:controller.signal});
              if (!response.ok) throw new Error('Scratch audio unavailable');
              return response.arrayBuffer();
            })()
          )
        : source;
      if (generation !== this.generation) return;
      const length = Math.max(1, Math.floor(buffer.duration * SCRATCH_SAMPLE_RATE));
      const ratio = buffer.sampleRate / SCRATCH_SAMPLE_RATE;
      const channels = [];
      for (let c=0;c<Math.min(2,buffer.numberOfChannels);c++) {
        const input = buffer.getChannelData(c);
        const pcm = new Int16Array(length);
        for (let i=0;i<length;i++) {
          const frame = Math.min(input.length-1,i*ratio);
          const j = Math.floor(frame), mix = frame-j;
          const sample = input[j]*(1-mix)+input[Math.min(j+1,input.length-1)]*mix;
          pcm[i] = Math.round(Math.max(-1,Math.min(32767/32768,sample))*32768);
        }
        channels.push(pcm);
      }
      this.pcm = channels;
      this.install();
    })().catch(() => {});
  }

  public connect(context: AudioContext, input: AudioNode): void {
    if (context !== this.context) {
      this.context = context;
      this.input = input;
      this.module = null;
      this.ready = false;
      this.node?.disconnect();
      this.node = null;
    }
    if (!context.audioWorklet || !this.input) return;
    if (!this.module) {
      this.module = context.audioWorklet.addModule('/scratch-worklet.js');
      void this.module.catch(() => {});
    }
    this.install();
  }

  private install(): void {
    const context = this.context, input = this.input, generation = this.generation;
    if (!context || !input || !this.module || !this.pcm || this.node) return;
    void this.module.then(() => {
      if (generation !== this.generation || context !== this.context || !this.pcm || this.node) return;
      const node = new AudioWorkletNode(context,'pettroglyfium-scratch',{
        numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]
      });
      this.node = node;
      node.port.onmessage = ({data}) => {
        if (this.node === node && data.type === 'ready') this.ready = true;
      };
      node.onprocessorerror = () => {
        if (this.node === node) this.ready = false;
      };
      node.connect(input);
      const channels = this.pcm;
      this.pcm = null;
      node.port.postMessage({type:'load',rate:SCRATCH_SAMPLE_RATE,channels},channels.map(c=>c.buffer as ArrayBuffer));
    }).catch(() => {});
  }

  public start(seconds: number): boolean {
    if (!this.ready || !this.node) return false;
    this.node.port.postMessage({type:'start',seconds});
    return true;
  }

  public move(seconds: number, interval: number): void {
    this.node?.port.postMessage({type:'move',seconds,interval});
  }

  public stop(): void {
    this.node?.port.postMessage({type:'stop'});
  }

  private resetTrack(): void {
    this.generation++;
    this.request?.abort();
    this.request = null;
    this.ready = false;
    this.pcm = null;
    this.node?.disconnect();
    this.node?.port.close();
    this.node = null;
  }

  public dispose(): void {
    this.resetTrack();
    this.source = null;
    this.context = null;
    this.input = null;
    this.module = null;
  }
}
