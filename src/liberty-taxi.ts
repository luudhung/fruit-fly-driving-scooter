import{shortStreetName}from'../worker/liberty-street-names.mjs';
import {libertyTaxiOpportunities} from './liberty-taxi-demand.ts';
import * as THREE from 'three';
import {libertyTaxiTargetAvailable} from './liberty-city-services.ts';
import {LOCATIONS} from '../worker/city-map.mjs';
import type {PlayerCar} from './player-car.ts';
import type {LocalCitySession} from './local-city-session.ts';
import type {LibertyCityView} from './liberty-city-view.ts';
import type {LibertyPerson,LibertyPosition,LibertyEntrance,LibertyTaxiRide} from './liberty-life-projection.ts';
type Job={exitEntrance?:LibertyEntrance;personId:string;name:string;pickup:LibertyPosition;destination:LibertyEntrance;ride:LibertyTaxiRide;phase:'pickup'|'dropoff'};
const metres=(a:LibertyPosition,b:LibertyPosition)=>Math.hypot(a.x-b.x,a.z-b.z);
export class LibertyTaxiController{
 readonly root=document.createElement('section');
 private readonly canvas=document.createElement('canvas');
 private readonly streetLabel=document.createElement('div');
 private readonly toggle=document.createElement('button');
 private readonly mapButton=document.createElement('button');
 private readonly action=document.createElement('button');
 private readonly clearRoute=document.createElement('button');
 private readonly status=document.createElement('div');
 private readonly tripHUD=document.createElement('section');
 private readonly residents=document.createElement('button');
 private readonly drivers=document.createElement('button');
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
 private cash=0;private canonicalCash=0;private canonicalTrips=0;
 private lastObserverPosition={x:0,y:0,z:0};
 private trips=0;
 private mapBounds={xmin:0,xmax:1,zmin:0,zmax:1};
 private lastPoseSave=-Infinity;
 private noticeUntil=0;
 private nextOfferAt=Infinity;
 private manualTarget:LibertyPosition|null=null;
 private manualMode:'walk'|'car'='car';
 private manualPending=false;
 private selectionSequence=0;
 private lastHeading=0;
 private readonly onKey=(e:KeyboardEvent)=>{if(e.code==='KeyM'&&!/input|textarea|select/i.test((e.target as HTMLElement)?.tagName)){e.preventDefault();this.setLarge(!this.large);}};
 constructor(private readonly options:{view:LibertyCityView;scene:THREE.Scene;car:PlayerCar;city:LocalCitySession;people:()=>readonly LibertyPerson[];drive:()=>boolean;manifestURL:string;focusResident?:(id:string)=>void}){
  this.driverId=crypto.randomUUID();try{this.driverId=localStorage.getItem('liberty-taxi-driver')||this.driverId;localStorage.setItem('liberty-taxi-driver',this.driverId);}catch{}
  this.root.id='liberty-taxi';this.root.setAttribute('aria-label','Bản đồ thành phố');
  const style=document.createElement('style');style.textContent=`#liberty-taxi{position:fixed;left:14px;bottom:14px;z-index:25;width:260px;max-width:calc(100vw - 28px);border:1px solid #53616b80;border-radius:12px;overflow:hidden;box-shadow:0 3px 18px #0006}#liberty-taxi canvas{width:100%;height:auto;aspect-ratio:1.25;display:block;cursor:crosshair;touch-action:manipulation}#liberty-taxi .map-expand{position:absolute;right:5px;top:5px;width:29px;height:29px;border:0;border-radius:7px;background:#142b35d9;color:white;font:20px system-ui;cursor:pointer}#liberty-taxi.map-open{inset:8vh 7vw auto;width:86vw;max-width:none;height:80vh;box-sizing:border-box}#liberty-taxi.map-open canvas{height:100%;aspect-ratio:auto}#liberty-taxi-toggle[aria-pressed=true]{border-color:#e1b749;color:#f4d680}#liberty-taxi-trip{position:fixed;left:50%;transform:translateX(-50%);bottom:22px;z-index:25;width:min(330px,calc(100vw - 200px));padding:10px;border-radius:12px;background:#101d29ed;color:#eff4ef;font:12px system-ui;text-align:center}#liberty-taxi-trip[hidden]{display:none}#liberty-taxi-trip .route-clear{position:absolute;top:3px;right:3px;width:25px;padding:2px;margin:0;background:transparent;color:#eff4ef;font-size:20px}#liberty-taxi-trip .taxi-status{padding:0 18px}#liberty-taxi-trip .taxi-status{line-height:1.4}#liberty-taxi-trip .taxi-guidance{font-weight:650;margin-top:5px;color:#e9ce7c}#liberty-taxi-trip button{margin-top:7px;border:0;border-radius:8px;padding:10px;background:#e1b749;color:#162025;font:inherit;width:100%}@media(max-width:980px),(any-pointer:coarse){#liberty-taxi{width:206px;top:calc(var(--toolbar-bottom,120px) + 8px);bottom:auto;left:auto;right:max(10px,env(safe-area-inset-right))}#liberty-taxi canvas{max-height:165px}#liberty-taxi.map-open{inset:9vh 3vw auto;width:94vw;height:80vh}#liberty-taxi.map-open canvas{max-height:none}#liberty-taxi-trip{bottom:18px;width:min(310px,calc(100vw - 220px))}}`;
  this.root.append(style);this.toggle.id='liberty-taxi-toggle';this.toggle.className='settings-button';this.toggle.textContent='🚕 Nhận khách';this.toggle.setAttribute('aria-pressed','false');
  const toolbar=document.querySelector('.topbar'),settings=document.getElementById('settings-wrap');if(toolbar)toolbar.insertBefore(this.toggle,settings);else document.body.append(this.toggle);
  this.mapButton.className='map-expand';this.mapButton.textContent='⤢';this.mapButton.title='Mở bản đồ · M';this.mapButton.setAttribute('aria-label','Mở bản đồ');
  this.status.className='taxi-status';this.instruction.className='taxi-guidance';this.action.className='taxi-action';this.action.hidden=true;
  this.canvas.width=640;this.canvas.height=512;this.canvas.setAttribute('aria-label','Bản đồ GTA4 và tuyến chỉ đường');this.streetLabel.className='current-street';this.streetLabel.setAttribute('aria-label','Tên đường hiện tại');this.streetLabel.style.cssText='position:absolute;bottom:4px;left:5px;right:5px;padding:4px 6px;border-radius:4px;background:#10251ee8;color:#fff;font:600 12px Arial,sans-serif;pointer-events:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis';this.root.append(this.canvas,this.mapButton,this.streetLabel);document.body.append(this.root);
  this.tripHUD.id='liberty-taxi-trip';this.tripHUD.hidden=true;this.tripHUD.setAttribute('aria-live','polite');this.clearRoute.className='route-clear';this.clearRoute.textContent='×';this.clearRoute.setAttribute('aria-label','Hủy chỉ đường');this.clearRoute.hidden=true;this.clearRoute.onclick=()=>this.cancelNavigation();this.tripHUD.append(this.status,this.instruction,this.action,this.clearRoute);document.body.append(this.tripHUD);
  this.residents.className='settings-button';this.residents.textContent='👀 Cư dân gần nhất';this.residents.onclick=()=>{const id=options.view.life?.nearestResident(options.car.active?this.pose():this.lastObserverPosition);if(id)options.focusResident?.(id);document.getElementById('settings-wrap')?.classList.remove('open');};document.getElementById('settings-residents')?.parentElement?.append(this.residents);
  this.drivers.className='settings-button';this.drivers.textContent='🚗 Theo xe cư dân';this.drivers.onclick=()=>{const origin=this.pose(),drivers=this.options.view.life?.activeRoadTrips||[],closest=[...drivers].sort((a,b)=>metres(origin,a)-metres(origin,b))[0];if(closest)options.focusResident?.(closest.id);document.getElementById('settings-wrap')?.classList.remove('open');};document.getElementById('settings-residents')?.parentElement?.append(this.drivers);
  this.toggle.onclick=()=>void this.setEnabled(!this.enabled);this.mapButton.onclick=()=>this.setLarge(!this.large);this.canvas.onclick=e=>{e.stopPropagation();if(!this.large){this.setLarge(true);return;}const r=this.canvas.getBoundingClientRect(),b=this.mapBounds;const x=b.xmin+(e.clientX-r.left)/r.width*(b.xmax-b.xmin),z=b.zmin+(e.clientY-r.top)/r.height*(b.zmax-b.zmin);void this.navigate({x,z});};
  this.action.onclick=()=>void this.performAction();addEventListener('keydown',this.onKey);
  this.routeLine=new THREE.Line(new THREE.BufferGeometry(),new THREE.LineBasicMaterial({color:0xb490ff,depthTest:true,depthWrite:false,transparent:true,opacity:.86}));this.routeLine.renderOrder=8;this.routeLine.frustumCulled=false;options.scene.add(this.routeLine);
  this.targetMarker=new THREE.Mesh(new THREE.CylinderGeometry(2.8,2.8,.08,24),new THREE.MeshBasicMaterial({color:0xf5c84a,transparent:true,opacity:.7,depthWrite:false}));this.targetMarker.visible=false;options.scene.add(this.targetMarker);
  const asset=options.view.manifest?.cartography;if(asset)this.mapImage.src=new URL(asset.url,options.manifestURL).href;
 }
 private async command(body:Record<string,unknown>){
  const visitors=this.options.view.visitors,isGuest=typeof body.personId==='string'&&body.personId.startsWith('SVIS:');
  const receipt=isGuest?visitors?.taxi(body)||{ok:false}:await this.options.city.taxi(body);
  if(receipt.ok&&receipt.account){if(!isGuest){this.canonicalCash=receipt.account.cash;this.canonicalTrips=receipt.account.trips;}const local=visitors?.taxi({action:'account',driverId:this.driverId});return{...receipt,account:{...receipt.account,cash:this.canonicalCash+(local?.ok?local.account?.cash||0:0),trips:this.canonicalTrips+(local?.ok?local.account?.trips||0:0)}};}return receipt;
 }
 private destinationName(id:string){return this.options.view.visitors?.place(id)?.name||LOCATIONS.find(p=>p.id===id)?.name||(/home|house|apt|residen/i.test(id)?'Nhà riêng':'Điểm hẹn trong thành phố');}
 private pose():LibertyPosition{return{x:this.options.car.x,y:this.options.car.ground,z:this.options.car.z};}
 private routeOrigin(){const p=this.options.car.active?this.pose():this.lastObserverPosition;return{...p,y:this.options.view.map.pavementHeight(p.x,p.z,p.y+.55)??p.y};}
 private setLarge(open:boolean){this.large=open;this.root.classList.toggle('map-open',open);this.mapButton.textContent=open?'×':'⤢';this.mapButton.setAttribute('aria-label',open?'Đóng bản đồ':'Mở bản đồ');this.mapButton.title=open?'Đóng bản đồ · M':'Mở bản đồ · M';this.canvas.width=open?1400:640;this.canvas.height=open?850:512;this.lastDraw=-Infinity;this.draw(this.options.car.active?this.pose():this.lastObserverPosition,this.lastHeading);}
 private scheduleOffer(){this.nextOfferAt=performance.now()+5000+Math.random()*4000;}
 private async setEnabled(value:boolean){
  if(!value&&this.job){const job=this.job;const receipt=await this.command({action:'cancel',driverId:this.driverId,personId:job.personId,rideId:job.ride.rideId});if(!receipt.ok){this.status.textContent='Chưa hủy được chuyến. Chờ kết nối mô phỏng rồi thử lại.';return;}this.options.view.life?.confirmArrival(job.personId,{id:'taxi-drop-'+job.ride.rideId,...this.pose()});this.job=null;this.canvas.dataset.taxiPhase='waiting';if(!this.manualTarget&&!this.manualPending)this.setRoute([]);}
  if(value&&!this.options.drive()){this.noticeUntil=performance.now()+6000;this.status.textContent='Chưa thể vào xe ở vị trí này.';return;}
  this.enabled=value;this.toggle.setAttribute('aria-pressed',String(value));this.toggle.textContent=value?'🚕 Ngừng nhận khách':'🚕 Nhận khách';this.action.hidden=true;
  if(!value){this.nextOfferAt=Infinity;this.status.textContent='Đã ngừng nhận khách.';return;}
  this.scheduleOffer();this.status.textContent='Đang tìm cư dân cần đi taxi…';void this.findResidentJob();
  const person=this.options.people().find(p=>p.playerTaxi?.driverId===this.driverId);
  if(person?.playerTaxi){const ride=person.playerTaxi,entrance=this.options.view.life?.entranceFor(ride.targetLocationId,person);this.job={personId:person.id,name:person.name||person.id,pickup:ride.pickup,destination:{id:entrance?.id||ride.targetLocationId,...ride.destination},ride,phase:ride.status==='aboard'?'dropoff':'pickup'};const path=await this.path(this.pose(),this.job.phase==='pickup'?this.job.pickup:this.job.destination);if(!this.manualTarget&&!this.manualPending)this.setRoute(path);this.status.textContent=`Tiếp tục chuyến của ${person.name||person.id}`;}
  if(this.options.city.active){const receipt=await this.command({action:'account',driverId:this.driverId});if(receipt.ok){this.cash=receipt.account.cash;this.trips=receipt.account.trips;}}
 }
 private async path(from:LibertyPosition,to:LibertyPosition,timeout=15000,mode:'walk'|'car'='car'){
  const started=performance.now();while(performance.now()-started<timeout){const p=this.options.view.route(from,to,mode),state=this.options.view.routeStatus(from,to,mode);if(p.length>1)return p;if(state==='unreachable'||state==='failed')return[];await new Promise(resolve=>setTimeout(resolve,150));}return[];
 }
 private async findJob(){if(this.busy||!this.enabled||this.job)return;await this.findResidentJob();if(!this.job)this.nextOfferAt=performance.now()+1000;}
 private async findResidentJob(){
  if(this.busy||!this.enabled||this.job||this.manualTarget||this.manualPending)return;this.busy=true;this.lastSearch=performance.now();
  try{
   const origin=this.pose(),life=this.options.view.life;if(!life)return;
   const choices=libertyTaxiOpportunities({people:this.options.people(),origin,pose:id=>life.projected(id),entrance:(id,p)=>life.entranceFor(id,p),facilities:LOCATIONS.filter(l=>libertyTaxiTargetAvailable(l.id,l.name,this.options.view.services?.bindings)),rotation:Math.floor(performance.now()/5000)});
   const tourism=this.options.view.visitors;if(tourism){const visitorChoices=libertyTaxiOpportunities({people:tourism.snapshot(),origin,pose:id=>life.projected(id),entrance:(id,p)=>life.entranceFor(id,p),facilities:tourism.places.filter(p=>['food','shopping','leisure','hotel','park'].includes(p.purpose)&&p.carAccess).map(p=>({id:p.id,type:p.purpose==='leisure'?'social':p.purpose==='hotel'?'social':p.purpose})),rotation:Math.floor(performance.now()/5000)});choices.push(...visitorChoices);choices.sort((a,b)=>{const airport=(c:typeof a)=>Boolean(tourism.place(c.person.currentLocationId||'')?.airportTerminal&&metres(origin,c.pickup)<600);return Number(airport(b))-Number(airport(a))||metres(origin,a.pickup)-metres(origin,b.pickup);});}
   this.status.textContent='Đang gọi khách gần bạn · ưu tiên chuyến xa…';
   for(let offset=0;offset<Math.min(choices.length,12)&&this.enabled;offset+=4){
    const batch=await Promise.allSettled(choices.slice(offset,offset+4).map(async c=>{
     let pickup=await this.options.view.nearestRoutePoint(c.pickup,'car',24);if(pickup&&this.options.view.map.roadHeight){const distance=metres(c.pickup,pickup);for(let d=.9;d<distance;d+=.6){const t=d/Math.max(.1,distance),x=c.pickup.x+(pickup.x-c.pickup.x)*t,z=c.pickup.z+(pickup.z-c.pickup.z)*t,y=this.options.view.map.roadHeight(x,z,c.pickup.y+1);if(y!==null&&Math.abs(y-c.pickup.y)<1.5&&[[.6,0],[-.6,0],[0,.6],[0,-.6]].every(([dx,dz])=>this.options.view.map.roadHeight(x+dx,z+dz,y+.5)!==null)){pickup={x,y,z};break;}}}if(!pickup||metres(pickup,c.pickup)>18||Math.abs(pickup.y-c.pickup.y)>1.5)return null;const destination={...c.destination,...(c.destination.carAccess||{})};const routes=await Promise.allSettled([this.path(origin,pickup,1200),this.path(pickup,destination,1200)]);
     if(routes.some(r=>r.status!=='fulfilled'||r.value.length<2))return null;
     return{...c,waiting:c.pickup,exitEntrance:c.destination,pickup,destination,toPickup:(routes[0] as PromiseFulfilledResult<LibertyPosition[]>).value};
    }));
    for(const result of batch){if(result.status!=='fulfilled'||!result.value||!this.enabled)continue;const c=result.value;
     const latest=life.projected(c.person.id);if(!latest?.visible)continue;
     const pickup=c.pickup;
     const delay=this.nextOfferAt-performance.now();if(delay>0)await new Promise(resolve=>setTimeout(resolve,delay));if(!this.enabled)return;const receipt=await this.command({action:c.offer?'hail':'reserve',driverId:this.driverId,personId:c.person.id,rideId:crypto.randomUUID(),pickup,waiting:{x:latest.x,y:latest.y,z:latest.z},destination:c.destination,targetLocationId:c.targetLocationId});if(!receipt.ok)continue;if(!this.enabled){await this.command({action:'cancel',driverId:this.driverId,personId:c.person.id,rideId:receipt.ride.rideId});continue;}
     this.canvas.dataset.taxiPassenger=c.person.id;this.canvas.dataset.taxiPhase='pickup';this.nextOfferAt=Infinity;this.job={exitEntrance:c.exitEntrance,personId:c.person.id,name:receipt.name,pickup:receipt.ride.pickup,destination:c.destination,ride:receipt.ride,phase:'pickup'};if(!this.manualTarget&&!this.manualPending)this.setRoute(c.toPickup);if(!this.manualTarget&&!this.manualPending)this.status.textContent=`Đón ${receipt.name} · đến ${this.destinationName(c.targetLocationId)} · ${receipt.ride.fare.toFixed(2)} H$`;if(!this.manualTarget&&!this.manualPending&&metres(pickup,c.pickup)>2){const route=await this.path(this.pose(),pickup,6000);if(route.length&&!this.manualTarget&&!this.manualPending&&this.job?.ride.rideId===receipt.ride.rideId)this.setRoute(route);}return;
    }
   }
   if(!this.manualTarget&&!this.manualPending)this.status.textContent=`Đang chờ khách có đường đi phù hợp · ${this.trips} chuyến · ${(this.cash).toFixed(2)} H$`;
  }finally{this.busy=false;}
 }
 private setRoute(points:LibertyPosition[]){this.route=points;const old=this.routeLine.geometry;this.routeLine.geometry=new THREE.BufferGeometry().setFromPoints(points.map(p=>new THREE.Vector3(p.x,p.y+.14,p.z)));old.dispose();this.routeLine.visible=points.length>1;this.canvas.dataset.routePoints=String(points.length);const target=this.manualTarget||(this.job?(this.job.phase==='pickup'?this.job.pickup:this.job.destination):null)||points.at(-1);this.targetMarker.visible=Boolean(target);if(target)this.targetMarker.position.set(target.x,target.y+.12,target.z);}
 private cancelNavigation(){
  this.selectionSequence++;this.manualPending=false;this.manualTarget=null;this.setRoute([]);this.canvas.dataset.navigationState='idle';this.clearRoute.hidden=true;this.noticeUntil=0;
  this.status.textContent=this.job?'Tiếp tục chuyến taxi…':'';
 }
 private async navigate(point:{x:number;z:number}){
  const selection=++this.selectionSequence,mode=this.options.car.active?'car':'walk';this.manualMode=mode;this.manualTarget=null;this.manualPending=true;this.setRoute([]);this.canvas.dataset.navigationState='routing';this.canvas.dataset.routeMode=mode;this.clearRoute.hidden=false;
  this.status.textContent='Đang tìm đường…';this.instruction.textContent='';
  try{
   const floor=(mode==='car'?this.options.view.map.roadHeight?.(point.x,point.z,200):null)??this.options.view.map.pavementHeight(point.x,point.z,200);
   let target=await this.options.view.nearestRoutePoint({...point,...(floor!==null?{y:floor}:{})},mode);
   if(!target&&floor!==null)target=await this.options.view.nearestRoutePoint(point,mode);
   if(selection!==this.selectionSequence)return;
   if(!target){this.noticeUntil=performance.now()+6000;this.status.textContent='Không có đường đi gần điểm đã chạm.';this.canvas.dataset.navigationState='unreachable';return;}
   this.manualTarget=target;this.setRoute([]);
   const route=await this.path(this.routeOrigin(),target,15000,mode);if(selection!==this.selectionSequence)return;
   if(route.length<2){this.manualTarget=null;this.setRoute([]);this.noticeUntil=performance.now()+6000;this.status.textContent='Không tìm được tuyến đường nối tới điểm này.';this.canvas.dataset.navigationState='unreachable';return;}
   this.setRoute(route);this.canvas.dataset.navigationState='ready';this.status.textContent=mode==='car'?'Lái xe tới điểm đã chọn':'Đi bộ tới điểm đã chọn';
  }catch{if(selection===this.selectionSequence){this.manualTarget=null;this.setRoute([]);this.noticeUntil=performance.now()+6000;this.status.textContent='Chưa tìm được đường, chạm bản đồ để thử lại.';this.canvas.dataset.navigationState='unreachable';}}
  finally{if(selection===this.selectionSequence){this.manualPending=false;this.clearRoute.hidden=!this.manualTarget;}}
 }
 private async performAction(){
  const job=this.job;if(!job||this.busy||Math.abs(this.options.car.speed)>.7)return;this.busy=true;
  try{
   if(job.phase==='pickup'&&metres(this.pose(),job.pickup)>3.2){this.status.textContent='Dừng xe sát lề tại điểm đón khách.';return;}
   if(job.phase==='pickup'){this.status.textContent='Khách đang đi tới xe…';this.options.view.life?.taxiTransfer(job.personId,this.pose(),2.4);await new Promise(resolve=>setTimeout(resolve,2400));}
   const receipt=await this.command({action:job.phase==='pickup'?'board':'finish',driverId:this.driverId,personId:job.personId,rideId:job.ride.rideId,position:this.pose()});
   if(!receipt.ok){this.status.textContent='Cần dừng sát điểm đón/trả khách, đúng tầng đường.';return;}
   if(job.phase==='pickup'){job.phase='dropoff';this.canvas.dataset.taxiPhase='dropoff';if(!this.manualTarget&&!this.manualPending){const route=await this.path(this.pose(),job.destination);if(!this.manualTarget&&!this.manualPending)this.setRoute(route);if(!this.manualTarget&&!this.manualPending)this.status.textContent=`Đang chở ${job.name} · tới ${this.destinationName(job.ride.targetLocationId)}`;}}
   else{this.cash=receipt.account.cash;this.trips=receipt.account.trips;this.options.view.life?.taxiTransfer(job.personId,job.exitEntrance||job.destination,3.2,this.options.view.life?.projected(job.personId)||this.pose());this.options.view.life?.confirmArrival(job.personId,job.exitEntrance||job.destination);this.status.textContent=`${job.personId.startsWith('SVIS:')?'Chuyến du khách trong phiên':'Hoàn thành chuyến'} · +${receipt.fare.toFixed(2)} H$ · tổng ${(this.cash).toFixed(2)} H$`;this.job=null;this.canvas.dataset.taxiPhase='waiting';if(!this.manualTarget&&!this.manualPending)this.setRoute([]);this.lastSearch=performance.now();this.scheduleOffer();queueMicrotask(()=>void this.findResidentJob());}
  }finally{this.busy=false;this.action.hidden=true;}
 }
 update(now:number,position:LibertyPosition,heading:number){
  this.lastObserverPosition=position;this.lastHeading=heading;this.tripHUD.hidden=!this.enabled&&!this.job&&!this.manualTarget&&!this.manualPending&&now>this.noticeUntil;
  if(this.manualTarget&&!this.manualPending&&this.manualMode!==(this.options.car.active?'car':'walk'))void this.navigate(this.manualTarget);
  if(this.job&&now-this.lastPoseSave>3000){this.lastPoseSave=now;try{localStorage.setItem('liberty-taxi-pose',JSON.stringify({...this.pose(),driverId:this.driverId,heading:this.options.car.heading}));}catch{}}
  if(this.large&&this.options.car.active)this.options.car.speed=0;
  this.options.view.life?.setTaxiPose(this.driverId,{...this.pose(),heading:this.options.car.heading,pitch:this.options.car.pitch});
  if(this.enabled&&!this.job&&now>=this.nextOfferAt)void this.findJob();
  const jobTarget=this.job?(this.job.phase==='pickup'?this.job.pickup:this.job.destination):null,target=this.manualTarget||jobTarget||this.route.at(-1);
  const jobNear=jobTarget&&metres(position,jobTarget)<(this.job?.phase==='pickup'?10:12)&&Math.abs(position.y-jobTarget.y)<3;this.action.hidden=!this.job||!jobNear;
  if(target&&!this.manualPending){const d=metres(position,target),near=d<(this.manualTarget?6:this.job?.phase==='pickup'?10:12)&&Math.abs(position.y-target.y)<3;this.action.textContent=Math.abs(this.options.car.speed)>.7?'Dừng xe để đón/trả khách':this.job?.phase==='pickup'?'Đón khách lên xe':'Trả khách · hoàn thành chuyến';
   let best=0,error=Infinity;for(let i=0;i<this.route.length;i++){const p=this.route[i],d=Math.hypot(p.x-position.x,p.z-position.z)+Math.abs(p.y-position.y)*4;if(d<error){error=d;best=i;}}
   let remaining=metres(position,this.route[best]||target);for(let i=best+1;i<this.route.length;i++)remaining+=metres(this.route[i-1],this.route[i]);let turn='Đi thẳng';let turnDistance=0,turnStreet='';
   for(let i=best+2;i<this.route.length;i++){const a=this.route[i-2],b=this.route[i-1],c=this.route[i],ax=b.x-a.x,az=b.z-a.z,bx=c.x-b.x,bz=c.z-b.z;turnDistance+=Math.hypot(ax,az);if(turnDistance<8)continue;const angle=Math.atan2(ax*bz-az*bx,ax*bx+az*bz);if(Math.abs(angle)>.45){turn=angle<0?'Rẽ phải':'Rẽ trái';turnStreet=this.options.view.streets?.at(c,Math.atan2(bx,bz))?.short||'';break;}if(turnDistance>120)break;}
   this.instruction.textContent=near?'Đã tới điểm dừng':`${turn}${turnStreet?' vào '+turnStreet:''}${turn==='Đi thẳng'?'':` sau ${Math.round(turnDistance)} m`} · còn ${remaining>1000?(remaining/1000).toFixed(1)+' km':Math.round(remaining)+' m'}`;
   if(this.manualTarget&&near){this.cancelNavigation();this.canvas.dataset.navigationState='arrived';this.noticeUntil=now+4000;this.status.textContent='Đã tới điểm đã chọn.';}
   else if(error>20&&!this.busy&&now-this.lastReroute>3500){this.lastReroute=now;this.busy=true;const selection=this.selectionSequence,mode=this.manualTarget?this.manualMode:'car';void this.path(this.routeOrigin(),target,15000,mode).then(p=>{if(p.length&&selection===this.selectionSequence)this.setRoute(p);}).finally(()=>{this.busy=false;});}
  }else this.instruction.textContent='';
  if(now-this.lastDraw>250){this.draw(position,heading);this.lastDraw=now;}
 }
 private draw(position:LibertyPosition,heading:number){
  const street=this.options.view.streets?.at(position,heading);if(this.streetLabel.textContent!==(street?.short||''))this.streetLabel.textContent=street?.short||'';
  const rect=this.canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio,1.5),width=Math.max(1,Math.round(rect.width*ratio)),height=Math.max(1,Math.round(rect.height*ratio));if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}const ctx=this.canvas.getContext('2d')!,w=this.canvas.width,h=this.canvas.height,b=this.options.view.manifest!.cartography?.bounds||this.options.view.manifest!.bounds;ctx.fillStyle='#192b37';ctx.fillRect(0,0,w,h);
  const aspect=w/h,cx=this.large?(b.min[0]+b.max[0])/2:position.x,cz=this.large?(b.min[2]+b.max[2])/2:position.z,worldWidth=this.large?Math.max(b.max[0]-b.min[0],(b.max[2]-b.min[2])*aspect):660,worldHeight=worldWidth/aspect,xmin=cx-worldWidth/2,xmax=cx+worldWidth/2,zmin=cz-worldHeight/2,zmax=cz+worldHeight/2,px=(x:number)=>(x-xmin)/(xmax-xmin)*w,pz=(z:number)=>(z-zmin)/(zmax-zmin)*h;this.mapBounds={xmin,xmax,zmin,zmax};
  if(this.mapImage.complete&&this.mapImage.naturalWidth){const source=this.mapImage;ctx.drawImage(source,(xmin-b.min[0])/(b.max[0]-b.min[0])*source.width,(zmin-b.min[2])/(b.max[2]-b.min[2])*source.height,(xmax-xmin)/(b.max[0]-b.min[0])*source.width,(zmax-zmin)/(b.max[2]-b.min[2])*source.height,0,0,w,h);}
  for(const line of this.options.view.services?.metro.lines||[]){ctx.strokeStyle='#'+line.color.toString(16).padStart(6,'0');ctx.lineWidth=this.large?2:1.3;ctx.beginPath();for(const seg of line.segments)seg.points.forEach((p,i)=>{if(i%4&&i!==seg.points.length-1)return;const x=px(p.x*this.options.view.worldScale),z=pz(p.z*this.options.view.worldScale);if(!i)ctx.moveTo(x,z);else ctx.lineTo(x,z);});ctx.stroke();}
  ctx.fillStyle='#a6eddf';for(const p of this.options.view.life?.nearbyPeople(position)||[]){ctx.beginPath();ctx.arc(px(p.x),pz(p.z),this.large?2.5:1.8,0,Math.PI*2);ctx.fill();}
  const streetLabelBoxes:Array<{x:number;y:number;w:number;h:number}>=[];
  if(this.large&&this.options.view.streets){const occupied=streetLabelBoxes;ctx.font='600 11px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=3;ctx.lineJoin='round';for(const label of this.options.view.streets.mapLabels){const x=px(label.x),z=pz(label.z),text=shortStreetName(label.names[0]),width=ctx.measureText(text).width+10,box={x:x-width/2,y:z-9,w:width,h:18};if(box.x<10||box.x+width>w-10||box.y<12||box.y+18>h-18||occupied.some(a=>a.x<box.x+box.w&&a.x+a.w>box.x&&a.y<box.y+box.h&&a.y+a.h>box.y))continue;occupied.push(box);ctx.strokeStyle='#132b21';ctx.strokeText(text,x,z);ctx.fillStyle='#e8f0e9';ctx.fillText(text,x,z);if(occupied.length>=70)break;}}
  ctx.lineCap='round';ctx.lineJoin='round';for(const [width,color]of [[9,'#131e27'],[5,'#bd9cff']] as const){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();this.route.forEach((p,i)=>i?ctx.lineTo(px(p.x),pz(p.z)):ctx.moveTo(px(p.x),pz(p.z)));ctx.stroke();}
  const target=this.manualTarget||(this.job?(this.job.phase==='pickup'?this.job.pickup:this.job.destination):null)||this.route.at(-1);if(target){ctx.fillStyle='#f3c444';ctx.beginPath();ctx.arc(px(target.x),pz(target.z),7,0,Math.PI*2);ctx.fill();}
  if(this.large){ctx.textAlign='left';ctx.textBaseline='alphabetic';ctx.font=`${Math.round(12*ratio)}px system-ui`;const labels:Array<{x:number;y:number;w:number;h:number}>=[...streetLabelBoxes];for(const p of this.options.view.services?.landmarks||[]){const x=px(p.x*this.options.view.worldScale),z=pz(p.z*this.options.view.worldScale);if(x<0||x>w||z<0||z>h)continue;ctx.fillStyle='#d8dfd8';ctx.fillRect(x-2,z-2,4,4);const box={x:x+5,y:z-18*ratio,w:ctx.measureText(p.name).width+6*ratio,h:20*ratio};if(box.x+box.w>w||box.y<0||labels.some(a=>box.x<a.x+a.w&&box.x+box.w>a.x&&box.y<a.y+a.h&&box.y+box.h>a.y))continue;labels.push(box);ctx.fillText(p.name,x+5,z-5);}}
  ctx.save();ctx.translate(px(position.x),pz(position.z));ctx.rotate(-heading);ctx.fillStyle='#e9ffff';ctx.strokeStyle='#18232b';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,12);ctx.lineTo(-8,-9);ctx.lineTo(0,-5);ctx.lineTo(8,-9);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore();
 }
 dispose(){this.selectionSequence++;removeEventListener('keydown',this.onKey);this.root.remove();this.toggle.remove();this.residents.remove();this.drivers.remove();this.tripHUD.remove();this.routeLine.removeFromParent();this.routeLine.geometry.dispose();(this.routeLine.material as THREE.Material).dispose();this.targetMarker.removeFromParent();this.targetMarker.geometry.dispose();(this.targetMarker.material as THREE.Material).dispose();}
}
