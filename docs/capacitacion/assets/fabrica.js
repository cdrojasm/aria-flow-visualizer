// ARIA · Programa de capacitación — línea de producción de ARIA en pixel art (dibujo + controlador de láminas).
// Un solo recuadro se mueve a la lámina activa (.slide[data-fa-mode]). Modos: layers (capas 1-5), role (Mi rol), scenes (casos de uso).
(function(){

/* ============ DIBUJO (solo canvas) ============ */
const W=640,H=320;
const cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d');ctx.imageSmoothingEnabled=false;
const off=document.createElement('canvas');off.width=W;off.height=H;const g=off.getContext('2d');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const C={ink:'#0a2249',wall:'#e4ecf6',wall2:'#d6e1ef',wall3:'#c8d6e8',win:'#a9cde6',floorA:'#cfdbea',floorB:'#c4d3e6',
 steelHi:'#e8eff8',steel:'#9fb2cb',steelMid:'#7c92b0',steelDk:'#566f93',navy:'#0a2249',navy2:'#16407a',blue:'#1464a5',blueL:'#4b94d3',cyan:'#9fd3ee',
 amber:'#d9962b',amberL:'#efc16b',green:'#2fa675',greenL:'#7fd1ae',violet:'#7a69d6',violetL:'#b3a8ee',red:'#cf5a4a',redL:'#ec9b8f',cream:'#f6f1e0',
 belt:'#3b4c6b',beltHi:'#566b90',belt2:'#2b3a57',glass:'#bfe0f3'};
const R=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h))};
const OL=(x,y,w,h,c,hi,lo)=>{R(x-1,y-1,w+2,h+2,C.ink);R(x,y,w,h,c);if(hi){R(x,y,w,1,hi);R(x,y,1,h,hi)}if(lo){R(x,y+h-2,w,2,lo);R(x+w-1,y,1,h,lo)}};
const disc=(cx,cy,r,c)=>{for(let dy=-r;dy<=r;dy++){const w=Math.floor(Math.sqrt(r*r-dy*dy+r*.5));R(cx-w,cy+dy,2*w+1,1,c)}};
const ringD=(cx,cy,r,c,ci)=>{disc(cx,cy,r+1,C.ink);disc(cx,cy,r,c);if(ci)disc(cx,cy,r-2,ci)};
const line=(x1,y1,x2,y2,c,w=1)=>{x1=Math.round(x1);y1=Math.round(y1);x2=Math.round(x2);y2=Math.round(y2);
  const dx=Math.abs(x2-x1),dy=-Math.abs(y2-y1),sx=x1<x2?1:-1,sy=y1<y2?1:-1;let e=dx+dy,n=0;
  for(;;){R(x1,y1,w,w,c);if((x1===x2&&y1===y2)||n++>2000)break;const e2=2*e;if(e2>=dy){e+=dy;x1+=sx}if(e2<=dx){e+=dx;y1+=sy}}};
const gear=(cx,cy,r,c,ph)=>{for(let k=0;k<8;k++){const a=(k*45+(ph%2)*22)*Math.PI/180;R(cx+Math.cos(a)*(r+1)-1,cy+Math.sin(a)*(r+1)-1,3,3,c)}
  disc(cx,cy,r,c);disc(cx,cy,Math.max(1,r-3),C.steelDk);disc(cx,cy,1,C.ink)};
const F5={A:[".###.","#...#","#...#","#####","#...#","#...#","#...#"],R:["####.","#...#","#...#","####.","#.#..","#..#.","#...#"],I:["#####","..#..","..#..","..#..","..#..","..#..","#####"]};
const bigText=(s,x,y,sc,c)=>{[...s].forEach((ch,i)=>F5[ch].forEach((row,j)=>[...row].forEach((p,k)=>{if(p==='#')R(x+(i*6+k)*sc,y+j*sc,sc,sc,c)})))};
const F3={0:["###","#.#","#.#","#.#","###"],1:[".#.","##.",".#.",".#.","###"],2:["###","..#","###","#..","###"],3:["###","..#","###","..#","###"],4:["#.#","#.#","###","..#","..#"],
 5:["###","#..","###","..#","###"],6:["###","#..","###","#.#","###"],7:["###","..#","..#","..#","..#"],8:["###","#.#","###","#.#","###"],9:["###","#.#","###","..#","###"],
 v:["#.#","#.#","#.#","#.#",".#."],'{':[".##","#..","##.","#..",".##"],'}':["##.","..#",".##","..#","##."]};
const tiny=(s,x,y,c)=>{[...String(s)].forEach((ch,i)=>(F3[ch]||[]).forEach((row,j)=>[...row].forEach((p,k)=>{if(p==='#')R(x+i*4+k,y+j,1,1,c)})))};

const SK={a:'#e8c4a0',b:'#c99a74',c:'#a06f4f',d:'#f0d2b6'},SKD={a:'#c99f7a',b:'#a87a56',c:'#7f5238',d:'#d4b090'};
function person(x,y,o,bob){
  y-=bob||0;const sh=o.shirt2||o.shirt,P=[
   [x+3,y+2,7,7,o.skin],[x+3,y,7,3,o.hair],[x+2,y+1,1,5,o.hair],[x+10,y+1,1,5,o.hair],
   [x+2,y+10,9,7,o.shirt],[x,y+10,2,7,sh],[x+11,y+10,2,7,sh],[x,y+17,2,2,o.skin],[x+11,y+17,2,2,o.skin],
   [x+3,y+17,3,4,o.pants],[x+7,y+17,3,4,o.pants],[x+2,y+21,4,2,C.ink],[x+7,y+21,4,2,C.ink]];
  P.forEach(p=>R(p[0]-1,p[1]-1,p[2]+2,p[3]+2,C.ink));P.forEach(p=>R(p[0],p[1],p[2],p[3],p[4]));
  R(x+5,y+5,1,2,C.ink);R(x+8,y+5,1,2,C.ink);R(x+6,y+8,2,1,o.skinD||o.skin);R(x+2,y+14,9,3,sh);R(x+2,y+16,9,1,o.pants);
  if(o.hair!==o.skin)R(x+3,y,3,1,o.hairHi||o.hair);
  if(o.glasses){R(x+4,y+5,3,2,C.glass);R(x+8,y+5,3,2,C.glass);R(x+7,y+5,1,1,C.ink);R(x+4,y+5,1,1,C.ink)}
  if(o.headset){R(x+1,y+4,2,5,C.navy);R(x+10,y+4,2,5,C.navy);R(x+3,y+1,7,1,C.navy);R(x+3,y+9,4,1,C.navy)}
  if(o.hat){R(x+2,y-1,9,4,o.hat);R(x+1,y+3,11,1,o.hat);R(x+3,y-1,3,1,C.cream)}
  if(o.tie){R(x+6,y+10,1,6,o.tie);R(x+5,y+10,3,1,C.cream)}
  if(o.lapel){R(x+5,y+10,3,7,o.lapel);R(x+9,y+12,2,2,o.badge||C.violet)}
  if(o.clip){R(x+11,y+11,6,8,C.ink);R(x+12,y+12,4,6,C.cream);R(x+13,y+10,2,2,C.steelDk)}
}
function robotBig(x,y,bob,sil){y-=bob||0;const t=sil?'#8d9ab5':null;
  OL(x+3,y+19,5,5,t||C.steelMid,null,null);OL(x+10,y+19,5,5,t||C.steelMid,null,null);R(x+2,y+24,7,2,C.ink);R(x+9,y+24,7,2,C.ink);
  OL(x-2,y+10,4,9,t||C.steel,t||C.steelHi,null);OL(x+16,y+10,4,9,t||C.steel,t||C.steelHi,null);
  OL(x+2,y+9,14,10,t||C.cyan,t||'#e6f6fd',t||C.blueL);R(x+5,y+11,8,6,t||C.navy);
  if(!t){[0,1,2].forEach(i=>R(x+6+i*3,y+13,2,2,((Math.floor(Date.now()/300)+i)%3===0)?C.amberL:C.green))}
  OL(x+3,y,12,9,t||C.steelHi,t||'#fff',t||C.steel);R(x+5,y+2,8,5,t||C.navy);
  if(!t){R(x+6,y+4,2,2,C.cyan);R(x+10,y+4,2,2,C.cyan)}
  R(x+8,y-4,2,4,t||C.steelDk);R(x+7,y-6,4,3,t||C.amber);
  if(!t){OL(x+17,y+15,7,9,C.navy,null,null);R(x+19,y+17,3,1,C.cyan);R(x+19,y+19,3,1,C.greenL)}}
function robotSmall(x,y,bob,kind,sil){y-=bob||0;const col=sil?'#8d9ab5':({assist:C.cyan,opt:C.violetL,voice:C.blueL})[kind];
  const dk=sil?'#8d9ab5':({assist:C.blueL,opt:C.violet,voice:C.blue})[kind];
  if(kind!=='assist'){OL(x+3,y+14,3,4,dk,null,null);OL(x+8,y+14,3,4,dk,null,null)}
  OL(x+1,y+8,11,6,col,'#fff',dk);OL(x-1,y+9,3,5,dk,null,null);OL(x+11,y+9,3,5,dk,null,null);
  OL(x+2,y,9,8,col,'#fff',dk);R(x+4,y+3,2,2,sil?'#8d9ab5':C.navy);R(x+8,y+3,2,2,sil?'#8d9ab5':C.navy);R(x+6,y-3,1,3,dk);R(x+5,y-4,3,2,C.amber);
  if(kind==='voice'&&!sil){R(x,y+3,2,4,C.navy);R(x+11,y+3,2,4,C.navy);R(x+2,y+7,5,1,C.navy)}
  if(kind==='opt'&&!sil){OL(x+13,y+6,2,10,C.steelMid,null,null);OL(x+12,y+4,5,3,C.steelHi,null,null)}
  if(kind==='assist'&&!sil){R(x+3,y+14,3,3,C.amberL);R(x+8,y+14,3,3,C.amberL)}}

