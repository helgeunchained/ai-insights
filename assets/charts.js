// Apache ECharts 6.1.0. Only aggregate values from the cockpit reach these renderers.
const plots=new Map()
function unmount(plot){
 const state=plots.get(plot)
 if(!state)return
 state.observer.disconnect()
 state.chart.dispose()
 plots.delete(plot)
}
function mount(plot,data,title){
 const el=document.createElement('div')
 el.className='echart'
 el.setAttribute('role','img')
 el.setAttribute('aria-label',title+'. Werte über Tabelle abrufbar.')
 plot.prepend(el)
 const chart=echarts.init(el,null,{renderer:'svg'})
 function draw(){
  const css=getComputedStyle(document.documentElement)
  const [ink,muted,line,blue,bg,other]=['ink','muted','line','blue','bg','other'].map(k=>css.getPropertyValue('--'+k).trim())
  const dark=document.documentElement.classList.contains('dark')
  const palette=dark?['#82a8ff','#46ceba','#baa2ff','#ffba70','#fd83a0']:['#2555dd','#008876','#8251cd','#ce6711','#d53561']
  const small=el.clientWidth<480
  const opts=data.option({ink,muted,line,blue,bg,other,palette,small,dark})
  el.style.height=(opts.height||260)+'px'
  delete opts.height
  chart.resize({silent:true})
  const tip={confine:true,renderMode:'richText',backgroundColor:bg,borderColor:line,textStyle:{color:ink,fontFamily:'Inter',fontSize:12}}
  chart.setOption({...opts,animation:false,color:palette,textStyle:{fontFamily:'Inter',color:muted},tooltip:{...tip,...opts.tooltip}},true)
 }
 const observer=new ResizeObserver(()=>{if(chart.getWidth()!==el.clientWidth)draw()})
 plots.set(plot,{chart,observer,draw})
 observer.observe(el)
 draw()
}
new MutationObserver(()=>plots.forEach(s=>s.draw())).observe(document.documentElement,{attributes:true,attributeFilter:['class']})
document.fonts.ready.then(()=>plots.forEach(s=>s.draw()))
function volumeOption(rows,monthly=false){
 return ({blue,line,muted,small})=>({
 grid:{left:36,right:13,top:15,bottom:32},
 xAxis:{type:'category',data:rows.map(r=>r[0]),boundaryGap:false,axisTick:{show:false},axisLine:{show:false},axisLabel:{color:muted,hideOverlap:true,formatter:d=>monthly?d.slice(5,7)+'/'+d.slice(2,4):short(d)}},
 yAxis:{type:'value',min:0,splitNumber:4,axisLabel:{color:muted},splitLine:{lineStyle:{color:line,type:'dashed'}}},
 tooltip:{trigger:'axis',formatter:([p])=>(monthly?p.name.slice(0,7):date(p.name))+'\n'+num(p.value,2)+' Bio. Tokens'},
 series:[{type:'line',symbol:'circle',symbolSize:small?3:5,lineStyle:{width:2},itemStyle:{color:blue},areaStyle:{color:new echarts.graphic.LinearGradient(0,0,0,1,[{offset:0,color:blue+'40'},{offset:1,color:blue+'00'}])},data:rows.map(r=>r[1])}]})
}
function compareOption(labels,values){
 return ({blue,other,line,muted,ink,small})=>({
 height:90+labels.length*67,
 legend:{left:0,top:0,textStyle:{color:muted},icon:'rect',itemWidth:9,itemHeight:9},
 grid:{top:34,left:small?63:120,right:44,bottom:24},
 yAxis:{type:'category',inverse:true,axisTick:{show:false},axisLine:{show:false},data:labels,axisLabel:{color:ink,fontSize:11,formatter:v=>small?v.replace(/ Beschäftigten?$/,''):v}},
 xAxis:{type:'value',min:0,max:100,interval:25,axisLabel:{color:muted,formatter:'{value}%',fontSize:10},splitLine:{lineStyle:{color:line}}},
 tooltip:{trigger:'axis',formatter:ps=>ps.map(p=>p.seriesName+'  '+pct(p.value)).join('\n')},
 series:['Deutschland','EU-27'].map((name,i)=>({type:'bar',name,barWidth:11,itemStyle:{color:i?other:blue},label:{show:true,position:'right',fontSize:11,color:ink,formatter:p=>pct(p.value)},data:values.map(v=>v[i])}))})
}
function extraCharts(o,days,source,refs){
 const publisher=m=>({deepseek:'DeepSeek',openai:'OpenAI',google:'Google',anthropic:'Anthropic',meta:'Meta','meta-llama':'Meta','z-ai':'Z.ai',moonshotai:'Moonshot AI',qwen:'Qwen',mistralai:'Mistral AI',xai:'xAI','x-ai':'xAI',tencent:'Tencent'}[m]||m)
 function totals(dates){
  const map=new Map()
  for(const d of dates)for(const [m,v] of Object.entries(o.days[d])){
   if(m==='other')continue
   const key=publisher(m.split('/')[0])
   map.set(key,(map.get(key)||0)+v)
  }
  return [...map].sort((a,b)=>b[1]-a[1])
 }
 const range=ds=>short(ds[0])+' – '+date(ds.at(-1))
 const add=(id,...args)=>{
  chart(...args)
  $('#modelle article:last-child').id=id
 }
 add('bump','Rangverlauf der Herausgeber',source,['7 Tage','14 Tage'],i=>{
  const ds=days.slice(-(i?14:7)), ranks=ds.map(d=>totals([d]).map(r=>r[0]))
  const names=ranks.at(-1).slice(0,5)
  const lines=names.map(name=>ranks.map(r=>r.includes(name)?r.indexOf(name)+1:null))
  const max=Math.max(5,...lines.flat())
  return {head:['Datum',...names],rows:ds.map((d,k)=>[d,...lines.map(l=>l[k])]),credit:refs,
   sub:'Tagesrang nach Tokens, '+range(ds),html:'<small>Die fünf Führenden am letzten Tag. Basis sind die täglich gelisteten Top-50-Modelle.</small>',
   option:({ink,muted,line,palette,small,bg})=>({
    height:small?325:300,
    legend:{top:0,left:0,itemGap:12,itemWidth:10,itemHeight:9,icon:'circle',textStyle:{color:ink,fontSize:12}},
    grid:{left:29,right:24,top:small?72:45,bottom:35},
    xAxis:{type:'category',boundaryGap:false,data:ds,axisLine:{show:false},axisTick:{show:false},axisLabel:{color:muted,fontSize:11,hideOverlap:true,formatter:short}},
    yAxis:{type:'value',inverse:true,min:1,max,interval:max>12?2:1,axisLabel:{color:muted,formatter:'#{value}',fontSize:10},splitLine:{lineStyle:{color:line}}},
    tooltip:{trigger:'axis',formatter:p=>date(p[0].name)+'\n'+p.filter(v=>typeof v.value==='number').sort((a,b)=>a.value-b.value).map(v=>'#'+v.value+'  '+v.seriesName).join('\n')},
    series:lines.map((data,j)=>({name:names[j],type:'line',data,smooth:.26,smoothMonotone:'x',symbol:'circle',symbolSize:8,itemStyle:{color:palette[j],borderColor:bg,borderWidth:1.4},lineStyle:{width:2.4},emphasis:{focus:'series'}}))
   })}
 })
 add('heat','Tokenvolumen nach Wochentag',source,['16 Wochen','8 Wochen'],i=>{
  const cols=i?8:16,last=Date.parse(days.at(-1)),step=86400000
  const start=last-((new Date(last).getUTCDay()+6)%7+7*(cols-1))*step
  const ds=Array.from({length:cols*7},(_,j)=>new Date(start+j*step).toISOString().slice(0,10))
  const rows=ds.filter(d=>d<=days.at(-1)).map(d=>[d,o.days[d]?sum(Object.values(o.days[d])):null])
  const cells=rows.flatMap(([d,v],j)=>v===null?[]:[[Math.floor(j/7),j%7,v/1e12,d]])
  const max=Math.ceil(Math.max(1,...cells.map(c=>c[2]))/10)*10
  return {head:['Tag (UTC)','Tokens'],rows,credit:refs,sub:'Billionen Tokens pro Tag, '+range(rows.map(r=>r[0])),html:'<small>Spalten zeigen Kalenderwochen. Leere Felder haben keinen Messwert.</small>',
   option:({muted,bg,dark,small})=>({
    height:300,grid:{left:30,right:8,top:31,bottom:55},
    xAxis:{type:'category',position:'top',axisLine:{show:false},axisTick:{show:false},axisLabel:{color:muted,fontSize:10,interval:small&&!i?3:1},data:ds.filter((_,k)=>k%7===0).map(short)},
    yAxis:{type:'category',inverse:true,axisLine:{show:false},axisTick:{show:false},axisLabel:{color:muted,fontSize:11},data:['Mo','Di','Mi','Do','Fr','Sa','So']},
    visualMap:{min:0,max,dimension:2,orient:'horizontal',left:'center',bottom:3,itemWidth:10,itemHeight:145,text:[max+' Bio.','0'],textStyle:{color:muted},inRange:{color:dark?['#17243d','#214895','#3f72ef','#86baff','#c0f7ff']:['#eaf1ff','#adceff','#558fff','#234cce','#101f61']}},
    tooltip:{formatter:p=>date(p.value[3])+'\n'+num(p.value[2],2)+' Bio. Tokens'},
    series:[{type:'heatmap',data:cells,itemStyle:{borderColor:bg,borderWidth:2},emphasis:{itemStyle:{borderColor:muted}}}]
   })}
 })
 add('tree','Tokenanteile nach Herausgeber',source,['7 Tage','30 Tage'],i=>{
  const ds=days.slice(-(i?30:7)),all=totals(ds),total=sum(all.map(r=>r[1]))
  const colors=['#234ed3','#176e70','#6245a0','#935c26','#a34163','#364b84','#505d70']
  const parts=all.slice(0,6)
  if(all.length>6)parts.push(['Weitere',sum(all.slice(6).map(r=>r[1]))])
  const rows=parts.map(([name,v])=>[name,v,pct(100*v/total)])
  return {head:['Herausgeber','Tokens','Anteil'],rows,credit:refs,sub:'Anteil an den gelisteten Tokens, '+range(ds),html:'<div class="tree-key">'+rows.map(([name,_,share],j)=>'<span><i style="background:'+colors[j]+'"></i>'+esc(name)+' <b>'+share+'</b></span>').join('')+'</div><small>Nur die täglich ausgewiesenen Top-50-Modelle. „Weitere“ bündelt die übrigen gelisteten Herausgeber.</small>',
   option:({bg,small})=>({
    height:small?330:300,
    tooltip:{formatter:p=>p.name+'  '+pct(p.value/total*100)+'\n'+num(p.value/1e12,2)+' Bio. Tokens'},
    series:[{type:'treemap',animation:false,width:'100%',height:'100%',top:0,left:0,roam:false,nodeClick:false,breadcrumb:{show:false},visibleMin:0,sort:'desc',
     itemStyle:{borderColor:bg,borderWidth:1,gapWidth:2},
     label:{show:true,position:'insideTopLeft',padding:3,color:'#fff',fontFamily:'Inter',fontSize:12,lineHeight:19,formatter:p=>small&&p.value/total<0.08?'':p.name+'\n{v|'+pct(100*p.value/total)+'}',rich:{v:{color:'#fff',fontSize:small?14:18,fontWeight:550,fontFamily:'Inter'}}},
     data:parts.map(([name,value],j)=>({name,value,itemStyle:{color:colors[j]}}))}]
   })}
 })
}

