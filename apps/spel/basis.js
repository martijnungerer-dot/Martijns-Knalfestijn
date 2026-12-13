// Tekenwerk en vaste onderdelen uit de speelversie (ontwerp/speelversie.html): kaart, poppetjes, vlakken, uitleg en startscherm.
// Gegenereerd uit het ontwerp en daarna met de hand onderhouden. Het spelverloop zelf staat in spel.js en komt van de server.
'use strict';
const $=id=>document.getElementById(id);
const gameNow=()=>Date.now(),FAST=1;
let mode='echt',slotTijd=120;
const renderTrail=()=>{},hourTick=()=>{};
const TIERS=[{id:1,name:'Licht',w:1},{id:2,name:'Middelzwaar',w:2},{id:3,name:'Zwaar',w:3},{id:4,name:'Heel zwaar',w:4}];
const W=2520,H=580,LANE={T:175,M:305,B:435};
const C={grass:'#5dbb4f',grassD:'#3f9a3a',lime:'#a6cf45',limeD:'#8fbd38',sand:'#ecc77a',earth:'#b06a36',earthD:'#87491f',road:'#F9D58A',roadE:'#D9962A',ink:'#1D1D1D',paper:'#fff9e9',gold:'#f3c649',red:'#d9533c',stone:'#9aa7a6',stoneD:'#6f7d7c',tree:'#2f8a45',treeL:'#46a85a'};
const F={
  F1:{int:4,name:'Onder spanning',icon:'O',color:'#c46a5a',y:110,mat:'Stang',work:'3 rondes van 4 × 50 s · 5 × squat, press, curl, Romanian deadlift · 5 s omlaag, 5 s omhoog'},
  F2:{int:3,name:'Kettlebellknaller',icon:'K',color:'#f3c649',y:240,mat:'Kettlebell',work:'2 rondes · 45 s werk, 15 s wisselen · 1 min rust na elke ronde · swing, clean, racked reverse lunges, push press'},
  F3:{int:3,name:'De springfabriek',icon:'S',color:'#7fb5d8',y:370,mat:'Lichaamsgewicht',work:'2 rondes · 40 s werk, 20 s rust · 1 min rust na elke ronde · wisselsprongen, schaatssprongen, plank shoulder taps, jumping jacks'},
  F4:{int:2,name:'De vloer is van jou',icon:'V',color:'#a6cf45',y:500,mat:'Lichaamsgewicht',work:'Trap op, trap af · 4 rondes · 20, 30, 40 en 30 s per oefening · squat, push-up, reverse lunge, sit-up'},
};
const ROW=[150,250,350,450],MIDY=300;
const N={S:{x:150,y:MIDY,label:'Warming-up',kind:'start'},G1:{x:380,y:MIDY,label:'Vraag',kind:'gate'}};
const XS={A:600,W1:790,Q2:960,B:1160,WM:1300,Q3:1430,C:1610,W2:1800,L:1980};
for(let r=1;r<=4;r++){const y=ROW[r-1];
  ['A','B','C'].forEach((c,i)=>N[c+r]={x:XS[c],y,label:'',kind:'set',zone:i<2?'kracht':'metcon',ronde:i+1});
  N['W1'+r]={x:XS.W1,y,label:'Winkel',kind:'shop'};N['WM'+r]={x:XS.WM,y,label:'Winkel',kind:'shop'};N['W2'+r]={x:XS.W2,y,label:'Winkel',kind:'shop'};
  N['Q2'+r]={x:XS.Q2,y,label:'',kind:'mini'};N['Q3'+r]={x:XS.Q3,y,label:'',kind:'mini'};
  N['L'+r]={x:XS.L,y,label:'',kind:'sign'};N['E'+r]={x:W,y:[70,190,310,430][r-1],kind:'exit'};}
// Ladder: ronde 1 vier keuzes; daarna steeds rechtdoor of schuin naar de rij ernaast
const NB2={1:2,2:1,3:4,4:3},NB3={1:2,2:3,3:2,4:3},NBF={1:2,2:1,3:4,4:3};
const NEXT={S:['G1'],G1:['A1','A2','A3','A4']};
for(let r=1;r<=4;r++){NEXT['A'+r]=['W1'+r];NEXT['W1'+r]=['Q2'+r];NEXT['Q2'+r]=['B'+r,'B'+NB2[r]].sort();NEXT['B'+r]=['WM'+r];NEXT['WM'+r]=['Q3'+r];NEXT['Q3'+r]=['C'+r,'C'+NB3[r]].sort();
  NEXT['C'+r]=['W2'+r];NEXT['W2'+r]=['L'+r];NEXT['L'+r]=['E'+r,'E'+NBF[r]].sort();}
