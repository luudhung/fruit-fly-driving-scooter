import{sourceMetroSignature,upgradedMetroSignature,metroLayout}from'./liberty-metro-layout-data.mjs';
/** Source-pinned, independently audited rail/lift/support replacement. Only
 * metro geometry is replaced; the original map assets stay immutable. */
export function metroLayoutSignature(value){let a=2166136261,b=0x9e3779b9;for(const c of JSON.stringify(value)){const n=c.charCodeAt(0);a=Math.imul(a^n,16777619);b=Math.imul(b^n,2246822519);}return(a>>>0).toString(16).padStart(8,'0')+(b>>>0).toString(16).padStart(8,'0');}
export function applyLibertyMetroLayout(services){
 if(!services?.metro?.lines?.some(l=>l.id==='L5'))return services;
 const signature=metroLayoutSignature(services.metro);if(signature===upgradedMetroSignature)return services;
 if(signature!==sourceMetroSignature)throw Error('Metro layout does not match its reviewed source');
 return{...services,metro:structuredClone(metroLayout)};
}
