class PettroglyfiumScratchProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.channels = [];
    this.rate = sampleRate;
    this.position = 0;
    this.target = 0;
    this.remaining = 0;
    this.active = false;
    this.gain = 0;
    this.port.onmessage = ({data}) => {
      if (data.type === 'load') {
        this.channels = data.channels;
        this.rate = data.rate;
        this.active = false;
        this.remaining = 0;
        this.gain = 0;
        this.port.postMessage({type:'ready'});
      } else if (data.type === 'start') {
        this.position = this.target = this.limit(data.seconds * this.rate);
        this.remaining = 0;
        this.active = true;
        this.gain = 0;
      } else if (data.type === 'move' && this.active) {
        this.target = this.limit(data.seconds * this.rate);
        this.remaining = Math.max(1, Math.round(sampleRate * Math.max(.008, Math.min(.035, data.interval))));
      } else if (data.type === 'stop') {
        this.active = false;
        this.remaining = 0;
      }
    };
  }

  limit(frame) {
    return Math.max(0, Math.min((this.channels[0]?.length ?? 1)-1, frame));
  }

  process(_inputs, outputs) {
    const output = outputs[0];
    if (!this.channels.length || !output.length) return true;
    const length = this.channels[0].length;
    const ramp = 1 / Math.max(1, sampleRate * .003);
    for (let i = 0; i < output[0].length; i++) {
      const moving = this.active && this.remaining > 0 && Math.abs(this.target-this.position) > 1e-7;
      if (moving) {
        this.position += (this.target-this.position)/this.remaining;
        this.remaining--;
        if (!this.remaining) this.position = this.target;
      }
      this.gain = moving ? Math.min(1,this.gain+ramp) : Math.max(0,this.gain-ramp);
      const index = Math.min(length-1, Math.floor(this.position));
      const next = Math.min(length-1,index+1);
      const mix = this.position-index;
      for (let c=0;c<output.length;c++) {
        const samples=this.channels[c] ?? this.channels[0];
        output[c][i] = ((samples[index]*(1-mix)+samples[next]*mix)/32768)*this.gain;
      }
    }
    return true;
  }
}
registerProcessor('pettroglyfium-scratch', PettroglyfiumScratchProcessor);
