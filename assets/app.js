const $=s=>document.querySelector(s)
const num=(n,d=1)=>n==null?'–':n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d})
const pct=n=>n==null?'–':num(n)+' %'
const date=s=>new Date(s).toLocaleDateString('de-DE',{timeZone:'UTC'})
const short=s=>s.split('-').reverse().slice(0,2).join('.')+'.'
const sum=a=>a.reduce((x,y)=>x+y,0)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const tr=(a,t='td')=>'<tr>'+a.map(x=>'<'+t+'>'+esc(x??'–')+'</'+t+'>').join('')+'</tr>'
const legend='<div class="legend"><span>Deutschland</span><span>EU-27</span></div>'
const root=document.documentElement
root.classList.toggle('dark',(localStorage.theme??(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark')
$('#theme').onclick=()=>localStorage.theme=root.classList.toggle('dark')?'dark':'light'
$('#quellen').addEventListener('toggle',()=>{if($('#quellen').open)$('#quellen').scrollIntoView()})
$('.source').onclick=()=>$('#quellen').open=true
const sideNav=$('nav')
const destinations=[...sideNav.querySelectorAll('a[href^="#"]')]
let pending=false
function highlight(){
 pending=false
 const headerBottom=$('header').getBoundingClientRect().bottom
 const threshold=headerBottom+Math.min(140,(innerHeight-headerBottom)*.24)
 const bottom=scrollY+innerHeight>=root.scrollHeight-2
 let current=destinations[0],nearest=-Infinity
 for(const link of destinations.slice(1)){
  const section=document.getElementById(link.hash.slice(1))
  if(link.hidden||!section||section.hidden||!section.getClientRects().length)continue
  if(section.id==='quellen'&&!section.open)continue
  const top=section.getBoundingClientRect().top
  if((top<=threshold||bottom)&&top>nearest){
   current=link
   nearest=top
  }
 }
 if(current.classList.contains('active'))return
 for(const link of destinations){
  link.classList.toggle('active',link===current)
  if(link===current)link.setAttribute('aria-current','location')
  else link.removeAttribute('aria-current')
 }
 // Keep the active item visible without scrolling the document or moving focus.
 const bar=sideNav.getBoundingClientRect(),item=current.getBoundingClientRect()
 if(item.left<bar.left||item.right>bar.right)sideNav.scrollLeft+=item.left-bar.left+(item.width-bar.width)/2
 if(item.top<bar.top||item.bottom>bar.bottom)sideNav.scrollTop+=item.top-bar.top+(item.height-bar.height)/2
}
function scheduleHighlight(){
 if(pending)return
 pending=true
 requestAnimationFrame(highlight)
}
window.addEventListener('scroll',scheduleHighlight,{passive:true})
window.addEventListener('resize',scheduleHighlight)
window.addEventListener('pageshow',scheduleHighlight)
new ResizeObserver(scheduleHighlight).observe($('main'))
highlight()
function section(id,n,title,provider){
 $('#dash').insertAdjacentHTML('beforeend','<section id="'+id+'"><h2><span>0'+n+'</span>'+title+'<small>'+(provider||(n===1?'OpenRouter':'Eurostat'))+'</small></h2><div class="grid"></div></section>')
}
function chart(title,source,options,make,target=$('#dash section:last-child .grid')){
 const box=document.createElement('article')
 target.append(box)
 box.innerHTML='<h3>'+title+'</h3><div class="sub"></div><div class="tools">'+(options?'<select aria-label="Ansicht für '+title+'">'+options.map(x=>'<option>'+x+'</option>').join('')+'</select>':'')+'<button class="view">Tabelle</button><button class="csv" title="Daten herunterladen">CSV ↓</button></div><div class="plot"></div><div class="foot">'+source+'</div>'
 const select=box.querySelector('select'),view=box.querySelector('.view'),plot=box.querySelector('.plot')
 const heading=box.querySelector('h3'),foot=box.querySelector('.foot')
 const originalTitle=heading.textContent
 const caption=document.createElement('small')
 caption.className='custom-caption'
 foot.before(caption)
 let table=false,data,labels={}
 function labelChart(next){
  labels=next
  const note=plot.querySelector(':scope > small')
  if(note)note.hidden=labels.caption!==undefined
  caption.textContent=labels.caption||''
  caption.hidden=!caption.textContent
  heading.textContent=labels.title??originalTitle
  box.querySelector('.sub').textContent=labels.subtitle??data.sub
  const graphic=plot.querySelector('.echart')
  if(graphic)graphic.setAttribute('aria-label',heading.textContent+'. Werte über Tabelle abrufbar.')
  if(select)select.setAttribute('aria-label','Ansicht für '+heading.textContent)
  if(labels.source===undefined&&labels.url===undefined)foot.innerHTML=source
  else putSource(foot,labels.source??box.defaults.source,labels.url??box.defaults.url)
 }
 box.labelChart=labelChart
 function render(){
  data=make(select?.selectedIndex||0)
  box.querySelector('.sub').textContent=data.sub
  view.textContent=table?'Diagramm':'Tabelle'
  unmount(plot)
  plot.innerHTML=table?'<table><thead>'+tr(data.head,'th')+'</thead><tbody>'+data.rows.map(r=>tr(r)).join('')+'</tbody></table>':(data.html||'')
  if(!table && data.option)mount(plot,data,title)
  if(!table)box.defaults={title:originalTitle,subtitle:data.sub||'',caption:plot.querySelector(':scope > small')?.textContent||'',source:box.defaults?.source??foot.textContent,url:box.defaults?.url??foot.querySelector('a')?.href??''}
  labelChart(labels)
 }
 view.onclick=()=>{table=!table;render()}
 if(select)select.onchange=render
 box.querySelector('.csv').onclick=()=>{
  const values=[[heading.textContent],[box.querySelector('.sub').textContent],[labels.caption??box.defaults.caption],[foot.innerText],[foot.querySelector('a')?.href||''],...data.credit||[],data.head,...data.rows]
  const csv=values.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""').replace(/^[=+@-]/,"'$&")+'"').join(';')).join('\r\n')
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
  a.download='abdigital-'+heading.textContent+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 render()
}
function models(o){
 const days=Object.keys(o.days).sort(),last=days.at(-1)
 const source='<a href="https://openrouter.ai/rankings">OpenRouter</a> / <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> / '+date(o.as_of)
 const credit='Source: OpenRouter (openrouter.ai/rankings), as of '+o.as_of+'.'
 $('#credit').textContent=credit
 const refs=[[credit],['https://openrouter.ai/rankings'],['https://creativecommons.org/licenses/by/4.0/'],['Eigene Darstellung']]
 section('modelle',1,'Modellnutzung')
 chart('Tokenvolumen',source,['Ab Okt. 2025','30 Tage','14 Tage','7 Tage'],i=>{
  if(i===0){
   const monthly=new Map()
   for(const day of days){
    const key=day.slice(0,7)
    if(!monthly.has(key))monthly.set(key,[])
    monthly.get(key).push(sum(Object.values(o.days[day])))
   }
   const rows=[...monthly].map(([month,values])=>[month,values.length,Math.round(sum(values)/values.length)])
   return {sub:'Ø Billionen Tokens pro Tag und Monat bis '+date(last),
    head:['Monat','Erfasste Tage','Ø Tokens pro Tag'],rows,credit:refs,
    option:volumeOption(rows.map(([m,_,v])=>[m+'-01',v/1e12]),true),html:(o.gaps?.length?'<small>Keine Daten am '+o.gaps.map(date).join(', ')+'. Mittelwerte nur über erfasste Tage.</small>':'')}
  }
  const rows=days.slice(-[30,14,7][i-1]).map(d=>[d,sum(Object.values(o.days[d]))])
  return {sub:'Billionen Tokens pro Tag, '+short(rows[0][0])+' – '+date(last),head:['Tag (UTC)','Tokens'],rows,credit:refs,option:volumeOption(rows.map(([d,v])=>[d,v/1e12]))}
 })
 chart('Meistgenutzte Modelle',source,['Top 8','Top 15'],i=>{
  const rows=Object.entries(o.days[last]).filter(([m])=>m!=='other').sort((a,b)=>b[1]-a[1]).slice(0,i?15:8)
  const html=rows.map(([m,v],j)=>'<div class="rank" title="'+esc(m)+' — '+num(v,0)+' Tokens"><em>'+String(j+1).padStart(2,'0')+'</em><span>'+esc(m.split('/').pop())+'</span><div class="track"><i style="width:'+100*v/rows[0][1]+'%"></i></div><b>'+num(v/1e12,2)+'</b></div>').join('')
  return {sub:'Billionen Tokens am '+date(last),head:['Modell','Tokens'],rows,html,credit:refs}
 })
 extraCharts(o,days,source,refs)
}
function euro(source,id,title,n,charts){
 const years=[...new Set(source.rows.map(r=>r.time))].sort().reverse()
 const link='https://ec.europa.eu/eurostat/databrowser/view/'+id+'/default/table'
 const footer='<a href="'+link+'">Eurostat</a> / '+id+' / Eigene Darstellung'
 const pick=(key,year)=>['DE','EU27_2020'].map(geo=>source.rows.find(r=>r.geo===geo&&r.time===year&&(r.indic_is||r.sizeclas)===key))
 section(n===2?'wirtschaft':'gesellschaft',n,title)
 for(const [name,labels,keys,sub] of charts){
  chart(name,footer,keys?years:null,i=>{
   const l=keys?labels:years.slice().reverse()
   const cells=l.map((v,j)=>pick(keys?keys[j]:labels,keys?years[i]:v))
   const values=cells.map(row=>row.map(r=>r?.value))
   const flags=[...new Set(cells.flat().map(r=>r?.flag).filter(Boolean))]
   return {sub:sub+(keys?', '+years[i]:'')+(flags.length?' (Eurostat-Flags '+flags.join(', ')+')':''),head:['Gruppe','Deutschland','EU-27'],rows:l.map((v,j)=>[v,...values[j].map(pct)]),option:compareOption(l,values),credit:[[link],['Eurostat ist für diese Aufbereitung nicht verantwortlich.']]}
  })
 }
 euroChange(years,pick,charts,footer,link)
}
async function load(){
 try{
  const r=await fetch('data')
  if(!r.ok)throw Error()
  const data=await r.json(),studio=data.studio,layout=data.layout;delete data.studio;delete data.layout;const {openrouter:o,isoc_e_aits:b,isoc_ai_iaiu:s}=data
  const days=Object.keys(o.days||{}).sort(),last=days.at(-1)
  const metrics=kpiCatalog(data,last)
  const example=data.example;delete data.example
  const items=Object.values(data).filter(v=>!v.curated),ready=items.filter(v=>v.fetched).length
  $('#stamp').textContent=example?'Beispieldaten, frei erfunden':items.some(v=>v.failed)?'Abruf fehlgeschlagen – letzter verfügbarer Stand':ready<items.length?'Daten werden geladen …':'Abruf '+date(items.map(v=>v.fetched).sort().at(-1))
  document.querySelectorAll('#dash .plot').forEach(unmount)
  $('#dash').innerHTML='<div class="kpis"></div>'
  renderKpis(metrics,layout?.kpis,layout?.labels)
  if(last)models({...o,days:Object.fromEntries(Object.entries(o.days).filter(([d])=>d>='2025-10-01')),gaps:o.gaps?.filter(d=>d>='2025-10-01')})
  if(b.rows)euro(b,'isoc_e_aits','Wirtschaft',2,[
   ['KI in Unternehmen','GE10',null,'Anteil der Unternehmen ab 10 Beschäftigten'],
   ['KI nach Unternehmensgröße',['10–49 Beschäftigte','50–249 Beschäftigte','Ab 250 Beschäftigten'],['10-49','50-249','GE250'],'Anteil je Größenklasse']])
  if(s.rows)euro(s,'isoc_ai_iaiu','Gesellschaft',3,[
   ['Nutzung generativer KI','I_IUAI',null,'Anteil der 16- bis 74-Jährigen'],
   ['Einsatz im Alltag',['Privat','Beruflich','Formale Bildung'],['I_IUAIPR','I_IUAIWP','I_IUAIFE'],'Anteil der 16- bis 74-Jährigen']])
  sourceCharts(data);studioPanels(studio)
  if(data.google)googleCharts(data.google.rows)
  $('#dates').innerText=Object.entries(data).map(([k,v])=>k+' / '+(v.curated?'Letzte Meldung '+date(v.period):v.fetched?'Abgerufen am '+new Date(v.fetched).toLocaleString('de-DE'):'Keine Daten')+(v.failed?' / Letzter Abruf fehlgeschlagen':'')).join('\n')
  buildLayout(layout,studio,metrics)
  if(ready<items.length)setTimeout(load,30000)
 }catch(e){console.error(e);$('#dash').textContent='Daten derzeit nicht verfügbar. Neuer Versuch in 30 Sekunden.';setTimeout(load,30000)}
}
const initialDashboard=load()

const form=$('#ask'),input=$('#question'),dialogue=$('#dialogue')
let previous='',busy=false
function part(parent,tag,text){
 const el=document.createElement(tag)
 el.textContent=text
 parent.append(el)
 return el
}
function showResult(turn,a){
 part(turn,'h3',a.title)
 part(turn,'p',a.text)
 if(!a.rows)return
 const table=part(turn,'table','')
 const head=table.createTHead().insertRow()
 a.head.forEach(label=>part(head,'th',label))
 const body=table.createTBody()
 const percent=a.unit==='%'
 const scale=percent?100:Math.max(1,...a.rows.map(r=>r[1]))
 for(const row of a.rows){
  const line=body.insertRow()
  row.forEach((v,i)=>{
   const cell=line.insertCell()
   cell.textContent=i===0?v:percent?pct(v):num(v,2)
   if(i>0&&v!=null)cell.style.setProperty('--fill',100*v/scale+'%')
  })
 }
 if(!a.url){part(turn,'small',a.source);return}
 part(turn,'small',a.note+(a.stale?' Letzter Abruf fehlgeschlagen, letzter verfügbarer Stand.':''))
 const link=part(turn,'a',a.source)
 link.href=a.url;link.target='_blank';link.rel='noopener noreferrer'
}
form.onsubmit=async e=>{
 e.preventDefault()
 const question=input.value.trim()
 if(busy||!question)return
 busy=true
 document.querySelectorAll('.ask button').forEach(b=>b.disabled=true)
 input.value='';input.readOnly=true;input.blur()
 const turn=part(dialogue,'div','')
 turn.className='turn'
 part(turn,'small',question)
 const status=part(turn,'p','Lokales Modell prüft die Daten …')
 status.className='pending'
 dialogue.scrollTop=turn.offsetTop-dialogue.offsetTop
 try{
  const r=await fetch('/ask',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question,previous})})
  if(!r.ok)throw Error(String(r.status))
  const a=await r.json()
  status.remove()
  showResult(turn,a)
  if(a.rows)previous=question
 }catch(err){
  status.textContent=err.message==='429'?'Das Modell ist gerade beschäftigt. Bitte gleich noch einmal versuchen.':'Der lokale Datenchat ist gerade nicht erreichbar. Bitte erneut versuchen.'
  input.value=question
 }finally{
  busy=false;input.readOnly=false
  document.querySelectorAll('.ask button').forEach(b=>b.disabled=false)
  $('#reset').hidden=false
  input.placeholder='Nachfragen …'
  dialogue.scrollTop=turn.offsetTop-dialogue.offsetTop
 }
}
document.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{
 previous='';input.value=b.dataset.q;form.requestSubmit()
})
$('#reset').onclick=()=>{
 previous='';input.value='';input.placeholder='Frag die Daten …'
 dialogue.replaceChildren();$('#reset').hidden=true
}

