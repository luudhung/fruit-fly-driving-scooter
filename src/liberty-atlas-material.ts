import * as THREE from 'three';
/** Keep the source map's repeating UVs while batching many GTA materials into
 * one atlas draw. Exported COLOR_0 stores offset X/Y and the inner cell scale,
 * not a surface tint. Overview vertex colors are ordinary colors and untouched. */
export function configureLibertyAtlas(material:THREE.Material){
 if(!material.userData.libertyAtlas||material.userData.libertyAtlasConfigured)return;
 if(!(material instanceof THREE.MeshStandardMaterial||material instanceof THREE.MeshBasicMaterial||material instanceof THREE.MeshLambertMaterial))throw Error('Unsupported Liberty City atlas material');
 material.userData.libertyAtlasConfigured=true;material.vertexColors=true;
 if(material.map){material.map.anisotropy=4;material.map.minFilter=THREE.LinearMipmapLinearFilter;material.map.generateMipmaps=true;}
 const previous=material.onBeforeCompile,cache=material.customProgramCacheKey.bind(material);
 material.onBeforeCompile=(shader,renderer)=>{
  previous.call(material,shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>','// COLOR_0 contains the Liberty City atlas transform.')
   .replace('#include <map_fragment>',`#ifdef USE_MAP
    bool libertyOpaqueBack = false;
    if ( ! gl_FrontFacing ) {
      vec2 libertyAtlasSize = vec2( textureSize( map, 0 ) );
      float libertySurfaceRole = textureLod( map, vColor.rg - vec2( 1.5 ) / libertyAtlasSize, 0.0 ).a;
      libertyOpaqueBack = libertySurfaceRole > 0.98;
    }
    if ( ! libertyOpaqueBack ) {
      vec2 libertyAtlasUV = vColor.rg + fract( vMapUv ) * vColor.b;
      vec4 sampledDiffuseColor = textureGrad( map, libertyAtlasUV, dFdx( vMapUv ) * vColor.b, dFdy( vMapUv ) * vColor.b );
      diffuseColor *= sampledDiffuseColor;
    } else {
      diffuseColor = vec4( vec3( 0.008 ), 1.0 );
    }
   #endif`);
 };
 material.customProgramCacheKey=()=>cache()+'|liberty-atlas-v1';material.needsUpdate=true;
}