function sourceCharts({vercel,signals,anthropic}){
 const license='https://creativecommons.org/licenses/by/4.0/'
 const period=m=>m.slice(5,7)+'/'+m.slice(0,4)
 const months=src=>Array.from(new Set(src.rows.map(r=>r.date))).sort()
 const lab=x=>({openai:'OpenAI',deepseek:'DeepSeek',google:'Google',anthropic:'Anthropic',zai:'Z.ai',xai:'xAI',reflection:'Reflection',other:'Sonstige'})[x]||x[0].toUpperCase()+x.slice(1)
 function panel(key,n,title,source,citation,url,cc=true){
  section(key,n,title,source)
  const el=document.getElementById(key)
  el.classList.add('source-panel')
  if(!({vercel,signals,anthropic}[key]?.rows?.length)){
   el.querySelector('.grid').textContent='Noch kein vollständiger Datensatz vorhanden.'
  }
  const foot='<a target="_blank" rel="noopener" href="'+url+'">'+citation+'</a> / '+(cc?'<a href="'+license+'">CC BY 4.0</a>':'CC BY')+' / Eigene Darstellung'
  return (label,options,fn)=>chart(label,foot,options,i=>({...fn(i),credit:[[citation],[url],[cc?license:'CC BY'],['Eigene Darstellung']]}))
 }
 function bars(sub,rows,note){
  return {sub,head:['Kategorie','Anteil (%)'],rows,html:'<small>'+note+'</small>',
   option:({ink,muted,blue,line,small})=>({
    height:Math.max(201,rows.length*39+35),
    grid:{left:12,right:44,top:6,bottom:3,containLabel:true},
    tooltip:{formatter:p=>p.name+'  '+pct(p.value)},
    xAxis:{type:'value',min:0,splitNumber:3,axisLabel:{color:muted,fontSize:10,formatter:'{value} %'},splitLine:{lineStyle:{color:line,type:'dashed'}}},
    yAxis:{type:'category',inverse:true,axisTick:{show:false},axisLine:{show:false},axisLabel:{color:ink,fontSize:small?11:12,width:small?99:160,overflow:'truncate'},data:rows.map(r=>r[0])},
    series:[{type:'bar',barWidth:12,itemStyle:{color:blue},data:rows.map(r=>r[1]),label:{show:true,position:'right',fontSize:11,color:ink,formatter:p=>pct(p.value)}}]
   })}
 }
 function trend(sub,rows,names,note,daily=false,autoScale=false){
  return {sub,head:[daily?'Tag':'Monat',...names.map(n=>n+' (%)')],rows,html:'<small>'+note+'</small>',
   option:({ink,muted,line,small,palette})=>({
    height:daily?308:258,legend:{top:0,left:0,textStyle:{color:ink,fontSize:11},itemWidth:8,itemHeight:8,icon:'circle'},
    grid:{top:small&&names.length>2?78:41,left:38,right:20,bottom:32},
    xAxis:{type:'category',data:rows.map(r=>r[0]),boundaryGap:false,axisLine:{show:false},axisTick:{show:false},axisLabel:{color:muted,hideOverlap:true,showMaxLabel:true,fontSize:10,formatter:d=>daily?short(d):d.slice(5)+'/'+d.slice(2,4)}},
    yAxis:{type:'value',min:0,max:daily||autoScale||names.length===1?undefined:100,interval:daily||autoScale||names.length===1?undefined:25,splitNumber:4,axisLabel:{color:muted,fontSize:10,formatter:'{value}%'},splitLine:{lineStyle:{color:line,type:'dashed'}}},
    tooltip:{trigger:'axis',formatter:ps=>(daily?date(ps[0].name):period(ps[0].name))+'\n'+ps.map(p=>p.seriesName+'  '+(typeof p.value==='number'?pct(p.value):'–')).join('\n')},
    series:names.map((name,j)=>({type:'line',name,data:rows.map(r=>r[j+1]),symbol:'circle',showSymbol:rows.length<32,symbolSize:5,lineStyle:{width:2},areaStyle:names.length===1?{opacity:.09}:undefined,emphasis:{focus:'series'}}))
   })}
 }
 const gateway=panel('vercel',4,'Textmodelle','Vercel AI Gateway','Vercel AI Gateway','https://vercel.com/ai-gateway/leaderboards/labs')
 if(vercel?.rows?.length){
  const metrics=['tokens','requests','spend'],labels=['Tokens','Anfragen','Ausgaben']
  const top=m=>vercel.rows.filter(r=>r.date===vercel.period&&r.metric===m&&r.name.toLowerCase()!=='other').sort((a,b)=>b.value-a.value)
  gateway('Führende Herausgeber',labels,i=>bars(labels[i]+' auf Vercel am '+date(vercel.period),top(metrics[i]).slice(0,7).map(r=>[lab(r.name),r.value]),'Anteil am jeweiligen Tagesgesamtwert für Textmodelle.'))
  gateway('Tokenanteil im Zeitverlauf',['30 Tage','90 Tage','Ab Okt. 2025'],i=>{
   const keys=top('tokens').slice(0,4).map(r=>r.name)
   const byDate=new Map()
   for(const r of vercel.rows)if(r.metric==='tokens'){
    if(!byDate.has(r.date))byDate.set(r.date,new Map())
    byDate.get(r.date).set(r.name,r.value)
   }
   const rows=[...byDate.keys()].sort().slice(-[30,90,byDate.size][i]).map(d=>[d,...keys.map(k=>byDate.get(d).get(k)??null)])
   return trend(date(rows[0][0])+' – '+date(vercel.period),rows,keys.map(lab),'Vier führende Herausgeber am letzten Tag. Lücken bedeuten, dass der Anbieter nicht separat ausgewiesen ist.',true)
  })
  const leaders=top('tokens').slice(0,5)
  if(leaders.length)gateway('Anfragen, Tokens und Ausgaben im Vergleich',null,()=>{
   const shares=metrics.map(m=>new Map(top(m).map(r=>[r.name,r.value])))
   const rows=leaders.map(r=>[lab(r.name),...shares.map(series=>series.get(r.name)??null)])
   return {sub:'Anteil am jeweiligen Tageswert auf Vercel am '+date(vercel.period),
    head:['Herausgeber',...labels.map(n=>n+' (%)')],rows,option:groupedShares(rows,labels),
    html:'<small>Die fünf Herausgeber mit den meisten Tokens bei Textmodellen. Die drei Anteile haben unterschiedliche Bezugsgrößen und lassen sich nicht addieren.</small>'}
  })
 }
 const chat=panel('signals',5,'ChatGPT','OpenAI Signals','Chatterji et al., OpenAI Signals v3.0 (2026)','https://openai.com/signals/data-download/')
 if(signals?.rows?.length){
  const ms=months(signals)
  const topics={'Practical Guidance':'Praktische Tipps','Seeking information':'Informationen','Self-expression':'Selbstausdruck','Technical help':'Technische Hilfe',Writing:'Schreiben',Multimedia:'Multimedia','Other/Unknown':'Sonstiges'}
  chat('Themen der Nachrichten',ms.slice().reverse().map(period),i=>bars('Weltweit, '+period(ms.at(-1-i)),signals.rows.filter(r=>r.date===ms.at(-1-i)&&r.metric==='topic').sort((a,b)=>b.value-a.value).map(r=>[topics[r.name]||r.name,r.value]),'Anteil der Nachrichten aus individuellen ChatGPT-Konten.'))
  chat('Berufliche Nutzung',null,()=>trend('Anteil der Nachrichten mit Arbeitsbezug',ms.map(m=>[m,signals.rows.find(r=>r.date===m&&r.metric==='work_related'&&r.name==='1')?.value??null]),['Arbeitsbezogen'],'Free, Go, Plus und Pro. Enterprise und Codex sind nicht enthalten.'))
  const topicRows=signals.rows.filter(r=>r.metric==='topic'&&Number.isFinite(r.value))
  const latest=topicRows.map(r=>r.date).sort().at(-1)
  const keys=topicRows.filter(r=>r.date===latest&&r.name!=='Other/Unknown').sort((a,b)=>b.value-a.value).slice(0,3).map(r=>r.name)
  if(keys.length&&ms.length>1)chat('Welche Themen prägen die Gespräche?',null,()=>{
   const rows=ms.map(m=>[m,...keys.map(k=>topicRows.find(r=>r.date===m&&r.name===k)?.value??null)])
   return trend('Anteil an den Nachrichten in individuellen ChatGPT-Konten weltweit',rows,keys.map(k=>topics[k]||k),'Die häufigsten Themen aus '+period(latest)+' im Monatsvergleich. Die Sammelkategorie „Sonstiges“ ist ausgeblendet.',false,true)
  })
 }
 const claude=panel('anthropic',6,'Claude','Anthropic Economic Index','Anthropic Economic Index '+(anthropic?.period||'')+' '+(anthropic?.version||''),'https://huggingface.co/datasets/Anthropic/EconomicIndex',false)
 if(anthropic?.rows?.length){
  const ms=months(anthropic)
  const rows=keys=>ms.map(m=>[m,...keys.map(k=>anthropic.rows.find(r=>r.date===m&&r.metric===k+'_pct')?.value??null)])
  claude('Zusammenarbeit mit KI',null,()=>trend('Chat und Cowork weltweit',rows(['collaboration_bucket_automation','collaboration_bucket_augmentation']),['Automatisierung','Unterstützung'],'Anteil der zugeordneten Interaktionen. Fälle ohne erkennbares Muster sind ausgenommen.'))
  claude('Wofür Menschen Claude nutzen',null,()=>trend('Nutzungszweck nach Monat',rows(['use_case_work','use_case_personal','use_case_coursework']),['Arbeit','Privat','Bildung'],'Weltweite Stichprobe von Claude Chat und Cowork in Free, Pro und Max.'))
 }
}