function buildLayout(saved,studio,metrics){
 const groups=[...document.querySelectorAll('#dash section')]
 const cards=new Map(),orig=[]
 const additions=new Set(['wirtschaft-2','gesellschaft-2','vercel-2','signals-2'])
 for(const section of groups){
  Array.from(section.querySelectorAll('article')).forEach((a,i)=>{
   const id=section.id+'-'+(section.id==='studio'?studio[i].id:i)
   const width=additions.has(id)?12:section.id==='modelle'?[7,5,12,6,6][i]:section.id==='studio'&&studio[i].full?12:6
   if(additions.has(id)){a.id=id;a.style.gridColumn='1/-1'}
   a.dataset.card=id
   cards.set(id,a)
   orig.push({id,width,visible:true,title:a.querySelector('h3').textContent})
  })
 }
 function apply(layout){
  renderKpis(metrics,layout.kpis,layout.labels)
  let credits=document.getElementById('originalCredits')
  if(!credits){
   credits=document.createElement('div')
   credits.id='originalCredits'
   $('#quellen').append(credits)
  }
  credits.replaceChildren()
  document.body.classList.add('arranged')
  for(const a of cards.values())a.hidden=true
  for(const id of layout.groups){
   const el=document.getElementById(id)
   if(groups.includes(el))$('#dash').append(el)
  }
  // Older published layouts predate the four built-in charts. Keep explicit choices.
  const missing=orig.filter(c=>additions.has(c.id)&&layout.groups.includes(c.id.split('-')[0])&&
   !layout.cards.some(x=>x.id===c.id)&&layout.cards.some(x=>x.visible&&x.id.split('-')[0]===c.id.split('-')[0]))
  for(const c of [...layout.cards,...missing]){
   const a=cards.get(c.id)
   if(!a)continue
   a.parentElement.append(a)
   a.hidden=!c.visible
   const labels=layout.labels?.[c.id]||{}
   a.labelChart(labels)
   if(c.visible&&(labels.source!==undefined||labels.url!==undefined)){
    const row=document.createElement('p')
    row.textContent=a.defaults.title+' / '+a.defaults.source
    credits.append(row)
   }
   a.style.setProperty('--span',c.width)
  }
  let n=0
  for(const section of document.querySelectorAll('#dash section')){
   section.hidden=!section.querySelector('article:not([hidden])')
   if(!section.hidden)section.querySelector('h2 span').textContent=String(++n).padStart(2,'0')
   const nav=document.querySelector('nav a[href="#'+section.id+'"]')
   if(nav)nav.hidden=section.hidden
  }
  requestAnimationFrame(()=>plots.forEach(s=>s.draw()))
 }
 if(saved)apply(saved)
 if(location.pathname==='/cockpit/builder/preview/'){
  document.querySelector('#ask').onsubmit=e=>e.preventDefault()
  window.design={metrics,defaults:defaultKpis,orig,groups:groups.map(g=>g.id),apply,cards}
  parent.postMessage('studio-ready',location.origin)
 }
}

