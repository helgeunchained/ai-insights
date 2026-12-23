const feed=JSON.parse((await this.helpers.getBinaryDataBuffer(0,'data')).toString())
const groups={agenten:3,training:4,konzerne:4,usa:4,europa:3}
const accepted={}
for (const [key,count] of Object.entries(groups)){
 const cards=feed[key]
 if(!Array.isArray(cards)||cards.length!==count)throw Error(key+' count')
 accepted[key]=cards.map(({title,unit,kind,head,rows,note})=>{
  const strings=[title,unit,note,...head]
  if(!['bar','line','interval','log'].includes(kind)||head.length<2||head.length>4||
     strings.some(v=>typeof v!=='string'||!v.trim()||v.length>600))throw Error(key+' labels')
  if(!Array.isArray(rows)||rows.length<2||rows.length>300)throw Error(key+' rows')
  for(const row of rows){
   if(row.length!==head.length||typeof row[0]!=='string'||!row[0].length||row[0].length>200)throw Error(title+' dimensions')
   for(const v of row.slice(1)){
    if(v===null&&kind==='line')continue
    if(!Number.isFinite(v)||(kind==='log'&&v<=0)||(unit==='%'&&key!=='konzerne'&&(v<0||v>100)))throw Error(title+' value')
   }
   if(kind==='interval'&&!(row[2]<=row[1]&&row[1]<=row[3]))throw Error(title+' range')
  }
  for(let i=1;i<head.length;i++)if(!rows.some(r=>Number.isFinite(r[i])))throw Error(title+' empty column')
  return {title,unit,kind,head,rows,note}
 })
}
return [{json:{published:accepted}}]
