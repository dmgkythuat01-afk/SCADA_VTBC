import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const script=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m=>m[1]).join('\n');
const cases=[
 ['loadProductionRows','productionAllRows','prodFromDate','btnLoadProduction'],
 ['loadKhoanRows','khoanAllRows','khoanFromDate','btnLoadKhoan'],
 ['loadBGDRows','bgdAllRows','bgdFromDate','btnLoadBGD'],
 ['loadNhienLieuRows','nhienLieuAllRows','nlThang','btnLoadNhienLieu'],
 ['loadNhienLieuBGDRows','nhienLieuBGDAllRows','nlBGDThang','btnLoadNhienLieuBGD'],
 ['loadTotalBGDRows','totalBGDAllRows','totalBGDFromDate','btnLoadTotalBGD'],
 ['loadSupportRows','supportAllRows','supportFromDate','btnLoadSupport'],
 ['loadTotalMoneyRows','totalAllRows','totalFromDate','btnLoadTotal']
];
function harness(ready=true){
 const elements=new Map(),calls=[],toasts=[];
 function element(){const children=new Map();return {value:'',disabled:false,dataset:{},innerHTML:'',textContent:'',style:{},classList:{toggle(){}},insertAdjacentHTML(){},querySelector(key){if(!children.has(key))children.set(key,element());return children.get(key);}};}
 const document={getElementById(id){if(!elements.has(id))elements.set(id,element());return elements.get(id);}};
 const google={script:{get run(){const call={};const runner=new Proxy({}, {get(_,key){if(key==='withSuccessHandler')return f=>(call.success=f,runner);if(key==='withFailureHandler')return f=>(call.failure=f,runner);return (...args)=>{call.method=key;call.args=args;calls.push(call);};}});return runner;}}};
 const ctx=vm.createContext({document,google,console,setTimeout(){},clearTimeout(){},recordToast:(...args)=>toasts.push(args)});
 const run=source=>vm.runInContext(source,ctx);
 run(script);run(`currentUser={role:'Admin',username:'test'}; options=${ready?'{}':'null'}; showToast=(...args)=>recordToast(...args);`);
 return {run,document,calls,toasts};
}
for(const [load,state,filter,button] of cases){
 test(`${load}: newest response survives an older success`,()=>{
  const h=harness();h.run(`${load}()`);h.document.getElementById(filter).value='2';h.run(`${load}()`);
  h.calls[1].success({rows:[{marker:'new'}]});h.calls[0].success({rows:[{marker:'old'}]});
  assert.equal(h.run(`${state}[0].marker`),'new');
 });
 test(`${load}: old success cannot finish a pending newer request`,()=>{
  const h=harness();h.run(`${load}();${load}()`);h.calls[0].success({rows:[{marker:'old'}]});
  assert.equal(h.document.getElementById(button).disabled,true);
  assert.equal(h.run(`${state}.length`),0);
  h.calls[1].success({rows:[{marker:'new'}]});assert.equal(h.document.getElementById(button).disabled,false);
 });
 test(`${load}: old error cannot clear or report over new results`,()=>{
  const h=harness();h.run(`${load}();${load}()`);h.calls[1].success({rows:[{marker:'new'}]});const count=h.toasts.length;
  h.calls[0].failure(new Error('stale failure'));
  assert.equal(h.run(`${state}[0].marker`),'new');assert.equal(h.toasts.length,count);
 });
 test(`${load}: current failure releases button and shows error`,()=>{
  const h=harness();h.run(`${load}()`);h.calls[0].failure(new Error('current failure'));
  assert.equal(h.document.getElementById(button).disabled,false);assert.equal(h.toasts.at(-1)[1],'error');
 });
 test(`${load}: does not query before options finish loading`,()=>{
  const h=harness(false);h.run(`${load}()`);assert.equal(h.calls.length,0);
 });
 test(`${load}: response from previous login is ignored`,()=>{
  const h=harness();h.run(`${load}();currentUser={role:'Admin',username:'other'};`);h.calls[0].success({rows:[{marker:'old-session'}]});
  assert.equal(h.run(`${state}.length`),0);
 });
}
const optionResponse={caSanXuatList:['VIM'],statusList:[],defaultFromDate:'2026-12-01',defaultToDate:'2026-12-07'};
test('navigation during configuration waits and loads the selected page with defaults',()=>{
 const h=harness(false);h.run("loadOptions();switchPage('khoan');");assert.equal(h.calls.length,1);
 h.calls[0].success(optionResponse);assert.equal(h.calls.length,2);assert.equal(h.calls[1].method,'getKhoanMoneyRows');assert.equal(h.calls[1].args[1].fromDate,'2026-12-01');
});
test('total BGD navigation loads its data',()=>{
 const h=harness();h.run("switchPage('totalBGD')");assert.equal(h.calls.length,1);assert.equal(h.calls[0].method,'getBGDTotalMoneyRows');
});
test('configuration response from a previous login is ignored',()=>{
 const h=harness(false);h.run("loadOptions();currentUser={role:'Admin',username:'other'};");h.calls[0].success(optionResponse);assert.equal(h.run('options'),null);assert.equal(h.calls.length,1);
});
test('loading separate reports does not invalidate either report',()=>{
 const h=harness();h.run('loadKhoanRows();loadTotalMoneyRows()');h.calls[0].success({rows:[{marker:'khoan'}]});h.calls[1].success({rows:[{marker:'total'}]});assert.equal(h.run('khoanAllRows[0].marker'),'khoan');assert.equal(h.run('totalAllRows[0].marker'),'total');
});