function googleCharts(records){
 section('google',7,'Google','Alphabet / Gemini')
 function add(metric,title,sub,unit,note){
  const area=metric==='mau_millions'
  const points=records.filter(r=>r.metric===metric)
  const label=r=>[r.qualifier,num(r.value,0)].filter(Boolean).join(' ')
  const links=points.map(r=>'<a target="_blank" rel="noopener" href="'+esc(r.url)+'">'+date(r.date)+'</a>').join(' / ')
  chart(title,'Meldungen / '+links,null,()=>({
   sub,head:['Meldung','Angabe',unit],rows:points.map(r=>[date(r.date),r.qualifier||'–',r.value]),
   credit:points.map(r=>[r.date,r.url]),html:'<small>'+note+'</small>',
   option:({blue,line,ink,muted,small})=>({
    height:260,grid:{top:34,left:40,right:26,bottom:35},
    xAxis:{type:'category',boundaryGap:true,data:points.map(r=>r.date),axisLine:{show:false},axisTick:{show:false},
     axisLabel:{color:muted,fontSize:10,interval:0,formatter:d=>d.slice(5,7)+'/'+d.slice(2,4)}},
    yAxis:{type:'value',min:0,max:area?1200:40,interval:area?300:10,axisLabel:{color:muted,fontSize:10,formatter:n=>num(n,0)},splitLine:{lineStyle:{color:line,type:'dashed'}}},
    tooltip:{trigger:'axis',formatter:ps=>{const r=points[ps[0].dataIndex];return date(r.date)+'\n'+label(r)+' '+unit}},
    series:[{type:area?'line':'bar',data:points.map(r=>r.value),barMaxWidth:52,itemStyle:{color:blue},symbol:'circle',symbolSize:7,
     areaStyle:area?{opacity:.12}:undefined,
     label:{show:true,position:'top',distance:9,color:ink,fontSize:small?10:12,formatter:p=>label(points[p.dataIndex])}}]
   })
  }))
 }
 add('mau_millions','Gemini-App','Monatlich aktive Nutzer weltweit in Millionen','Mio.','Im August 2026 meldete Google erstmals mehr als eine Milliarde monatlich aktive Nutzer. Die Abstände zwischen den Meldungen variieren.')
 add('tpm_billions','Durchsatz der Modell-APIs','Milliarden Tokens pro Minute','Mrd.','Google berichtet den Durchsatz seiner eigenen Modelle zum jeweiligen Meldetermin. Die Angaben sind gerundet.')
}

