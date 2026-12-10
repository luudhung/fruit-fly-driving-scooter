import * as THREE from 'three';
import {libertyTaxiTargetAvailable} from './liberty-city-services.ts';
import {LOCATIONS} from '../worker/city-map.mjs';
import type {PlayerCar} from './player-car.ts';
import type {LocalCitySession} from './local-city-session.ts';
import type {LibertyCityView} from './liberty-city-view.ts';
import type {LibertyPerson,LibertyPosition,LibertyEntrance,LibertyTaxiRide} from './liberty-life-projection.ts';
type Job={personId:string;name:string;pickup:LibertyPosition;destination:LibertyEntrance;ride:LibertyTaxiRide;phase:'pickup'|'dropoff'};
const metres=(a:LibertyPosition,b:LibertyPosition)=>Math.hypot(a.x-b.x,a.z-b.z);
export class LibertyTaxiController{
 readonly root=document.createElement('section');
 private readonly canvas=document.createElement('canvas');
 private readonly toggle=document.createElement('button');
 private readonly mapButton=document.createElement('button');
 private readonly action=document.createElement('button');
 private readonly status=document.createElement('div');
 private readonly instruction=document.createElement('div');
 private readonly routeLine:THREE.Line;
 private readonly targetMarker:THREE.Mesh;
 private readonly mapImage=new Image();
 private driverId:string;
 private enabled=false;
 private busy=false;
 private large=false;
 private job:Job|null=null;
 private route:LibertyPosition[]=[];
 private lastSearch=-Infinity;
 private lastDraw=-Infinity;
 private lastReroute=-Infinity;
 private cash=0;
 private lastObserverPosition={x:0,y:0,z:0};
 private trips=0;
 private mapBounds={xmin:0,xmax:1,zmin:0,zmax:1};
 private lastPoseSave=-Infinity;
 private readonly onKey=(e:KeyboardEvent)=>{if(e.code==='KeyM'&&!/input|textarea|select/i.test((e.target as HTMLElement)?.tagName)){e.preventDefault();this.setLarge(!this.large);}};
 constructor(private readonly options:{view:LibertyCityView;scene:THREE.Scene;car:PlayerCar;city:LocalCitySession;people:()=>readonly LibertyPerson[];drive:()=>boolean;manifestURL:string;focusResident?:(id:string)=>void}){
  this.driverId=crypto.randomUUID();try{this.driverId=localStorage.getItem('liberty-taxi-driver')||this.driverId;localStorage.setItem('liberty-taxi-driver',this.driverId);}catch{}
  this.root.id='liberty-taxi';this.root.setAttribute('aria-label','Taxi và bản đồ thành phố');
  const style=document.createElement('style');style.textContent=`#liberty-taxi{position:fixed;left:14px;bottom:14px;z-index:25;width:260px;max-width:calc(100vw - 28px);background:#101d29ed;color:#eff4ef;border:1px solid #53616b80;border-radius:14px;padding:10px;font:12px system-ui;box-shadow:0 3px 18px #0006}#liberty-taxi button{border:0;border-radius:8px;padding:9px 10px;background:#31444e;color:#f7fcf8;font:inherit;cursor:pointer}#liberty-taxi button[aria-pressed=true]{background:#d9ad35;color:#111}#liberty-taxi canvas{width:100%;height:auto;aspect-ratio:1.25;display:block;margin:8px 0;border-radius:9px;cursor:pointer}#liberty-taxi .taxi-top{display:flex;gap:7px;justify-content:space-between}#liberty-taxi .taxi-status{margin:7px 0;line-height:1.5}#liberty-taxi .taxi-guidance{font-weight:650;margin:5px 0;color:#e9ce7c}#liberty-taxi .taxi-action{width:100%;background:#e1b749;color:#162025}#liberty-taxi.map-open{inset:8vh 7vw auto;width:86vw;max-width:none;max-height:85vh;box-sizing:border-box}#liberty-taxi.map-open canvas{height:65vh;aspect-ratio:auto}#liberty-taxi.map-open .taxi-action{max-width:300px}@media(max-width:980px),(any-pointer:coarse){#liberty-taxi{width:206px;top:calc(var(--toolbar-bottom,120px) + 8px);bottom:auto;left:auto;right:max(10px,env(safe-area-inset-right));padding:8px}#liberty-taxi canvas{max-height:150px}#liberty-taxi .taxi-status{font-size:11px}#liberty-taxi.map-open{inset:9vh 3vw auto;width:94vw}#liberty-taxi.map-open canvas{height:60vh;max-height:none}}`;
  this.root.append(style);const top=document.createElement('div');top.className='taxi-top';this.toggle.textContent='🚕 Nhận khách';this.toggle.setAttribute('aria-pressed','false');this.mapButton.textContent='Bản đồ · M';top.append(this.toggle,this.mapButton);this.status.className='taxi-status';this.status.textContent='Khám phá thành phố · chọn điểm trên bản đồ để dẫn đường';this.instruction.className='taxi-guidance';this.action.className='taxi-action';this.action.hidden=true;this.canvas.width=640;this.canvas.height=512;this.canvas.setAttribute('aria-label','Bản đồ GTA4 và tuyến chỉ đường');this.root.append(top,this.canvas,this.status,this.instruction,this.action);const residents=document.createElement('button');residents.textContent='👀 Cư dân gần nhất';residents.style.cssText='width:100%;padding:6px;font-size:11px';residents.onclick=()=>{const id=options.view.life?.nearestResident(options.car.active?this.pose():this.lastObserverPosition);if(id)options.focusResident?.(id);else this.status.textContent='Đang chờ cư dân ngoài đường · dữ liệu sẽ cập nhật khi thành phố kết nối';};this.root.append(residents);document.body.append(this.root);
  this.toggle.onclick=()=>void this.setEnabled(!this.enabled);this.mapButton.onclick=()=>this.setLarge(!this.large);this.canvas.onclick=e=>{if(!this.large){this.setLarge(true);return;}if(this.job)return;const r=this.canvas.getBoundingClientRect(),b=this.mapBounds;const x=b.xmin+(e.clientX-r.left)/r.width*(b.xmax-b.xmin),z=b.zmin+(e.clientY-r.top)/r.height*(b.zmax-b.zmin);const floor=options.view.map.groundHeight(x,z,200);if(floor!==null)void this.navigate({x,y:floor,z});};
  this.action.onclick=()=>void this.performAction();addEventListener('keydown',this.onKey);
  this.routeLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xb490ff,depthTest:true,depthWrite:false,transparent:true,opacity:.86}));this.routeLine.renderOrder=8;this.routeLine.frustumCulled=false;options.scene.add(this.routeLine);
  this.targetMarker=new THREE.Mesh(new THREE.CylinderGeometry(2.8,2.8,.08,24),new THREE.MeshBasicMaterial({color:0xf5c84a,transparent:true,opacity:.7,depthWrite:false}));this.targetMarker.visible=false;options.scene.add(this.targetMarker);
  const asset=options.view.manifest?.cartography;if(asset)this.mapImage.src=new URL(asset.url,options.manifestURL).href;
 }
 private destinationName(id:string){return LOCATIONS.find(p=>p.id===id)?.name||(/home|house|apt|residen/i.test(id)?'Nhà riêng':'Điểm hẹn trong thành phố');}
 private pose():LibertyPosition{return{x:this.options.car.x,y:this.options.car.ground,z:this.options.car.z};}
 private setLarge(open:boolean){this.large=open;this.root.classList.toggle('map-open',open);this.mapButton.textContent=open?'Đóng bản đồ · M':'Bản đồ · M';this.canvas.width=open?1400:640;this.canvas.height=open?850:512;this.lastDraw=-Infinity;}
 private async setEnabled(value:boolean){
  if(!value&&this.job){const job=this.job;const receipt=await this.options.city.taxi({action:'cancel',driverId:this.driverId,personId:job.personId,rideId:job.ride.rideId});if(!receipt.ok){this.status.textContent='Chưa hủy được chuyến. Chờ kết nối mô phỏng rồi thử lại.';return;}this.options.view.life?.confirmArrival(job.personId,{id:'taxi-drop-'+job.ride.rideId,...this.pose()});this.job=null;this.setRoute([]);}
  if(value&&!this.options.city.active){this.status.textContent='Đang chờ mô phỏng cư dân kết nối để nhận khách thật.';return;}
  if(value&&!this.options.drive()){this.status.textContent='Chưa thể vào xe ở vị trí này.';return;}
  this.enabled=value;this.toggle.setAttribute('aria-pressed',String(value));this.toggle.textContent=value?'🚕 Ngừng nhận khách':'🚕 Nhận khách';this.action.hidden=true;
  if(value){const receipt=await this.options.city.taxi({action:'account',driverId:this.driverId});if(receipt.ok){this.cash=receipt.account.cash;this.trips=receipt.account.trips;}this.lastSearch=-Infinity;this.status.textContent='Đang tìm khách có hành trình phù hợp…';const person=this.options.people().find(p=>p.playerTaxi?.driverId===this.driverId);if(person?.playerTaxi){const ride=person.playerTaxi,entrance=this.options.view.life?.entranceFor(ride.targetLocationId,person);this.job={personId:person.id,name:person.name||person.id,pickup:ride.pickup,destination:{id:entrance?.id||ride.targetLocationId,...ride.destination},ride,phase:ride.status==='aboard'?'dropoff':'pickup'};try{const saved=JSON.parse(localStorage.getItem('liberty-taxi-pose')||'null');if(saved?.driverId===this.driverId){const ground=this.options.view.map.groundHeight(saved.x,saved.z,saved.y+1);if(ground!==null&&Math.abs(ground-saved.y)<1){this.options.car.x=saved.x;this.options.car.z=saved.z;this.options.car.ground=ground;this.options.car.heading=saved.heading;}}}catch{}const path=await this.path(this.pose(),this.job.phase==='pickup'?this.job.pickup:this.job.destination);this.setRoute(path);this.status.textContent=`Tiếp tục chuyến của ${this.job.name}`;}}else this.status.textContent='Đã ngừng nhận khách · bản đồ vẫn sử dụng được.';
 }
 private async path(from:LibertyPosition,to:LibertyPosition){
  const started=performance.now();while(performance.now()-started<15000){const p=this.options.view.route(from,to,'car'),state=this.options.view.routeStatus(from,to,'car');if(p.length>1)return p;if(state==='unreachable'||state==='failed')return[];await new Promise(resolve=>setTimeout(resolve,150));}return[];
 }
 private async findJob(){
  if(this.busy||!this.enabled||this.job)return;this.busy=true;this.lastSearch=performance.now();
  try{
   const origin=this.pose(),life=this.options.view.life;if(!life)return;
   const choices=this.options.people().filter(p=>p.alive!==false&&p.traveling&&!p.indoors&&!p.onPlane&&!p.onTrain&&!p.playerTaxi&&p.transitMode!=='car'&&Number(p.money)>5&&p.targetLocationId&&p.targetLocationId!==p.currentLocationId&&libertyTaxiTargetAvailable(p.targetLocationId,LOCATIONS.find(l=>l.id===p.targetLocationId)?.name||'',this.options.view.services?.bindings)).map(p=>({person:p,pose:life.projected(p.id)})).filter(p=>p.pose?.visible).sort((a,b)=>metres(origin,a.pose!)-metres(origin,b.pose!)).slice(0,7);
   for(const {person,pose}of choices){if(!this.enabled)return;const destination=life.entranceFor(person.targetLocationId!,person);if(!destination||!pose||metres(pose,destination)<30)continue;const pickup={x:pose.x,y:pose.y,z:pose.z},toPickup=await this.path(origin,pickup);if(toPickup.length<2)continue;const toDestination=await this.path(pickup,destination);if(toDestination.length<2)continue;
    const receipt=await this.options.city.taxi({action:'reserve',driverId:this.driverId,personId:person.id,rideId:crypto.randomUUID(),pickup:{x:life.projected(person.id)?.x??pickup.x,y:life.projected(person.id)?.y??pickup.y,z:life.projected(person.id)?.z??pickup.z},destination,targetLocationId:person.targetLocationId});if(!receipt.ok)continue;
    this.job={personId:person.id,name:receipt.name,pickup:receipt.ride.pickup,destination,ride:receipt.ride,phase:'pickup'};this.setRoute(toPickup);this.status.textContent=`Đón ${receipt.name} · đến ${this.destinationName(person.targetLocationId!)} · ${receipt.ride.fare.toFixed(2)} H$`;return;
   }
   this.status.textContent=`Đang chờ khách có đường đi phù hợp · ${this.trips} chuyến · ${this.cash.toFixed(2)} H$`;
  }finally{this.busy=false;}
 }
 private setRoute(points:LibertyPosition[]){this.route=points;const old=this.routeLine.geometry;this.routeLine.geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p.x,p.y+.14,p.z)));old.dispose();this.routeLine.visible=points.length>1;const target=points.at(-1);this.targetMarker.visible=Boolean(target);if(target)this.targetMarker.position.set(target.x,target.y+.12,target.z);}
 private async navigate(target:LibertyPosition){if(this.busy)return;this.busy=true;this.status.textContent='Đang tìm đường…';try{const route=await this.path(this.pose(),target);this.setRoute(route);this.status.textContent=route.length?'Đã chọn điểm đến':'Không có tuyến xe hợp lệ đến điểm này.';}finally{this.busy=false;}}
 private async performAction(){
  const job=this.job;if(!job||this.busy||Math.abs(this.options.car.speed)>.7)return;this.busy=true;
  try{const receipt=await this.options.city.taxi({action:job.phase==='pickup'?'board':'finish',driverId:this.driverId,personId:job.personId,rideId:job.ride.rideId,position:this.pose()});
   if(!receipt.ok){this.status.textContent='Cần dừng sát điểm đón/trả khách, đúng tầng đường.';return;}
   if(job.phase==='pickup'){job.phase='dropoff';const route=await this.path(this.pose(),job.destination);this.setRoute(route);this.status.textContent=`Đang chở ${job.name} · tới ${this.destinationName(job.ride.targetLocationId)}`;}
   else{this.cash=receipt.account.cash;this.trips=receipt.account.trips;this.options.view.life?.confirmArrival(job.personId,job.destination);this.status.textContent=`Hoàn thành chuyến · +${receipt.fare.toFixed(2)} H$ · tổng ${this.cash.toFixed(2)} H$`;this.job=null;this.setRoute([]);this.lastSearch=performance.now()+5000;}
  }finally{this.busy=false;this.action.hidden=true;}
 }
 update(now:number,position:LibertyPosition,heading:number){
  this.lastObserverPosition=position;
  if(this.job&&now-this.lastPoseSave>3000){this.lastPoseSave=now;try{localStorage.setItem('liberty-taxi-pose',JSON.stringify({...this.pose(),driverId:this.driverId,heading:this.options.car.heading}));}catch{}}
  if(this.large&&this.options.car.active)this.options.car.speed=0;
  this.options.view.life?.setTaxiPose(this.driverId,this.pose());
  if(this.enabled&&!this.job&&!this.busy&&now-this.lastSearch>8000)void this.findJob();
  const target=this.job?(this.job.phase==='pickup'?this.job.pickup:this.job.destination):this.route.at(-1);
  if(target){const d=metres(position,target),near=d<(this.job?.phase==='pickup'?10:12)&&Math.abs(position.y-target.y)<3;this.action.hidden=!this.job||!near;this.action.textContent=Math.abs(this.options.car.speed)>.7?'Dừng xe để đón/trả khách':this.job?.phase==='pickup'?'Đón khách lên xe':'Trả khách · hoàn thành chuyến';
   let best=0,error=Infinity;for(let i=0;i<this.route.length;i++){const p=this.route[i],d=Math.hypot(p.x-position.x,p.z-position.z)+Math.abs(p.y-position.y)*4;if(d<error){error=d;best=i;}}
   let remaining=metres(position,this.route[best]||target);for(let i=best+1;i<this.route.length;i++)remaining+=metres(this.route[i-1],this.route[i]);let turn='Đi thẳng';let turnDistance=0;
   for(let i=best+2;i<this.route.length;i++){const a=this.route[i-2],b=this.route[i-1],c=this.route[i],ax=b.x-a.x,az=b.z-a.z,bx=c.x-b.x,bz=c.z-b.z;turnDistance+=Math.hypot(ax,az);if(turnDistance<8)continue;const angle=Math.atan2(ax*bz-az*bx,ax*bx+az*bz);if(Math.abs(angle)>.45){turn=angle<0?'Rẽ phải':'Rẽ trái';break;}if(turnDistance>120)break;}
   this.instruction.textContent=near?'Đã tới điểm dừng':`${turn}${turn==='Đi thẳng'?'':` sau ${Math.round(turnDistance)} m`} · còn ${remaining>1000?(remaining/1000).toFixed(1)+' km':Math.round(remaining)+' m'}`;
   if(error>20&&!this.busy&&now-this.lastReroute>3500){this.lastReroute=now;this.busy=true;void this.path(this.pose(),target).then(p=>{if(p.length)this.setRoute(p);}).finally(()=>{this.busy=false;});}
  }else this.instruction.textContent='M · bản đồ lớn';
  if(now-this.lastDraw>250){this.draw(position,heading);this.lastDraw=now;}
 }
 private draw(position:LibertyPosition,heading:number){
  const rect=this.canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio,1.5),width=Math.max(1,Math.round(rect.width*ratio)),height=Math.max(1,Math.round(rect.height*ratio));if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}const ctx=this.canvas.getContext('2d')!,w=this.canvas.width,h=this.canvas.height,b=this.options.view.manifest!.cartography?.bounds||this.options.view.manifest!.bounds;ctx.fillStyle='#192b37';ctx.fillRect(0,0,w,h);
  const aspect=w/h,cx=this.large?(b.min[0]+b.max[0])/2:position.x,cz=this.large?(b.min[2]+b.max[2])/2:position.z,worldWidth=this.large?Math.max(b.max[0]-b.min[0],(b.max[2]-b.min[2])*aspect):660,worldHeight=worldWidth/aspect,xmin=cx-worldWidth/2,xmax=cx+worldWidth/2,zmin=cz-worldHeight/2,zmax=cz+worldHeight/2,px=(x:number)=>(x-xmin)/(xmax-xmin)*w,pz=(z:number)=>(z-zmin)/(zmax-zmin)*h;this.mapBounds={xmin,xmax,zmin,zmax};
  if(this.mapImage.complete&&this.mapImage.naturalWidth){const source=this.mapImage;ctx.drawImage(source,(xmin-b.min[0])/(b.max[0]-b.min[0])*source.width,(zmin-b.min[2])/(b.max[2]-b.min[2])*source.height,(xmax-xmin)/(b.max[0]-b.min[0])*source.width,(zmax-zmin)/(b.max[2]-b.min[2])*source.height,0,0,w,h);}
  for(const line of this.options.view.services?.metro.lines||[]){ctx.strokeStyle='#'+line.color.toString(16).padStart(6,'0');ctx.lineWidth=this.large?2:1.3;ctx.beginPath();for(const seg of line.segments)seg.points.forEach((p,i)=>{if(i%4&&i!==seg.points.length-1)return;const x=px(p.x*this.options.view.worldScale),z=pz(p.z*this.options.view.worldScale);if(!i)ctx.moveTo(x,z);else ctx.lineTo(x,z);});ctx.stroke();}
  ctx.fillStyle='#a6eddf';for(const p of this.options.view.life?.nearbyPeople(position)||[]){ctx.beginPath();ctx.arc(px(p.x),pz(p.z),this.large?2.5:1.8,0,Math.PI*2);ctx.fill();}
  ctx.lineCap='round';ctx.lineJoin='round';for(const [width,color]of [[9,'#131e27'],[5,'#bd9cff']] as const){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();this.route.forEach((p,i)=>i?ctx.lineTo(px(p.x),pz(p.z)):ctx.moveTo(px(p.x),pz(p.z)));ctx.stroke();}
  const target=this.route.at(-1);if(target){ctx.fillStyle='#f3c444';ctx.beginPath();ctx.arc(px(target.x),pz(target.z),7,0,Math.PI*2);ctx.fill();}
  if(this.large){ctx.font=`${Math.round(12*ratio)}px system-ui`;const labels:Array<{x:number;y:number;w:number;h:number}>=[];for(const p of this.options.view.services?.landmarks||[]){const x=px(p.x*this.options.view.worldScale),z=pz(p.z*this.options.view.worldScale);if(x<0||x>w||z<0||z>h)continue;ctx.fillStyle='#d8dfd8';ctx.fillRect(x-2,z-2,4,4);const box={x:x+5,y:z-18*ratio,w:ctx.measureText(p.name).width+6*ratio,h:20*ratio};if(box.x+box.w>w||box.y<0||labels.some(a=>box.x<a.x+a.w&&box.x+box.w>a.x&&box.y<a.y+a.h&&box.y+box.h>a.y))continue;labels.push(box);ctx.fillText(p.name,x+5,z-5);}}
  ctx.save();ctx.translate(px(position.x),pz(position.z));ctx.rotate(-heading);ctx.fillStyle='#e9ffff';ctx.strokeStyle='#18232b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(-8,-9);ctx.lineTo(0,-5);ctx.lineTo(8,-9);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
 }
 dispose(){removeEventListener('keydown',this.onKey);this.root.remove();this.routeLine.removeFromParent();this.routeLine.geometry.dispose();(this.routeLine.material as THREE.Material).dispose();this.targetMarker.removeFromParent();this.targetMarker.geometry.dispose();(this.targetMarker.material as THREE.Material).dispose();}
}
