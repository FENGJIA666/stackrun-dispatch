'use strict';
const $=id=>document.getElementById(id), places=Stack.places;
const clock=t=>String(9+Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0');
const pad=x=>String(x).padStart(2,'0'), label=x=>places[x][0];
let config,shift,position,timer,policies;
function mapBase() {
  let g='<rect width="900" height="490" fill="#ebecd9"/>';
  // All artwork is constructed locally. No tiles or geocoding service.
  g+='<path d="M0 0H900V490H0Z" fill="url(#dots)"/><path fill="#d7e5bd" d="M0 57Q105 17 171 64L80 177 0 151ZM645 0H900V137L838 141Q710 20 645 37ZM0 338L120 324Q191 382 150 490H0ZM797 312L900 305V490H756Z"/>';
  g+='<g fill="none" stroke="#fcfaf0" stroke-width="8"><path d="M0 64H155L335 260 392 472 M0 151L260 466H650 M717 0L864 213 836 490 M100 490V350L385 44H689L900 256 M0 304H372 M648 30L808 215 534 471 M559 0L614 217 560 458"/></g>';
  g+='<path d="M478 -60 C379 110 552 155 457 296 S516 475 435 538" fill="none" stroke="#b4dcd8" stroke-width="77"/><path d="M478 -60 C379 110 552 155 457 296 S516 475 435 538" fill="none" stroke="#83bfbf" stroke-width="53"/>';
  for(const [x,y,w,h] of [[50,55,41,44],[106,76,44,31],[203,37,56,19],[313,43,53,31],[350,92,40,74],[50,367,52,36],[255,234,53,48],[178,221,48,38],[204,295,32,39],[349,405,60,33],[361,349,34,23],[547,33,30,60],[533,124,37,21],[612,176,60,29],[707,31,27,51],[739,337,47,65],[781,426,58,27],[552,308,45,38],[686,292,44,21],[815,29,50,43],[732,178,25,40],[62,415,21,34]]) {
    g+='<g transform="translate('+x+' '+y+')"><rect width="'+w+'" height="'+h+'" y="5" fill="#cbc9b5"/><rect width="'+w+'" height="'+h+'" fill="#f8f3df" stroke="#d7d2bd" stroke-width="2"/><path d="M5 7h'+(w-10)+'" stroke="#ddd4be" stroke-width="3"/></g>';
  }
  let z=15;function rand(){z=z*16807%2147483647;return z/2147483647}
  for(const [cx,cy] of [[93,26],[24,85],[217,154],[381,38],[305,177],[155,446],[137,380],[389,375],[379,302],[175,244],[206,249],[324,465],[538,169],[592,324],[560,436],[622,447],[861,345],[812,385],[870,385],[802,86],[773,61],[692,231],[810,300],[694,132],[206,364]]) {
    for(let i=0;i<7;i++){
      let x=Math.round(cx+64*rand()-32),y=Math.round(cy+54*rand()-27),r=4+Math.round(rand()*8);
      g+='<ellipse cx="'+(x+2)+'" cy="'+(y+4)+'" rx="'+r+'" ry="'+r+'" fill="#b6cca3"/><circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+['#91b481','#afc384','#6b997a'][i%3]+'"/>';
    }
  }
  return g+'<g transform="translate(848 56)"><circle r="26" fill="#fffef3" stroke="#c8d4c1"/><path d="M0 -17 10 12 0 7 -10 12Z" fill="#184137"/><path d="M0 -17 10 12 0 7Z" fill="#779884"/></g>';
}
const ground=mapBase();
function road(u,v,stroke,width,dash='') {
  return '<path d="M'+places[u][1]+' '+places[u][2]+'L'+places[v][1]+' '+places[v][2]+'" fill="none" stroke="'+stroke+'" stroke-width="'+width+'" stroke-linecap="round" stroke-dasharray="'+dash+'"/>';
}
function draw(f) {
  const narrow=innerWidth<610,scale=narrow?1.3:1;
  let g='<svg viewBox="0 0 900 490" role="img" aria-label="Campus map. Cart at '+label(f.at)+'. '+f.event.detail+'"><defs><pattern id="dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.8" fill="#cdd2b4"/></pattern></defs>'+ground;
  for(const [color,w] of [['#b6bfa9',23],['#fffef4',19],['#d7d6be',2]])for(const e of shift.edges)g+=road(e[0],e[1],color,w,w===2?'7 7':'');
  for(let i=1;i<f.walk.length;i++)g+=road(f.walk[i-1],f.walk[i],'#144f43',8);
  if(f.leg.length&&f.phase!=='halted') {
    let r=[f.at,...f.leg];
    for(let i=1;i<r.length;i++)g+=road(r[i-1],r[i],'#e65b2c',8,'11 12');
  }
  if(f.blocked.length)g+=road('D','H','#9c341e',5,'4 10')+'<g transform="translate(469 233)"><circle r="21" fill="#c53819" stroke="#fff" stroke-width="4"/><path d="m-8 -8 16 16m-16 0 16 -16" stroke="white" stroke-width="4"/></g>';
  for(const [k,[name,x,y]] of Object.entries(places)){
    const done=Object.hasOwn(f.receipts,k), active=k===f.at, next=k===f.plan.route[0]&&!done&&f.phase!=='unreachable';
    const color=done?(f.receipts[k]<=shift.due[k]?'#136e50':'#963c28'):next?'#dd532a':'#153f34';
    const stop=Stack.branches.includes(k)||k==='A';
    g+='<g transform="translate('+x+' '+y+') scale('+scale+')">';
    if(stop) {
      g+='<circle r="27" fill="#123c32" opacity=".13" cy="5"/><circle r="25" fill="'+color+'" stroke="#fffefa" stroke-width="4"/>';
      if(done)g+='<path d="m-10 0 7 8 14-16" stroke="white" stroke-width="4" fill="none" stroke-linecap="round"/>';
      else g+='<path d="M-14-5 0-14 14-5Z M-14 10h28v3h-28Z" fill="#fffbe9"/><path d="M-9 -3v11 M-3 -3v11 M3 -3v11 M9 -3v11" stroke="#fffbe9" stroke-width="3.2"/>';
    } else g+='<circle r="10" fill="#fffef4" stroke="#184137" stroke-width="4"/>';
    const w=name.length*11+23,offset=stop?32:17;
    g+='<rect x="'+(-w/2)+'" y="'+offset+'" width="'+w+'" height="29" rx="6" fill="#fffef6" opacity=".97"/><text x="0" y="'+(offset+21)+'" text-anchor="middle" fill="'+color+'" font-size="19">'+name+'</text>';
    if(active)g+='<g transform="translate(0 -50)"><path d="M-29-20h58v33H6L0 21-6 13h-23Z" fill="#fa6b35" stroke="#fffef7" stroke-width="3"/><path d="M-15 -13h5l3 13h16l4-10h-21M-5 4h.1M7 4h.1" fill="none" stroke="#183e36" stroke-width="3.5" stroke-linecap="round"/></g>';
    g+='</g>';
  }
  $('drawing').innerHTML=g+'</svg>';
}
function show(i) {
  const last=shift.frames.length-1;
  position=Math.min(last,Math.max(0,i));
  if(position===last)pause();
  const f=shift.frames[position],e=f.event;
  $('time').value=position;$('cursor').textContent=pad(position+1)+' / '+pad(last+1);
  $('clock').textContent=clock(f.time);
  $('play').textContent=timer?'Ⅱ Pause':position===last?'▶ Replay':'▶ Run agent';
  $('step').disabled=$('end').disabled=position===last;
  $('back').disabled=position===0;
  $('counter').textContent=Object.keys(f.receipts).length+' / 5';
  $('status').textContent=f.phase.toUpperCase()+' · '+f.samples+' TRIPS';
  $('decision').textContent=e.detail;
  $('status').parentElement.classList.toggle('alert',['closure','timeout','stop'].includes(e.tool));
  $('jobs').innerHTML=Stack.branches.map(k=>{
    const t=f.receipts[k],lost=f.plan.unreachable.includes(k),late=t&&t>shift.due[k];
    return '<tr><td>'+label(k)+'</td><td>'+clock(shift.due[k])+'</td><td class="'+(t?late?'late':'good':lost?'late':'')+'">'+
      (t?(late?'Late ':'✓ ')+clock(t):lost?'No path':f.phase==='halted'?'Paused':f.plan.route[0]===k?'Next':'Waiting')+'</td></tr>';
  }).join('');
  $('log').innerHTML=shift.trace.slice(Math.max(0,position-3),position+1).reverse().map(e=>
    '<button class="row '+(e.step===position?'current':'')+'" data-step="'+e.step+'"><span>'+clock(e.t)+'</span><b>'+e.tool+'</b><span>'+e.detail+'</span></button>').join('');
  $('payload').textContent=JSON.stringify(e,null,2);
  draw(f);
}
function pause(){clearInterval(timer);timer=null}
function jump(i){pause();show(i)}
function load(c) {
  pause();
  config=c;
  shift=Stack.run(c);policies=[shift,...['nearest','fixed','cold'].map(x=>Stack.run(c,x))];
  $('time').max=shift.frames.length-1;
  $('case').textContent='CASE '+c.seed+' · '+Stack.graphs[c.graph].toUpperCase()+' · '+Stack.modes[c.mode].toUpperCase();
  $('scores').innerHTML=policies.map((r,i)=>'<div><span>'+['Adaptive','Nearest','Fixed','Cold'][i]+'</span><meter aria-label="'+r.strategy+' on time" min="0" max="5" value="'+r.onTime+'"></meter><strong>'+r.onTime+'/5</strong></div>').join('');
  $('loss').textContent=c.seed===236?'Return to case 62 ↗':'Load a case the agent loses ↗';
  $('event').open=false;show(0);
}
const standard=seed=>({seed,graph:'loops',mode:'bridge'});
$('play').onclick=()=>{
  if(timer){jump(position);return;}
  if(position===shift.frames.length-1)position=0;
  timer=setInterval(()=>show(position+1),1250);show(position);
};
$('step').onclick=()=>jump(position+1);
$('back').onclick=()=>jump(position-1);
$('end').onclick=()=>jump(shift.frames.length-1);
$('reset').onclick=()=>jump(0);
$('time').oninput=e=>jump(+e.target.value);
$('log').onclick=e=>{const row=e.target.closest('[data-step]');if(row)jump(+row.dataset.step)};
$('loss').onclick=()=>{load(standard(config.seed===236?62:236));window.scrollTo(0,0)};
$('explain').onclick=()=>{jump(position);$('guide').showModal()};
$('dismiss').onclick=()=>$('guide').close();
for(const [id,opts] of [['graph',Stack.graphs],['mode',Stack.modes]]) for(const [k,v] of Object.entries(opts))$(id).add(new Option(v,k));
$('deadlines').innerHTML=Stack.branches.map(k=>'<label>'+label(k)+'<input id="due'+k+'" type="number" min="1" max="99" required></label>').join('');
function dueInputs(d){Stack.branches.forEach(k=>$('due'+k).value=d[k]);}
$('setup').onclick=()=>{
  jump(position);
  for(const k of ['seed','graph','mode'])$(k).value=config[k];
  dueInputs(shift.due);$('warning').textContent='';$('edit').showModal();
};
function updateDefaults(){try{dueInputs(Stack.world({seed:+$('seed').value,graph:$('graph').value}).map.due)}catch{}}
$('seed').onchange=updateDefaults;
$('cancel').onclick=()=>$('edit').close();
$('settings').onsubmit=e=>{
  e.preventDefault();
  try{load({seed:+$('seed').value,graph:$('graph').value,mode:$('mode').value,dues:Stack.branches.map(k=>+$('due'+k).value)});$('edit').close()}
  catch(err){$('warning').textContent=err.message}
};
$('download').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify({...shift,frames:undefined,comparison:policies.map(x=>({policy:x.strategy,onTime:x.onTime}))},null,2)],{type:'application/json'}));
  a.download='stackrun-case-'+config.seed+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1200);
};
window.addEventListener('resize',()=>draw(shift.frames[position]));
load(standard(62));
