// Runs only while the owner is dictating. No audio is ever routed to
// the output buffer. Close is bounded even if the panel thread is busy.
class DraftInput extends AudioWorkletProcessor {
  constructor(){
    super();
    this.data=new Int16Array(2048);this.n=0;this.used=0;
    this.port.onmessage=()=>{this.flush();this.port.postMessage('done');this.used=240000;};
  }
  flush(){
    if(!this.n)return;
    const chunk=this.data.slice(0,this.n);
    this.port.postMessage(chunk,[chunk.buffer]);this.n=0;
  }
  process(inputs){
    if(this.used>=240000)return false;
    const track=inputs[0][0];
    if(!track)return true;
    for(const x of track){
      this.data[this.n++]=Math.round(Math.max(-1,Math.min(1,x))*32767);
      if(this.n===this.data.length)this.flush();
      if(++this.used===240000){this.flush();this.port.postMessage('done');return false;}
    }
    return true;
  }
}
registerProcessor('draft-input',DraftInput);