/* ---- rutas ---- */
function route(pts){let L=0;const seg=[];for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],l=Math.abs(b[0]-a[0])+Math.abs(b[1]-a[1]);seg.push([a,b,l,L]);L+=l}
  return{L,at(d){d=((d%L)+L)%L;for(const[a,b,l,s]of seg)if(d<=s+l){const f=l?(d-s)/l:0;return[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f]}return pts[pts.length-1]},
  draw(c,w=2){seg.forEach(([a,b])=>R(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.abs(b[0]-a[0])+w,Math.abs(b[1]-a[1])+w,c))}}}
const RA=route([[28,196],[560,196]]);
const RB=route([[28,196],[320,196],[320,170],[404,170],[404,196],[560,196]]);
const RC=route([[28,196],[320,196],[320,268],[452,268],[452,196],[560,196]]);
const RD=route([[28,196],[66,196],[66,268],[452,268],[452,196],[560,196]]);
const RBACK=route([[580,208],[580,300],[124,300],[124,104],[156,104]]);
const CV_=route([[566,56],[566,16],[66,16],[66,148]]),CA_=route([[572,56],[572,21],[262,21],[262,134]]),CN_=route([[604,114],[604,238],[392,238],[392,240]]);

/* ---- cambio de motor (aparejo) ---- */
const SW={run:false,start:0,dur:12000,eng:13,slots:[14,null],src:0,dst:1,lampOn:false};
const SLOTX=[378,404],ENGX=332,HYUP=46,HYDN=72;
const SEGS=[['wait',.05],['move',.08,'src','eng',null],['lower',.06,null],['lift',.06,'old'],['move',.10,'eng','dst','old'],['lower',.06,'old'],['lift',.05,null],['move',.08,'dst','src',null],['lower',.06,null],['lift',.06,'new'],['move',.10,'src','eng','new'],['lower',.08,'new']];
const SEGT=SEGS.reduce((a,s)=>a+s[1],0);
function startSwap(now){if(SW.run)return;if(reduce){applySwap();return}SW.src=SW.slots[0]!=null?0:1;SW.dst=1-SW.src;SW.run=true;SW.start=now}
function applySwap(){const s=SW.slots[0]!=null?0:1,d=1-s,old=SW.eng;SW.eng=SW.slots[s];SW.slots[s]=null;SW.slots[d]=old}
function hoistState(p){let q=p*SEGT,acc=0,idx=0;for(;idx<SEGS.length;idx++){if(q<=acc+SEGS[idx][1]+1e-9)break;acc+=SEGS[idx][1]}if(idx>=SEGS.length)idx=SEGS.length-1;
  const sg=SEGS[idx],f=Math.min(1,Math.max(0,(q-acc)/sg[1])),px=k=>k==='eng'?ENGX:SLOTX[k==='src'?SW.src:SW.dst];
  let tx=SLOTX[SW.src],hy=HYUP;
  if(sg[0]==='move'){tx=px(sg[2])+(px(sg[3])-px(sg[2]))*f;hy=HYUP}
  else if(sg[0]==='lower'){tx=idx===2||idx===11?ENGX:(idx===5?SLOTX[SW.dst]:SLOTX[SW.src]);hy=HYUP+(HYDN-HYUP)*f}
  else if(sg[0]==='lift'){tx=idx===3?ENGX:(idx===6?SLOTX[SW.dst]:SLOTX[SW.src]);hy=HYDN-(HYDN-HYUP)*f}
  else{tx=SLOTX[SW.src]}
  return{tx,hy,idx,carry:sg[0]==='wait'?null:(sg[2]&&sg[0]!=='move'?(sg[0]==='lower'&&idx===2?null:sg[2]):(sg[0]==='move'?sg[4]:null))}}
function motor(x,y,ver,glow){OL(x,y,24,26,C.navy2,C.blueL,C.navy);[3,10,17].forEach(a=>{R(x+a,y-3,3,3,C.steelMid);R(x+a,y-3,3,1,C.steelHi)});
  gear(x+12,y+11,5,C.amberL,glow?1:0);OL(x+3,y+19,16,5,C.cream,null,null);tiny('v'+ver,x+5,y+20,C.navy);R(x+19,y+3,3,3,glow?C.amberL:C.green)}

/* ---- escena ---- */
function bg(){
  R(0,0,W,H,C.wall);
  for(let x=0;x<W;x+=40)R(x,12,1,194,C.wall2);for(let y=46;y<206;y+=40)R(0,y,W,1,C.wall2);
  for(let x=14;x<W;x+=64){R(x-1,17,30,13,C.ink);R(x,18,28,11,C.win);R(x+13,18,2,11,C.wall);R(x+2,19,6,2,'#d7ecf8')}
  for(let y=206;y<H;y+=12)for(let x=0;x<W;x+=12)R(x,y,12,12,((x/12+y/12)&1)?C.floorA:C.floorB);
  R(0,203,W,3,C.steelMid);R(0,203,W,1,C.steelHi);
  R(0,0,W,12,C.navy);for(let x=0;x<W;x+=80)R(x,0,4,12,C.navy2);for(let x=40;x<W;x+=80){R(x-8,12,18,3,C.amberL);R(x-6,15,14,2,C.cream)}
}
function cables(t){CV_.draw('#c9962f');CA_.draw('#8b7bd0');CN_.draw('#3f9a93');
  if(!reduce)[[CV_,.02],[CA_,.017],[CN_,.014]].forEach(([r,v])=>{for(let k=0;k<3;k++){const p=r.at(t*v+k*r.L/3);R(p[0]-1,p[1]-1,4,4,C.cream)}})}
function structure(){
  [146,308,420,552].forEach(x=>{R(x,120,5,86,C.steelDk);R(x,120,1,86,C.steelMid)});
  R(140,112,142,5,C.steelMid);R(140,112,142,1,C.steelHi);R(140,117,142,3,C.steelDk);
  R(306,112,334,5,C.steelMid);R(306,112,334,1,C.steelHi);R(306,117,334,3,C.steelDk);
  for(let x=148;x<282;x+=16){line(x,120,x+8,128,C.steelDk);line(x+8,128,x+16,120,C.steelDk)}
  for(let x=308;x<640;x+=16){line(x,120,x+8,128,C.steelDk);line(x+8,128,x+16,120,C.steelDk)}
  R(140,100,142,1,C.steelHi);R(140,106,142,1,C.steelMid);R(306,100,334,1,C.steelHi);R(306,106,334,1,C.steelMid);
  for(let x=142;x<282;x+=24)R(x,100,2,12,C.steelHi);for(let x=308;x<640;x+=24)R(x,100,2,12,C.steelHi);
  R(140,112,1,94,C.steelHi);R(146,112,1,94,C.steelHi);for(let y=116;y<204;y+=6)R(140,y,7,1,C.steelMid);
}
function beltH(x1,x2,y,ph,dir){R(x1,y-4,x2-x1,8,C.belt);R(x1,y-4,x2-x1,2,C.beltHi);R(x1,y+2,x2-x1,2,C.belt2);
  for(let x=x1-8+((dir*ph%8)+8)%8;x<x2;x+=8)if(x>=x1)R(x,y-1,3,2,C.belt2)}
function beltV(x,y1,y2,ph,dir){R(x-4,y1,8,y2-y1,C.belt);R(x-4,y1,2,y2-y1,C.beltHi);R(x+2,y1,2,y2-y1,C.belt2);
  for(let y=y1-8+((dir*ph%8)+8)%8;y<y2;y+=8)if(y>=y1)R(x-1,y,2,3,C.belt2)}
