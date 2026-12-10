class LumaTransitionClockProcessor extends AudioWorkletProcessor{
  constructor(){super();this.frameCounter=0;}
  process(){
    this.frameCounter+=128;
    if(this.frameCounter>=512){this.frameCounter=0;this.port.postMessage({audioTime:currentTime});}
    return true;
  }
}
registerProcessor('luma-transition-clock',LumaTransitionClockProcessor);