function studioOption(s){
 return ({blue,line,ink,muted,small})=>{
  const labels=s.rows.map(r=>typeof r[0]==='number'&&r[0]>1e11?new Date(r[0]).toISOString().slice(0,10):String(r[0]))
  const pie=s.kind==='pie',bar=s.kind==='bar',multi=s.head.length>2
  const label={color:muted,fontSize:11,hideOverlap:true}
  const cat={type:'category',data:labels,axisLabel:{...label,width:small?105:140,overflow:'truncate'},axisTick:{show:false},axisLine:{show:false},inverse:bar}
  const val={type:'value',splitNumber:4,axisLabel:label,splitLine:{lineStyle:{color:line,type:'dashed'}}}
  return {height:bar?Math.min(600,Math.max(260,labels.length*38+46)):290,
   grid:{containLabel:true,left:6,right:bar&&!multi?48:14,top:multi?48:16,bottom:10},
   tooltip:{trigger:pie?'item':'axis',renderMode:'richText',valueFormatter:v=>v+' '+s.unit},
   legend:multi||pie?{type:'scroll',textStyle:{color:ink},top:0}:undefined,
   xAxis:pie?undefined:bar?val:cat,yAxis:pie?undefined:bar?cat:val,
   series:pie?[{type:'pie',radius:['41%','69%'],center:['50%','56%'],label:{show:false},data:labels.map((name,i)=>({name,value:s.rows[i][1]}))}]:
   s.head.slice(1).map((name,i)=>({name,type:s.kind==='area'?'line':s.kind,data:s.rows.map(r=>r[i+1]),barMaxWidth:16,
     label:bar&&!multi&&s.rows.length<=14?{show:true,color:ink,position:'right',fontSize:11,formatter:p=>p.value==null?'':new Intl.NumberFormat('de-DE',{notation:'compact',maximumFractionDigits:1}).format(p.value)+(s.unit==='%'?' %':'')}:undefined,areaStyle:s.kind==='area'?{opacity:.11}:undefined,symbolSize:6}))}
 }
}
function studioPanels(cards){
 if(!cards?.length)return
 section('studio',8,'Studio','abdigital.stats')
 const panel=document.getElementById('studio')
 panel.classList.add('source-panel')
 for(const s of cards){
  chart(esc(s.title),esc(s.source),null,()=>({sub:[s.category,s.unit].filter(Boolean).join(' / '),...s,html:'<small>'+esc(s.description)+'</small>',option:studioOption(s)}))
  if(s.full)panel.querySelector('article:last-child').style.gridColumn='1/-1'
 }
}

