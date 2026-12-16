import * as THREE from 'three';
import {createLibertyCloudTexture,LIBERTY_CLOUD_SKY_FRAGMENT} from './liberty-sky-clouds.ts';
/** Independently authored 24-hour environment. Reference: GTA Today 3D viewer
 * (0–24 time slider; 13:00 / 18:30 / 01:00 presets). No remote code/assets,
 * no second simulation clock, no per-window lights or shadow passes. */
export const LIBERTY_TIME_REFERENCE='https://gtatoday.com/maps/gta-4/3d';
export const LIBERTY_TIME_PRESETS={day:13,sunset:18.5,night:1} as const;
export function normalizeLibertyHour(hour:number){if(!Number.isFinite(hour))throw Error('Invalid city hour');return((hour%24)+24)%24;}
export function formatLibertyHour(hour:number){const m=Math.round(normalizeLibertyHour(hour)*60)%1440;return`${String(Math.floor(m/60)).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;}
const smooth=(a:number,b:number,x:number)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Own palette: readable dark streets, cool night fill and warm grazing sunlight.
const keys=[
 [0,0x091326,0x25354b,0x6b81a5,0x172333,0x91a9d2],
 [5,0x16253e,0x6f6474,0x91a0bc,0x262a3b,0xf2b695],
 [7,0x759bbf,0xdad9ce,0xcbdcf0,0x68695c,0xffd5a2],
 [13,0x608fbd,0xc8d8e3,0xd8e9fc,0x777866,0xfff1da],
 [17,0x6d8eac,0xd3c2ad,0xd1ddeb,0x716753,0xffd09a],
 [18.5,0x535c87,0xe6a781,0xc8b5cc,0x5a4852,0xffa96c],
 [20,0x192b4a,0x6b687f,0x8798ba,0x2c3045,0xa6b5dd],
 [22,0x091326,0x25354b,0x6b81a5,0x172333,0x91a9d2],
 [24,0x091326,0x25354b,0x6b81a5,0x172333,0x91a9d2],
];
const palettes=keys.map(k=>({hour:k[0],colors:k.slice(1).map(c=>new THREE.Color(c))}));
export function libertyHourFactors(hour:number,cloud=0){
 const h=normalizeLibertyHour(hour),c=THREE.MathUtils.clamp(cloud,0,1),daylight=smooth(5.5,8,h)*(1-smooth(17.5,20.5,h));
 const angle=(h-6)/24*Math.PI*2,elevation=Math.sin(angle),azimuth=(h*15+198)*Math.PI/180;
 return{hour:h,daylight,night:1-daylight,sunIntensity:Math.max(0,elevation)*2.6*(1-c*.65),hemiIntensity:.95+daylight*1.25,sunDirection:[Math.sin(azimuth)*Math.cos(elevation*1.36),Math.sin(elevation*1.36),Math.cos(azimuth)*Math.cos(elevation*1.36)] as const};
}
/** Reuse caller-owned lights: safe alongside the existing persistent game.
 * Call update with the SAME game hour used by resident schedules. */
export class LibertyDayNight {
 private readonly zenith=new THREE.Color();private readonly horizon=new THREE.Color();
 private readonly cloudTexture=createLibertyCloudTexture();private readonly cloudLight=new THREE.Color();private readonly cloudShade=new THREE.Color();
 private readonly cloudEpoch=performance.now();
 private readonly sky:THREE.Mesh<THREE.SphereGeometry,THREE.ShaderMaterial>;
 private readonly grey=new THREE.Color(0x738093);private readonly waterDay=new THREE.Color(0x365568);private readonly waterNight=new THREE.Color(0x132a3d);
 private readonly originalBackground:THREE.Scene['background'];
 private readonly scene:THREE.Scene;private readonly hemi:THREE.HemisphereLight;private readonly sun:THREE.DirectionalLight;private readonly fill?:THREE.DirectionalLight;
 constructor(scene:THREE.Scene,hemi:THREE.HemisphereLight,sun:THREE.DirectionalLight,fill?:THREE.DirectionalLight){
  this.scene=scene;this.hemi=hemi;this.sun=sun;this.fill=fill;
  this.originalBackground=scene.background;
  this.sky=new THREE.Mesh(new THREE.SphereGeometry(1,24,12),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,depthTest:false,toneMapped:false,uniforms:{zenith:{value:this.zenith},horizon:{value:this.horizon},cloudNoise:{value:this.cloudTexture},cloudLight:{value:this.cloudLight},cloudShade:{value:this.cloudShade},cloudSun:{value:new THREE.Vector2(1,0)},cloudCover:{value:0},cloudTime:{value:0}},vertexShader:'varying vec3 direction; void main(){direction=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position*4000.,1.);gl_Position=p.xyww;}',fragmentShader:LIBERTY_CLOUD_SKY_FRAGMENT}));
  this.sky.name='Liberty 24h sky';this.sky.frustumCulled=false;this.sky.renderOrder=-1000;this.scene.add(this.sky);
 }
 update(hour:number,cloud=0){
  const factors=libertyHourFactors(hour,cloud),h=factors.hour;
  let n=0;while(n<palettes.length-2&&h>palettes[n+1].hour)n++;
  const a=palettes[n],b=palettes[n+1],t=smooth(a.hour,b.hour,h),c=THREE.MathUtils.clamp(cloud,0,1);
  this.zenith.copy(a.colors[0]).lerp(b.colors[0],t).lerp(this.grey,c*.55);this.horizon.copy(a.colors[1]).lerp(b.colors[1],t).lerp(this.grey,c*.4);
  this.hemi.color.copy(a.colors[2]).lerp(b.colors[2],t);this.hemi.groundColor.copy(a.colors[3]).lerp(b.colors[3],t);this.hemi.intensity=factors.hemiIntensity;
  this.sun.color.copy(a.colors[4]).lerp(b.colors[4],t);this.sun.position.set(...factors.sunDirection).multiplyScalar(1500);this.sun.intensity=factors.sunIntensity;
  this.cloudLight.copy(this.horizon).lerp(this.sun.color,.55).multiplyScalar(.42+factors.daylight*.85);
  this.cloudShade.copy(this.zenith).lerp(this.horizon,.5).multiplyScalar(.5+factors.daylight*.25);
  const uniforms=this.sky.material.uniforms;uniforms.cloudCover.value=c;
  uniforms.cloudTime.value=(performance.now()-this.cloudEpoch)/1000;
  uniforms.cloudSun.value.set(factors.sunDirection[0],factors.sunDirection[2]).normalize();
  if(this.fill){this.fill.color.copy(this.hemi.color);this.fill.intensity=.16+factors.night*.22;}
  this.scene.background=this.horizon;
  if(this.scene.fog){this.scene.fog.color.copy(this.horizon);if(this.scene.fog instanceof THREE.Fog){this.scene.fog.near=3000;this.scene.fog.far=11000;}}
  return factors;
 }
 waterColor(night:number,target:THREE.Color){return target.copy(this.waterDay).lerp(this.waterNight,THREE.MathUtils.clamp(night,0,1));}
 dispose(){this.sky.removeFromParent();this.sky.geometry.dispose();this.sky.material.dispose();this.cloudTexture.dispose();this.scene.background=this.originalBackground;}
}
