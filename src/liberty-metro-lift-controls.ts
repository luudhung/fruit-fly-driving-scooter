import type {PlayerController} from './player-controller.ts';
import type {LibertyMetroRenderer} from './liberty-metro-renderer.ts';
/** Viewer-only lift controls; riding never edits a resident or the world save. */
export class LibertyMetroLiftControls{
 readonly root=document.createElement('section');
 private readonly title=document.createElement('div');
 private readonly up=document.createElement('button');
 private readonly down=document.createElement('button');
 constructor(private readonly metro:LibertyMetroRenderer,private readonly player:PlayerController){
  this.root.id='liberty-metro-lift';this.root.hidden=true;this.root.setAttribute('aria-label','Thang máy ga metro');
  const style=document.createElement('style');style.textContent='#liberty-metro-lift{position:fixed;z-index:26;left:50%;transform:translateX(-50%);bottom:max(26px,env(safe-area-inset-bottom));padding:10px;border:1px solid #7ea5ae;border-radius:12px;background:#142b35ed;color:#f4faf8;font:13px system-ui;text-align:center;max-width:240px}#liberty-metro-lift[hidden]{display:none}#liberty-metro-lift button{margin:7px 3px 0;border:0;border-radius:7px;padding:10px;background:#63c6c4;color:#10252e;font:inherit;touch-action:manipulation}#liberty-metro-lift button:disabled{opacity:.4}';
  this.up.textContent='↑';this.up.setAttribute('aria-label','Lên ga');this.down.textContent='↓';this.down.setAttribute('aria-label','Xuống');this.title.hidden=true;this.root.append(style,this.title,this.up,this.down);document.body.append(this.root);
  const ride=(descend:boolean)=>player.update(1/120,{forward:0,strafe:0,yaw:0,sprint:1,ascend:!descend,descend});
  this.up.onclick=()=>ride(false);this.down.onclick=()=>ride(true);
 }
 update(available:boolean){
  const p=this.player,lift=available?this.metro.lifts.find(l=>Math.hypot(p.x-l.x,p.z-l.z)<l.radius+.05):undefined;
  this.root.hidden=!lift;if(!lift)return;
  this.title.textContent='↕ '+lift.name;
  this.up.disabled=!lift.levels.some(y=>y>p.feet+.25);this.down.disabled=!lift.levels.some(y=>y<p.feet-.25);
  this.metro.syncLiftPassenger({x:p.x,y:p.feet,z:p.z});
 }
 dispose(){this.root.remove();}
}
