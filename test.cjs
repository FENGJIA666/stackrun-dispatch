/* Run node test.cjs. The oracle sees the entire synthetic future. The agent never gets it. */
'use strict';
const a=require('./agent.js'),assert=require('node:assert/strict'),hash=require('node:crypto');
function oracle(config) {
  const {map}=a.world(config);
  const costs={},nodes=Object.keys(a.places);
  for(const u of nodes)costs[u]=Object.fromEntries(nodes.map(v=>[v,u===v?0:Infinity]));
  // Traverse every possible segment in a separate, disposable synthetic world.
  // The test knows the map and the blockage before the real cart moves.
  const probe=a.world(config),visited=new Set();
  function visit(u) {
    for(const e of map.edges) {
      if(visited.has(e)||!e.includes(u))continue;
      visited.add(e);
      const v=e.replace(u,''),r=probe.tool({kind:'move',to:v});
      if(r.status==='closed')continue;
      costs[u][v]=costs[v][u]=r.minutes;
      visit(v);
      assert.equal(probe.tool({kind:'move',to:u}).minutes,r.minutes);
    }
  }
  visit('A');
  for(const k of nodes)for(const u of nodes)for(const v of nodes)costs[u][v]=Math.min(costs[u][v],costs[u][k]+costs[k][v]);
  // Enumerate all 120 orders; skip inaccessible branches. Independent Floyd-Warshall distances.
  let best=0;
  function walk(route,rem) {
    if(rem.length) {for(const k of rem)walk([...route,k],rem.filter(j=>j!==k));return;}
    let t=0,n=0,u='A';
    for(const v of route) {
      if(!Number.isFinite(costs[u][v]))continue;
      t+=1+costs[u][v];u=v;
      if(t<=map.due[v])n++;
    }
    best=Math.max(best,n);
  }
  walk([],a.branches);
  return best;
}
function paired(values) {
  let x=123456789;
  const n=values.length, res=[];
  for(let j=0;j<2000;j++) {
    let s=0;
    for(let k=0;k<n;k++){x=(Math.imul(x,1664525)+1013904223)>>>0;s+=values[Math.floor(x*n/4294967296)];}
    res.push(s/n);
  }
  res.sort((x,y)=>x-y);
  return {wins:values.filter(x=>x>0).length,ties:values.filter(x=>!x).length,losses:values.filter(x=>x<0).length,
    mean:+(values.reduce((s,v)=>s+v,0)/n).toFixed(4),interval:[res[50],res[1949]]};
}
const tracehash=x=>hash.createHash('sha256').update(JSON.stringify(x.trace)).digest('hex');
const results={};
for(const graph of Object.keys(a.graphs)) {
  const values={nearest:[],fixed:[],cold:[],oracle:[]};let closure=0,maximum=0;
  for(let seed=1;seed<=256;seed++) {
    const c={seed,graph,mode:'bridge'};
    const x=a.run(c),y=a.run({...c,mode:'normal'});
    assert.deepEqual(x.trace[0],y.trace[0]);
    const ix=x.trace.findIndex(e=>e.tool==='closure');
    if(ix!==-1) {
      closure++;
      assert.deepEqual(x.trace.slice(0,ix),y.trace.slice(0,ix));
      assert.deepEqual(x.trace[ix].action,y.trace[ix].action);
      assert.equal(x.trace.filter(e=>e.tool==='closure').length,1);
      assert(!x.trace.slice(ix+1).some(e=>e.response?.id==='DH'));
    } else assert.deepEqual(x.trace,y.trace);
    assert.equal(tracehash(a.run(c)),tracehash(x));
    const bound=oracle(c);
    assert(x.onTime<=bound);
    maximum=Math.max(maximum,x.trace.length);
    assert(x.trace.length<80);
    assert.equal(x.delivered,{loops:5,span:2,spur:5,island:4}[graph]);
    assert.equal(x.phase,['span','island'].includes(graph)?'unreachable':'complete');
    values.oracle.push(x.onTime-bound);
    for(const policy of ['nearest','fixed','cold']) {
      const z=a.run(c,policy);
      assert(z.onTime<=bound&&z.delivered===x.delivered);
      values[policy].push(x.onTime-z.onTime);
      if(policy==='cold')assert.equal(z.trace[0].action.samples,0);
    }
  }
  results[graph]={closure,maximum,...Object.fromEntries(Object.entries(values).map(([k,v])=>[k,paired(v)]))};
}
for(const v of [NaN,Infinity,undefined,null,-1,'2',0,31])assert(!a.valid(v));
for(const cfg of [{seed:0},{seed:10000},{seed:1.3},{graph:'unknown'},{mode:'invalid-mode'},{dues:[1,1,1,1,0]},{dues:[1,2]}])assert.throws(()=>a.run(cfg));
const normal=a.run({seed:62,mode:'normal'}),repeat=a.run({seed:62,mode:'duplicate'}),offline=a.run({seed:62,mode:'offline'}),bad=a.run({seed:62,mode:'invalid'});
assert.deepEqual(normal.frames.at(-1).receipts,repeat.frames.at(-1).receipts);
assert.equal(repeat.trace.filter(e=>e.tool==='dedupe').length,5);
assert.equal(repeat.time,normal.time);
assert.equal(offline.trace.filter(e=>e.tool==='timeout').length,3);
assert.equal(offline.phase,'halted');
assert.equal(offline.delivered,0);
assert.equal(bad.frames[1].samples,12);
assert.equal(bad.trace.filter(e=>e.detail.includes('rejected')).length,1);
const demo=a.run({seed:62});
assert.equal(demo.onTime,3);assert.equal(a.run({seed:62},'nearest').onTime,1);
assert.equal(a.run({seed:236}).onTime,3);assert.equal(a.run({seed:236},'fixed').onTime,4);
console.log(JSON.stringify({graphs:results,demoTraceSha256:tracehash(demo)},null,2));
