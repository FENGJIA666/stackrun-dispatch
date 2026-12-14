/* StackRun. The policy sees the published graph, observed trips, and tool responses only. */
'use strict';
const Stack = (() => {
  const places={A:['Stacks',96,243],B:['Arts',259,95],C:['Law',268,398],D:['Quad',369,231],
    E:['Science',617,88],F:['Music',647,389],G:['Design',803,222],H:['Plaza',561,235]};
  const branches=['B','C','E','F','G'];
  const graphs={loops:'Three crossings',span:'One crossing',spur:'Side streets',island:'Isolated branch'};
  const modes={bridge:'Bridge blocked',normal:'All clear',offline:'Tool outage',invalid:'Bad sensor',duplicate:'Duplicate receipt'};
  const roads=['AB','AC','AD','BD','CD','BE','CF','DH','EH','EG','FH','FG','GH'];
  const features={
    AB:[1,2,2,0], AC:[1,2,0,1], AD:[1,3,0,0], BD:[1,1.7,2,1], CD:[1,1.8,0,0],
    BE:[1,3.7,1,1], CF:[1,4,1,0], DH:[1,2,0,0], EH:[1,1.7,1,0],
    EG:[1,2.3,2,1], FH:[1,1.9,1,1], FG:[1,2.4,0,0], GH:[1,2.5,1,0]
  };
  const prior=[0.4,1.3,0.45,0.9];
  const dot=(x,y)=>x.reduce((s,v,i)=>s+v*y[i],0);
  const round=x=>Math.round(x*100)/100;
  const eta=(id,b)=>Math.max(1,Math.round(dot(features[id],b)));
  // Ridge on four features. Solve (X'X + I) b = X'y + prior via Cholesky.
  function fit(sample) {
    const A=prior.map((_,i)=>prior.map((_,j)=>+(i===j))), y=prior.slice();
    for(const [id,duration] of sample) {
      const x=features[id];
      for(let i=0;i<4;i++) {
        y[i]+=x[i]*duration;
        for(let j=0;j<4;j++) A[i][j]+=x[i]*x[j];
      }
    }
    const L=prior.map(()=>[0,0,0,0]),a=[],b=[0,0,0,0];
    for(let i=0;i<4;i++) {
      for(let j=0;j<=i;j++) {
        const v=A[i][j]-dot(L[i],L[j]);
        L[i][j]=i===j?Math.sqrt(v):v/L[j][j];
      }
      a[i]=(y[i]-L[i].slice(0,i).reduce((z,q,j)=>z+q*a[j],0))/L[i][i];
    }
    for(let i=3;i>=0;i--) b[i]=(a[i]-b.reduce((z,q,j)=>z+L[j][i]*q,0))/L[i][i];
    return b;
  }
  function rng(seed) {
    let z=seed;
    return ()=>{z=(Math.imul(z,1664525)+1013904223)>>>0;return z/4294967296};
  }
  // The synthetic world keeps closures and true costs private until dispatched.
  function world({seed=1,graph='loops',mode='bridge',dues}={}) {
    if(!Number.isInteger(seed)||seed<1||seed>9999||!Object.hasOwn(graphs,graph)||!Object.hasOwn(modes,mode))
      throw RangeError('Use a case from 1 to 9999 and a listed scenario.');
    const random=rng(seed*7789);
    const avoid={loops:[],span:['BE','CF'],spur:['AD','GH','EG'],island:['EG','FG','GH']}[graph];
    const edges=roads.filter(k=>!avoid.includes(k));
    const truth=[random(),0.8+random()*0.95,random()*1.9,random()*1.6];
    const actual=Object.fromEntries(edges.map(k=>[k,Math.max(1,Math.round(dot(features[k],truth)+2.8*random()-1.4))]));
    const due=branches.map((_,i)=>[9,12,20,25,22][i]+Math.floor(random()*13)-5);
    const deadlines=dues||due;
    if(!Array.isArray(deadlines)||deadlines.length!==5||branches.some((k,i)=>!Number.isInteger(deadlines[i])||deadlines[i]<1||deadlines[i]>99))
      throw RangeError('Each deadline must be 1 to 99 minutes after dispatch.');
    const samples=Array.from({length:12},()=>{
      const id=edges[Math.floor(random()*edges.length)];
      return [id,Math.max(1,Math.round(dot(features[id],truth)+2.8*random()-1.4))];
    });
    let observed=false,at='A';
    const served=new Set();
    return {
      map:{edges,due:Object.fromEntries(branches.map((k,i)=>[k,deadlines[i]])),samples},
      tool(action) {
        if(mode==='offline') return {status:'timeout'};
        if(action.kind==='serve') {
          if(action.to!==at||!branches.includes(at)) throw Error('Invalid handoff');
          if(served.has(at)) return {status:'duplicate',id:at};
          served.add(at);
          return {status:'delivered',id:at,minutes:1};
        }
        const id=[at,action.to].sort().join('');
        if(!edges.includes(id)) throw Error('Invalid move');
        if(mode==='bridge'&&id==='DH') return {status:'closed',id,minutes:1};
        at=action.to;
        const omit=mode==='invalid'&&!observed;
        observed=true;
        return {status:'moved',id,minutes:actual[id],sensor:omit?null:actual[id]};
      }
    };
  }
  function paths(from,edges,b) {
    const Q=new Set(Object.keys(places)), cost={[from]:0}, trail={[from]:[from]};
    while(Q.size) {
      const x=[...Q].filter(y=>y in cost).sort((a,c)=>cost[a]-cost[c])[0];
      if(!x)break;
      Q.delete(x);
      for(const id of edges) {
        if(!id.includes(x))continue;
        const y=id.replace(x,''),d=cost[x]+eta(id,b);
        if(Q.has(y)&&d<(cost[y]??Infinity)){cost[y]=d;trail[y]=[...trail[x],y];}
      }
    }
    return {cost,trail};
  }
  function plan({at,time,left,due,edges,samples},strategy) {
    const b=strategy==='fixed'?prior:fit(samples);
    const d=Object.fromEntries([...new Set([at,...left])].map(k=>[k,paths(k,edges,b)]));
    const tasks=left.filter(x=>x in d[at].cost);
    const unreachable=left.filter(k=>!tasks.includes(k));
    let best=null,tried=0;
    function order(k,remaining,t,late,delay,route,walk) {
      if(!remaining.length) {
        tried++;
        const score=late*1e9+delay*1e4+t;
        if(!best||score<best.score)best={score,late,delay,finish:t,route,walk};
        return;
      }
      const choices=strategy==='nearest'?[remaining.slice().sort((p,q)=>d[k].cost[p]-d[k].cost[q])[0]]:remaining;
      for(const target of choices) {
        const finish=t+d[k].cost[target]+1;
        order(target,remaining.filter(x=>x!==target),finish,late+ +(finish>due[target]),
          delay+Math.max(0,finish-due[target]),[...route,target],[...walk,...d[k].trail[target].slice(1)]);
      }
    }
    order(at,tasks,time,0,0,[],[at]);
    const next=best.route[0];
    return {...best,b:b.map(v=>round(v)),tried,unreachable,leg:next?d[at].trail[next].slice(1):[]};
  }
  const valid=x=>Number.isFinite(x)&&x>0&&x<=30;
  function apply(s,r) {
    if(r.status==='duplicate'||(r.status==='delivered'&&Object.hasOwn(s.receipts,r.id))) return 'duplicate ignored';
    if(!valid(r.minutes))throw Error('Invalid clock reading');
    s.time+=r.minutes;
    if(r.status==='closed') {s.blocked.push(r.id);s.edges=s.edges.filter(x=>x!==r.id);s.leg=[];return 'reroute';}
    if(r.status==='moved'){
      s.at=s.leg.shift();s.walk.push(s.at);
      if(!valid(r.sensor))return 'bad sample rejected';
      s.samples.push([r.id,r.sensor]);return 'trip learned';
    }
    if(r.status!=='delivered'||r.id!==s.at||!s.left.includes(s.at)) throw Error('Invalid receipt');
    s.receipts[s.at]=s.time;s.left=s.left.filter(x=>x!==s.at);
    return s.time<=s.due[s.at]?'on time':'late';
  }
  function run(config={},strategy='learn') {
    const w=world(config);
    if(!['learn','cold','fixed','nearest'].includes(strategy))throw Error('Unknown policy');
    const s={...w.map,samples:w.map.samples.slice(),at:'A',time:0,left:[...branches],receipts:{},leg:[],walk:['A'],blocked:[]};
    if(strategy==='cold')s.samples=[];
    const trace=[],frames=[];
    let phase='ready',p=null,retry=0,needPlan=true;
    function log(tool,detail,op=null,out=null) {
      const event={step:trace.length,t:s.time,at:s.at,tool,detail,action:op,response:out};
      trace.push(event);
      frames.push({phase,time:s.time,at:s.at,receipts:{...s.receipts},walk:s.walk.slice(),blocked:s.blocked.slice(),
        samples:s.samples.length,plan:p,leg:s.leg.slice(),event});
    }
    // Replan on each confirmed handoff and every failed edge. Lock the leg between observations.
    while(trace.length<80) {
      if(!s.left.length){phase='complete';log('finish','All five holds handed over.');break;}
      if(needPlan) {
        p=plan(s,strategy);s.leg=p.leg.slice();needPlan=false;
        if(!p.route.length){phase='unreachable';log('stop','No open path to '+s.left.map(x=>places[x][0]).join(', ')+'.');break;}
        phase='planning';log('plan','Next stop is '+places[p.route[0]][0]+'. '+p.tried+' order'+(p.tried===1?'':'s')+' checked.',
          {from:s.at,left:s.left.slice(),samples:s.samples.length},{b:p.b,order:p.route,leg:p.leg,onTime:p.route.length-p.late,unreachable:p.unreachable});
      }
      const action=s.leg.length?{kind:'move',to:s.leg[0]}:{kind:'serve',to:s.at};
      const answer=w.tool(action);
      if(answer.status==='timeout') {
        retry++;phase=retry>=3?'halted':'retry';
        log('timeout',retry>=3?'Three attempts failed. Dispatch stopped.':'No tool response. Retrying once more.',action,answer);
        if(retry>=3)break;
        continue;
      }
      retry=0;
      const effect=apply(s,answer);
      if(answer.status==='closed'){phase='rerouting';log('closure','Footbridge closed. Remove this crossing and replan.',action,answer);needPlan=true;}
      else if(answer.status==='moved'){
        phase='moving';log('drive',places[s.at][0]+' in '+answer.minutes+' min. '+(effect==='bad sample rejected'?'Sensor sample rejected.':strategy==='fixed'?'Fixed model kept.':'Trip added to memory.'),action,answer);
      } else {
        phase='handoff';log('drop',places[s.at][0]+' delivered '+effect+'.',action,answer);needPlan=true;
        if(config.mode==='duplicate') {
          const second=w.tool(action);
          log('dedupe','Repeated receipt for '+places[s.at][0]+' ignored.',action,{...second,effect:apply(s,second)});
        }
      }
    }
    if(trace.length>=80){phase='halted';log('stop','Action limit reached.');}
    const done=Object.keys(s.receipts);
    return {config,strategy,trace,frames,due:s.due,phase,delivered:done.length,onTime:done.filter(k=>s.receipts[k]<=s.due[k]).length,
      time:s.time,edges:w.map.edges,blocked:s.blocked,history:w.map.samples.slice(0,strategy==='cold'?0:12)};
  }
  return {run,plan,world,graphs,modes,places,features,fit,valid,apply,branches,roads};
})();
if(typeof module!=='undefined')module.exports=Stack;
