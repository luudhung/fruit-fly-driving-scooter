import fs from'node:fs/promises';import path from'node:path';
const root=process.argv[2]||'work/liberty-exterior',m=JSON.parse(await fs.readFile(path.join(root,'manifest.json'))),file=path.join(root,m.navigation.url),g=JSON.parse(await fs.readFile(file)),walks=JSON.parse(await fs.readFile(path.join(root,'bridge-walks.json'))),services=JSON.parse(await fs.readFile(path.join(root,m.services.url)));
if(g.format!=='liberty-navigation-packed-v2')throw Error('Expected packed v2 graph');
if(g.bridgeWalksInstalled)throw Error('Bridge promenades already installed; rebuild from pre-install graph first');
let pedestrianOnly=0;const connections=[];
for(const walk of walks){
 const source=walk.points,points=[];
 for(let i=0;i<source.length-1;i++){const a=source[i],b=source[i+1],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/1.5);for(let j=0;j<n;j++){const t=j/n;points.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});}}
 points.push(source.at(-1));walk.points=points;
 for(const node of g.nodes){if(node[0]<points[0].x-1||node[0]>points.at(-1).x+1)continue;const p=points.reduce((best,p)=>Math.abs(p.x-node[0])<Math.abs(best.x-node[0])?p:best,points[0]);if(Math.abs(p.z-node[2])<walk.width/2+.5&&Math.abs(p.y-node[1])<.65){node[3]=1;pedestrianOnly++;}}
 // Only bridge-floor landings at matching height may connect to the new deck.
 const landingRows=[points[0],points.at(-1)].map(p=>g.nodes.map((n,i)=>({i,n,d:Math.hypot(n[0]-p.x,n[2]-p.z)})).filter(r=>((r.n[3]??3)&1)&&r.d<6&&Math.abs(r.n[1]-p.y)<.65).sort((a,b)=>a.d-b.d).slice(0,4));
 if(landingRows.some(r=>!r.length))throw Error('Missing real bridge landing');
 const start=g.nodes.length;
 for(const p of points)g.nodes.push([p.x,p.y,p.z,1]);
 for(let i=1;i<points.length;i++)g.edges.push([start+i-1,start+i,[],1]);
 landingRows.forEach((rows,end)=>{for(const row of rows)g.edges.push([start+(end?points.length-1:0),row.i,[],1]);connections.push({bridge:walk.id,end,nodes:rows.map(r=>r.i)});});
}
g.edges=g.edges.filter(e=>{const mode=(e[3]??7)&(g.nodes[e[0]][3]??3)&(g.nodes[e[1]][3]??3);if(!mode)return false;e[3]=mode;return true;});g.bridgeWalksInstalled=true;
services.bridgeWalks=walks;await fs.writeFile(path.join(root,m.services.url),JSON.stringify(services));await fs.writeFile(file,JSON.stringify(g));m.services.bytes=(await fs.stat(path.join(root,m.services.url))).size;m.navigation.bytes=(await fs.stat(file)).size;m.navigation.nodes=g.nodes.length;m.navigation.edges=g.edges.length;await fs.writeFile(path.join(root,'manifest.json'),JSON.stringify(m,null,2));console.log(JSON.stringify({bridgeWalks:walks.map(w=>({id:w.id,width:w.width,points:w.points.length})),pedestrianOnly,connections}));
