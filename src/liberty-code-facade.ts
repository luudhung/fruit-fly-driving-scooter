import * as THREE from 'three';
/** glTF custom attributes carry compiler-proven source facade styles. A code
 * face needs no GTA atlas/UV or texture sample; other source artwork is separate. */
export function installLibertyCodeFacade(mesh:THREE.Mesh){
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];if(!materials.some(m=>m.userData.libertyCodeFacade))return false;
 if(materials.length!==1)throw Error('Code facade primitive must have one material');
 const code=mesh.geometry.getAttribute('_liberty_facade_code'),p=mesh.geometry.getAttribute('position');
 if(!p||!code||code.itemSize!==4||code.count!==p.count||code.normalized||!(code.array instanceof Uint8Array))throw Error('Invalid compiled code facade attributes');
 for(let i=0;i<code.count;i++)if(![1,2,3].includes(code.getX(i)))throw Error('Unknown compiled code facade style');
 const material=materials[0];if(!(material instanceof THREE.MeshStandardMaterial||material instanceof THREE.MeshLambertMaterial)||material.map)throw Error('Compiled code facade must be texture-free');
 mesh.geometry.setAttribute('libertyFacadeCode',code);mesh.geometry.deleteAttribute('_liberty_facade_code');mesh.geometry.setAttribute('libertyWindowEligible',new THREE.Uint8BufferAttribute(new Uint8Array(p.count).fill(255),1,true));material.userData.libertyFacadeRecipes=true;return true;
}
