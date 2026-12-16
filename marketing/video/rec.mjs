import { chromium } from 'playwright';
const dir=process.cwd();
const b=await chromium.launch({channel:'chrome'});
const ctx=await b.newContext({viewport:{width:1280,height:720},recordVideo:{dir:dir+'/raw',size:{width:1280,height:720}}});
const p=await ctx.newPage();
const w=ms=>p.waitForTimeout(ms);
await p.goto('file://'+dir+'/title.html'); await w(4000);
await p.goto('file://'+dir+'/player.html'); await p.waitForFunction(()=>document.title==='done',null,{timeout:180000});
await p.goto('https://checkin-pilot.vercel.app/',{waitUntil:'networkidle'}); await w(2500);
const stops=await p.evaluate(()=>['#how','.how','section:nth-of-type(2)','section:nth-of-type(3)','#pricing','section:nth-of-type(5)'].map(q=>{const e=document.querySelector(q);return e?e.getBoundingClientRect().top+scrollY-60:null}).filter(v=>v!==null));
const uniq=[...new Set(stops.map(Math.round))].sort((a,b)=>a-b).slice(0,4);
for(const y of uniq){await p.evaluate(v=>window.scrollTo({top:v,behavior:'smooth'}),y);await w(2600);}
await w(1500);
await p.goto('file://'+dir+'/end.html'); await w(3500);
await ctx.close(); await b.close();