function belts(ph){
  beltH(124,580,300,ph,-1);beltV(580,206,300,ph,1);beltV(124,104,300,ph,-1);beltH(124,160,104,ph,1);
  beltH(66,454,268,ph,1);beltV(66,200,268,ph,1);beltV(320,200,268,ph,1);beltV(452,200,268,ph,-1);
  beltV(320,170,192,ph,-1);beltH(320,406,170,ph,1);beltV(404,170,192,ph,1);
  beltH(28,562,196,ph,1);for(let x=40;x<560;x+=48)R(x,200,3,6,C.steelDk);
}
function packages(t){
  const seq=[RA,RD,RA,RC,RB,RA,RD,RC,RA,RB,RD,RA];
  seq.forEach((rt,i)=>{const d=(reduce?i*38:t*.03)+i*rt.L/seq.length,p=rt.at(d),x=p[0],y=p[1];
    let mark=C.red;if(rt===RD&&x>=70)mark=C.amber;else if(x>=148&&x<292)mark=C.green;else if(x>=292)mark=C.blueL;if(x>=470)mark=(i%2?C.red:C.green);
    OL(x-4,y-8,7,6,'#caa465','#e6c98c','#a07c3a');R(x-2,y-6,3,2,C.cream);R(x-1,y-5,1,1,mark)});
  for(let i=0;i<5;i++){const p=RBACK.at((reduce?i*40:t*.02)+i*RBACK.L/5);R(p[0]-2,p[1]-2,5,5,C.ink);R(p[0]-1,p[1]-1,3,3,C.violetL)}
}
function groundMachines(t,tick){
  // ARIC
  OL(6,168,26,38,C.steel,C.steelHi,C.steelMid);for(let i=0;i<5;i++){R(9,172+i*7,20,5,C.steelDk);R(11,174+i*7,2,2,((tick+i)%3)?C.green:C.amber);R(16,174+i*7,10,1,C.steelHi)}
  R(18,160,2,8,C.steelDk);R(16,158,6,3,C.amber);R(32,190,8,8,C.steelMid);R(34,194,4,1,C.amberL);
  // llave de paso: desviador
  OL(48,160,36,36,C.steel,C.steelHi,C.steelMid);R(52,170,28,18,C.navy);
  const up=(tick%2===0);line(58,up?174:184,74,up?184:174,C.amberL,2);R(54,170,26,1,C.navy2);
  R(52,164,6,4,C.amber);R(74,164,6,4,C.green);for(let i=0;i<6;i++)R(54+i*4,190,3,3,i<4?C.amber:C.steelDk);
  R(65,148,2,12,C.steelDk);ringD(66,146,8,C.amber,C.amberL);disc(66,146,3,C.amber);R(58,145,17,2,C.amber);R(65,138,2,17,C.amber);R(84,190,6,8,C.steelMid);R(62,198,8,6,C.steelMid);
  // esquema y reglas
  OL(96,158,5,46,C.steelMid,C.steelHi,C.steelDk);OL(114,158,5,46,C.steelMid,C.steelHi,C.steelDk);OL(94,154,26,8,C.steelHi,'#fff',C.steel);R(103,156,8,3,C.green);
  if(reduce||(tick%2))R(102,178,12,1,C.greenL);R(102,183,12,1,C.greenL);
  // ARIA
  OL(148,140,144,49,C.steel,C.steelHi,C.steelMid);OL(144,132,152,10,C.steelDk,C.steelMid,C.navy);
  for(let x=156;x<290;x+=22)R(x,135,10,3,(Math.floor(x/22)+tick)%3?C.amberL:C.cream);
  OL(190,144,60,16,C.navy,C.navy2,null);bigText('ARIA',197,145,2,C.cyan);
  const act=reduce?2:(Math.floor(t/500)%8);
  for(let i=0;i<7;i++){const x=162+i*17;OL(x,164,14,20,C.steelHi,'#fff',C.steel);R(x+2,166,10,6,i===act?C.green:C.navy);if(i===act)R(x+4,168,6,2,C.greenL);else R(x+3,169,2,2,C.cyan);
    tiny(i+1,x+5,175,C.navy);R(x+2,181,10,1,C.steelMid);if(i<6)R(x+14,172,3,2,C.steelDk)}
  for(let x=148;x<292;x+=8)R(x,186,4,3,C.ink);R(148,186,144,1,C.amber);
  OL(148,189,10,8,C.steelMid,C.steelHi,C.steelDk);OL(282,189,10,8,C.steelMid,C.steelHi,C.steelDk);
  for(let x=152;x<290;x+=12)R(x,142,1,1,C.steelDk);
  ringD(284,142,6,C.steelHi,C.steelMid);
  // bifurcación
  OL(310,178,22,18,C.steel,C.steelHi,C.steelMid);R(314,172,4,6,C.steelDk);[C.blueL,C.green,C.amber].forEach((c,i)=>R(320,181+i*5,4,3,((tick+i)%3===0)?'#fff':c));
  R(322,172,1,1,C.ink);
  // voicebot (cabina)
  OL(332,130,62,36,C.glass,'#fff',C.steel);R(330,125,66,5,C.violet);R(330,125,66,1,C.violetL);R(334,158,58,5,C.steelDk);R(362,130,2,28,C.steelHi);
  // histórico
  OL(560,148,40,58,C.steel,C.steelHi,C.steelMid);for(let i=0;i<4;i++){R(564,154+i*13,32,10,C.steelMid);R(576,158+i*13,8,2,C.steelHi);R(566,156+i*13,6,3,C.cream)}
  R(552,190,10,8,C.steelMid);
  // control de calidad: pórtico
  OL(480,150,6,46,C.steelMid,C.steelHi,C.steelDk);OL(534,150,6,46,C.steelMid,C.steelHi,C.steelDk);OL(478,146,64,8,C.steelHi,'#fff',C.steel);
  R(498,148,4,4,C.green);R(514,148,4,4,C.red);
  const st=reduce?0:[0,0,2,6,8,6,2,0][tick%8];R(507,154,6,10+st,C.steelHi);OL(503,164+st,14,6,C.red,C.redL,null);
}
function galleryObjects(t,tick,p){
  // cimientos: Modelo (caldera)
  OL(150,98,8,12,C.steelMid,C.steelHi,C.steelDk);
  OL(158,76,30,36,'#3f7fb8',C.cyan,C.navy2);OL(162,70,22,7,'#3f7fb8',C.cyan,null);R(171,60,4,10,C.steelDk);R(168,58,10,3,C.amber);
  R(158,86,30,2,C.navy2);R(158,100,30,2,C.navy2);for(let x=161;x<186;x+=6){R(x,86,1,1,C.cyan);R(x,100,1,1,C.cyan)}
  ringD(176,81,4,C.cream,C.cream);const na=[[176,78],[178,80],[178,83],[176,84],[174,82],[174,79]][tick%6];R(176,81,1,1,C.ink);R(na[0],na[1],1,1,C.red);
  OL(164,90,8,16,C.cream,null,null);const lv=6+Math.round((reduce?.5:(Math.sin(t/900)+1)/2)*7);R(165,105-lv+1,6,lv,C.blueL);
  OL(176,102,8,10,C.ink,null,null);R(177,106,6,6,(tick%2||reduce)?C.amberL:C.red);R(179,103,2,3,C.amberL);
  if(!reduce)for(let i=0;i<3;i++){const yy=56-((t/90+i*5)%14);R(171+(i%2)*3,yy,2,2,C.cream)}
  // Biblioteca
  OL(238,80,38,32,'#efe6cf','#fff9e8','#cdbf99');R(234,78,44,4,C.violet);R(236,74,40,4,C.violet);R(238,70,36,4,C.violetL);R(234,78,44,1,C.violetL);
  OL(258,92,14,20,C.navy2,null,null);[96,102,108].forEach(y=>R(260,y,10,1,C.steelHi));[[260,97,C.amber],[265,97,C.red],[262,103,C.green],[267,103,C.blueL],[260,109,C.violetL]].forEach(([x,y,c])=>R(x,y,3,4,c));
  R(241,86,6,6,C.win);R(266,82,6,5,C.win);
  OL(240,98,10,14,C.violet,C.violetL,'#5a49b0');R(240,102,10,1,C.violetL);R(240,108,10,1,C.violetL);OL(252,102,8,10,'#d9b878','#ecd39b','#b08e48');
  // tuberías a la configuración
  line(173,60,173,56,'#2f7fb0',3);line(173,56,320,56,'#2f7fb0',3);line(320,56,320,66,'#2f7fb0',3);
  line(256,70,256,61,'#8b7bd0',3);line(256,61,346,61,'#8b7bd0',3);line(346,61,346,66,'#8b7bd0',3);
  if(!reduce){for(let i=0;i<4;i++){const q=(t*.03+i*40)%147;R(173+q-1,55,3,2,C.cyan)}for(let i=0;i<4;i++){const q=(t*.025+i*22)%90;R(256+q-1,60,3,2,C.violetL)}}
  // motor y soporte
  OL(308,104,48,8,C.steelMid,C.steelHi,C.steelDk);for(let x=312;x<354;x+=10)R(x,106,2,2,C.steelHi);
  OL(310,70,5,34,C.steelMid,C.steelHi,C.steelDk);OL(351,70,5,34,C.steelMid,C.steelHi,C.steelDk);OL(308,64,50,6,C.steelHi,'#fff',C.steel);
  R(318,66,4,3,C.cyan);R(344,66,4,3,C.violetL);
  ringD(304,92,6,C.steelHi,C.steelMid);disc(304,92,2,C.steelDk);R(307,91,5,3,C.steelDk);
  line(310,94,290,144,C.belt,2);line(298,90,278,140,C.belt,2);if(!reduce){const q=((t/60)|0)%6;line(310-q*3.3,94+q*8.3,309-q*3.3,96+q*8.3,C.beltHi,2)}
  // aparejo
  OL(300,34,124,5,C.steelMid,C.steelHi,C.steelDk);R(300,32,4,9,C.ink);R(420,32,4,9,C.ink);
  const hs=SW.run?hoistState(Math.min(.999,(t-SW.start)/SW.dur)):{tx:SLOTX[SW.slots[0]!=null?0:1],hy:HYUP,idx:-1,carry:null};
  const idx=SW.run?hs.idx:-1;
  const engVisible=!SW.run||idx<3;const engNow=SW.eng;
  if(engVisible)motor(320,78,engNow,SW.run);else{R(320,100,24,4,C.steelDk);R(321,101,22,1,C.amberL)}
  const srcShow=!SW.run||idx<9,dstShow=SW.run&&idx>=6;
  for(let k=0;k<2;k++){const sx=SLOTX[k]-12;
    if(!SW.run){if(SW.slots[k]!=null)motor(sx,80,SW.slots[k],true)}
    else{if(k===SW.src&&srcShow&&SW.slots[k]!=null)motor(sx,80,SW.slots[k],true);if(k===SW.dst&&dstShow)motor(sx,80,SW.eng,false)}}
  R(364,106,56,6,'#b9965a');R(364,106,56,1,'#d6b878');R(366,112,6,2,'#8a6d3a');R(412,112,6,2,'#8a6d3a');
  if(SW.run&&hs.carry){const ver=hs.carry==='old'?SW.eng:SW.slots[SW.src];const mx=hs.tx-12,my=hs.hy+8;
    line(hs.tx,hs.hy+6,mx+3,my,C.ink);line(hs.tx,hs.hy+6,mx+21,my,C.ink);motor(mx,my,ver,hs.carry==='new')}
  for(let y=40;y<hs.hy;y+=3)R(hs.tx,y,1,2,C.steelDk);OL(hs.tx-7,38,14,7,C.amber,C.amberL,'#8a5a06');OL(hs.tx-4,hs.hy,8,6,C.steelDk,C.steelMid,null);R(hs.tx-1,hs.hy+6,2,3,C.steelDk);
  // llave de dos llaves (Release)
  OL(464,92,14,20,C.steel,C.steelHi,C.steelMid);R(467,96,3,5,C.ink);R(472,96,3,5,C.ink);R(467,95,3,2,C.amber);R(472,95,3,2,C.amber);R(467,104,8,3,SW.run?C.green:C.red);R(467,108,8,2,C.steelDk);
  // cabina de Ops
  OL(490,58,56,54,C.steelDk,C.steelMid,C.navy);R(488,52,60,6,C.steelMid);R(488,52,60,1,C.steelHi);R(492,60,52,38,C.win);
  [[494,64,14],[512,64,14],[530,64,12]].forEach(([x,y,w],i)=>{OL(x,y,w,12,C.navy,null,null);for(let b=0;b<4;b++){const h=2+Math.round((reduce?.5:(Math.sin(t/500+i*2+b)+1)/2)*6);R(x+2+b*3,y+10-h,2,h,[C.green,C.cyan,C.amberL][i])}});
  R(492,98,52,2,C.steelMid);
  // consola del Manager
  OL(556,64,78,48,C.steelDk,C.steelMid,C.navy);OL(554,56,82,9,C.steelHi,'#fff',C.steel);OL(560,68,70,22,C.navy,null,null);
  [[568,C.amber],[582,C.green],[608,C.blueL],[622,C.violetL]].forEach(([x,c],i)=>{R(x-2,69,5,2,(((tick+i)%3)||reduce)?c:C.navy2);ringD(x,80,5,C.steelHi,C.cream);
    const a=[[1,-3],[3,-1],[3,2],[-1,3],[-3,0],[-2,-3]][(i*2+(reduce?0:(Math.floor(t/2500))))%6];line(x,80,x+a[0],80+a[1],C.ink)});
  OL(588,70,16,14,C.navy2,null,null);for(let i=0;i<5;i++)R(590+i*3,80-((i*5+tick)%7+1),2,2,C.cyan);
  R(568,100,12,3,C.steelHi);R(573,98,3,7,C.amber);R(600,100,12,3,C.steelHi);R(603+(tick%2)*3,98,3,7,C.green);
}
const PEOPLE={
 data:[196,90,{hair:'#7a4a2a',skin:SK.d,skinD:SKD.d,shirt:C.amber,shirt2:'#b27a1c',pants:'#3a4468',glasses:1}],
 channel:[214,90,{hair:'#1f2540',skin:SK.b,skinD:SKD.b,shirt:C.blue,shirt2:'#0f4d82',pants:'#2b3a5a',clip:1}],
 release:[448,90,{hair:'#5a3b2a',skin:SK.a,skinD:SKD.a,shirt:C.green,shirt2:'#23805b',pants:'#2b3a5a',hat:C.amberL}],
 ops:[508,90,{hair:'#2b2b3a',skin:SK.c,skinD:SKD.c,shirt:'#5b7fa8',shirt2:'#456589',pants:'#2b3a5a',headset:1}],
 manager:[590,90,{hair:'#9aa0b4',skin:SK.a,skinD:SKD.a,shirt:C.navy2,shirt2:C.navy,pants:'#1b2347',tie:C.red}],
 analistas:[358,222,{hair:'#4a3728',skin:SK.a,skinD:SKD.a,shirt:'#3f8f8a',shirt2:'#2f6f6b',pants:'#2b3a5a',headset:1}],
 analistas2:[402,222,{hair:'#2a1f2e',skin:SK.b,skinD:SKD.b,shirt:'#4aa39d',shirt2:'#2f6f6b',pants:'#2b3a5a',headset:1}],
 reviewer:[508,198,{hair:'#2a1f2e',skin:SK.d,skinD:SKD.d,shirt:'#f1f5fa',shirt2:'#cdd8e6',pants:'#2b3a5a',glasses:1,lapel:'#dfe8f3',badge:C.violet}],
 auditor:[612,214,{hair:'#2b2b3a',skin:SK.b,skinD:SKD.b,shirt:'#555e7a',shirt2:'#3f4761',pants:'#1b2347',tie:C.amber,clip:1}]
};
const GREY={hair:'#8d9ab5',skin:'#8d9ab5',skinD:'#8d9ab5',shirt:'#8d9ab5',shirt2:'#8d9ab5',pants:'#8d9ab5'};
function hiddenId(){return mode==='scenes'&&!revealed?SCENES[sceneI].hide:null}
function characters(t,tick){
  const hid=hiddenId(),showP=!(mode==='layers'&&layer<4);let i=0;
  if(showP){for(const k in PEOPLE){i++;const[x,y,o]=PEOPLE[k],id=k==='analistas2'?'analistas':k,isH=hid===id&&k!=='analistas2';
    const bob=(isH||reduce)?0:((((id===selected)?(Math.floor(t/220)):tick)+i)%2);
    person(x,y,isH?{...o,...GREY,glasses:0,headset:0,hat:null,tie:null,clip:0,lapel:null}:o,bob)}}
  robotBig(156,210,reduce?0:(tick%2),false);
  robotSmall(356,138,reduce?0:(tick%2),'voice');
  if(showP){robotSmall(424,94,reduce?0:((tick+1)%2),'opt');
    const fy=60+(reduce?0:Math.round(Math.sin(t/500)*2));robotSmall(200,fy,0,'assist');
    OL(216,fy-8,20,12,C.cream,null,null);tiny('{',219,fy-5,C.navy);tiny('}',226,fy-5,C.navy);R(224,fy-1,1,1,C.navy);R(214,fy+1,3,3,C.cream)}
}
function frontLayer(t,tick){
  // mostrador de control de calidad: microscopio y sello
  OL(474,216,70,8,C.steelMid,C.steelHi,C.steelDk);R(478,224,4,22,C.steelDk);R(536,224,4,22,C.steelDk);
  OL(484,210,14,6,C.steelDk,null,null);R(492,194,3,16,C.steel);OL(484,196,10,5,C.steelHi,'#fff',C.steel);R(483,194,3,4,C.ink);R(488,201,4,6,C.steelDk);OL(483,207,13,2,C.steelMid,null,null);R(488,205,3,2,C.amberL);
  R(526,196,5,3,C.red);R(527,199,3,6,C.red);OL(523,205,11,5,C.red,C.redL,null);OL(520,212,17,4,C.green,null,null);R(540,210,8,6,C.cream);R(540,208,8,2,'#d6cdb4');
  // escritorios de analistas
  OL(340,240,52,8,C.steelMid,C.steelHi,C.steelDk);OL(392,240,52,8,C.steelMid,C.steelHi,C.steelDk);[342,386,396,438].forEach(x=>R(x,248,3,10,C.steelDk));
  OL(344,226,12,12,C.navy,null,null);R(346,228,8,7,C.blue);R(347,229,5,1,C.cyan);OL(430,226,12,12,C.navy,null,null);R(432,228,8,7,C.blue);R(433,230,5,1,C.greenL);
}
function frame(t){
  const ph=reduce?0:(t/70|0),tick=reduce?0:(t/450|0);
  if(SW.run&&(t-SW.start)>=SW.dur){applySwap();SW.run=false}
  bg();cables(t);structure();belts(ph);packages(t);groundMachines(t,tick);galleryObjects(t,tick);characters(t,tick);frontLayer(t,tick);composite(t);
}

