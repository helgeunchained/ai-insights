// Fixed source URLs and labels keep the feed data-only.
const researchSources={
 agenten:['KI-Agenten','METR','https://metr.org/time-horizons/','METR, Time Horizons v1.1, CC BY 4.0'],
 training:['Modelltraining','Epoch AI','https://epoch.ai/data/ai-models?view=table','Epoch AI, Notable AI Models, CC BY'],
 konzerne:['Geschäftszahlen','SEC EDGAR','https://www.sec.gov/search-filings/edgar-application-programming-interfaces','SEC Company Facts, Form 10-K'],
 usa:['Unternehmen in den USA','US Census Bureau','https://www.census.gov/hfp/btos/data_downloads','U.S. Census Bureau, BTOS'],
 europa:['KI-Technologien in Europa','Eurostat','https://ec.europa.eu/eurostat/databrowser/view/isoc_e_aits/default/table','Eurostat, isoc_e_aits, PC_ENT']
}
function researchOption({kind,head,rows,unit}){
 return ({ink,muted,line,small,palette})=>{
  const interval=kind==='interval',bars=kind==='bar'||interval,log=kind==='log'
  const format=v=>!Number.isFinite(v)?'–':log?v.toExponential(2).replace('.',','):v.toLocaleString('de-DE',{maximumFractionDigits:3})
  const labels=rows.map(r=>r[0])
  const tick=v=>/^\d{4}-/.test(v)?v.slice(8)+'.'+v.slice(5,7)+'.'+v.slice(2,4):v
  const gridLines={lineStyle:{color:line,type:'dashed'}}
  const value={type:log?'log':'value',splitNumber:small?3:5,splitLine:gridLines,
   axisLabel:{fontSize:10,hideOverlap:true,color:muted,formatter:v=>log?'10^'+Math.round(Math.log10(v)):format(v)}}
  const category={type:'category',data:labels,inverse:bars,boundaryGap:bars,axisLine:{show:false},axisTick:{show:false},
   axisLabel:{color:ink,fontSize:11,interval:bars?0:'auto',hideOverlap:!bars,formatter:v=>bars&&small?v.replace('Prozessautomatisierung','Prozess-\nautomatisierung').replace('Datenanalyse mit ML','Datenanalyse\nmit ML').replace('Codex Max','Codex\nMax').replace('Autonome Bewegung','Autonome\nBewegung'):tick(v),
    ...(bars?{width:small?95:145,overflow:'break',lineHeight:13}:{})}}
  const multiple=head.length>2&&!interval
  const series=interval?[
   {type:'bar',stack:'ci',silent:true,data:rows.map(r=>r[2]),itemStyle:{color:'transparent'},barWidth:6},
   {type:'bar',stack:'ci',silent:true,data:rows.map(r=>r[3]-r[2]),itemStyle:{color:palette[0],opacity:.36},barWidth:6},
   {type:'scatter',symbolSize:9,itemStyle:{color:palette[0]},data:rows.map((r,i)=>[r[1],i])}
  ]:head.slice(1).map((name,i)=>({
    type:bars?'bar':'line',name,data:rows.map(r=>r[i+1]),barMaxWidth:14,
    symbol:i?'diamond':'circle',symbolSize:i?9:6,lineStyle:{width:2,type:i?'dashed':'solid'},
    step:kind==='line'&&unit==='Stunden'?'end':false,connectNulls:false,
    label:{show:bars&&!small,position:'right',fontSize:10,color:ink,formatter:p=>format(p.value)}
  }))
  return {
   height:bars?rows.length*(small?49:42)+(multiple?86:46):small?265:300,
   legend:{show:multiple,top:2,left:0,itemWidth:12,itemHeight:9,textStyle:{fontSize:11,color:ink}},
   grid:{left:bars?(small?114:166):log?50:43,right:bars?(small?14:62):28,top:multiple?46:15,bottom:29},
   xAxis:bars?value:category,yAxis:bars?category:value,
   tooltip:{trigger:'axis',axisPointer:{type:bars?'shadow':'line'},formatter:ps=>{
    const row=rows[ps[0]?.dataIndex]
    return row?[row[0],...row.slice(1).map((v,i)=>head[i+1]+'  '+format(v)+' '+unit)].join('\n'):''
   }},series
  }
 }
}
async function loadResearch(){
 const root=$('#research')
 try{
  const response=await fetch('/research')
  if(!response.ok)throw Error()
  const feed=await response.json()
  await document.fonts.load('11px Inter').catch(()=>{})
  if(!feed.groups)return
  const asOf=date(feed.checked)
  for(const [id,[title,source,url,citation]] of Object.entries(researchSources)){
   const cards=feed.groups[id]
   if(!cards?.length)continue
   const section=document.createElement('section')
   section.id=id
   section.className='source-panel'
   section.innerHTML='<h2>'+title+'<small>'+source+'</small></h2><div class="grid"></div>'
   root.append(section)
   const grid=section.querySelector('.grid')
   const nav=sideNav.querySelector('a[href="#'+id+'"]')
   nav.hidden=false
   const refs=[[citation],[url],['Eigene Auswertung, geprüft am '+asOf]]
   let footer='<a href="'+url+'">'+citation+'</a> / Eigene Auswertung / Abruf '+asOf
   if(id==='konzerne'){
    for(const [company,cik] of [['Microsoft','0000789019'],['NVIDIA','0001045810']]){
     const link='https://data.sec.gov/api/xbrl/companyfacts/CIK'+cik+'.json'
     footer+=' / <a href="'+link+'">'+company+'</a>'
     refs.push([company,link])
    }
   }
   if(id==='agenten'||id==='training')footer+=' / <a href="https://creativecommons.org/licenses/by/4.0/">Lizenz</a>'
   cards.forEach((card,i)=>{
    const {head,rows,unit,note}=card
    chart(esc(card.title),footer,null,()=>({
     sub:unit,head,rows,credit:refs,option:researchOption(card),html:'<small>'+esc(note)+'</small>'
    }),grid)
    const article=grid.lastElementChild
    article.id=id+'-'+(i+1)
    if(i===cards.length-1&&cards.length%2)article.classList.add('wide')
   })
  }
  scheduleHighlight()
 }catch{
  root.textContent='Die zusätzlichen Marktdaten sind vorübergehend nicht verfügbar.'
  for(const id of Object.keys(researchSources))sideNav.querySelector('a[href="#'+id+'"]').hidden=true
 }
}
