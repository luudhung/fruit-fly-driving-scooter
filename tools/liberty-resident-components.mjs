/** Components with certified homes and daily food/retail access, independent
 * of their size. A small valid neighbourhood is still a real destination. */
import{createLibertyAnchorAccess}from'../worker/liberty-anchor-access.mjs';import{createLibertyTableNavigation,routingTableIndex,routingTableNode}from'../worker/liberty-routing-tables.mjs';
export function libertyResidentComponents(tables,catalog,access){
 const policy=createLibertyAnchorAccess(access,{nodeById:id=>{const i=routingTableIndex(tables,id);return i<0?null:routingTableNode(tables,i);}}),nav=createLibertyTableNavigation(tables,{anchorAllowed:policy.allowed}),components=new Map();
 for(const site of catalog.locations){if(site.residentVisitEligible===false)continue;for(const anchor of nav.anchors(site,'walk',{verifiedOnly:true})){const set=components.get(anchor.component)||new Set();set.add(site.purpose);components.set(anchor.component,set);}}
 return new Set([...components].filter(([,p])=>['housing','food','shopping'].every(k=>p.has(k))).map(([id])=>Number(id)));
}
