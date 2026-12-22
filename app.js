(function(){
'use strict';
const SUBJ=['Bahasa Indonesia','IFE','Civics','Mathematics','Science','English','SBK','Sport','Javanese','ICT','Social'];
const PERIODS=[{t:'2025/2026',s:1},{t:'2025/2026',s:2},{t:'2026/2027',s:1}];
const TABS=[['ringkasan','Ringkasan'],['peringkat','Peringkat paralel'],['mapel','Per mapel'],['kelas','Bandingkan kelas']];
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const f2=n=>n==null?'–':n.toLocaleString('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});
const plabel=i=>'Semester '+PERIODS[i].s+' · '+PERIODS[i].t;
const mean=a=>{a=a.filter(x=>x!=null);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null};
const EPS=1e-9;

let REC=[],P=[],BYID={};
const state={t:'2026/2027',s:1,lv:8,k:'',tab:'ringkasan',subj:0,q:''};

function rankList(arr,get){
  const s=arr.map(x=>({x,v:get(x)})).filter(o=>o.v!=null).sort((a,b)=>b.v-a.v);
  let rk=0;s.forEach((o,i)=>{if(i===0||Math.abs(o.v-s[i-1].v)>EPS)rk=i+1;o.rk=rk});
  return s;
}
function build(data){
  REC=data;
  REC.forEach(r=>{
    r.lv=parseInt(r.k[0],10);
    r.pi=PERIODS.findIndex(p=>p.t===r.t&&p.s===r.s);
    r.avg=mean(r.v);
    (BYID[r.id]=BYID[r.id]||[]).push(r);
  });
  Object.values(BYID).forEach(a=>a.sort((x,y)=>x.pi-y.pi));
  P=PERIODS.map(()=>({levels:{}}));
  REC.forEach(r=>{
    const L=P[r.pi].levels;(L[r.lv]=L[r.lv]||{recs:[],classes:{}}).recs.push(r);
  });
  P.forEach(per=>{
    Object.entries(per.levels).forEach(([lv,L])=>{
      L.avg=mean(L.recs.map(r=>r.avg));
      L.subjAvg=SUBJ.map((_,i)=>mean(L.recs.map(r=>r.v[i])));
      L.n=L.recs.length;
      rankList(L.recs,r=>r.avg).forEach(o=>o.x.lr=o.rk);
      L.recs.forEach(r=>r.ln=L.n);
      SUBJ.forEach((_,i)=>{
        const rl=rankList(L.recs,r=>r.v[i]);
        L.recs.forEach(r=>{(r.slr=r.slr||[])[i]=null});
        rl.forEach(o=>{o.x.slr[i]=o.rk});
      });
      L.recs.forEach(r=>{(L.classes[r.k]=L.classes[r.k]||{recs:[]}).recs.push(r)});
      L.max=Math.max(...L.recs.map(r=>r.avg));
      Object.entries(L.classes).forEach(([k,C])=>{
        C.avg=mean(C.recs.map(r=>r.avg));
        C.subjAvg=SUBJ.map((_,i)=>mean(C.recs.map(r=>r.v[i])));
        C.n=C.recs.length;
        rankList(C.recs,r=>r.avg).forEach(o=>o.x.cr=o.rk);
        C.recs.forEach(r=>{r.cn=C.n;r.scr=[]});
        SUBJ.forEach((_,i)=>rankList(C.recs,r=>r.v[i]).forEach(o=>{o.x.scr[i]=o.rk}));
      });
    });
  });
}

const pidx=()=>PERIODS.findIndex(p=>p.t===state.t&&p.s===state.s);
const hasP=(t,s)=>PERIODS.some(p=>p.t===t&&p.s===s);
function curP(){return P[pidx()]}
function curL(){return curP().levels[state.lv]}
function levelsOf(t,s){const i=PERIODS.findIndex(p=>p.t===t&&p.s===s);return i<0?[]:Object.keys(P[i].levels).map(Number).sort()}
function fix(){
  if(!hasP(state.t,state.s)){const p=PERIODS.find(p=>p.t===state.t);state.s=p?p.s:1}
  const lvs=levelsOf(state.t,state.s);
  if(!lvs.includes(state.lv))state.lv=lvs[lvs.length-1];
  const ks=Object.keys(curL().classes);
  if(state.k&&!ks.includes(state.k))state.k='';
  try{localStorage.setItem('rank-state',JSON.stringify(state))}catch(e){}
  try{window.claude&&window.claude.hot&&window.claude.hot.snapshot&&window.claude.hot.snapshot(()=>state)}catch(e){}
}
const prevRec=r=>{const a=BYID[r.id];let p=null;for(const x of a){if(x.pi<r.pi)p=x}return p};
function delta(x){
  if(x==null)return '<span class="d0">–</span>';
  if(Math.abs(x)<0.005)return '<span class="d0">0,00</span>';
  return x>0?'<span class="up"><i aria-hidden="true">▲</i>+'+f2(x)+'<span class="sr"> di atas</span></span>':'<span class="dn"><i aria-hidden="true">▼</i>−'+f2(-x)+'<span class="sr"> di bawah</span></span>';
}
function trend(r){
  if(r.pi===0)return '<span class="d0">–</span>';
  const p=prevRec(r);
  if(!p)return '<span class="tag new">Baru</span>';
  return delta(r.avg-p.avg);
}

/* ---------- dot plot ---------- */
function niceDomain(vals){
  vals=vals.filter(v=>v!=null);let lo=Math.min(...vals),hi=Math.max(...vals);
  const span=hi-lo;const step=span>14?5:span>6?2:1;
  lo=Math.floor((lo-0.3)/step)*step;hi=Math.ceil((hi+0.3)/step)*step;
  if(hi>100&&hi-step>=Math.max(...vals))hi=100;
  return {lo,hi,step};
}
function dotPlot(rows,dom,ref){
  const pc=v=>((v-dom.lo)/(dom.hi-dom.lo)*100).toFixed(2)+'%';
  let h='';
  rows.forEach(r=>{
    h+='<div class="dp-row'+(r.hl?' hl':'')+'"><div class="lb" title="'+esc(r.label)+'">'+esc(r.label)+'</div><div class="track">';
    if(ref!=null)h+='<span class="refline" style="left:'+pc(ref)+'"></span>';
    if(r.range)h+='<span class="rng-bar" style="left:'+pc(r.range[0])+';width:calc('+pc(r.range[1])+' - '+pc(r.range[0])+')" data-tip="'+esc(r.rangeTip||'')+'"></span>';
    (r.dots||[]).forEach(d=>{if(d.v!=null)h+='<button type="button" class="mk '+d.kind+'" style="left:'+pc(d.v)+'" data-tip="'+esc(d.tip)+'" aria-label="'+esc(d.tip)+'"></button>'});
    h+='</div></div>';
  });
  let ax='';for(let v=dom.lo;v<=dom.hi+1e-9;v+=dom.step)ax+='<span style="left:'+pc(v)+'">'+v+'</span>';
  h+='<div class="axis"><div class="lbsp"></div><div class="ax">'+ax+'</div></div>';
  return h;
}
const legend=(items)=>'<div class="legend">'+items.map(i=>'<span><i class="sw '+i[0]+'"></i>'+i[1]+'</span>').join('')+'</div>';

/* ---------- header / filters ---------- */
function renderHeader(){
  const L=curL(),C=state.k?L.classes[state.k]:null;
  $('#heroSub').textContent='Level '+state.lv+' · '+plabel(pidx())+(state.k?' · Kelas '+state.k:' · semua kelas')+'. Peringkat dihitung paralel per level dari rata-rata 11 mapel.';
  $('#heroStats').innerHTML=
    '<div><dt>Siswa</dt><dd>'+(C?C.n:L.n)+'</dd></div>'+
    '<div><dt>Kelas</dt><dd>'+(C?state.k:Object.keys(L.classes).length)+'</dd></div>'+
    '<div><dt>Rata-rata '+(C?'kelas':'level')+'</dt><dd>'+f2(C?C.avg:L.avg)+'</dd></div>';
}
function seg(group,items,cur,label,note){
  return '<div class="fgroup"><span class="flabel" id="fl-'+group+'">'+label+'</span><div class="seg" role="group" aria-labelledby="fl-'+group+'">'+
    items.map(i=>'<button type="button" data-f="'+group+'" data-v="'+esc(i.v)+'" aria-pressed="'+(String(cur)===String(i.v))+'"'+(i.off?' disabled title="'+esc(i.off)+'"':'')+'>'+esc(i.l)+'</button>').join('')+'</div>'+(note?'<p class="fnote">'+note+'</p>':'')+'</div>';
}
function renderFilters(){
  const ts=['2025/2026','2026/2027'];
  const lvs=levelsOf(state.t,state.s);
  const ks=Object.keys(curL().classes).sort();
  const sOff=s=>hasP(state.t,s)?null:'Belum ada data';
  $('#filters').innerHTML=
    seg('t',ts.map(t=>({v:t,l:t})),state.t,'Tahun ajaran')+
    seg('s',[1,2].map(s=>({v:s,l:'Semester '+s,off:sOff(s)})),state.s,'Semester',state.t==='2026/2027'?'Semester 2 tahun 2026/2027 belum tersedia.':'')+
    seg('lv',[7,8,9].map(l=>({v:l,l:'Level '+l,off:lvs.includes(l)?null:'Tidak ada data level ini'})),state.lv,'Level')+
    '<div class="fgroup wide">'+seg('k',[{v:'',l:'Semua'}].concat(ks.map(k=>({v:k,l:k}))),state.k,'Kelas').replace('<div class="fgroup">','').replace(/<\/div>$/,'')+'</div>';
}
function renderTabs(){
  $('#tabs').innerHTML=TABS.map(t=>'<button type="button" role="tab" data-tab="'+t[0]+'" aria-selected="'+(state.tab===t[0])+'">'+t[1]+'</button>').join('');
}

/* ---------- views ---------- */
function podium(list,title,sub){
  const top=list.slice(0,3);
  return '<div class="card"><h2>'+title+'</h2><p class="sub">'+sub+'</p><div class="podium">'+top.map((r,i)=>{
    const rk=title.indexOf('kelas')>=0&&state.k?r.cr:r.lr;const cl=rk===1?'p1':rk===2?'p2':'p3';
    return '<div class="'+(['p1','p2','p3'][i])+'"><button type="button" data-open="'+esc(r.id)+'"><div class="pc"><div class="rkl">Peringkat</div><div class="rk">'+rk+'</div><div class="nm">'+esc(r.n)+'</div><div class="meta">Kelas '+r.k+'</div><div class="av">'+f2(r.avg)+'</div></div></button></div>'}).join('')+'</div></div>';
}
function vRingkasan(){
  const L=curL(),C=state.k?L.classes[state.k]:null,pr=pidx();
  const lrecs=[...L.recs].sort((a,b)=>a.lr-b.lr||a.n.localeCompare(b.n));
  const classes=Object.entries(L.classes).sort((a,b)=>b[1].avg-a[1].avg);
  const best=classes[0];
  const topS=lrecs[0];
  let h='<div class="grid kpis">'+
    '<div class="card kpi"><div class="k">Jumlah siswa</div><div class="v">'+(C?C.n:L.n)+'</div><div class="n">'+(C?'Kelas '+state.k+' dari '+L.n+' siswa level '+state.lv:Object.keys(L.classes).length+' kelas di level '+state.lv)+'</div></div>'+
    '<div class="card kpi"><div class="k">Rata-rata level '+state.lv+'</div><div class="v">'+f2(L.avg)+'</div><div class="n">rata-rata nilai semua siswa level ini</div></div>'+
    (C?'<div class="card kpi"><div class="k">Rata-rata kelas '+state.k+'</div><div class="v">'+f2(C.avg)+'</div><div class="n">'+delta(C.avg-L.avg)+' dari rata-rata level</div></div>'
      :'<div class="card kpi"><div class="k">Kelas tertinggi</div><div class="v">'+best[0]+'</div><div class="n">rata-rata '+f2(best[1].avg)+'</div></div>')+
    '<div class="card kpi"><div class="k">Nilai rata-rata tertinggi</div><div class="v">'+f2(topS.avg)+'</div><div class="n">'+esc(topS.n)+' · '+topS.k+'</div></div></div>';
  h+='<div class="sect"><h2>Peringkat teratas</h2><p>Peringkat paralel satu level (klik untuk profil)</p></div>';
  h+='<div class="grid">'+podium(lrecs,'Level '+state.lv,'Tiga siswa dengan rata-rata tertinggi di seluruh kelas level '+state.lv+'.');
  if(C){const cr=[...C.recs].sort((a,b)=>a.cr-b.cr||a.n.localeCompare(b.n));h+=podium(cr,'Kelas '+state.k,'Tiga siswa teratas di kelas ini. Peringkat yang tampil adalah peringkat di kelas.')}
  h+='</div>';
  // class dot plot
  const cvals=classes.map(c=>c[1].avg).concat([L.avg]);
  const dom=niceDomain(cvals);
  const rows=classes.map(([k,c])=>({label:'Kelas '+k+' ('+c.n+')',hl:k===state.k,dots:[{v:c.avg,kind:'dot',tip:'Kelas '+k+': rata-rata '+f2(c.avg)+' · '+c.n+' siswa'}]}));
  h+='<div class="sect"><h2>Rata-rata antar kelas</h2><p>Garis putus-putus = rata-rata level</p></div><div class="card">'+
    legend([['dot','Rata-rata kelas'],['ring','Rata-rata level '+f2(L.avg)]])+dotPlot(rows,dom,L.avg)+'</div>';
  // subject plot
  const sv=[];SUBJ.forEach((_,i)=>{sv.push(L.subjAvg[i]);Object.values(L.classes).forEach(c=>sv.push(c.subjAvg[i]));});
  const sd=niceDomain(sv);
  const srows=SUBJ.map((s,i)=>{
    const cv=Object.values(L.classes).map(c=>c.subjAvg[i]).filter(v=>v!=null);
    const row={label:s,dots:[{v:L.subjAvg[i],kind:'ring',tip:s+' · rata-rata level '+f2(L.subjAvg[i])}]};
    if(C)row.dots.push({v:C.subjAvg[i],kind:'tick',tip:s+' · rata-rata kelas '+state.k+' '+f2(C.subjAvg[i])});
    else{row.range=[Math.min(...cv),Math.max(...cv)];row.rangeTip=s+' · rata-rata antar kelas '+f2(Math.min(...cv))+' sampai '+f2(Math.max(...cv))}
    return row;
  });
  h+='<div class="sect"><h2>Rata-rata per mapel</h2><p>'+(C?'Kelas '+state.k+' dibanding level':'Rentang rata-rata antar kelas dan rata-rata level')+'</p></div><div class="card">'+
    legend(C?[['tick','Rata-rata kelas '+state.k],['ring','Rata-rata level']]:[['rng','Rentang rata-rata antar kelas'],['ring','Rata-rata level']])+dotPlot(srows,sd,null)+'</div>';
  return h;
}

function searchBar(n,total){
  return '<div class="toolbar"><input class="search" type="search" id="q" placeholder="Cari nama siswa…" aria-label="Cari nama siswa" value="'+esc(state.q)+'"><span class="count" id="cnt">Menampilkan '+n+' dari '+total+' siswa</span></div>';
}
function listFilter(recs){
  const q=state.q.trim().toLowerCase();
  return recs.filter(r=>(!state.k||r.k===state.k)&&(!q||r.n.toLowerCase().includes(q)));
}
function vPeringkat(){
  const L=curL();
  const base=[...L.recs].sort((a,b)=>a.lr-b.lr||a.n.localeCompare(b.n));
  const total=state.k?L.classes[state.k].n:L.n;
  const first=pidx()===0;
  return '<div class="sect"><h2>Peringkat paralel level '+state.lv+'</h2><p>Peringkat dihitung dari seluruh siswa level '+state.lv+(state.k?' (tampil: kelas '+state.k+')':'')+'. Seri berbagi peringkat yang sama.</p></div>'+
    searchBar(0,total)+'<div class="tw cards"><table><thead><tr><th class="num">Peringkat level</th><th>Nama</th><th>Kelas</th><th class="num">Rata-rata</th><th class="num">Peringkat kelas</th><th class="num">vs kelas</th><th class="num">vs level</th><th class="num">vs semester lalu</th></tr></thead><tbody id="rows"></tbody></table></div>'+
    '<p class="note">Rata-rata kelas dan level dihitung dari rata-rata siswa. “Baru” berarti siswa belum punya data pada semester sebelumnya.</p>';
}
function fillPeringkat(){
  const L=curL();
  const base=[...L.recs].sort((a,b)=>a.lr-b.lr||a.n.localeCompare(b.n));
  const rows=listFilter(base);
  $('#rows').innerHTML=rows.map(r=>{const C=L.classes[r.k];
    return '<tr class="row" tabindex="0" data-open="'+esc(r.id)+'"><td class="num first rkc" data-l="Peringkat level">'+r.lr+'</td><td class="nmc" data-l="Nama"><button type="button" class="link" data-open="'+esc(r.id)+'">'+esc(r.n)+'</button></td><td data-l="Kelas">'+r.k+'</td><td class="num" data-l="Rata-rata"><b>'+f2(r.avg)+'</b></td><td class="num" data-l="Peringkat kelas">'+r.cr+' / '+r.cn+'</td><td class="num" data-l="vs kelas">'+delta(r.avg-C.avg)+'</td><td class="num" data-l="vs level">'+delta(r.avg-L.avg)+'</td><td class="num" data-l="vs semester lalu">'+trend(r)+'</td></tr>'}).join('')||'<tr><td colspan="8" class="note">Tidak ada siswa yang cocok.</td></tr>';
  $('#cnt').textContent='Menampilkan '+rows.length+' dari '+(state.k?L.classes[state.k].n:L.n)+' siswa';
}
function vMapel(){
  const L=curL(),i=state.subj,C=state.k?L.classes[state.k]:null;
  const vals=L.recs.map(r=>r.v[i]).filter(v=>v!=null);
  const mx=Math.max(...vals),topn=vals.filter(v=>v===mx).length;
  const classes=Object.entries(L.classes).sort((a,b)=>b[1].subjAvg[i]-a[1].subjAvg[i]);
  const dom=niceDomain(classes.map(c=>c[1].subjAvg[i]).concat([L.subjAvg[i]]));
  let h='<div class="chips" role="group" aria-label="Pilih mapel">'+SUBJ.map((s,j)=>'<button type="button" class="chip" data-subj="'+j+'" aria-pressed="'+(j===i)+'">'+s+'</button>').join('')+'</div>';
  h+='<div class="grid kpis"><div class="card kpi"><div class="k">Rata-rata level '+state.lv+'</div><div class="v">'+f2(L.subjAvg[i])+'</div><div class="n">'+SUBJ[i]+'</div></div>'+
    (C?'<div class="card kpi"><div class="k">Rata-rata kelas '+state.k+'</div><div class="v">'+f2(C.subjAvg[i])+'</div><div class="n">'+delta(C.subjAvg[i]-L.subjAvg[i])+' dari level</div></div>':'<div class="card kpi"><div class="k">Kelas tertinggi</div><div class="v">'+classes[0][0]+'</div><div class="n">rata-rata '+f2(classes[0][1].subjAvg[i])+'</div></div>')+
    '<div class="card kpi"><div class="k">Nilai tertinggi</div><div class="v">'+mx+'</div><div class="n">'+topn+' siswa di level '+state.lv+'</div></div></div>';
  h+='<div class="sect"><h2>'+SUBJ[i]+' antar kelas</h2><p>Garis putus-putus = rata-rata level</p></div><div class="card">'+legend([['dot','Rata-rata kelas'],['ring','Rata-rata level']])+
    dotPlot(classes.map(([k,c])=>({label:'Kelas '+k,hl:k===state.k,dots:[{v:c.subjAvg[i],kind:'dot',tip:'Kelas '+k+' · '+SUBJ[i]+' '+f2(c.subjAvg[i])}]})),dom,L.subjAvg[i])+'</div>';
  h+='<div class="sect"><h2>Peringkat '+SUBJ[i]+'</h2><p>Peringkat paralel satu level'+(state.k?', tampil kelas '+state.k:'')+'</p></div>'+searchBar(0,state.k?C.n:L.n)+
    '<div class="tw cards"><table><thead><tr><th class="num">Peringkat level</th><th>Nama</th><th>Kelas</th><th class="num">Nilai</th><th class="num">Peringkat kelas</th><th class="num">vs kelas</th><th class="num">vs level</th></tr></thead><tbody id="rows"></tbody></table></div>';
  return h;
}
function fillMapel(){
  const L=curL(),i=state.subj;
  const base=L.recs.filter(r=>r.v[i]!=null).sort((a,b)=>a.slr[i]-b.slr[i]||a.n.localeCompare(b.n));
  const rows=listFilter(base);
  $('#rows').innerHTML=rows.map(r=>{const C=L.classes[r.k];
    return '<tr class="row" tabindex="0" data-open="'+esc(r.id)+'"><td class="num first rkc" data-l="Peringkat level">'+r.slr[i]+'</td><td class="nmc" data-l="Nama"><button type="button" class="link" data-open="'+esc(r.id)+'">'+esc(r.n)+'</button></td><td data-l="Kelas">'+r.k+'</td><td class="num" data-l="Nilai"><b>'+r.v[i]+'</b></td><td class="num" data-l="Peringkat kelas">'+r.scr[i]+' / '+r.cn+'</td><td class="num" data-l="vs kelas">'+delta(r.v[i]-C.subjAvg[i])+'</td><td class="num" data-l="vs level">'+delta(r.v[i]-L.subjAvg[i])+'</td></tr>'}).join('')||'<tr><td colspan="7" class="note">Tidak ada siswa yang cocok.</td></tr>';
  $('#cnt').textContent='Menampilkan '+rows.length+' dari '+(state.k?L.classes[state.k].n:L.n)+' siswa';
}
function vKelas(){
  const L=curL();
  const cl=Object.entries(L.classes).sort((a,b)=>b[1].avg-a[1].avg);
  const col=j=>cl.map(c=>j<0?c[1].avg:c[1].subjAvg[j]);
  const stat=[];for(let j=-1;j<SUBJ.length;j++){const v=col(j);stat.push({lo:Math.min(...v),hi:Math.max(...v)})}
  const cell=(v,j)=>{const s=stat[j+1];const t=s.hi>s.lo?(v-s.lo)/(s.hi-s.lo):.5;return '<td class="heat'+(v===s.hi?' best':'')+'" style="--t:'+t.toFixed(3)+'" data-tip="'+(j<0?'Rata-rata':SUBJ[j])+': '+f2(v)+'">'+f2(v)+'</td>'};
  return '<div class="sect"><h2>Perbandingan kelas level '+state.lv+'</h2><p>Warna lebih pekat = lebih tinggi dalam kolom yang sama. Garis oranye = kelas tertinggi di kolom itu.</p></div>'+
    '<div class="tw"><table><thead><tr><th>Kelas</th><th class="num">Peringkat</th><th class="num">Siswa</th><th>Rata-rata</th>'+SUBJ.map(s=>'<th>'+s+'</th>').join('')+'<th>Siswa teratas</th></tr></thead><tbody>'+
    cl.map(([k,c],idx)=>{const top=[...c.recs].sort((a,b)=>a.cr-b.cr)[0];
      return '<tr class="'+(k===state.k?'hlrow':'')+'"><td class="cname">'+k+'</td><td class="num"><b>'+(idx+1)+'</b></td><td class="num">'+c.n+'</td>'+cell(c.avg,-1)+SUBJ.map((_,j)=>cell(c.subjAvg[j],j)).join('')+'<td><button type="button" class="link" data-open="'+esc(top.id)+'">'+esc(top.n)+'</button></td></tr>'}).join('')+
    '<tr><td class="cname">Level</td><td></td><td class="num">'+L.n+'</td><td class="num"><b>'+f2(L.avg)+'</b></td>'+L.subjAvg.map(v=>'<td class="num">'+f2(v)+'</td>').join('')+'<td></td></tr></tbody></table></div>'+
    '<p class="note">Peringkat kelas diurutkan dari rata-rata kelas. Klik nama siswa teratas untuk melihat profil.</p>';
}

/* ---------- profile ---------- */
let lastFocus=null;
function openProfile(id){
  const pi=pidx();const r=BYID[id].find(x=>x.pi===pi);if(!r)return;
  const L=P[pi].levels[r.lv],C=L.classes[r.k];
  const vals=[];SUBJ.forEach((_,i)=>{vals.push(r.v[i],L.subjAvg[i],C.subjAvg[i])});
  const dom=niceDomain(vals);
  const rows=SUBJ.map((s,i)=>({label:s,dots:[
    {v:L.subjAvg[i],kind:'ring',tip:s+' · rata-rata level '+f2(L.subjAvg[i])},
    {v:C.subjAvg[i],kind:'tick',tip:s+' · rata-rata kelas '+f2(C.subjAvg[i])},
    {v:r.v[i],kind:'dot',tip:s+' · nilai siswa '+r.v[i]}]}));
  const hist=BYID[id];
  let j='';
  if(hist.length>1){
    const w=360,hh=70,pad=14;const av=hist.map(x=>x.avg);const lo=Math.min(...av)-1,hi=Math.max(...av)+1;
    const X=k=>pad+(hist.length===1?0:k*(w-2*pad)/(PERIODS.length-1)),Y=v=>hh-pad-(v-lo)/(hi-lo)*(hh-2*pad);
    const pts=hist.map(x=>[X(x.pi),Y(x.avg)]);
    j='<svg class="spark" viewBox="0 0 '+w+' '+hh+'" role="img" aria-label="Rata-rata per semester"><polyline fill="none" stroke="var(--blue)" stroke-width="2" points="'+pts.map(p=>p.join(',')).join(' ')+'"/>'+pts.map((p,k)=>'<circle cx="'+p[0]+'" cy="'+p[1]+'" r="5" fill="var(--blue)" stroke="var(--surface)" stroke-width="2"><title>'+plabel(hist[k].pi)+': '+f2(hist[k].avg)+'</title></circle>').join('')+'</svg>';
  }
  const prevNote=r.pi>0&&!prevRec(r)?'<p class="note">Belum ada data semester sebelumnya (siswa baru).</p>':'';
  const el=$('#overlay');
  el.innerHTML='<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="dn"><button type="button" class="x" data-close aria-label="Tutup">×</button>'+
    '<h2 id="dn">'+esc(r.n)+'</h2><p class="who">Kelas '+r.k+' · Level '+r.lv+' · '+plabel(pi)+' · NIS '+esc(r.id)+'</p>'+
    '<div class="big"><div><div class="k">Rata-rata</div><div class="v">'+f2(r.avg)+'</div><div class="n">jumlah '+r.v.reduce((a,b)=>a+(b||0),0)+'</div></div>'+
    '<div><div class="k">Peringkat level</div><div class="v">'+r.lr+'</div><div class="n">dari '+r.ln+' siswa</div></div>'+
    '<div><div class="k">Peringkat kelas</div><div class="v">'+r.cr+'</div><div class="n">dari '+r.cn+' siswa</div></div>'+
    '<div><div class="k">vs kelas / level</div><div class="v" style="font-size:20px">'+delta(r.avg-C.avg)+'</div><div class="n">level: '+delta(r.avg-L.avg)+'</div></div></div>'+
    '<h3>Nilai per mapel</h3>'+legend([['dot','Nilai siswa'],['tick','Rata-rata kelas'],['ring','Rata-rata level']])+dotPlot(rows,dom,null)+
    '<div class="tw cards" style="margin-top:14px"><table><thead><tr><th>Mapel</th><th class="num">Nilai</th><th class="num">Rata-rata kelas</th><th class="num">Rata-rata level</th><th class="num">Peringkat level</th><th class="num">Peringkat kelas</th><th class="num">vs kelas</th></tr></thead><tbody>'+
    SUBJ.map((s,i)=>r.v[i]==null?'<tr class="row"><td class="first">'+s+'</td><td colspan="6" class="note">Tidak ada nilai</td></tr>':'<tr class="row"><td class="first nmc" data-l="Mapel">'+s+'</td><td class="num" data-l="Nilai"><b>'+r.v[i]+'</b></td><td class="num" data-l="Rata-rata kelas">'+f2(C.subjAvg[i])+'</td><td class="num" data-l="Rata-rata level">'+f2(L.subjAvg[i])+'</td><td class="num" data-l="Peringkat level">'+r.slr[i]+'</td><td class="num" data-l="Peringkat kelas">'+r.scr[i]+'</td><td class="num" data-l="vs kelas">'+delta(r.v[i]-C.subjAvg[i])+'</td></tr>').join('')+'</tbody></table></div>'+
    '<h3>Perjalanan antar semester</h3>'+prevNote+j+
    '<div class="tw cards" style="margin-top:10px"><table><thead><tr><th>Semester</th><th>Kelas</th><th class="num">Rata-rata</th><th class="num">Peringkat level</th><th class="num">Peringkat kelas</th></tr></thead><tbody>'+
    hist.map(x=>'<tr class="row"><td class="first nmc" data-l="Semester">'+plabel(x.pi)+'</td><td data-l="Kelas">'+x.k+'</td><td class="num" data-l="Rata-rata"><b>'+f2(x.avg)+'</b></td><td class="num" data-l="Peringkat level">'+x.lr+' / '+x.ln+'</td><td class="num" data-l="Peringkat kelas">'+x.cr+' / '+x.cn+'</td></tr>').join('')+'</tbody></table></div></div>';
  lastFocus=document.activeElement;el.hidden=false;document.body.style.overflow='hidden';
  el.scrollTop=0;el.querySelector('.x').focus();
}
function closeProfile(){const el=$('#overlay');el.hidden=true;el.innerHTML='';document.body.style.overflow='';if(lastFocus&&lastFocus.focus)try{lastFocus.focus()}catch(e){}}

/* ---------- render ---------- */
function render(){
  fix();renderHeader();renderFilters();renderTabs();
  const v=$('#view');
  v.innerHTML=state.tab==='peringkat'?vPeringkat():state.tab==='mapel'?vMapel():state.tab==='kelas'?vKelas():vRingkasan();
  if(state.tab==='peringkat')fillPeringkat();
  if(state.tab==='mapel')fillMapel();
  const n=REC.length;
  $('#foot').textContent='Sumber: data nilai SAS yang Anda kirim ('+n+' baris nilai). Rata-rata, jumlah dan peringkat dihitung ulang dari 11 nilai mapel. IFE=PAI, Civics=PKn, Science=IPA, Social=IPS.';
}
function setHash(){try{if(location.hash!=='#'+state.tab)history.replaceState(null,'','#'+state.tab)}catch(e){}}

document.addEventListener('click',e=>{
  const b=e.target.closest('[data-f],[data-tab],[data-subj],[data-open],[data-close]');
  if(!b){if(e.target.id==='overlay')closeProfile();return}
  if(b.dataset.close!==undefined){closeProfile();return}
  if(b.dataset.open){openProfile(b.dataset.open);return}
  if(b.dataset.f){const f=b.dataset.f,v=b.dataset.v;
    if(f==='t'){state.t=v}else if(f==='s'){state.s=+v}else if(f==='lv'){state.lv=+v;state.k=''}else if(f==='k'){state.k=v}
    render();return}
  if(b.dataset.tab){state.tab=b.dataset.tab;setHash();render();return}
  if(b.dataset.subj){state.subj=+b.dataset.subj;render();return}
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!$('#overlay').hidden){closeProfile();return}
  if(e.key==='Enter'){const tr=e.target.closest&&e.target.closest('tr.row[data-open]');if(tr&&e.target===tr)openProfile(tr.dataset.open)}
});
document.addEventListener('input',e=>{
  if(e.target.id==='q'){state.q=e.target.value;if(state.tab==='peringkat')fillPeringkat();else if(state.tab==='mapel')fillMapel()}
});
window.addEventListener('hashchange',()=>{const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h)&&h!==state.tab){state.tab=h;render()}});

