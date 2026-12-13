import * as THREE from 'three';
/** Sharp, stable source-attributed facade materials. No extra geometry, bitmap
 * windows, bloom, point lights or time-varying noise. Unmatched art is retained. */
export function configureLibertyFacadeMaterial(material:THREE.Material,night:{value:number},scale=1){
 if(!material.userData.libertyFacadeRecipes||material.userData.libertyFacadeConfigured)return;
 if(!(material instanceof THREE.MeshStandardMaterial||material instanceof THREE.MeshLambertMaterial))return;
 material.userData.libertyFacadeConfigured=true;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey.bind(material);
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer);shader.uniforms.libertyFacadeNight=night;shader.uniforms.libertyFacadeScale={value:scale};
  shader.vertexShader='attribute vec4 libertyFacadeCode; varying vec4 vFacadeCode; varying float vFacadeEligible; varying vec3 vFacadeWorld; attribute float libertyWindowEligible;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   vFacadeWorld=(modelMatrix*vec4(transformed,1.0)).xyz;
   vFacadeCode=libertyFacadeCode;vFacadeEligible=libertyWindowEligible;`);
  shader.fragmentShader=`varying vec4 vFacadeCode; varying float vFacadeEligible; varying vec3 vFacadeWorld;
   uniform float libertyFacadeNight;uniform float libertyFacadeScale;
   float facadeHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float facadeBox(vec2 p,vec2 lo,vec2 hi,vec2 aa){vec2 f=smoothstep(lo-aa,lo+aa,p)*(1.0-smoothstep(hi-aa,hi+aa,p));return f.x*f.y;}
   `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <alphamap_fragment>',`
   float facadeWindow=0.0;vec3 facadeRoom=vec3(0.0);
   if(vFacadeCode.x>0.5&&vFacadeEligible>0.99){
   vec3 facadePosition=vFacadeWorld/libertyFacadeScale;
   vec3 facadeNormal=normalize(cross(dFdx(facadePosition),dFdy(facadePosition)));
   bool facadeWall=abs(facadeNormal.y)<0.24&&gl_FrontFacing;
   vec2 facadeUV=vec2(abs(facadeNormal.x)>abs(facadeNormal.z)?facadePosition.z:facadePosition.x,facadePosition.y);
   vec3 facadeTint=vFacadeCode.yzw/255.0;
   if(vFacadeCode.x>3.5&&vFacadeEligible>0.99&&abs(facadeNormal.y)<0.24)discard;
   if(facadeWall){
    if(vFacadeCode.x<1.5){
     vec2 brick=facadeUV/vec2(0.48,0.22);brick.x+=mod(floor(brick.y),2.0)*0.5;
     vec2 edge=min(fract(brick),1.0-fract(brick)),aa=max(fwidth(brick),vec2(0.0001));
     float body=smoothstep(0.035-aa.x,0.035+aa.x,edge.x)*smoothstep(0.055-aa.y,0.055+aa.y,edge.y);
     float detail=1.0-smoothstep(0.20,0.65,max(aa.x,aa.y));
     vec3 brickColor=facadeTint*(0.90+0.16*facadeHash(floor(brick)));
     diffuseColor.rgb=mix(facadeTint,mix(facadeTint*0.74,brickColor,body),detail);
    }else if(vFacadeCode.x<2.5){
     vec2 panel=facadeUV/vec2(2.4,1.2),aa=max(fwidth(panel),vec2(0.0001)),edge=min(fract(panel),1.0-fract(panel));
     float seam=smoothstep(0.006-aa.x,0.006+aa.x,edge.x)*smoothstep(0.006-aa.y,0.006+aa.y,edge.y);
     diffuseColor.rgb=facadeTint*mix(0.92,1.0,seam);
    }else if(vFacadeCode.x<3.5&&facadePosition.y>3.0){
     // Replace the ENTIRE named glass cell, including yellow light baked into
     // GTA artwork. Neither the old colour nor old dark-pixel mask can leak back.
     vec2 room=facadeUV/vec2(2.8,3.4),cell=floor(room),pane=fract(room),aa=max(fwidth(room),vec2(0.0001));
     float frame=facadeBox(pane,vec2(0.13,0.16),vec2(0.87,0.83),min(aa,vec2(0.20)));
     float mullion=1.0-facadeBox(pane,vec2(0.485,0.16),vec2(0.515,0.83),min(aa,vec2(0.03)));
     float glass=frame*mullion;
     float tint=clamp(dot(facadeTint,vec3(0.2126,0.7152,0.0722)),0.045,0.30);
     vec3 cleanGlass=vec3(0.48,0.70,0.88)*tint;
     vec3 panelColor=clamp(facadeTint*1.4,vec3(0.025),vec3(0.72));
     float curtain=smoothstep(0.015,0.045,facadeTint.b-facadeTint.r);
     vec3 frameColor=mix(panelColor,vec3(0.16,0.18,0.19),curtain);
     diffuseColor.rgb=mix(frameColor,cleanGlass,glass);
     if(libertyFacadeNight>0.01){
     float building=facadeHash(floor(facadePosition.xz/40.0));
     float occupied=step(0.34,facadeHash(cell+building*37.0));
     // Fade unresolvable individual rooms out; never average them into bands.
     float resolved=1.0-smoothstep(0.28,0.70,max(aa.x,aa.y));
     facadeWindow=glass*occupied*resolved;
     float warmth=facadeHash(cell+vec2(building*13.0,91.0));
     facadeRoom=mix(vec3(1.0,0.70,0.40),vec3(0.76,0.86,1.0),step(0.82,warmth));
     }
    }
   }
   }
   #include <alphamap_fragment>`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   totalEmissiveRadiance+=facadeRoom*facadeWindow*libertyFacadeNight*0.42;`);
 };
 material.customProgramCacheKey=()=>key()+'|liberty-source-facades-v2';material.needsUpdate=true;
}
