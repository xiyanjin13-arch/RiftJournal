// Test the shipped frontend functions in one shared JS context, without creating a webview.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const web = path.resolve(__dirname, '../build/web');
const read = f => fs.readFileSync(path.join(web, f), 'utf8');
const memory = new Map();
const ctx = vm.createContext({
  window: {}, document: {}, assert,
  catalog: JSON.parse(read('catalog.json')),
  rules: JSON.parse(read('rules.json')),
  localStorage: {getItem:key=>memory.get(key), setItem:(k,v)=>memory.set(k,v)}
});
for (const file of ['core','loadout','statistics','research','intake','scope','sequence']) {
  vm.runInContext(read(file+'.js'), ctx, {filename:file+'.js'});
}
vm.runInContext(`
CAT=catalog; RULES=rules;
loadProfile();
assert.equal(focusedHero(),'');
const r={champ:'103',mode:'单双排位',role:'中路',included:true,result:'win',
  k:8,d:1,a:2,items:[],runes:[],buildSource:'manual',build:[{id:'6657'},{id:'6616'}]};
state.all=[r,{...r,role:'辅助'},{...r,mode:'匹配'},{...r,included:false},{...r,result:'remake'},
  {...r,champ:'64'},{...r,role:''}];
assert.equal(focusedHero(),'103');
assert.equal(included().length,3);
prefs().lanes['103']='中路';
prefs().pins=['103','64'];
writeProfile(); loadProfile();
assert.equal(roleDefault('103'),'中路');
assert.equal(included().length,2);
assert.equal(state.all.at(-1).role,'');
prefs().mode='全部模式';assert.equal(included().length,3);
state.focusLane='any';assert.equal(included().length,4);
const sequence=(...ids)=>({...r,build:ids.map(id=>({id}))});
const check=row=>pairDirection(row,'6657','6616');
assert.equal(check(sequence('6657','3109','6616','6657')),'ab');
assert.equal(check(sequence('6616','6657')),'ba');
assert.equal(check({...r,buildSource:'image'}),'');
assert.equal(check({...r,buildSource:'partial'}),'');
assert.equal(check({...r,build:[],items:['6657','6616']}),'');
assert.equal(check({...r,build:r.build.map(x=>({...x,at:5000}))}),'');
assert.equal(completeness(r).order,false);
assert.equal(completeness({...r,buildSource:'image'}).order,true);
assert.equal(groupKeys(r,'pairOrder').length,1);
assert.equal(groupKeys({...r,buildSource:'image'},'pairOrder').length,0);
assert.equal(groupKeys({...r,shards:['5007','5010','']},'shardAll').length,0);
assert.equal(groupKeys({...r,shards:['5007','5010','5001']},'shardAll').length,1);
for(const id of Object.keys(CAT.champions)){
 state.hero=id; state.all=[{...r,champ:id}];assert.equal(included().length,1);
}
`,ctx);
console.log('PASS: champion scope, filters, persistence, order evidence and shards');