const defaultKpis=['tokens','companies','sme','people']
function kpiCatalog(data,last){
 const m={}
 function add(key,label,value,detail,source){
  m[key]={label,value,detail,source}
 }
 const o=data.openrouter
 add('tokens','Tokens auf OpenRouter',last?num(sum(Object.values(o.days[last]))/1e12)+' Bio.':'–',last?date(last)+' UTC':'','OpenRouter')
 const business=[
  ['companies','GE10','Unternehmen mit KI','ab 10 Beschäftigten'],
  ['sme','10-249','KMU mit KI','10–249 Beschäftigte'],
  ['small','10-49','Kleine Firmen mit KI','10–49 Beschäftigte'],
  ['medium','50-249','Mittlere Firmen mit KI','50–249 Beschäftigte'],
  ['large','GE250','Großunternehmen mit KI','ab 250 Beschäftigten']]
 const people=[['people','I_IUAI','Generative KI'],['work','I_IUAIWP','KI im Beruf'],['private','I_IUAIPR','KI privat'],['education','I_IUAIFE','KI in der Bildung']]
 for(const geo of ['DE','EU27_2020']){
  const eu=geo!=='DE',region=eu?'EU-27':'DE'
  for(const [key,code,title,scope] of [...business,...people]){
   const src=scope?data.isoc_e_aits:data.isoc_ai_iaiu
   const row=src.rows?.find(r=>r.time===src.period&&r.geo===geo&&(r.sizeclas||r.indic_is)===code)
   add((eu?'eu_':'')+key,title+(eu?' (EU)':''),pct(row?.value),region+' '+(scope||'16–74 Jahre')+', '+(src.period||'–'),'Eurostat / '+region)
  }
 }
 for(const [id,title,metric] of [
  ['chatgpt','ChatGPT im Beruf','work_related'],
  ['claude','Claude im Beruf','use_case_work_pct'],
  ['automation','Automatisierung','collaboration_bucket_automation_pct'],
  ['augmentation','Unterstützung','collaboration_bucket_augmentation_pct']]){
  const open=id==='chatgpt',src=open?data.signals:data.anthropic
  const row=src?.rows?.find(r=>r.date===src.period&&r.metric===metric&&(!open||r.name==='1'))
  add(id,title,pct(row?.value),(open?'Nachrichten':id==='claude'?'Nutzung':'Claude-Interaktionen')+', '+(src?.period||'–'),open?'OpenAI Signals':'Anthropic')
 }
 for(const [id,metric,title,unit] of [['gemini','mau_millions','Gemini-App','Mio.'],['google','tpm_billions','Google-APIs','Mrd.']]){
  const r=data.google?.rows?.filter(r=>r.metric===metric).sort((a,b)=>b.date.localeCompare(a.date))[0]
  add(id,title,r?[r.qualifier,num(r.value,0),unit].filter(Boolean).join(' '):'–',(id==='gemini'?'Monatlich aktive Nutzer':'Tokens pro Minute')+(r?', '+date(r.date):''),'Google')
 }
 return m
}
function putSource(node,label,url){
 node.replaceChildren()
 const link=document.createElement('a')
 link.textContent=label||url||''
 if(url&&/^https?:[/][/]/i.test(url)){link.href=url;link.target='_blank';link.rel='noopener noreferrer'}
 node.append(link)
}
function renderKpis(metrics,ids=defaultKpis,labels={}){
 const row=$('.kpis')
 row.replaceChildren()
 for(const id of ids){
  const k=metrics[id],custom=labels['kpi-'+id]||{}
  const box=document.createElement('div')
  box.className='kpi'
  box.dataset.kpi=id
  box.title=k.source
  box.textContent=custom.title??k.label
  for(const [tag,value] of [['strong',k.value],['small',custom.subtitle??k.detail],['small',custom.caption]]){
   if(value){const el=document.createElement(tag);el.textContent=value;box.append(el)}
  }
  if(custom.source||custom.url){
   const el=document.createElement('small')
   el.className='kpi-credit'
   putSource(el,custom.source??k.source,custom.url)
   box.append(el)
  }
  row.append(box)
 }
}