const EXIT={E1:'F1',E2:'F2',E3:'F3',E4:'F4'};
const reach=(id,seen=new Set())=>{if(EXIT[id])seen.add(EXIT[id]);(NEXT[id]||[]).forEach(n=>reach(n,seen));return seen;};
const canReach=(a,b)=>a===b||(NEXT[a]||[]).some(n=>canReach(n,b));
const curve=(a,b)=>{const m=(a.x+b.x)/2;return `M${a.x} ${a.y} C${m} ${a.y},${m} ${b.y},${b.x} ${b.y}`;};
const rnd=n=>Math.floor(Math.random()*n);
// (poppetjes staan in poppetje.js)
// ---------- Diorama ----------
const block=(x,y,w,d,h,top)=>`<rect x="${x}" y="${y+d-12}" width="${w}" height="${h+12}" rx="8" fill="${C.earth}"/><rect x="${x}" y="${y+d+h*0.45}" width="${w}" height="3" fill="${C.earthD}" opacity=".5"/><rect x="${x}" y="${y}" width="${w}" height="${d}" rx="12" fill="${top}"/><rect x="${x+6}" y="${y+4}" width="${w-12}" height="6" rx="3" fill="#fff" opacity=".18"/>`;
const tree=(x,y,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="4" rx="22" ry="7" fill="#000" opacity=".12"/><rect x="-4" y="-14" width="8" height="18" fill="${C.earthD}"/><circle cx="0" cy="-30" r="22" fill="${C.tree}"/><circle cx="-8" cy="-36" r="10" fill="${C.treeL}"/></g>`;
const tent=(x,y)=>`<g transform="translate(${x} ${y})"><path d="M-34 0 L0 -50 L34 0Z" fill="#e8873a" stroke="${C.ink}" stroke-width="3" stroke-linejoin="round"/><path d="M-8 0 L0 -18 L8 0Z" fill="${C.ink}"/><line x1="0" y1="-50" x2="0" y2="-74" stroke="${C.ink}" stroke-width="3"/><path d="M0 -74 L20 -67 L0 -60Z" fill="${C.gold}" stroke="${C.ink}" stroke-width="2"/></g>`;
const gate=(x,y,s=1)=>`<g transform="translate(${x} ${y}) scale(${s})"><rect x="-40" y="-62" width="18" height="62" fill="${C.stone}" stroke="${C.ink}" stroke-width="3"/><rect x="22" y="-62" width="18" height="62" fill="${C.stone}" stroke="${C.ink}" stroke-width="3"/><rect x="-48" y="-80" width="96" height="22" rx="4" fill="${C.stoneD}" stroke="${C.ink}" stroke-width="3"/><circle cx="0" cy="-69" r="14" fill="${C.paper}" stroke="${C.ink}" stroke-width="3"/><text x="0" y="-63" text-anchor="middle" font-family="Bungee,sans-serif" font-size="16" fill="${C.ink}">?</text></g>`;
const pad=(x,y)=>`<g transform="translate(${x} ${y})"><ellipse cx="0" cy="-2" rx="34" ry="12" fill="#e7d9a8" stroke="${C.ink}" stroke-width="3"/><g transform="translate(0 -22)"><circle r="12" fill="#3a3f3e" stroke="${C.ink}" stroke-width="3"/><path d="M-8 -9 Q0 -22 8 -9" fill="none" stroke="#3a3f3e" stroke-width="5"/></g></g>`;
const stall=(x,y)=>{let s='';for(let i=0;i<6;i++)s+=`<rect x="${-42+i*14}" y="-62" width="14" height="18" fill="${i%2?C.paper:C.red}"/>`;return `<g transform="translate(${x} ${y})"><rect x="-38" y="-44" width="76" height="44" fill="#d9a066" stroke="${C.ink}" stroke-width="3"/><rect x="-30" y="-36" width="60" height="16" fill="${C.paper}" stroke="${C.ink}" stroke-width="2"/>${s}<rect x="-42" y="-62" width="84" height="18" fill="none" stroke="${C.ink}" stroke-width="3"/><circle cx="-14" cy="-28" r="5" fill="${C.gold}" stroke="${C.ink}" stroke-width="2"/><circle cx="2" cy="-28" r="5" fill="${C.gold}" stroke="${C.ink}" stroke-width="2"/></g>`;};
const sign=(x,y)=>`<g transform="translate(${x} ${y}) scale(.85)"><rect x="-4" y="-70" width="8" height="70" fill="${C.earthD}" stroke="${C.ink}" stroke-width="2"/><path d="M-4 -66 H36 L46 -58 L36 -50 H-4Z" fill="${C.paper}" stroke="${C.ink}" stroke-width="3" transform="rotate(-12)"/><path d="M-4 -44 H36 L46 -36 L36 -28 H-4Z" fill="${C.paper}" stroke="${C.ink}" stroke-width="3" transform="rotate(12)"/></g>`;
const npc=(x,y,c,t)=>`<g transform="translate(${x} ${y})"><ellipse cx="0" cy="2" rx="16" ry="5" fill="#000" opacity=".15"/><rect x="-12" y="-36" width="24" height="34" rx="4" fill="${c}" stroke="${C.ink}" stroke-width="3"/><circle cx="0" cy="-46" r="11" fill="#e6ac80" stroke="${C.ink}" stroke-width="3"/><text x="0" y="-12" text-anchor="middle" font-family="Bungee,sans-serif" font-size="13" fill="${C.paper}">${t}</text></g>`;
let svg=`<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
<defs><clipPath id="island"><rect x="40" y="60" width="${W}" height="460" rx="40"/></clipPath></defs>
<rect width="${W}" height="${H}" fill="#bfe6ef"/>
<rect x="40" y="480" width="${W}" height="80" rx="30" fill="${C.earth}"/><rect x="40" y="526" width="${W}" height="4" fill="${C.earthD}" opacity=".5"/>
<g clip-path="url(#island)"><rect x="0" y="0" width="1120" height="${H}" fill="${C.grass}"/><rect x="1120" y="0" width="680" height="${H}" fill="${C.lime}"/><rect x="1800" y="0" width="${W}" height="${H}" fill="${C.sand}"/><path d="M1120 60 V520 M1800 60 V520" stroke="#00000014" stroke-width="6"/></g>
<text x="60" y="548" font-family="Bungee,sans-serif" font-size="16" fill="${C.paper}" opacity=".85">KRACHT</text><text x="1140" y="548" font-family="Bungee,sans-serif" font-size="16" fill="${C.paper}" opacity=".85">METCON</text><text x="1820" y="548" font-family="Bungee,sans-serif" font-size="16" fill="${C.paper}" opacity=".85">NAAR DE FINALE</text>`;
for(let x=60;x<W;x+=46) svg+=tree(x+(x%3)*6,82+(x%5)*3,0.9+(x%4)*0.06);
svg+=block(80,250,150,80,22,C.grassD);
Object.keys(N).filter(k=>/^[AB]\d/.test(k)).forEach(k=>svg+=block(N[k].x-80,N[k].y-44,160,62,16,C.grassD));
Object.keys(N).filter(k=>/^C\d/.test(k)).forEach(k=>svg+=block(N[k].x-80,N[k].y-44,160,62,16,C.limeD));
const roads=Object.entries(NEXT).flatMap(([a,l])=>l.map(b=>curve(N[a],N[b]))).join(' ');
svg+=`<path d="${roads}" fill="none" stroke="${C.roadE}" stroke-width="32" stroke-linecap="round"/><path d="${roads}" fill="none" stroke="${C.road}" stroke-width="24" stroke-linecap="round"/><path id="walked" fill="none" stroke="${C.ink}" stroke-width="5" stroke-dasharray="2 12" stroke-linecap="round"/>`;
[[290,150],[300,455],[480,95],[2130,150],[2140,460],[2250,300]].forEach(([x,y],i)=>svg+=tree(x,y,0.7+(i%3)*0.1));
svg+=tent(N.S.x,N.S.y)+gate(N.G1.x,N.G1.y);Object.values(N).forEach(n=>{if(n.kind==='mini')svg+=gate(n.x,n.y,.5);if(n.kind==='shop')svg+=`<g transform="translate(${n.x} ${n.y}) scale(.6)">${stall(0,0)}</g>`;});
Object.values(N).forEach(n=>{if(n.kind==='set')svg+=pad(n.x,n.y);if(n.kind==='sign')svg+=`<g transform="translate(${n.x} ${n.y}) scale(.7)">${sign(0,0)}</g>`;});
svg+='</svg>';
const world=$('world');world.innerHTML=svg;
const lift={start:80,gate:86,mini:44,shop:44,set:44,sign:48,npc:60};
const btn={};
Object.entries(N).forEach(([id,n])=>{if(n.kind==='exit')return;
  const b=document.createElement('button');b.type='button';b.className='node';b.dataset.id=id;b.style.left=n.x+'px';b.style.top=(n.y-lift[n.kind])+'px';
  b.innerHTML='<span></span>'+(n.kind==='npc'?'<small>+1 ★</small>':'');b.querySelector('span').textContent=n.label;
  if(!n.label&&n.kind!=='set')b.classList.add('leeg');b.addEventListener('click',()=>tapNode(id));world.appendChild(b);btn[id]=b;});
const party=document.createElement('div');party.className='party';world.appendChild(party);
const badgesEl=$('badges'),bEl={};
Object.entries(F).forEach(([id,f])=>{const b=document.createElement('button');b.type='button';b.className='badge';
  b.innerHTML=`<span class="medal-ring"><span class="medal" style="background:${f.color}">${f.icon}</span></span><strong></strong>`;b.querySelector('strong').textContent=f.name;
  b.addEventListener('click',()=>tapFinale(id));badgesEl.appendChild(b);bEl[id]=b;});

let players=[],leader=null;
const me=()=>players.find(p=>p.id==='me')||players[0];
function ranked(){return [...players].sort((a,b)=>b.points-a.points||b.wins-a.wins||a.name.localeCompare(b.name));}
// ---------- Kaart, klok en training ----------
const vp=$('vp'),scaler=$('scaler');let scale=1;
function fit(){scale=Math.max(.4,(document.querySelector('.mapbox').clientHeight||380)/H);world.style.transform=`scale(${scale})`;scaler.style.width=W*scale+'px';scaler.style.height=H*scale+'px';
  Object.entries(F).forEach(([id,f])=>bEl[id].style.top=(f.y*scale)+'px');place(cur,false);}
let cur='S',walked=['S'],trail=[],clockBase=0,clockPhase=null,choosing=[],round=0,questRound=-1;
function place(id,scroll=true){const n=N[id];party.style.left=Math.min(n.x,W-140)+'px';party.style.top=(n.y+6)+'px';if(scroll)vp.scrollLeft=Math.max(0,n.x*scale-vp.clientWidth*.25);}
function renderMap(){
  const left=reach(cur);
  Object.keys(F).forEach(id=>bEl[id].classList.toggle('gone',!left.has(id)));
  Object.keys(btn).forEach(id=>{if(N[id].kind==='npc')return;const n=N[id];btn[id].classList.toggle('done',walked.includes(id)&&n.kind==='set');btn[id].classList.toggle('option',choosing.includes(id));
    const passed=n.x<N[cur].x&&!walked.includes(id);const unreachable=n.x>N[cur].x&&!canReach(cur,id);btn[id].classList.toggle('gone',passed||unreachable);});
  $('walked').setAttribute('d',walked.slice(1).map((b,i)=>curve(N[walked[i]],N[b])).join(' '));
  const x=N[cur].x;$('zone').textContent=x<1120?'KRACHT':x<1800?'METCON':'FINALE';
}
let picks=[];
function renderPicks(){document.querySelectorAll('.picks').forEach(box=>{box.innerHTML='';{const t=document.createElement('span');t.className='slot';t.textContent='Slotronde '+fmt(slotTijd);box.appendChild(t);}picks.forEach(pk=>{const i=document.createElement('i');i.style.setProperty('--int','var(--int'+pk.w+')');i.title=pk.label;i.innerHTML='<u></u>'.repeat(pk.w);[...i.children].forEach((u,k)=>u.style.height=(4+k*2)+'px');box.appendChild(i);});});}
// ---------- Hulpmiddelen ----------
const wait=ms=>new Promise(r=>{const end=gameNow()+ms/FAST;const t=setInterval(()=>{if(gameNow()>=end){clearInterval(t);r();}},50);});
const fmt=s=>{s=Math.max(0,Math.ceil(s));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
let toastT=null;
function toast(msg){const t=$('toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,2200);}
function status(msg){$('status').textContent=msg;}
const CTX={training:['▲','Kies je training'],muziek:['♫','Muziekronde'],slot:['♫','Slotronde'],winkel:['●','Winkel'],puzzel:['?','Puzzel'],kennis:['?','Kennisvraag'],'':['i','Info']};
// Eén aftelkaart voor alle vlakken: groen, onder de helft oranje, laatste vijfde rood
function countdown(el,left,total){const f=left/total;el.dataset.urgent=f>.5?'groen':f>.2?'oranje':'rood';el.dataset.timed='1';}
function panel(over,title,text,{opts=[],close=true,kind=''}={}){ $('panel').classList.remove('stem');delete $('panel').dataset.timed;{const c=CTX[kind]||CTX[''];$('p-ctx').innerHTML='<b></b><span></span>';$('p-ctx').firstChild.textContent=c[0];$('p-ctx').lastChild.textContent=c[1];}delete $('panel').dataset.uitslag;delete $('panel').dataset.urgent;$('p-voted').innerHTML='';$('panel').dataset.kind=kind;$('p-tiers').innerHTML='';$('p-over').textContent=over;$('panel').classList.add('stem');$('p-title').textContent=title;$('p-text').textContent=text;$('p-opts').innerHTML='';opts.forEach(o=>$('p-opts').appendChild(o));$('p-close').hidden=!close;$('p-clock').textContent='';$('panel').hidden=false;}
function hidePanel(){$('panel').hidden=true;}
$('p-close').addEventListener('click',()=>{if(!choosing.length)hidePanel();});

const UITLEG={
 'EMOM':'Elke minuut begin je opnieuw. Ben je eerder klaar, dan rust je tot de volgende minuut start.',
 'AMRAP':'Zoveel rondjes als lukt binnen de tijd. Werk in je eigen tempo door; de klok bepaalt wanneer het stopt.',
 'Tabata':'Korte stukjes voluit: 20 seconden werken, 10 seconden rust, steeds om en om.',
 'Ladder':'De aantallen veranderen per rondje. Je werkt het rijtje af en begint daarna opnieuw.',
 'Continu':'Zonder pauze doorwerken. Alleen de wissel tussen de twee oefeningen is je rust.',
 'Squat':'Voeten op schouderbreedte. Zak door je knieën alsof je gaat zitten, rug recht, en kom weer omhoog.',
 'Push-up':'Handen onder je schouders, lichaam recht als een plank. Zak tot je borst bijna de grond raakt en duw jezelf omhoog.',
 'Bent-over row':'Buig vanuit je heupen voorover met een rechte rug. Trek de stang naar je navel en laat rustig zakken.',
 'Push press':'Zak een klein stukje door je knieën en duw het gewicht in één beweging boven je hoofd.',
 'Overhead press':'Druk de stang vanaf je schouders recht omhoog tot je armen gestrekt zijn. Zonder hulp van je benen.',
 'Snatch':'Breng de kettlebell in één vloeiende beweging van tussen je benen tot boven je hoofd.',
 'Clean + row':'Clean: breng de kettlebell in één beweging van de grond naar je schouder. Row: trek hem voorovergebogen naar je heup.',
 'Goblet squat':'Houd de kettlebell met twee handen tegen je borst en zak door je knieën.',
 'Romanian deadlift':'Benen bijna gestrekt. Duw je heupen naar achteren en laat de stang langs je benen zakken, rug recht.',
 'Kettlebell-deadlift':'Kettlebell tussen je voeten. Til hem op door je heupen te strekken, rug recht.',
 'Swing':'Zwaai de kettlebell vanuit je heupen tot schouderhoogte. Je armen blijven ontspannen.',
 'Reverse lunge':'Stap naar achteren en zak tot beide knieën gebogen zijn. Wissel van been.',
 'Racked reverse lunges':'Stap naar achteren met de kettlebell op je schouder. Zak tot beide knieën gebogen zijn.',
 'Lunge':'Uitvalspas: stap naar voren en zak tot beide knieën gebogen zijn. Wissel van been.',
 'Step-up':'Stap op het bankje, strek je been helemaal en stap rustig terug.',
 'Mountain climber':'Plankhouding op je handen. Trek om en om een knie naar je borst, alsof je rent.',
 'Burpee':'Naar de grond, borst op de vloer, opstaan en een sprongetje.',
 'Squat jump':'Zak door je knieën en spring recht omhoog. Land zacht.',
 'Wisselsprongen':'Uitvalspas en dan springend van been wisselen.',
 'De beer':'Kruip op handen en voeten, knieën net van de grond.',
 'Schaatssprongen':'Spring zijwaarts van het ene been op het andere, zoals een schaatser.',
 'Plank shoulder taps':'Plankhouding op je handen. Tik om en om met je hand de andere schouder aan. Heupen stil.',
 'Press':'Duw de stang vanaf je schouders recht omhoog tot je armen gestrekt zijn. Laat rustig zakken.',
 'Clean':'Til de kettlebell in één vloeiende beweging van laag naar je schouder. Elleboog dicht bij je lichaam.',
 'Jumping jack':'Spring met je benen wijd en je armen boven je hoofd, en spring weer terug. Blijf in beweging.',
 'Plank':'Steun op je onderarmen en je tenen, lichaam recht als een plank. Span je buik aan en houd dit vast.',
 'Sit-up':'Lig op je rug met gebogen knieën. Kom omhoog tot je rechtop zit en ga rustig terug.',
 'Curl':'Buig je armen en breng de stang naar je schouders. Ellebogen blijven langs je lichaam.',
 'Kettlebell lopen op de borst':'Houd de kettlebell met twee handen tegen je borst en loop rustig heen en weer.',
 'Racked lopen':'Kettlebell op je schouder, elleboog tegen je lichaam. Loop rustig heen en weer.',
 'Lunge met kettlebell':'Houd de kettlebell tegen je borst. Stap naar voren en zak tot beide knieën gebogen zijn. Wissel van been.',
 'Double swing':'Een kettlebell in elke hand. Zwaai ze samen vanuit je heupen tot schouderhoogte.',
 'Double clean + row':'Een kettlebell in elke hand. Clean: breng ze in één beweging naar je schouders. Row: trek ze voorovergebogen naar je heupen.',
 'Dynamic row':'Buig voorover met een rechte rug, kettlebell in één hand. Trek hem met vaart naar je heup en laat hem rustig zakken.',
 'Kettlebell lopen':'Kettlebell in je hand langs je lichaam, rechtop lopen. Wissel onderweg van hand.'};
// Een meervoud (squats, push presses) hoort bij het woord, zodat de knop niet midden in een woord ophoudt.
const TERMRE=new RegExp('((?:'+Object.keys(UITLEG).sort((a,b)=>b.length-a.length).map(t=>t.replace(/[+]/g,'\\+')).join('|')+')(?:es|s)?)','gi');
const termKey=t=>{const l=t.toLowerCase(),kan=[l,l.replace(/s$/,''),l.replace(/es$/,'')];return Object.keys(UITLEG).find(k=>kan.includes(k.toLowerCase()));};
// Woorden met uitleg worden aantikbaar; de tekst zelf blijft kaal
function termen(el,text){el.innerHTML='';text.split(TERMRE).forEach(part=>{const k=termKey(part);if(!k){el.appendChild(document.createTextNode(part));return;}
  const b=document.createElement('button');b.type='button';b.className='term';b.textContent=part;b.addEventListener('click',()=>toonUitleg(k));el.appendChild(b);});}
const METHODES=['EMOM','AMRAP','Tabata','Ladder','Continu'];
// De oefeningen met uitleg die in een tekst voorkomen, in volgorde.
const oefeningenIn=t=>[...new Set(String(t).split(TERMRE).map(termKey).filter(k=>k&&!METHODES.includes(k)))].filter((k,i,a)=>!a.some(x=>x!==k&&x.includes(k)));
let uitlegBlok=()=>null; // het oefenblok dat nu loopt; spel.js vult dit in
// De methode van een blok, herkend aan de werktekst: [herken, knop, kop, uitleg in gewone taal].
const VORM='#vorm';
const VORMEN=[
 [/om en om/i,'Om en om','Om en om: twee oefeningen, steeds opnieuw','Je doet steeds dezelfde twee oefeningen, om en om, met een korte rust ertussen. Tellen hoeft niet: de telefoon zegt wanneer je start en wanneer je rust.'],
 [/^tabata/i,'Tabata','Tabata: kort en voluit','20 seconden zo hard als je kunt, dan 10 seconden rust. De telefoon geeft start en rust aan.'],
 [/rondes/i,'Rondes','Rondes: wisselen op de klok','Je doet de oefeningen na elkaar. De telefoon zegt wanneer je wisselt en wanneer je rust.']];
const vormVan=b=>VORMEN.find(v=>v[0].test(b.werk))||[null,'Zo gaat het','Zo gaat het',''];
// Groot uitlegvlak over het oefenscherm: de oefening met een bewegend poppetje, de andere oefeningen van het blok als knoppen,
// en eronder hoe het blok gaat. Zonder k: de eerste oefening van het blok (of alleen hoe het blok gaat).
function toonUitleg(k){
  const b=uitlegBlok(),namen=b?oefeningenIn(b.titel+' · '+b.werk):[],v=b&&vormVan(b);
  if(!k)k=namen[0]||(b&&VORM);if(!k)return;
  const vorm=k===VORM;
  $('u-naam').textContent=vorm?v[2]:k;$('u-tekst').textContent=vorm?v[3]:UITLEG[k];
  const tabs=$('u-tabs');tabs.innerHTML='';
  if(b)[VORM,...namen].forEach(n=>{const t=document.createElement('button');t.type='button';t.textContent=n===VORM?v[1]:n;if(n===VORM)t.className='vorm';t.setAttribute('aria-pressed',String(n===k));t.addEventListener('click',()=>toonUitleg(n));tabs.appendChild(t);});
  $('u-hoe').hidden=!(b&&b.hoe);$('u-hoetekst').textContent=b&&b.hoe||'';
  const m=movesFor(vorm?namen[0]||b.titel:k)[0];const f=$('u-fig');f.className='fig a-'+m;f.innerHTML='<div class="body">'+avatarSVG(me().av,110)+'</div>'+(m==='swing'?'<i class="kb"></i>':'');$('w-uitleg').hidden=false;}
$('u-dicht').addEventListener('click',()=>$('w-uitleg').hidden=true);
const MOVES=[[/emom|amrap|tabata|ladder|continu/,'jog'],[/press|curl|snatch|clean/,'press'],[/wisselsprong|schaats/,'jump'],[/taps|mountain/,'plank'],[/de beer|lopen/,'jog'],[/squat|lunge|thruster|goblet|wall ?ball/,'squat'],[/push(?! ?press)|opdruk|dip/,'pushup'],[/roei|row/,'row'],[/fiets|bike|airbike/,'bike'],[/spring|jump|burpee|jack|touw|box/,'jump'],[/kettlebell(?! lopen)|swing|wac|clean|snatch/,'swing'],[/plank|hollow|core/,'plank'],[/deadlift|rdl|hinge/,'swing'],[/sit-up|situp|crunch/,'situp'],[/step-up|stepup/,'jog'],[/carry|farmer|wandel|crawl/,'jog'],[/jog|huppel|beer|loop|ren|sprint|shuttle/,'jog'],[/cooling|stretch|rek|mobil/,'stretch']];
function movesFor(t,geen=['jog']){t=t.toLowerCase();const hit=[];MOVES.forEach(([re,m])=>{const i=t.search(re);if(i>=0)hit.push([i,m]);});hit.sort((a,b)=>a[0]-b[0]);const out=[...new Set(hit.map(h=>h[1]))];return out.length?out:geen;}

// Wat je eerder deed, onthoudt alleen deze telefoon
let gedaan=new Set();try{gedaan=new Set(JSON.parse(localStorage.getItem('knalfeest-gedaan')||'[]'));}catch{}
const nuGedaan=[];function markDone(k){nuGedaan.push(k);}
function saveDone(){nuGedaan.forEach(k=>gedaan.add(k));nuGedaan.length=0;try{localStorage.setItem('knalfeest-gedaan',JSON.stringify([...gedaan]));}catch{}}
const SLOT_BASE=120,SLOT_PRICE_PP=5,SLOT_BUY_MAX=3;let slotBonus=0;
// Rinkeltje en vallende munten bij een goed antwoord
let actx=null;
function muntenFeest(n){try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();[1320,1760].forEach((f,i)=>{const o=actx.createOscillator(),g=actx.createGain();o.type='triangle';o.frequency.value=f;
    const t=actx.currentTime+i*.08;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.18,t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+.35);o.connect(g).connect(actx.destination);o.start(t);o.stop(t+.4);});}catch{}
  const box=$('puzzle');for(let i=0;i<n*3;i++){const c=document.createElement('i');c.className='muntval';c.style.left=(28+Math.random()*40)+'%';c.style.animationDelay=(i*.07)+'s';box.appendChild(c);setTimeout(()=>c.remove(),1400);}}
// ---------- Tikken op de kaart ----------
function tapNode(id){
  if(choosing.includes(id)){if(tapVote)tapVote(id);return;}
  if(choosing.length||!$('panel').hidden&&$('p-close').hidden)return;
  const n=N[id];
  const info={start:['START','Warming-up','4 minuten samen opwarmen.'],gate:['MUZIEKRONDE','Muziekronde','Tot 8 vragen over het laatste nummer. Langste reeks: dubbele stem.'],mini:['MUZIEKRONDE','Muziekronde','Tot 8 vragen over het laatste nummer.'],shop:['WINKELSTOP','De Knalwinkel','Opent als de groep hier aankomt.'],sign:['LAATSTE AFSLAG','Laatste afslag','Hier kies je tussen de twee finales die nog bereikbaar zijn.'],set:[(n.mat||'SET').toUpperCase()+' · '+TIERS[(n.int||1)-1].name.toUpperCase(),n.label,'5 minuten · '+n.work+'. Hierna nog bereikbaar: '+[...reach(id)].map(k=>F[k].name).join(', ')+'.']}[n.kind];
  panel(info[0],info[1],info[2]);
}
function tapFinale(id){if(choosing.length)return;const f=F[id];panel('FINALE',f.name,f.work+' · 10 minuten · '+TIERS[f.int-1].name+'. '+(reach(cur).has(id)?'Nog bereikbaar vanaf hier.':'Niet meer bereikbaar met deze route.'));}
// ---------- Start ----------
const GROUPS=['De Vrolijke Vogels','De Brullende Beren','De Kettlekoningen','De Squatsquad','De Burpeebazen','De Moersleutelmeppers','De Roeiende Reigers','De Zweetdruppels','De Plankenkoorts','De Knalpotten','De Dansende Dumbbells','De Sjouwende Schildpadden'];
const randomGroup=()=>GROUPS[rnd(GROUPS.length)];
// Iedereen in hetzelfde tijdslot op dezelfde dag krijgt dezelfde groep en groepsnaam: de naam volgt vast uit datum + tijdslot.
const DAGNR={maandag:1,dinsdag:2,woensdag:3,donderdag:4};
function slotDate(sl){const now=new Date(),d=new Date(now);const diff=(DAGNR[sl.d]-now.getDay()+7)%7;d.setDate(now.getDate()+diff);return d.toISOString().slice(0,10);}
// Tijdelijk: de proefgroep is geen tijdslot maar één vaste groep om het spel uit te proberen.
const groupKey=sl=>sl.d==='proef'?'test-proefgroep':slotDate(sl)+'-'+String(sl.h).padStart(2,'0');
function groupNameFor(sl){if(sl.d==='proef')return 'De Proefgroep';const key=groupKey(sl);let h=0;for(const c of key)h=(h*31+c.charCodeAt(0))>>>0;return GROUPS[h%GROUPS.length];}
// Herken het tijdslot dat nu loopt (vanaf 20 minuten ervoor tot vijf voor het einde)
function currentSlot(){const now=new Date(),names=['zondag','maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag'],d=names[now.getDay()];const mins=now.getHours()*60+now.getMinutes();
  const hrs=SLOTS_LATER()[d]||[];for(const h of hrs){if(mins>=h*60-20&&mins<h*60+55)return{d,h};}return null;}
let groupName='',groupTime='',slot=null,autoSlot=false;
const SLOTS={maandag:[11,13,15,16],dinsdag:[7,10,11,13,15,16],woensdag:[11,13,15,16],donderdag:[7,10,11,13,15,16]};
const hh=h=>String(h).padStart(2,'0')+':00';
function SLOTS_LATER(){return SLOTS;}
const span=h=>String(h).padStart(2,'0')+':05–'+String(h).padStart(2,'0')+':55';
function renderSlots(){$('st-days').innerHTML='';Object.entries(SLOTS).forEach(([d,hours])=>{const row=document.createElement('div');row.className='day';row.innerHTML='<b></b><div class="slots"></div>';row.querySelector('b').textContent=d[0].toUpperCase()+d.slice(1);
  hours.forEach(h=>{const b=document.createElement('button');b.type='button';b.textContent=hh(h);b.setAttribute('aria-label',d+' '+hh(h));b.setAttribute('aria-pressed',String(!!slot&&slot.d===d&&slot.h===h));
    b.addEventListener('click',()=>{slot={d,h};autoSlot=false;renderSlots();setTimeBtn();setTimeout(closeCloud,250);});row.querySelector('.slots').appendChild(b);});$('st-days').appendChild(row);});
  {const row=document.createElement('div');row.className='day';row.innerHTML='<b>Uitproberen</b><div class="slots"><button type="button">Proefgroep</button></div>';const b=row.querySelector('button');b.setAttribute('aria-pressed',String(slot?.d==='proef'));
    b.addEventListener('click',()=>{slot={d:'proef',h:0};autoSlot=false;renderSlots();setTimeBtn();setTimeout(closeCloud,250);});$('st-days').appendChild(row);}}
function setTimeBtn(){const b=$('st-time');$('st-groep').hidden=!slot;if(slot)$('st-groepnaam').textContent=groupNameFor(slot);$('st-auto').textContent='';if(!slot){b.innerHTML='Kies je moment <span>▾</span>';b.classList.remove('set');return;}b.innerHTML='';b.append(slot.d==='proef'?'Proefgroep ':slot.d[0].toUpperCase()+slot.d.slice(1)+' '+span(slot.h)+' ');const sp=document.createElement('span');sp.textContent='wijzig';b.appendChild(sp);b.classList.add('set');}
function openCloud(){$('st-cloud').hidden=false;$('st-time').setAttribute('aria-expanded','true');renderSlots();($('st-days').querySelector('[aria-pressed="true"]')||$('st-days').querySelector('button')).focus();}
function closeCloud(){$('st-cloud').hidden=true;$('st-time').setAttribute('aria-expanded','false');}
$('st-time').addEventListener('click',()=>$('st-cloud').hidden?openCloud():closeCloud());
$('st-cloud-close').addEventListener('click',()=>{closeCloud();$('st-time').focus();});
$('st-cloud').addEventListener('keydown',e=>{if(e.key==='Escape'){closeCloud();$('st-time').focus();}});
{const cs=currentSlot();if(cs){slot=cs;autoSlot=true;}else{try{const sv=JSON.parse(localStorage.getItem('knalfeest-groepstijd')||'null');if(sv&&SLOTS[sv.d]?.includes(sv.h))slot=sv;}catch{}}}
setTimeBtn();
let av={...DEFAULT_AV},tab='type';
try{const saved=JSON.parse(localStorage.getItem('knalfeest-poppetje')||'null');if(saved)av={...av,...saved};}catch{}
function renderMaker(){
  $('st-preview').innerHTML=avatarSVG(av,130);
  $('st-tabs').innerHTML='';Object.entries(OPTS).forEach(([k,o])=>{if(k==='headColor'&&['geen'].includes(av.head))return;const b=document.createElement('button');b.type='button';b.textContent=o.label;b.setAttribute('aria-pressed',String(k===tab));b.addEventListener('click',()=>{tab=k;renderMaker();});$('st-tabs').appendChild(b);});
  const o=OPTS[tab];$('st-choices').innerHTML='';
  if(o.swatch)Object.entries(o.swatch).forEach(([k,c])=>{const b=document.createElement('button');b.type='button';b.className='sw';b.style.background=c;b.setAttribute('aria-label',k);b.title=k;b.setAttribute('aria-pressed',String(av[tab]===k));b.addEventListener('click',()=>{av[tab]=k;renderMaker();});$('st-choices').appendChild(b);});
  else Object.entries(o.items).forEach(([k,l])=>{const b=document.createElement('button');b.type='button';b.textContent=l;b.setAttribute('aria-pressed',String(av[tab]===k));b.addEventListener('click',()=>{av[tab]=k;if(tab==='head'&&k!=='geen'&&av.headColor===av.shirt)av.headColor='donker';renderMaker();});$('st-choices').appendChild(b);});
}
renderMaker();
