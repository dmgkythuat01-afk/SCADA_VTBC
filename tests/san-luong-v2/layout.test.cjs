const test=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');const os=require('node:os');const {spawn}=require('node:child_process');
const chrome=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(p=>fs.existsSync(p));
test('entry and date-filter controls stay inside their grid cells without overlapping', {skip:!chrome,timeout:60000},async()=>{
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'dmg-v2-layout-'));
 const child=spawn(chrome,['--headless=new','--no-first-run','--no-default-browser-check','--disable-gpu','--remote-debugging-port=0',`--user-data-dir=${profile}`,'about:blank'],{windowsHide:true,stdio:'ignore'});
 let socket;try{
 let port;for(let i=0;i<100;i++){try{port=fs.readFileSync(path.join(profile,'DevToolsActivePort'),'utf8').split('\n')[0];break;}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(port,'Headless browser started');
 const tabs=await(await fetch(`http://127.0.0.1:${port}/json/list`)).json();socket=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 let id=0;const pending=new Map();socket.onmessage=e=>{const message=JSON.parse(e.data);if(message.id){const p=pending.get(message.id);pending.delete(message.id);message.error?p.reject(Error(JSON.stringify(message.error))):p.resolve(message.result);}};
 const send=(method,params={})=>new Promise((resolve,reject)=>{const key=++id;pending.set(key,{resolve,reject});socket.send(JSON.stringify({id:key,method,params}));});
 await send('Page.enable');const {frameTree}=await send('Page.getFrameTree');
 const html=fs.readFileSync(path.join(__dirname,'../../QuanLySanLuong_DMG_v2/index.html'),'utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 await send('Page.setDocumentContent',{frameId:frameTree.frame.id,html});
 await send('Runtime.evaluate',{expression:`document.getElementById('loginView').style.display='none';document.getElementById('mainView').classList.remove('hide');document.querySelectorAll('.tabPage,.approvalPane,.leaderFollowPane').forEach(e=>e.classList.remove('hide'));document.querySelectorAll('select').forEach(e=>e.add(new Option('Ca làm việc buổi sáng','test')));document.querySelectorAll('input[type=date]').forEach(e=>e.value='2026-12-10');`});
 const failures=[];
 for(const width of [360,390,430,700,768,1024,1440]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
  const {result}=await send('Runtime.evaluate',{returnByValue:true,expression:`(()=>{const bad=[];for(const grid of document.querySelectorAll('.row,.row3,.materialUnitRow,.leaderDateFilter,.targetFilterGrid')){if(!grid.getBoundingClientRect().height)continue;const controls=[...grid.querySelectorAll('input:not([type=hidden]),select,button')].filter(e=>e.getBoundingClientRect().height);for(const e of controls){const r=e.getBoundingClientRect(),p=e.parentElement.getBoundingClientRect(),g=grid.getBoundingClientRect();if(r.right>g.right+1||r.left<g.left-1)bad.push({id:e.id||e.tagName,problem:'outside grid',width:Math.round(r.width),grid:Math.round(g.width)});if(r.left<p.left-1||r.right>p.right+1)bad.push({id:e.id||e.tagName,problem:'outside cell',width:Math.round(r.width),cell:Math.round(p.width)});}for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){const a=controls[i].getBoundingClientRect(),b=controls[j].getBoundingClientRect();if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)bad.push({ids:[controls[i].id,controls[j].id],problem:'overlap'});}}return bad;})()`});
  if(result.value.length)failures.push({width,issues:result.value});
  if(width===360||width===768){await send('Runtime.evaluate',{expression:"document.getElementById('ngayLamViec').scrollIntoView({block:'center'})"});const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(os.tmpdir(),'dmg-v2-layout-'+width+'.png'),Buffer.from(shot.data,'base64'));}
 }
 console.log('Layout issues:',JSON.stringify(failures));assert.deepEqual(failures,[]);
 }finally{socket?.close();child.kill();}
});