/* ============ DATOS ============ */
const HS=[
 {id:'aric',b:[4,164,32,44]},{id:'valve',b:[44,138,46,66]},{id:'schema',b:[92,152,30,52]},{id:'aria',b:[142,130,156,110]},
 {id:'model',b:[148,56,46,58]},{id:'asistente',b:[196,46,42,34]},{id:'data',b:[194,88,18,26]},{id:'channel',b:[212,88,18,26]},{id:'biblio',b:[232,62,48,52]},
 {id:'cfg',b:[298,52,64,62]},{id:'promo',b:[364,28,62,86]},{id:'optimizador',b:[422,90,20,26]},{id:'release',b:[446,88,36,26]},
 {id:'ops',b:[488,52,60,62]},{id:'manager',b:[554,54,84,62]},{id:'fork',b:[306,164,30,36]},{id:'voicebot',b:[330,124,66,44]},
 {id:'analistas',b:[338,220,108,52]},{id:'bypass',b:[70,262,248,14]},{id:'reviewer',b:[472,164,76,86]},{id:'history',b:[556,144,48,64]},
 {id:'auditor',b:[606,208,30,44]},{id:'feedback',b:[124,294,460,12]}];
const box=id=>HS.find(h=>h.id===id).b;
const LB=[
 ['aric',20,154,'ARIC',''],['valve',66,108,'Llave de paso','pt',{sub:'a ARIA o a analistas'}],['schema',118,141,'Esquema de alertas','pt'],['aria',222,244,'ARIA · 7 etapas','ag'],
 ['model',173,44,'Modelo XGBoost','pt'],['asistente',208,36,'Asistente ARIA','ag'],['biblio',256,50,'Biblioteca','pt'],['cfg',332,46,'Configuración','pt'],['promo',394,60,'Promoción a producción','pt'],
 ['data',203,116,'Data Analyst',''],['channel',221,130,'Channel Manager',''],['optimizador',434,116,'Agente Optimizador','ag'],['release',470,130,'Release Manager',''],
 ['ops',518,116,'Ops Analyst',''],['manager',594,116,'Manager',''],['fork',312,204,'Resolución','pt',{a:'r',sub:'según el playbook'}],['voicebot',363,116,'Voicebot','ag'],
 ['analistas',392,276,'Fraud Analyst',''],['bypass',200,278,'Directo a analistas · sin ARIA','pt'],['reviewer',510,254,'Fraud Reviewer',''],
 ['history',580,134,'Histórico','pt'],['auditor',636,254,'Auditor / regulador','',{a:'r'}],['feedback',352,290,'fraud_label confirmado vuelve a datasets y pruebas','pt']];