/* tooltip */
const tip=$('#tip');
function showTip(el,x,y){tip.textContent=el.dataset.tip;tip.hidden=false;const w=tip.offsetWidth;tip.style.left=Math.max(8,Math.min(innerWidth-w-8,x-w/2))+'px';tip.style.top=(y-tip.offsetHeight-12)+'px'}
document.addEventListener('mouseover',e=>{const el=e.target.closest('[data-tip]');if(el&&el.dataset.tip){showTip(el,e.clientX,e.clientY)}else tip.hidden=true});
document.addEventListener('mousemove',e=>{if(!tip.hidden){const el=e.target.closest('[data-tip]');if(el)showTip(el,e.clientX,e.clientY);else tip.hidden=true}});
document.addEventListener('focusin',e=>{const el=e.target.closest&&e.target.closest('[data-tip]');if(el&&el.dataset.tip){const r=el.getBoundingClientRect();showTip(el,r.left+r.width/2,r.top)}});
document.addEventListener('focusout',()=>{tip.hidden=true});

/* init */
fetch('data.json').then(r=>{if(!r.ok)throw new Error(r.status);return r.text()}).then(t=>{
  const data=t.split('\n').map(l=>l.trim().replace(/,$/,'')).filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));
  build(data);
  try{const s=JSON.parse(localStorage.getItem('rank-state')||'null');if(s&&typeof s==='object')Object.assign(state,{t:s.t||state.t,s:s.s||state.s,lv:s.lv||state.lv,k:s.k||'',subj:s.subj||0})}catch(e){}
  const h=location.hash.slice(1);if(TABS.some(t=>t[0]===h))state.tab=h;
  render();
}).catch(err=>{
  $('#view').innerHTML='<div class="err"><b>Data nilai tidak bisa dimuat.</b><br>Muat ulang halaman. Jika masih gagal, berkas data.json tidak ditemukan.</div>';
});
window.__rank={build,rankList};
})();
