// 浏览器只采集输入，不播放、不保存音频。
class Recorder extends AudioWorkletProcessor {
  constructor(){
    super();
    this.chunk=new Int16Array(1600);
    this.pos=0;
  }
  process(inputs){
    const input=inputs[0][0];
    if(input)for(const sample of input){
      this.chunk[this.pos++]=Math.round(Math.max(-1,Math.min(1,sample))*32767);
      if(this.pos===this.chunk.length){
        this.port.postMessage(this.chunk);
        this.pos=0;
      }
    }
    return true;
  }
}
registerProcessor('recorder',Recorder);