const CHIPS=[['Sala de control',518,36],['Modelo + biblioteca = configuración',262,22],['ARIA resuelve ▶',362,181],['▼ Escala a analista',326,222,'l'],['Revisión del fraud_label',510,160]];

const A={
 aric:{n:'ARIC',k:'Sistema de origen',sub:'Entrada de alertas',mods:[],does:['Envía cada alerta a la planta'],to:['La llave de paso: decide si entra a ARIA o va directo al equipo de fraude'],no:[],tags:['Origen de alertas']},
 auditor:{n:'Auditor / regulador',k:'Actor externo',sub:'Verificación y auditoría',mods:[],does:['Pide explicar una decisión: versión, modelo y razonamiento exactos'],to:['Manager: único rol que consulta el registro de auditoría'],no:['Operar la línea'],tags:['Pide explicaciones']},
 aria:{n:'ARIA',k:'Agente',ag:1,sub:'El proceso: 7 etapas de revisión',mods:[],stages:['Perfilado','Detector','Detector adversarial','Clasificación','Adversarial','Analista','Ejecutor'],
  does:['Revisa cada alerta etapa por etapa, con la configuración que esté activa','Cada etapa deja rastro en la línea de tiempo de la alerta','Propone mejoras a través del optimizador'],
  to:['Resolución: ARIA resuelve, voicebot o analista, según el playbook'],no:['Promover algo a producción','Aprobar sus propios cambios','Ver filas, ids ni payloads en sus diagnósticos'],tags:['7 etapas','Decide con evidencia']},
 asistente:{n:'Asistente ARIA',k:'Agente',ag:1,sub:'Chat flotante para quien construye',mods:[],
  does:['Redacta borradores de entradas de biblioteca, de features y de configuraciones con varios ítems','Responde dudas sobre la plataforma con el grafo del proyecto, solo con lo que tu rol puede ver','Avisa cuando una sesión del optimizador necesita atención'],
  to:['Channel Manager y Data Analyst: les entrega borradores que ellos revisan y confirman'],no:['Escribir en producción sin confirmación explícita'],tags:['Borradores','Ayuda a construir']},
 optimizador:{n:'Agente Optimizador',k:'Agente',ag:1,sub:'Investiga y propone cambios',mods:[],
  does:['Crea copias experimentales de configuración y entrena modelos candidatos','Construye generaciones de Vector Store y propone entradas de biblioteca','Corre pruebas pareadas y declara ganador solo con muestra suficiente'],
  to:['Channel Manager: aprueba presupuesto e iteraciones','Release Manager: aprueba el release a producción'],no:['Modificar entidades activas en producción','Aprobar sus propios cambios','Gastar más del presupuesto aprobado'],tags:['Candidatos','Pruebas pareadas']},
 voicebot:{n:'Voicebot',k:'Agente',ag:1,sub:'Camino de verificación con el cliente',mods:[],
  does:['Verifica con el cliente cuando el playbook lo indica','Si no hay cupo libre, la alerta pasa a un analista'],to:['Revisión del fraud_label, con su decisión registrada'],no:['Decidir fuera de su playbook'],tags:['Verifica con el cliente']},
 analistas:{n:'Fraud Analyst',k:'Rol',sub:'Equipo de fraude',mods:['En proceso'],
  does:['Toma las alertas que ARIA escala y las que llegan directo por la llave de paso','Decide con la evidencia y las notas del agente','Si no usa su reserva, esta vence y puede volver a tomarla'],
  to:['Fraud Reviewer: su decisión se confirma después','Ops Analyst: el SLA de las escaladas'],no:['Cambiar configuración','Ver otros módulos'],tags:['Toma escaladas','Decide con evidencia']},
 ops:{n:'Ops Analyst',k:'Rol',sub:'Monitoreo',mods:['Dashboard','En proceso','Monitor'],
  does:['Vigila embudo, SLA, errores y capacidad','Detecta variaciones de desempeño y avisa a quien corresponde','Ve el efecto de cada cambio ya activo'],
  to:['Channel Manager: si cambia el criterio del agente','Manager: si falta capacidad','Data Analyst: si el problema son los datos'],no:['Cambiar configuración','Ampliar capacidad o presupuestos'],tags:['Embudo y SLA','Detecta variaciones']},
 manager:{n:'Manager',k:'Rol',sub:'Operación inmediata',mods:['Dashboard','En proceso','Histórico','Monitor','Biblioteca','Configuración','Respaldos'],
  does:['Opera con efecto inmediato: llave de paso (0 a 100 %), estado del agente, analistas y voicebot','Define maduración del fraude, esquema de alertas y respaldos','Habilita segmentos, aprueba cambios de versión y activa modelos','Es el único con acceso al registro de auditoría'],
  to:['Toda la línea: define el marco de operación'],no:['Aprobar lo que él mismo solicitó'],tags:['Llave de paso','Agente y analistas','Esquema y respaldos']},
 data:{n:'Data Analyst',k:'Rol',sub:'Construye modelo, biblioteca y datasets',mods:['Monitor','Testing','Biblioteca','Modelos'],
  does:['Construye datasets: sube CSV, extrae de alertas o crea uno vacío; los mapea al esquema, los particiona y los analiza','Con el Channel Manager, construye el modelo y la biblioteca que forman la configuración','Crea y entrena modelos en un worker dedicado; construye generaciones del Vector Store'],
  to:['Channel Manager: insumos listos para armar y probar la configuración'],no:['Desplegar a producción','Entrar a Configuración'],tags:['Datasets','Modelo y biblioteca']},
 channel:{n:'Channel Manager',k:'Rol',sub:'Construye y solicita el cambio',mods:['Dashboard','En proceso','Histórico','Monitor','Testing','Biblioteca','Modelos','Configuración'],
  does:['Con el Data Analyst, construye el modelo y la biblioteca; define segmentos, rúbricas y playbooks','Arma la configuración, la prueba en Testing y crea la versión','Solicita el cambio de versión y lanza al optimizador'],
  to:['Release Manager: la solicitud con diferencias y motivo'],no:['Aprobar sus propias solicitudes','Habilitar o deshabilitar el procesamiento de un segmento'],tags:['Arma la versión','Prueba y solicita']},
 release:{n:'Release Manager',k:'Rol',sub:'Aprueba cambios a producción',mods:['Dashboard','En proceso','Histórico','Monitor','Testing','Biblioteca','Configuración'],
  does:['Revisa diferencias, test y motivo de cada solicitud','Aprueba o devuelve cambios de versión y releases del optimizador','Revierte con motivo en cualquier etapa; activa modelos'],
  to:['El sistema: activa la versión aprobada'],no:['Aprobar lo que él mismo solicitó'],tags:['Revisa evidencia','Aprueba o devuelve'],
  note:'La matriz de acceso del deck no muestra Modelos para este rol, pero el backend le permite activar.'},
 reviewer:{n:'Fraud Reviewer',k:'Rol',sub:'Revisión del fraud_label',mods:['Histórico'],
  does:['Revisa cada alerta resuelta y confirma o corrige el fraud_label','Cada corrección exige un motivo escrito y queda en la auditoría','Sus marcas vuelven a la línea: alimentan datasets, pruebas, indicadores y optimizador'],
  to:['Histórico: la alerta queda confirmada','Datasets y pruebas: marcas maduras'],no:['Tocar configuración','Corregir sin motivo'],tags:['Revisa alertas resueltas','Corrige con motivo']}
};
const PT={
 valve:{n:'Llave de paso',sub:'Entrada · decide el destino de cada alerta',adj:['Qué porcentaje de alertas entra a ARIA (0, 5, 10, 25, 50 o 100 %) y cuánto va directo al equipo de fraude'],how:['im','Inmediato','Se aplica al instante, con confirmación explícita y historial'],
  flow:[['Decide','Manager, en la consola de la sala de control'],['Confirma','Con confirmación explícita'],['Se aplica','El sistema; queda en el historial']],back:'Nivel 1: bajarla toma segundos.',why:'Si el agente está apagado o la llave no envía la alerta a ARIA, la alerta va directo a un analista. Nada se pierde.'},
 schema:{n:'Esquema de alertas',sub:'Campos y catálogos de la alerta',adj:['Campos de la alerta, campos esenciales y catálogos (tags, marcación, métodos de resolución, variables)'],how:['ap','Con aprobación','Tiene su propio ciclo, aparte de la configuración'],
  flow:[['Borrador','Quien propone el campo'],['Impacto','Se mide antes de decidir'],['Propuesta','Se formaliza'],['Aprobación','Otra persona'],['Activo','El agente ya lo puede usar']],why:'Mientras no esté activo, un campo nuevo de ARIC aparece como campo faltante.'},
 model:{n:'Modelo XGBoost',sub:'Parte de la configuración',adj:['El puntaje de riesgo que ancla el razonamiento del agente'],how:['ap','Con aprobación','Alimenta la configuración; se activa con recarga en caliente'],
  flow:[['Crear y entrenar','Data Analyst, en un worker dedicado, con Channel Manager'],['Probar en Testing','Con la configuración que lo usará'],['Entrar a la configuración','Dentro de la versión que se solicita'],['Activar','Manager o Release Manager']],back:'Activar el modelo anterior.',
  why:'Junto con la biblioteca, el modelo forma la configuración que entra al pipeline de ARIA.',
  warn:'Hoy el backend activa el modelo por separado (POST /models/{id}/activate, solo Manager o Release Manager), no dentro de la versión de configuración.'},
 biblio:{n:'Biblioteca y Vector Store',sub:'Parte de la configuración',adj:['Taxonomías, modus operandi, playbooks, flags y casos similares','La generación del Vector Store que consulta el agente'],how:['ap','Sigue el patrón de configuración','Tiene versionado; no llega a producción por sí sola'],
  flow:[['Construir','Data Analyst y Channel Manager; construir una generación nunca la publica'],['Incluir en una versión','La versión guarda las entradas y fija la generación'],['Solicitar el cambio','Channel Manager'],['Aprobar','Release Manager o Manager; nunca quien pidió'],['Activar','El sistema, como cualquier configuración']],back:'Nivel 2: reactivar una versión desplegada antes.',
  warn:'Excepción abierta: pueden editar la biblioteca el Data Analyst, el Channel Manager y el Manager, pero falta cerrar cómo se asigna al Channel Manager la responsabilidad de pedir el cambio.'},
 cfg:{n:'Configuración',sub:'Lo que entra al pipeline de ARIA',adj:['Modelo + biblioteca, más segmentos, reglas, rúbricas, prompts, umbrales y modelo de lenguaje por etapa'],how:['ap','Con aprobación','Requiere test, aprobación y fecha de migración'],
  flow:[['Armar','Modelo y biblioteca forman la versión'],['Probar','Al menos un test en Testing'],['Versionar','Queda de solo lectura'],['Solicitar','Channel Manager, con diferencias y fecha ≥ 30 min'],['Aprobar','Release Manager o Manager'],['Activar','El sistema activa la versión']],back:'Nivel 2: reactivar una versión desplegada antes.'},
 promo:{n:'Promoción a producción',sub:'De una versión aprobada a la activa',adj:['Qué versión de la configuración está activa en producción'],how:['ap','Dos personas','Quien pide no aprueba'],
  flow:[['Versión lista','Channel Manager la armó y la probó en Testing (v14)'],['Aprobación','Release Manager o Manager; nunca quien la pidió'],['Activación','El sistema cierra la cola y cambia la configuración'],['Reinicio','La operación sigue con la v14'],['Versión anterior disponible','Reactivarla es el mismo proceso al revés']],back:'Nivel 2: volver a la versión anterior.',
  ex:'En el dibujo, la configuración es el motor de la línea. Promover una versión es cambiar ese motor con el aparejo: la versión nueva espera en la tarima, dos personas giran la llave y el sistema la instala. La anterior queda en la tarima por si hay que revertir.',swap:1},
 fork:{n:'Resolución',sub:'Tres caminos según el playbook',adj:['A dónde va la alerta una vez revisada, según el playbook del modus operandi'],how:['im','Automático','Lo define el playbook'],
  flow:[['ARIA resuelve','Pasa derecho a control de calidad'],['Voicebot','Verifica con el cliente; si no hay cupo, analista'],['Analista','Escalada que toma un Fraud Analyst']],why:'Sin analistas en la matriz, la alerta espera y el Dashboard lo muestra.'},
 bypass:{n:'Directo a analistas',sub:'Alertas que no pasan por ARIA',adj:['Alertas que la llave de paso no manda a ARIA, o que llegan con el agente apagado'],how:['im','Inmediato','Depende de la llave de paso y del estado del agente'],
  flow:[['La llave de paso desvía la alerta','Manager'],['Llega al equipo de fraude','Fraud Analyst'],['Se registra','Nada se pierde']]},
 history:{n:'Histórico',sub:'Salida de la línea',adj:['Alertas resueltas con su razonamiento, versión y modelo'],how:['im','Consulta','Se revisa después de la decisión'],
  flow:[['Se resuelve','ARIA, voicebot o un Fraud Analyst'],['Se confirma','Fraud Reviewer, desde el Histórico'],['Se archiva','Retención y archivo en frío']]},
 feedback:{n:'fraud_label confirmado',sub:'Vuelve a datasets y pruebas',adj:['fraud_label: la realidad, que puede corregirse después'],how:['im','Con motivo','Cada corrección exige motivo y queda en la auditoría'],
  flow:[['Corrige','Fraud Reviewer'],['Alimenta','Datasets, pruebas, indicadores y optimizador']],why:'Una marca mala enseña mal: por eso vuelve a donde se construyen datasets y pruebas.'}
};
const NAME=id=>(A[id]||PT[id]).n;
const SCENES=[
 {t:'Flujo normal de alertas',hide:'reviewer',s:[['aric','Envía la alerta a la planta'],['valve','La llave de paso decide: entra a ARIA o va directo al equipo de fraude'],['aria','Las 7 etapas la revisan con la configuración activa'],['fork','Al final hay tres caminos: ARIA resuelve, voicebot o analista',['voicebot','analistas']],['reviewer','Revisión: confirma el fraud_label de la alerta resuelta',['feedback','history']]],
  q:'La alerta ya se resolvió. ¿Quién confirma después si fue fraude de verdad?',a:'El Fraud Reviewer, desde el Histórico. Corrige el fraud_label con un motivo escrito y esa marca vuelve a datasets y pruebas.'},
 {t:'Monitoreo por Ops',hide:'channel',s:[['ops','Ve en el Monitor que los falsos positivos suben en montos altos'],['channel','Si cambió el criterio, ajusta la configuración o lanza al optimizador',['optimizador','asistente']],['data','Si son los datos, prepara datasets y entrena un modelo',['model']],['manager','Si falta capacidad, mueve la perilla de analistas',['analistas']]],
  q:'Los falsos positivos subieron en montos altos. ¿A quién avisa Ops?',a:'Al Channel Manager, que trabaja con el Monitor y el optimizador. Según el síntoma, también al Data Analyst o al Manager.'},
 {t:'Configuración y promoción',hide:'release',s:[['channel','Arma la versión nueva, la prueba en Testing y solicita el despliegue',['cfg']],['release','Revisa y aprueba el despliegue',['promo']],['ops','Observa el efecto cuando la versión nueva queda activa',['aria']]],
  q:'Piden cambiar a la versión 14 del segmento Digital. ¿Quién la aprueba y quién no puede?',a:'La aprueba el Release Manager o el Manager, nunca quien la solicitó. Después el sistema cierra la cola, cambia la configuración y reinicia.'},
 {t:'Creación de datasets',hide:'reviewer',s:[['data','Extrae un dataset de alertas maduras, lo mapea al esquema y lo particiona',['model']],['reviewer','Sus marcas son la verdad con la que se construye',['feedback']],['channel','Lo usa en Testing para comparar versiones',['cfg']]],
  q:'El dataset sale de alertas maduras con su marca de fraude. ¿Quién hace confiables esas marcas?',a:'El Fraud Reviewer. Una marca mala enseña mal: datasets, pruebas y optimizador dependen de ella.'},
 {t:'Contingencias del agente',hide:'manager',s:[['ops','Ve errores masivos o una caída de calidad'],['manager','Baja la llave de paso o apaga el agente: segundos, con historial',['valve','bypass']],['channel','Solicita reactivar la versión anterior',['cfg']],['release','Aprueba la reversa: se reactiva la versión anterior',['promo']]],
  q:'Son las 7 p. m. y hay errores masivos. ¿Quién actúa en segundos y qué viene después?',a:'El Manager baja la llave de paso o apaga el agente (nivel 1): las alertas van directo al equipo de fraude. Luego el Channel Manager solicita volver a la versión anterior y el Release Manager aprueba (nivel 2).'},
 {t:'Creación de insumos: biblioteca y Vector Store',hide:'data',s:[['analistas','El equipo de fraude reporta suplantación telefónica'],['channel','Define modus operandi y playbook con ayuda del Asistente',['asistente','biblio']],['data','Construye la generación del Vector Store; no se publica sola',['biblio']],['release','Aprueba la configuración que la fija',['cfg','promo']]],
  q:'¿Quién construye la generación del Vector Store y por qué no llega sola a producción?',a:'El Data Analyst. Construir nunca publica: la generación llega a producción solo cuando una configuración aprobada la fija.'},
 {t:'Verificación y auditoría',hide:'auditor',s:[['auditor','Pregunta por una decisión de hace un mes'],['manager','Abre el registro de auditoría'],['reviewer','Sus correcciones aparecen con motivo y autor',['feedback']],['aria','Se muestran versión, modelo y razonamiento exactos',['history']]],
  q:'Alguien externo pide explicar una decisión de hace un mes. ¿Quién falta en la escena?',a:'El auditor o regulador. Solo el Manager tiene el permiso para consultar el registro de auditoría.'}
];

