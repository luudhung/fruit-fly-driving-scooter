import * as THREE from 'three';

/** One reusable 64 KiB noise drawing, generated once. Clouds are painted in the
 * existing sky pass: no particles, geometry layers, lights or shadow maps. */
export function createLibertyCloudTexture(){
 const size=256,data=new Uint8Array(size*size);
 const hash=(x:number,y:number)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263);h=Math.imul(h^(h>>>13),1274126177);return((h^(h>>>16))>>>0)/4294967295;};
 const noise=(x:number,y:number,period:number)=>{const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy),a=hash(ix%period,iy%period),b=hash((ix+1)%period,iy%period),c=hash(ix%period,(iy+1)%period),d=hash((ix+1)%period,(iy+1)%period);return(a+(b-a)*sx)*(1-sy)+(c+(d-c)*sx)*sy;};
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  let n=0,weight=.56;for(let p=4;p<=32;p*=2){n+=noise(x/size*p,y/size*p,p)*weight;weight*=.5;}
  data[y*size+x]=Math.round(n/1.05*255);
 }
 const texture=new THREE.DataTexture(data,size,size,THREE.RedFormat);
 texture.name='Liberty painted cloud noise';texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
 texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;
 texture.generateMipmaps=true;texture.needsUpdate=true;return texture;
}

// Flat sky painting with perspective, soft billows and a sun-facing bright edge.
// Three filtered texture reads per sky pixel; mipmaps keep the horizon stable.
export const LIBERTY_CLOUD_SKY_FRAGMENT=`
varying vec3 direction;
uniform vec3 zenith,horizon,cloudLight,cloudShade;
uniform sampler2D cloudNoise;
uniform vec2 cloudSun;
uniform float cloudCover,cloudTime;
void main(){
 vec3 d=normalize(direction);
 float h=max(0.,d.y);
 vec3 sky=mix(horizon,zenith,smoothstep(0.,.8,pow(h,.65)));
 if(d.y>.015){
  vec2 uv=d.xz/(d.y+.20)*.25+vec2(cloudTime*.0008,cloudTime*.0003);
  float broad=texture2D(cloudNoise,uv).r;
  float detail=texture2D(cloudNoise,uv*2.71+vec2(.31,.17)).r;
  float density=broad*.84+detail*.16;
  float threshold=mix(.57,.36,cloudCover);
  float coverage=smoothstep(threshold,threshold+.14,density);
  float sunward=texture2D(cloudNoise,uv+cloudSun*.018).r;
  float edge=clamp((broad-sunward)*9.+.55,0.,1.);
  float fullness=smoothstep(threshold+.06,threshold+.24,density);
  vec3 paint=mix(cloudShade,cloudLight,clamp(edge*.65+(1.-fullness)*.35,.0,1.));
  float fade=smoothstep(.015,.15,d.y);
  sky=mix(sky,paint,coverage*fade*.94);
 }
 gl_FragColor=vec4(sky,1.);
 #include <colorspace_fragment>
}`;
