const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const fs = require('node:fs')
const fixtures = require('../example.json')
function dashboard(){
 const cards=[]
 const context={
  MutationObserver:class {observe(){}},
  document:{getElementById:()=>({classList:{add(){}}}),fonts:{ready:Promise.resolve()}},
  section(){}, $:()=>({classList:{add(){}}}), date:String,esc:String,
  chart(title,source,options,make){cards.push({title,make})}
 }
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/charts.js'),'utf8'),context)
 return {context,cards}
}
test('Percentage points preserve zero, declines and missing observations',()=>{
 const {context:{annualChange}}=dashboard()
 assert.equal(annualChange(36.9,26),10.9)
 assert.equal(annualChange(0,2.25),-2.25)
 for(const absent of [undefined,null,NaN])assert.equal(annualChange(1,absent),null)
})
test('Non-consecutive surveys cannot yield an annual comparison',()=>{
 const {context,cards}=dashboard()
 context.euroChange(['2026','2024'])
 assert.equal(cards.length,0)
})
test('Both platform charts expose matching columns for the supplied sample',()=>{
 const {context,cards}=dashboard()
 context.sourceCharts(fixtures)
 for(const pattern of [/Anfragen, Tokens/,/Welche Themen/]){
  const data=cards.find(c=>pattern.test(c.title)).make(0)
  assert.equal(data.head.length,4)
  assert.ok(data.rows.length>1)
  assert.ok(data.rows.every(row=>row.length===data.head.length))
  const options=data.option({small:true})
  assert.equal(options.series.length,3)
  assert.ok(options.series.every(s=>s.data.length===data.rows.length))
 }
})