/* ============ ESTADO Y COMPOSICIÓN ============ */
let mode='layers',selected=null,sceneI=0,revealed=false,layer=1,roleSel='manager',TOK0=0;
function partIds(){const sc=SCENES[sceneI],ids=new Map();let n=0;sc.s.forEach(([a,,ex])=>{n++;[a,...(ex||[])].forEach(i=>{if(!ids.has(i))ids.set(i,n)})});return ids}
function outline(b,c){const[x,y,w,h]=b;ctx.fillStyle=c;ctx.fillRect(x,y,w,1);ctx.fillRect(x,y+h-1,w,1);ctx.fillRect(x,y,1,h);ctx.fillRect(x+w-1,y,1,h)}
const ROLEVIEW={
 manager:{touch:['manager','valve','aria','analistas','voicebot','schema','promo','history']},
 channel:{touch:['channel','cfg','model','biblio','promo','optimizador','asistente','data']},
 release:{touch:['release','promo','cfg','optimizador']},
 data:{touch:['data','model','biblio','feedback','asistente']},
 analistas:{touch:['analistas','fork','bypass','reviewer']},
 ops:{touch:['ops','valve','aria','analistas','manager','channel','data']},
 reviewer:{touch:['reviewer','history','feedback','data']}};
const FROM={
 manager:['Avisos de Ops cuando falta capacidad o hay un incidente','Solicitudes de cambio de versión que debe aprobar, junto con el Release Manager'],
 channel:['Avisos de Ops cuando cambia el criterio del agente','Insumos del Data Analyst','Propuestas del Optimizador y borradores del Asistente'],
 release:['Solicitudes de cambio de versión del Channel Manager','Releases del Optimizador, con su evidencia'],
 data:['Marcas maduras del Fraud Reviewer','Avisos de Ops cuando el problema son los datos','Patrones nuevos que reporta el equipo de fraude'],
 analistas:['Alertas que ARIA escala','Alertas que llegan directo por la llave de paso'],
 ops:['Embudo, SLA y errores de toda la línea, en tiempo real'],
 reviewer:['Alertas ya resueltas por ARIA, el voicebot o un analista']};
