import * as THREE from 'three';
/** One tiny baked texture; no 3D blades, animation or per-frame work. */
export function createLibertyGrassTexture(){
 const size=256,pixels=new Uint8Array(size*size*4);let seed=0x47524153;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const grid=Float32Array.from({length:64},random);
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){
  const gx=x/32,gz=z/32,ix=Math.floor(gx),iz=Math.floor(gz),u=gx-ix,v=gz-iz;
  const at=(dx:number,dz:number)=>grid[((iz+dz)%8)*8+(ix+dx)%8];
  const patch=(at(0,0)*(1-u)+at(1,0)*u)*(1-v)+(at(0,1)*(1-u)+at(1,1)*u)*v;
  const variation=(patch-.5)*13+(random()-.5)*8,i=(z*size+x)*4;
  pixels[i]=49+variation;pixels[i+1]=68+variation;pixels[i+2]=40+variation*.75;pixels[i+3]=255;
 }
 for(let blade=0;blade<2800;blade++){
  const x=Math.floor(random()*size),z=Math.floor(random()*size),length=2+Math.floor(random()*4),lean=random()-.5,shade=(random()-.4)*16;
  for(let j=0;j<length;j++){const px=(x+Math.round(j*lean)+size)%size,pz=(z-j+size)%size,i=(pz*size+px)*4;pixels[i]=Math.max(0,pixels[i]+shade*.65);pixels[i+1]=Math.max(0,pixels[i+1]+shade);pixels[i+2]=Math.max(0,pixels[i+2]+shade*.4);}
 }
 const texture=new THREE.DataTexture(pixels,size,size,THREE.RGBAFormat);texture.name='Shared dark moss grass';texture.colorSpace=THREE.SRGBColorSpace;texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.magFilter=THREE.LinearFilter;texture.minFilter=THREE.LinearMipmapLinearFilter;texture.generateMipmaps=true;texture.anisotropy=2;texture.needsUpdate=true;return texture;
}
export function applyLibertyGrass(material:THREE.MeshLambertMaterial,texture:THREE.Texture){
 material.color.setHex(0xffffff);material.map=texture;material.userData.libertyGrass=true;
 const previous=material.onBeforeCompile;
 material.onBeforeCompile=(shader,renderer)=>{previous.call(material,shader,renderer);shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`#include <uv_vertex>
 #ifdef USE_MAP
  vMapUv = position.xz / 3.2;
 #endif`);};
 material.customProgramCacheKey=()=>'liberty-dark-grass-v1';material.needsUpdate=true;
}