// A missing observation must remain a gap, including in the CSV export.
function annualChange(current,previous){
 return Number.isFinite(current)&&Number.isFinite(previous)?Number((current-previous).toFixed(2)):null
}
function groupedShares(rows,names,change=false){
 const format=v=>v==null?'–':(!change&&v>0&&v<.05?'<0,05 %':(change&&v>0?'+':'')+num(v,change?2:1)+(change?'':' %'))
 return ({ink,muted,line,small})=>({
  height:rows.length*(names.length*17+24)+100,
  legend:{top:0,left:0,itemWidth:10,itemHeight:10,itemGap:12,textStyle:{color:ink,fontSize:11}},
  grid:{top:small?60:40,bottom:28,left:small?81:154,right:small?14:60},
  xAxis:{type:'value',splitNumber:small?3:6,axisLabel:{color:muted,fontSize:10,hideOverlap:true,formatter:v=>num(v,1)+(change?'':'%')},splitLine:{lineStyle:{color:line,type:'dashed'}}},
  yAxis:{type:'category',inverse:true,data:rows.map(r=>r[0]),axisTick:{show:false},axisLabel:{color:ink,fontSize:11,width:small?74:145,overflow:'truncate',formatter:v=>small?v.replace(/ Beschäftigten?$/,'').replace('Formale Bildung','Bildung'):v}},
  tooltip:{trigger:'axis',formatter:ps=>ps[0].name+'\n'+ps.map(p=>p.seriesName+'  '+format(typeof p.value==='number'?p.value:null)+(change?' Pp.':'')).join('\n')},
  series:names.map((name,i)=>({name,type:'bar',barWidth:12,data:rows.map(r=>r[i+1]),label:{show:!small,position:'right',fontSize:11,color:ink,formatter:p=>format(p.value)}}))
 })
}
function euroChange(years,pick,charts,footer,link){
 const [year,previous]=years
 if(Number(year)-Number(previous)!==1)return
 const [,labels,keys]=charts[1]
 const names=['Deutschland','EU-27'],flags=new Set()
 const rows=[['Insgesamt',charts[0][1]],...keys.map((key,i)=>[labels[i],key])].map(([label,key])=>{
  const before=pick(key,previous),after=pick(key,year)
  for(const r of [...before,...after])if(r?.flag)flags.add(r.flag)
  return [label,...after.map((r,j)=>annualChange(r?.value,before[j]?.value))]
 })
 if(!rows.some(row=>row.slice(1).some(Number.isFinite)))return
 const business=keys.includes('GE250')
 chart(business?'Wie verändert sich die KI-Nutzung in Unternehmen?':'Wie verändert sich die Nutzung generativer KI?',footer,null,()=>({
  sub:previous+' bis '+year+', Veränderung in Prozentpunkten',
  head:[business?'Unternehmensgröße':'Einsatz',...names.map(n=>n+' (Prozentpunkte)')],rows,
  html:'<small>'+(business?'Anteil der Unternehmen ab zehn Beschäftigten in den erfassten Branchen.':'Anteil der 16- bis 74-Jährigen. Mehrfachnennungen sind möglich.')+(flags.size?' Eurostat-Flags '+esc([...flags].join(', ')):'')+'</small>',
  option:groupedShares(rows,names,true),credit:[[link],['Eurostat ist für diese Aufbereitung nicht verantwortlich.']]
 }))
}