const HIDE_UP={1:[[0,0,W,128]],2:[[424,0,216,128]]};
const NEWREG={2:[146,28,278,100],3:[424,28,216,100]};
const DW=1400,TR=1100;
const center=id=>{const b=box(id);return[b[0]+b[2]/2,b[1]+b[3]/2]};
const ease=f=>f<.5?2*f*f:1-Math.pow(-2*f+2,2)/2;
function tokenInfo(t){const n=SCENES[sceneI].s.length,cyc=n*DW+(n-1)*TR+1500;let q=(((t-TOK0)%cyc)+cyc)%cyc;
  for(let i=0;i<n;i++){if(q<DW)return{i,f:0,to:i};q-=DW;if(i<n-1){if(q<TR)return{i,f:q/TR,to:i+1};q-=TR}}return{i:n-1,f:0,to:n-1}}
function tokenStep(t){const ti=tokenInfo(t);return ti.f>.5?ti.to:ti.i}
function dashed(a,b){const dx=b[0]-a[0],dy=b[1]-a[1],n=Math.max(1,Math.round(Math.hypot(dx,dy)/2));ctx.fillStyle='rgba(255,255,255,.9)';
  for(let i=0;i<=n;i++)if(i%6<3)ctx.fillRect(Math.round(a[0]+dx*i/n),Math.round(a[1]+dy*i/n),2,2)}
function thick(b,c){outline(b,c);outline([b[0]-1,b[1]-1,b[2]+2,b[3]+2],c)}
function spot(ids){ctx.fillStyle='rgba(10,34,73,.6)';ctx.fillRect(0,0,W,H);
  ids.forEach(id=>{const[x,y,w,h]=box(id);ctx.drawImage(off,x,y,w,h,x,y,w,h);outline([x,y,w,h],'#1464a5');outline([x+1,y+1,w-2,h-2],'#ffffff')})}
function composite(t){
  ctx.drawImage(off,0,0);
  if(mode==='scenes'){
    spot([...partIds().keys()]);
    const sc=SCENES[sceneI],cs=sc.s.map(x=>center(x[0]));
    for(let i=0;i<cs.length-1;i++)dashed(cs[i],cs[i+1]);
    if(!reduce){const ti=tokenInfo(t),a=cs[ti.i],b=cs[ti.to],f=ease(ti.f),px=a[0]+(b[0]-a[0])*f,py=a[1]+(b[1]-a[1])*f;
      thick(box(sc.s[ti.f>.5?ti.to:ti.i][0]),'#d9962b');
      const pr=ti.f===0?Math.round((Math.sin(t/160)+1)*2):0;
      ctx.fillStyle='#0a2249';ctx.fillRect(Math.round(px)-7-pr,Math.round(py)-7-pr,14+2*pr,14+2*pr);
      ctx.fillStyle='#ffffff';ctx.fillRect(Math.round(px)-6-pr,Math.round(py)-6-pr,12+2*pr,12+2*pr);
      ctx.fillStyle='#d9962b';ctx.fillRect(Math.round(px)-4,Math.round(py)-4,8,8)}
  }else if(mode==='role'){
    const rv=ROLEVIEW[roleSel];spot(rv.touch);thick(box(roleSel),'#d9962b');
    if(selected)thick(box(selected),'#1464a5');
  }else{
    (HIDE_UP[layer]||[]).forEach(([x,y,w,h])=>{ctx.fillStyle='rgba(10,34,73,.88)';ctx.fillRect(x,y,w,h)});
    const nr=NEWREG[layer];if(nr){outline(nr,'#1464a5');outline([nr[0]+1,nr[1]+1,nr[2]-2,nr[3]-2],'#ffffff')}
    if(layer===5)thick(box('promo'),'#d9962b');
    if(selected){const b=box(selected);outline(b,'#1464a5');outline([b[0]+1,b[1]+1,b[2]-2,b[3]-2],'#ffffff')}
  }
}

/* ================= Controlador para las láminas del deck ================= */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const vp=document.createElement('div');vp.className='fa-vp';vp.appendChild(cv);
LB.push(['manager',594,116,'Operación inmediata','pt',{L:3}],['ops',518,116,'Monitor y Dashboard','pt',{L:3}]);
const LAYERL={aric:1,valve:1,schema:1,aria:1,fork:1,voicebot:1,bypass:1,history:1,model:2,biblio:2,cfg:2,feedback:2,promo:5,asistente:4,data:4,channel:4,optimizador:4,release:4,ops:4,manager:4,analistas:4,reviewer:4,auditor:4};
const HSL={...LAYERL,ops:3,manager:3};
const LBL5=new Set(['cfg','promo','release','channel','manager','optimizador']);
const CHL={'ARIA resuelve ▶':1,'▼ Escala a analista':1,'Revisión del fraud_label':1,'Modelo + biblioteca = configuración':2,'Sala de control':3};
const lblLayer=e=>(e[5]&&e[5].L)||LAYERL[e[0]]||1;
const LAYERS=[
 {story:'Una alerta llega de ARIC. La llave de paso decide si entra a ARIA o va directo a los analistas. ARIA la revisa en 7 etapas y, según el playbook, la resuelve, la manda al voicebot o la escala a un analista. Después se revisa el fraud_label y queda en el Histórico.',q:'¿Qué pasa con una alerta si ARIA está apagada?',a:'La llave de paso la desvía a los analistas. Nada se pierde: queda registrada.'},
 {story:'ARIA decide con una configuración. Se arma con un modelo y una biblioteca (con su Vector Store), además de segmentos, reglas, rúbricas y prompts. Data Analyst y Channel Manager los construyen. El fraud_label confirmado vuelve a datasets y pruebas.',q:'Si solo cambiamos la biblioteca, ¿llega sola a producción?',a:'No. Viaja dentro de una versión de configuración, que otra persona aprueba.'},
 {story:'Ops vigila el Monitor y el Dashboard: embudo, SLA y errores. El Manager opera con efecto inmediato desde la sala de control: llave de paso, estado del agente, analistas y voicebot. Todo queda en el historial.',q:'Ante un incidente, ¿qué se baja primero?',a:'La llave de paso: contiene el daño en segundos mientras se prepara una reversa.'},
 {story:'Data Analyst y Channel Manager construyen modelo y biblioteca; el Release Manager aprueba; el Fraud Analyst resuelve; el Fraud Reviewer confirma el fraud_label. Dos agentes ayudan: el Asistente ARIA redacta borradores y el Agente Optimizador propone cambios.',q:'¿Quién revisa una alerta después de que se resolvió?',a:'El Fraud Reviewer, desde el Histórico. Corrige el fraud_label con un motivo escrito.'},
 {story:'Una versión nueva pasa a producción así: el Channel Manager la prueba y solicita, el Release Manager o el Manager la aprueba y el sistema la activa. La anterior queda disponible para volver atrás. En el dibujo se ve como cambiar una pieza.',q:'El Channel Manager pidió el cambio. ¿Quién puede aprobarlo?',a:'El Release Manager o el Manager. Nunca quien lo solicitó.'}];
const ROLES=[['manager','Manager'],['channel','Channel Manager'],['release','Release Manager'],['data','Data Analyst'],['analistas','Fraud Analyst'],['ops','Ops Analyst'],['reviewer','Fraud Reviewer']];

