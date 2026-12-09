// Poppetjes: opties en tekening. Gedeeld door de telefoonpagina en de pagina voor thuis.
'use strict';
const SHIRTS={oranje:'#F6A923',donker:'#1D1D1D',blauw:'#0098D4',rood:'#E32118',zilver:'#B1B2B4',groen:'#2E7D4F',paars:'#7A5BA6',roze:'#E58BB0',geel:'#F2D541',bruin:'#8A5A3B',wit:'#FFFFFF',petrol:'#1F6F78'};
const SKIN={licht:'#F2CDB0',getint:'#E0A882',bruin:'#B57A52',donker:'#7A4A2E'};
const HAIR={zwart:'#2A2420',bruin:'#6B4226',blond:'#D9B45A',rood:'#B4532A',grijs:'#A7A7A7'};
const OPTS={
  type:{label:'Figuur',items:{heer:'Heer',dame:'Dame'}},
  body:{label:'Bouw',items:{slank:'Slank',gemiddeld:'Gemiddeld',stevig:'Stevig',lang:'Lang'}},
  skin:{label:'Huid',swatch:SKIN},
  hair:{label:'Haar',swatch:HAIR},
  shirt:{label:'Shirt',swatch:SHIRTS},
  head:{label:'Op je hoofd',items:{geen:'Niets',muts:'Muts',pet:'Pet',capuchon:'Capuchon',helm:'Bouwhelm',koptelefoon:'Koptelefoon',haarband:'Haarband'}},
  headColor:{label:'Kleur hoofddeksel',swatch:SHIRTS},
  held:{label:'In je hand',items:{geen:'Niets',moersleutel:'Moersleutel',hamer:'Hamer',boek:'Boek',telefoon:'Telefoon',fles:'Waterfles',kettlebell:'Kettlebell',koffie:'Koffie'}},
};
const DEFAULT_AV={type:'heer',body:'gemiddeld',skin:'licht',hair:'bruin',shirt:'oranje',head:'geen',headColor:'donker',held:'moersleutel'};
// Pixelpoppetje als SVG, 32 × 48 eenheden
function avatarSVG(a,h=48){
  const W={slank:10,gemiddeld:13,stevig:17,lang:12}[a.body]||13, tall=a.body==='lang'?3:0;
  const sk=SKIN[a.skin],hr=HAIR[a.hair],sh=SHIRTS[a.shirt],hc=SHIRTS[a.headColor],x=16-W/2,top=6-tall;
  const ink='#1D1D1D';let g='';
  g+=`<ellipse cx="16" cy="47" rx="10" ry="1.6" fill="#000" opacity=".15"/>`;
  g+=`<rect x="${16-W/2+1}" y="${35}" width="${W/2-1.5}" height="11" fill="${ink}"/><rect x="${16+0.5}" y="35" width="${W/2-1.5}" height="11" fill="${ink}"/>`;
  if(a.head==='capuchon')g+=`<rect x="9" y="${top+2}" width="14" height="${16+tall}" rx="5" fill="${hc}" stroke="${ink}" stroke-width=".8"/>`;
  g+=`<rect x="${x-3}" y="${21}" width="3" height="10" fill="${sk}"/><rect x="${x+W}" y="21" width="3" height="10" fill="${sk}"/>`;
  g+=`<rect x="${x}" y="${19-tall}" width="${W}" height="${17+tall}" rx="2" fill="${sh}" stroke="${ink}" stroke-width=".8"/>`;
  if(a.type==='dame'&&a.head!=='capuchon')g+=`<rect x="9" y="${top+2}" width="14" height="12" rx="3.5" fill="${hr}"/><rect x="8.8" y="${top+5}" width="2.8" height="14" rx="1.4" fill="${hr}"/><rect x="20.4" y="${top+5}" width="2.8" height="14" rx="1.4" fill="${hr}"/>`;
  g+=`<rect x="11" y="${top+3}" width="10" height="11" rx="2" fill="${sk}"/>`;
  g+=`<rect x="13" y="${top+8}" width="1.6" height="1.6" fill="${ink}"/><rect x="17.4" y="${top+8}" width="1.6" height="1.6" fill="${ink}"/>`;
  if(a.head!=='capuchon'&&a.head!=='helm'&&a.head!=='muts')g+=`<rect x="10.5" y="${top+1.5}" width="11" height="4" rx="1.5" fill="${hr}"/>`;
  if(a.head==='capuchon')g+=`<rect x="10.5" y="${top+3}" width="11" height="2" fill="${hr}"/>`;
  if(a.head==='muts')g+=`<rect x="10" y="${top}" width="12" height="6" rx="3" fill="${hc}" stroke="${ink}" stroke-width=".8"/><rect x="10" y="${top+4.5}" width="12" height="2" fill="#fff" opacity=".5"/><circle cx="16" cy="${top-0.5}" r="2" fill="${hc}" stroke="${ink}" stroke-width=".8"/>`;
  if(a.head==='pet')g+=`<rect x="10.5" y="${top+0.5}" width="11" height="4.5" rx="2" fill="${hc}" stroke="${ink}" stroke-width=".8"/><rect x="19" y="${top+3.5}" width="6" height="1.8" rx=".9" fill="${hc}" stroke="${ink}" stroke-width=".6"/>`;
  if(a.head==='helm')g+=`<path d="M10 ${top+5} Q16 ${top-2} 22 ${top+5}Z" fill="${hc}" stroke="${ink}" stroke-width=".8"/><rect x="9" y="${top+4.5}" width="14" height="1.6" rx=".8" fill="${hc}" stroke="${ink}" stroke-width=".6"/>`;
  if(a.head==='koptelefoon')g+=`<path d="M10.5 ${top+7} Q16 ${top-3} 21.5 ${top+7}" fill="none" stroke="${ink}" stroke-width="1.4"/><rect x="9" y="${top+6}" width="3" height="5" rx="1" fill="${hc}" stroke="${ink}" stroke-width=".6"/><rect x="20" y="${top+6}" width="3" height="5" rx="1" fill="${hc}" stroke="${ink}" stroke-width=".6"/>`;
  if(a.head==='haarband')g+=`<rect x="10.5" y="${top+4}" width="11" height="1.8" fill="${hc}"/>`;
  const hx=x+W+1.5,hy=29;
  const held={moersleutel:`<rect x="${hx}" y="${hy-6}" width="1.8" height="8" fill="#8E9499"/><path d="M${hx-1.5} ${hy-9} h5 v3 h-1.5 v-1.5 h-2 v1.5 h-1.5Z" fill="#8E9499"/>`,
    hamer:`<rect x="${hx}" y="${hy-7}" width="1.6" height="9" fill="#8A5A3B"/><rect x="${hx-2}" y="${hy-9}" width="6" height="3" fill="#8E9499"/>`,
    boek:`<rect x="${hx-1}" y="${hy-6}" width="5" height="7" fill="#0098D4" stroke="${ink}" stroke-width=".5"/>`,
    telefoon:`<rect x="${hx-0.5}" y="${hy-6}" width="3.2" height="6" rx=".6" fill="${ink}"/>`,
    fles:`<rect x="${hx-0.5}" y="${hy-7}" width="3.4" height="8" rx="1.2" fill="#7FC4E8" stroke="${ink}" stroke-width=".5"/><rect x="${hx+0.3}" y="${hy-8.5}" width="1.8" height="1.5" fill="${ink}"/>`,
    kettlebell:`<circle cx="${hx+1.2}" cy="${hy+1}" r="3" fill="#3A3F3E"/><path d="M${hx-1} ${hy-1} Q${hx+1.2} ${hy-5} ${hx+3.4} ${hy-1}" fill="none" stroke="#3A3F3E" stroke-width="1.2"/>`,
    koffie:`<rect x="${hx-0.5}" y="${hy-5}" width="3.6" height="5" fill="#fff" stroke="${ink}" stroke-width=".5"/><rect x="${hx-0.5}" y="${hy-5}" width="3.6" height="1.4" fill="#8A5A3B"/>`}[a.held]||'';
  g+=held;
  return `<svg width="${h*32/48}" height="${h}" viewBox="0 -4 32 52" aria-hidden="true">${g}</svg>`;
}