function weeklyIssue(issue,en=false){
 const paragraphs=issue.text.trim().split(/\n\s*\n/)
 const published=issue.published||issue.date
 const stamp=new Date(published+'T12:00:00').toLocaleDateString(en?'en-GB':'de-DE',{dateStyle:'long'})
 const links=issue.sources.map(u=>{
  try{
   const url=new URL(u)
   if(url.protocol==='https:')return '<a rel="noreferrer" href="'+esc(url.href)+'">'+esc(url.hostname.replace(/^www\./,''))+'</a>'
  }catch{}
  return ''
 }).join('')
 return '<article class="weekly"><div class="issue-meta">'+(issue.week?(en?'Week ':'KW ')+esc(issue.week):'')+'<time datetime="'+esc(published)+'">'+(en?'Published ':'Veröffentlicht ')+esc(stamp)+'</time></div>'+
 '<h3>'+esc(issue.title)+'</h3><p>'+esc(paragraphs.shift())+'</p>'+
 '<details><summary><span>'+(en?'Read full story':'Weiterlesen')+'</span><span>'+(en?'Show less':'Weniger anzeigen')+'</span><svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" class="bi bi-chevron-down" viewBox="0 0 16 16">  <path fill-rule="evenodd" d="M1.646 4.646a.5.5 0 0 1 .708 0L8 10.293l5.646-5.647a.5.5 0 0 1 .708.708l-6 6a.5.5 0 0 1-.708 0l-6-6a.5.5 0 0 1 0-.708"/></svg></summary>'+
 paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')+
 '<div class="issue-links"><strong>'+(en?'Sources':'Quellen')+'</strong>'+links+'</div></details></article>'
}
async function loadNews(){
 const list=$('#issues')
 try{
  const response=await fetch('/botnews')
  if(!response.ok)throw Error()
  const issues=await response.json()
  list.innerHTML=issues.map(issue=>weeklyIssue(issue)).join('')||'Die erste Wochenausgabe erscheint nach der redaktionellen Freigabe.'
 }catch{
  list.innerHTML='Wochenberichte sind gerade nicht verfügbar. <button>Erneut laden</button>'
  list.querySelector('button').onclick=loadNews
 }
}
Promise.all([initialDashboard,loadNews(),loadResearch(),document.fonts.ready]).then(()=>{
 const id=location.hash.slice(1)
 if(id && id!=='top')document.getElementById(id)?.scrollIntoView()
 highlight()
})