HS.forEach(h=>{const b=document.createElement('button');b.className='hs';b.dataset.id=h.id;
  b.style.cssText='left:'+(h.b[0]/W*100)+'%;top:'+(h.b[1]/H*100)+'%;width:'+(h.b[2]/W*100)+'%;height:'+(h.b[3]/H*100)+'%';
  b.setAttribute('aria-label',NAME(h.id));b.onclick=()=>choose(h.id);vp.appendChild(b)});
LB.forEach(e=>{const[id,x,y,text,cls,o0]=e,o=o0||{};const b=document.createElement('button');b.className='lbl '+(cls||'')+(o.a==='r'?' r':'');b.dataset.lbl=id;b.dataset.L=lblLayer(e);
  b.style.cssText='left:'+(x/W*100)+'%;top:'+(y/H*100)+'%';b.dataset.h=text+(o.sub?'<small>'+o.sub+'</small>':'');b.innerHTML=b.dataset.h;b.onclick=()=>choose(id);vp.appendChild(b)});
CHIPS.forEach(([t,x,y,a])=>{const c=document.createElement('span');c.className='chip2'+(a==='l'?' l':'');c.dataset.L=CHL[t]||1;c.textContent=t;
  c.style.cssText='left:'+(x/W*100)+'%;top:'+(y/H*100)+'%';vp.appendChild(c)});

let active=null,sideEl=null,curStep=-1,last=0,running=false;
function choose(id){
  if(mode==='layers'){selected=id;if(id==='promo')startSwap(performance.now())}
  else if(mode==='role'){if(!ROLEVIEW[roleSel].touch.includes(id))return;selected=(selected===id)?null:id}
  else return;
  paint()}

/* ---- paneles compactos (todo cabe en la lámina, sin scroll) ---- */
const ulc=(a,n)=>a&&a.length?'<ul>'+a.slice(0,n).map(x=>'<li>'+x+'</li>').join('')+'</ul>':'';
const flowC=f=>'<ol class="fa-flow">'+f.map(([s,o])=>'<li><b>'+s+'</b><span>'+o+'</span></li>').join('')+'</ol>';
const H_=t=>'<div class="fa-h">'+t+'</div>';
const back='<button class="fa-btn" data-act="back">← Volver</button>';
function detailHTML(id){
  if(PT[id]){const q=PT[id];
    return '<div class="card fa-card"><div class="k pt">Punto de calibración</div><h3>'+q.n+'</h3><p class="small">'+q.sub+'</p>'+
      '<p class="txt">'+q.adj[0]+'</p><p class="txt"><span class="pill '+(q.how[0]==='ap'?'b':'g')+'">'+q.how[1]+'</span> '+q.how[2]+'</p>'+flowC(q.flow)+
      (q.back?'<p class="small">Si sale mal: '+q.back+'</p>':'')+'</div>'+(q.ex?'<div class="ex"><span class="k">Analogía</span>'+q.ex+'</div>':'')+back}
  const a=A[id];
  return '<div class="card fa-card"><div class="k '+(a.ag?'v':'')+'">'+a.k+'</div><h3>'+a.n+'</h3><p class="small">'+a.sub+'</p>'+
    H_('Qué hace')+ulc(a.does,3)+H_('A quién le entrega')+ulc(a.to,2)+(a.no.length?H_('No puede')+ulc(a.no,2):'')+'</div>'+back}
function sideHTML(){
  if(selected&&mode!=='scenes')return detailHTML(selected);
  if(mode==='layers'){const L=LAYERS[layer-1];
    return '<div class="card fa-card"><div class="k">Qué ves</div><p class="txt">'+L.story+'</p>'+(layer===5?H_('Pasos')+flowC(PT.promo.flow):'')+'</div>'+
      '<div class="why"><span class="k">Pregunta para la sala</span>'+L.q+
      (revealed?'<div class="fa-ans">'+L.a+'</div>':'<br><button class="fa-btn" data-act="reveal">Ver respuesta</button>')+'</div>'+
      (layer===5?'<button class="fa-btn solid" data-act="swap">Ver la promoción a producción</button>':'<p class="small">Toca un elemento del dibujo para ver su detalle.</p>')}
  if(mode==='role'){const a=A[roleSel],rv=ROLEVIEW[roleSel];
    return '<div class="fa-pills">'+ROLES.map(([id,n])=>'<button class="fa-pill'+(id===roleSel?' on':'')+'" data-role="'+id+'">'+n+'</button>').join('')+'</div>'+
      '<div class="card fa-card"><h3>'+a.n+'</h3><p class="small">'+a.sub+'</p>'+H_('Qué te llega')+ulc(FROM[roleSel],2)+H_('Qué haces')+ulc(a.does,2)+H_('A quién le entregas')+ulc(a.to,2)+H_('No puedes')+ulc(a.no,2)+'</div>'+
      '<p class="small">Resaltado: lo que tocas en la línea. Toca un punto para ver su detalle.</p>'}
  const sc=SCENES[sceneI];
  return '<div class="card fa-card"><div class="k">Pasos</div><ol class="fa-steps">'+sc.s.map(([w,t],i)=>'<li data-i="'+i+'"><em>'+(i+1)+'</em><div><b>'+((w===sc.hide&&!revealed)?'¿Quién?':NAME(w))+'</b><span>'+t+'</span></div></li>').join('')+'</ol></div>'+
    '<div class="why"><span class="k">¿Quién falta?</span>'+sc.q+(revealed?'<div class="fa-ans"><b>'+NAME(sc.hide)+'.</b> '+sc.a+'</div>':'<br><button class="fa-btn" data-act="reveal">Revelar</button>')+'</div>'}

function refreshLabels(){
  const touch=mode==='role'?new Set(ROLEVIEW[roleSel].touch):mode==='scenes'?new Set(partIds().keys()):null;
  $$('.lbl',vp).forEach(l=>{const id=l.dataset.lbl,L=+l.dataset.L;let v;
    if(mode==='layers')v=(L===layer)||(layer===5&&LBL5.has(id)&&L!==3)||(id===selected&&L!==3);
    else v=touch.has(id)&&L!==3;
    l.hidden=!v;l.classList.toggle('sel',mode!=='scenes'&&id===selected);
    if(mode==='scenes'&&id===SCENES[sceneI].hide&&!revealed)l.textContent='¿Quién falta?';else l.innerHTML=l.dataset.h})}
function paint(){
  $$('.hs',vp).forEach(b=>{const id=b.dataset.id;b.classList.toggle('sel',selected===id&&mode!=='scenes');$$('.num,.qm,.bubble',b).forEach(n=>n.remove());
    b.disabled=mode==='scenes'||(mode==='layers'&&(HSL[id]||1)>layer)||(mode==='role'&&!ROLEVIEW[roleSel].touch.includes(id))});
  $$('.chip2',vp).forEach(c=>{c.hidden=!(mode==='layers'&&(+c.dataset.L)===layer)});
  if(mode!=='scenes'&&selected&&A[selected]&&A[selected].tags&&A[selected].tags.length)
    $('.hs[data-id="'+selected+'"]',vp).insertAdjacentHTML('beforeend','<div class="bubble'+(selected==='aria'?' in':'')+'">'+A[selected].tags.map(t=>'<span>'+t+'</span>').join('')+'</div>');
  if(mode==='scenes'){const sc=SCENES[sceneI];partIds().forEach((n,id)=>{const b=$('.hs[data-id="'+id+'"]',vp);b.insertAdjacentHTML('beforeend','<span class="num'+(PT[id]?' b':'')+'">'+n+'</span>');
    if(id===sc.hide&&!revealed)b.insertAdjacentHTML('beforeend','<span class="qm">?</span>')})}
  refreshLabels();if(sideEl)sideEl.innerHTML=sideHTML();curStep=-1;frame(performance.now())}

document.addEventListener('click',e=>{
  if(!active)return;const t=e.target.closest('[data-act],[data-role]');if(!t||!active.contains(t))return;
  if(t.dataset.role){roleSel=t.dataset.role;selected=null;paint();return}
  const act=t.dataset.act;
  if(act==='back'){selected=null;paint()}
  else if(act==='reveal'){revealed=true;paint()}
  else if(act==='swap')startSwap(performance.now())});

function loop(ts){
  if(!active){running=false;return}
  if(ts-last>70){last=ts;frame(ts);
    if(mode==='scenes'&&!reduce){const s=tokenStep(ts);if(s!==curStep){curStep=s;$$('.fa-steps li',active).forEach(li=>li.classList.toggle('cur',+li.dataset.i===s))}}}
  requestAnimationFrame(loop)}
function activate(slide){
  if(slide===active)return;active=slide;if(!slide)return;
  $('.fa-slot',slide).appendChild(vp);
  mode=slide.dataset.faMode;layer=+slide.dataset.faLayer||1;sceneI=(+slide.dataset.faScene||1)-1;roleSel=slide.dataset.faRole||'manager';
  selected=null;revealed=false;sideEl=$('.fa-side',slide);
  if(mode==='scenes')TOK0=performance.now();
  if((mode==='layers'&&layer===5)||(mode==='scenes'&&(sceneI===2||sceneI===4)))startSwap(performance.now());
  paint();if(!running&&!reduce){running=true;requestAnimationFrame(loop)}}
const faSlides=$$('.slide[data-fa-mode]');
const pick=()=>activate(faSlides.find(s=>s.classList.contains('active'))||null);
const mo=new MutationObserver(pick);faSlides.forEach(s=>mo.observe(s,{attributes:true,attributeFilter:['class']}));
document.querySelectorAll('.slide').forEach(s=>{if(!s.dataset.faMode)mo.observe(s,{attributes:true,attributeFilter:['class']})});
pick();

})();
