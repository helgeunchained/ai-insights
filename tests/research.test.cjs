const test=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const flow=require('../research/workflow.json')
const gate=flow.nodes.find(n=>n.type==='n8n-nodes-base.code').parameters.jsCode
const run=new (Object.getPrototypeOf(async()=>{}).constructor)(gate)
const evaluate=feed=>run.call({helpers:{getBinaryDataBuffer:async()=>Buffer.from(JSON.stringify(feed))}})
function sample(){
 const groups={agenten:3,training:4,konzerne:4,usa:4,europa:3}
 return Object.fromEntries(Object.entries(groups).map(([k,n])=>[k,Array.from({length:n},()=>({
  title:'Test',head:['Jahr','Anteil'],rows:[['2024',0],['2025',10]],unit:'%',kind:'line',note:'Test'
 }))]))
}
test('n8n workflow matches the reviewed gate and returns only approved fields',async()=>{
 assert.equal(gate,fs.readFileSync(require.resolve('../research/gate.js'),'utf8'))
 const data=sample()
 data.agenten[0].extra='drop'
 const [result]=await evaluate(data)
 assert.deepEqual(result.json.published,sample())
})
test('Incomplete sets, invalid percentages, inconsistent intervals and log zero fail',async()=>{
 for(const bad of [{rows:[]},{rows:[['x',110],['y',12]]},{kind:'log'},
  {kind:'interval',head:['x','y','lower','upper'],rows:[['x',1,2,3],['y',2,1,3]]}]){
  const data=sample()
  Object.assign(data.agenten[0],bad)
  await assert.rejects(evaluate(data))
 }
 const data=sample()
 data.usa.pop()
 await assert.rejects(evaluate(data))
})
test('Missing points remain missing and the interval starts at its lower bound',()=>{
 const ctx={}
 vm.runInNewContext(fs.readFileSync(require.resolve('../assets/research.js'),'utf8'),ctx)
 const plot=data=>ctx.researchOption(data)({palette:['blue'],small:true})
 const trend=sample().europa[0]
 trend.rows[0][1]=null
 assert.equal(plot(trend).series[0].data[0],null)
 assert.equal(plot(trend).series[0].connectNulls,false)
 const range=plot({kind:'interval',rows:[['Model',12,8,19]],head:['Model','Estimate','Low','High']})
 assert.equal(range.series[0].data[0],8)
 assert.equal(range.series[1].data[0],11)
 assert.equal(range.series[2].data[0][0],12)
})
