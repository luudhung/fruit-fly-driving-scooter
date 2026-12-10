export type RenderBudgetSample={fps:number;p95FrameMs:number;cpuMs:number;gpuMs:number|null;loading:boolean;now:number};
/** Change quality slowly, using measured work rather than a display's refresh cap. */
export class AdaptiveRenderBudget{
 resolutionScale=1;
 detailScale=1;
 private nextAt=0;
 private healthy=0;
 readonly targetFps:number;
 private minimumResolution:number;
 constructor(targetFps=70,minimumResolution=.65){this.targetFps=targetFps;this.minimumResolution=minimumResolution;}
 sample(value:RenderBudgetSample){
  if(value.loading||value.now<this.nextAt||!Number.isFinite(value.cpuMs)||value.cpuMs<0)return null;
  this.nextAt=value.now+3000;
  const budget=1000/this.targetFps,work=Math.max(value.cpuMs,value.gpuMs??0);
  // 60 Hz displays cannot show 70 fps. A capped frame interval is not GPU load.
  const overloaded=work>budget*1.12||value.p95FrameMs>33&&work>budget*.85;
  const comfortable=work<budget*.72&&value.p95FrameMs<25;
  const before=[this.resolutionScale,this.detailScale];
  if(overloaded){
   this.healthy=0;
   if(value.gpuMs!==null&&value.gpuMs>value.cpuMs*.85)this.resolutionScale=Math.max(this.minimumResolution,Math.round((this.resolutionScale-.075)*1000)/1000);
   this.detailScale=Math.max(.55,Math.round((this.detailScale-.075)*1000)/1000);
  }else if(comfortable){
   if(++this.healthy>=4){this.healthy=0;this.resolutionScale=Math.min(1,Math.round((this.resolutionScale+.025)*1000)/1000);this.detailScale=Math.min(1,Math.round((this.detailScale+.025)*1000)/1000);}
  }else this.healthy=0;
  return before[0]!==this.resolutionScale||before[1]!==this.detailScale?{resolutionScale:this.resolutionScale,detailScale:this.detailScale}:null;
 }
}
