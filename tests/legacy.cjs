const assert=require('node:assert/strict')
const elements={}
function mock(){return {children:[],click(){this.onclick()},dataset:{},classList:{add(){},remove(){}},style:{setProperty(){}},querySelector:mock,replaceChildren(){this.children=[]},append(el){this.children.push(el)}}}
const panels=[mock(),mock()]
global.document={querySelector:q=>elements[q]??=mock(),querySelectorAll:q=>q==='article'?panels:[],createElement:mock}
global.matchMedia=()=>({matches:true})
global.city=()=>{}
eval(require('fs').readFileSync('web/city.js','utf8')+'\n'+require('fs').readFileSync('web/play.js','utf8')+`
for(const seed of [0,1]){
 Math.random=()=>seed
 reset()
 const state=()=>historyStack.at(-1)
 const initial=state().rooms
 assert.equal(initial[0]+initial[1],1)
 act('retry');assert.deepEqual([...state().rooms].sort(),[1,2])
 $('#undo').onclick();assert.deepEqual(state().rooms,initial)
 act('assume');assert.equal(state().end,true);assert.deepEqual(state().rooms,initial)
 reset();act('wait');assert.equal(state().time,35);assert.ok(!state().seen)
 act('verify');assert.ok(state().seen);act('fix');assert.deepEqual(state().rooms,[1,1])
 $('#undo').onclick();act('finish');assert.deepEqual(state().rooms,initial)
}
assert.equal(hotel('A').replaceAll('hA','hB'),hotel('B'))
const key=n=>onkeydown({key:String(n)})
reset()
assert.deepEqual(panels.map(p=>p.dataset.state),['hidden','hidden'])
key(3)
assert.equal(historyStack.at(-1).time,35)
key(4)
assert.deepEqual(panels.map(p=>p.dataset.state).sort(),['0','1'])
key(1)
assert.deepEqual(panels.map(p=>p.dataset.state),['1','1'])
$('#undo').onclick()
$('#undo').onclick()
assert.deepEqual(panels.map(p=>p.dataset.state),['hidden','hidden'])
key(2)
assert.ok(historyStack.at(-1).end)
key(1)
assert.equal(historyStack.length,1)
key(1)
assert.deepEqual(panels.map(p=>p.dataset.state).sort(),['1','2'])
console.log("Passed starting states, geometry, shortcuts, undo and replay")
`)
