import * as THREE from 'three';

/** Shared emissive shader, with no extra meshes, textures or point lights.
 * Windows stay fixed in world space when a near tile replaces its far LOD. */
export function configureLibertyNightWindows(material:THREE.Material,night:{value:number},scale=1){
 if(!material.userData.libertyAtlas||material.userData.libertyStreet||material.userData.libertyWindowsConfigured)return;
 if(!(material instanceof THREE.MeshLambertMaterial||material instanceof THREE.MeshStandardMaterial))return;
 material.userData.libertyWindowsConfigured=true;
 const previous=material.onBeforeCompile,key=material.customProgramCacheKey.bind(material);
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer);
  shader.uniforms.libertyWindowNight=night;
  shader.uniforms.libertyWindowScale={value:scale};
  shader.vertexShader='attribute float libertyWindowEligible; varying float vLibertyWindowEligible; varying vec3 vLibertyWindowWorld;\n'+shader.vertexShader;
  shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
   vLibertyWindowEligible = libertyWindowEligible;
   vLibertyWindowWorld = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;`);
  shader.fragmentShader=`varying float vLibertyWindowEligible; varying vec3 vLibertyWindowWorld;
   uniform float libertyWindowNight;
   uniform float libertyWindowScale;
   float libertyRoomHash( vec2 p ) { return fract( sin( dot( p, vec2(127.1,311.7) ) ) * 43758.5453 ); }
   `+shader.fragmentShader;
  shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   if ( libertyWindowNight > 0.01 && gl_FrontFacing && vLibertyWindowEligible > 0.99 ) {
    vec3 wp = vLibertyWindowWorld / libertyWindowScale;
    vec3 wn = normalize( cross( dFdx( wp ), dFdy( wp ) ) );
    // Horizontal roofs, roads, foliage and submerged/low surfaces do not glow.
    if ( abs( wn.y ) < 0.22 && wp.y > 15.0 && diffuseColor.a > 0.98 ) {
     float across = abs( wn.x ) > abs( wn.z ) ? wp.z : wp.x;
     vec2 room = vec2( across / 2.8, wp.y / 3.4 );
     vec2 cell = floor( room ), pane = fract( room );
     float windowFootprint = max(length(dFdx(room)),length(dFdy(room)));
     float windowDetail = 1.0-smoothstep(0.35,0.95,windowFootprint);
     float building = libertyRoomHash( floor( wp.xz / 24.0 ) );
     float occupied = step( 0.54, libertyRoomHash( cell + building * 37.0 ) );
     float frame = smoothstep( 0.16, 0.22, pane.x ) * (1.0-smoothstep(0.73,0.80,pane.x))
                 * smoothstep( 0.21, 0.27, pane.y ) * (1.0-smoothstep(0.72,0.78,pane.y));
     // Follow the darker glass in the original facade; pale masonry and red
     // brick remain unlit. This also keeps bright signs from becoming windows.
     float luminance = dot( diffuseColor.rgb, vec3(0.2126,0.7152,0.0722) );
     float glass = (1.0-smoothstep(0.16,0.34,luminance)) * smoothstep(0.008,0.025,luminance)
                 * (1.0-smoothstep(0.025,0.13,diffuseColor.r-diffuseColor.b));
     float warmth = libertyRoomHash( cell + vec2(building*13.0,91.0) );
     vec3 roomLight = mix( vec3(1.0,0.58,0.24), vec3(0.73,0.85,1.0), step(0.72,warmth) );
     totalEmissiveRadiance += mix(vec3(0.94,0.69,0.39),roomLight,windowDetail) * mix(0.46,occupied,windowDetail) * mix(0.28,frame,windowDetail) * glass * libertyWindowNight
                           * mix(0.58,mix(0.32,0.85,libertyRoomHash(cell+19.0)),windowDetail);
    }
   }`);
 };
 material.customProgramCacheKey=()=>key()+'|liberty-night-windows-stable-v3';material.needsUpdate=true;
}
