class VoxelMic extends AudioWorkletProcessor{
 constructor(){super();this.buf=new Float32Array(2048);this.n=0}
 process(ins){const a=ins[0]?.[0];if(a)for(const sample of a){this.buf[this.n++]=sample;if(this.n===this.buf.length){const b=this.buf;this.port.postMessage(b,[b.buffer]);this.buf=new Float32Array(2048);this.n=0}}return true}
}
registerProcessor('voxel-mic',VoxelMic);
