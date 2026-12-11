const $=q=>document.querySelector(q)
const paths={reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',sound:'M3 9h4l5-4v14l-5-4H3z M16 9q3 3 0 6M19 6q6 6 0 12',mute:'M3 9h4l5-4v14l-5-4H3z M16 10l5 5m0-5-5 5',guide:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.1',hidden:'M3 3l18 18M9 5q7-2 13 7l-3 4M6 6l-4 6q6 9 15 6M10 10a3 3 0 0 0 4 4',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',check:'M4 12l5 5L20 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',split:'M12 21v-6Q12 10 5 9V3M12 15Q12 10 19 9V3M2 6l3-3 3 3M16 6l3-3 3 3',undo:'M4 10h10q7 0 7 9M9 5l-5 5 5 5',bad:'M5 5l14 14M19 5 5 19',book:'M5 3h14v18l-7-5-7 5z'}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
for(const [id,title] of [['guide','How to play'],['reset','Reset'],['undo','Undo'],['sound','']])$('#'+id).innerHTML=icon(id==='sound'?'mute':id)+(title?'<span>'+title+'</span>':'')
$('.worlds').innerHTML=['A','B'].map(a=>`<article>
 <div class="top"><div class="universe">Universe ${a}</div><div class="status"></div></div>
 <div class="plot">${hotel(a)}</div><div class="readout"></div>
</article>`).join('')
let audio,enabled=false,historyStack=[]
function ping(f){if(!enabled)return;audio??=new AudioContext();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=f;g.gain.value=.07;g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.35);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.36)}
$('#sound').onclick=e=>{enabled=!enabled;e.currentTarget.innerHTML=icon(enabled?'sound':'mute');e.currentTarget.setAttribute('aria-pressed',enabled);ping(750)}
$('#guide').onclick=()=>$('dialog').showModal()
$('dialog button').onclick=()=>$('dialog').close()
function reset(){let a=Number(Math.random()<.5);historyStack=[{rooms:[a,1-a],event:'Booking requested · $180 per room · Both responses timed out',time:5}];render()}
const moves={retry:['reset','Retry booking'],assume:['check','Assume success'],wait:['clock','Wait 30s'],verify:['search','Check status'],fix:['book','Book missing room'],finish:['check','Finish as is'],again:['reset','Try again']}
function act(k){
 if(k==='again')return reset()
 const s=structuredClone(historyStack.at(-1));s.time+=k==='wait'?30:1
 s.event=moves[k][1]+' · '
 if(k==='wait'){s.wait=true;s.event+='No further response'}
 if(k==='verify'){s.seen=true;s.event+='Hotel records returned'}
 if(k==='retry'||k==='fix'){s.rooms=s.rooms.map(n=>n+Number(k==='retry'||!n));s.event+=k==='fix'?'Reserved only where needed':'New room charged in both worlds'}
 if(!['verify','wait'].includes(k)){s.end=true;s.seen=true;s.event+=' · A: '+s.rooms[0]+' room(s), B: '+s.rooms[1]+' room(s)'}
 historyStack.push(s);render();ping(s.end?s.rooms.every(n=>n===1)?880:190:510)
}
function render(){
 const s=historyStack.at(-1),win=s.rooms.every(n=>n===1)
 const time=[Math.floor(s.time/60),s.time%60].map(n=>String(n).padStart(2,'0')).join(':')
 $('#elapsed').textContent=time
 document.querySelectorAll('article').forEach((el,i)=>{
 const n=s.rooms[i],known=s.seen,ok=n===1
 const state=known?String(n):'hidden'
 const prev=el.dataset.state
 const plot=el.querySelector('.plot')
 el.classList.remove('changed')
 plot.classList.remove('scan')
 void el.offsetWidth
 if(prev!==undefined){
   if(prev!==state)plot.classList.add('scan')
   if(prev!==state||!known)el.classList.add('changed')
 }
 el.dataset.state=state
 el.querySelector('.status').innerHTML=known?n+' room'+(ok?'':'s'):icon('hidden')+'State hidden'
 const title=known?['No reservation','Room confirmed','Double booking'][n]:s.wait?'Still no response':'Request timed out'
 const info=known?'$'+180*n+' charged · '+(ok?'Goal met':n?'$180 extra':'Room needed'):'POST /book · '+s.time+'s'
 el.querySelector('.readout').innerHTML=icon(known?ok?'check':'bad':'clock')+'<strong>'+title+'</strong><small>'+info+'</small>'
 })
 $('#question').textContent=s.end?win?'Both worlds solved':'Only one world solved':s.seen?'Hotel records retrieved':s.wait?'Still waiting. What next?':'Choose an action'
 $('#hint').textContent=s.end?(win?'You checked the records and booked only where needed.':s.rooms.includes(2)?'Retrying booked a second room where the first request succeeded.':'The timeout hid a failed booking. One guest has nowhere to stay.')+' '+s.time+'s elapsed.':s.seen?'Use the hotel records to reserve only where a room is missing.':'Your decision applies to both universes.'
 $('#undo').hidden=historyStack.length===1
 $('.actions').replaceChildren()
 const list=s.end?['again']:s.seen?['fix','retry','finish']:['retry','assume','wait','verify']
 list.forEach((k,i)=>{const btn=document.createElement('button'),[ic,label]=moves[k];btn.innerHTML=icon(ic)+label+'<kbd>'+(i+1)+'</kbd>';btn.onclick=()=>act(k);if(k==='again'||k==='fix'||k==='verify')btn.className='primary';$('.actions').append(btn)})
 $('summary').textContent='Event log ('+historyStack.length+')'
 $('ol').replaceChildren(...historyStack.map(s=>{let l=document.createElement('li');l.textContent=s.time+'s · '+s.event;return l}))
}
$('#undo').onclick=()=>{if(historyStack.length>1)historyStack.pop();render()}
$('#reset').onclick=reset
onkeydown=e=>{if(!e.repeat&&!$('dialog').open&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&/^[1-4]$/.test(e.key))$('.actions').children[e.key-1]?.click()}
reset()
