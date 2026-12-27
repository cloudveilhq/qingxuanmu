const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const skins=require('../src/bookmark-skins');
test('only the registered default is selectable; valid old selections migrate without changing motion/audio',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bookmark-one-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const nativeImage=require('./bookmark-skin-fixture')(root),registryFile=path.join(root,'skins.json'),manifestFile=path.join(root,'demo/skin.json');
 const registry=JSON.parse(fs.readFileSync(registryFile));registry.skins.push({id:'other',manifest:'other.json'});fs.writeFileSync(registryFile,JSON.stringify(registry));
 fs.writeFileSync(path.join(root,'other.json'),JSON.stringify({...JSON.parse(fs.readFileSync(manifestFile)),id:'other',layers:[]}));
 const file=path.join(root,'settings.json'),audio={enabled:false,volume:.27,hoverEnabled:false};fs.writeFileSync(file,JSON.stringify({version:1,skinId:'other',motionEnabled:false,audio}));
 const manager=skins.createSkinManager({root,file,nativeImage});assert.equal(manager.get().id,'demo');assert.deepEqual(manager.list().map(s=>s.id),['demo']);assert.equal(manager.get().motionEnabled,false);assert.deepEqual(manager.audio,audio);
 assert.deepEqual(JSON.parse(fs.readFileSync(file)),{version:1,skinId:'demo',motionEnabled:false,audio});assert.throws(()=>manager.select('other'));assert.equal(skins.registry(root).skins.length,2);assert(fs.existsSync(path.join(root,'other.json')));
 const again=skins.createSkinManager({root,file,nativeImage});assert.equal(again.get().id,'demo');assert.deepEqual(again.audio,audio);
});
test('failed automatic skin preference write reports the failure and keeps the saved bytes',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bookmark-one-failure-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const nativeImage=require('./bookmark-skin-fixture')(root);
 const registryFile=path.join(root,'skins.json'),registry=JSON.parse(fs.readFileSync(registryFile));registry.skins.push({id:'other',manifest:'unused.json'});fs.writeFileSync(registryFile,JSON.stringify(registry));
 const file=path.join(root,'settings.json');fs.writeFileSync(file,JSON.stringify({version:1,skinId:'other'}));const bytes=fs.readFileSync(file),errors=[];fs.mkdirSync(file+'.tmp');
 const manager=skins.createSkinManager({root,file,nativeImage,onError:error=>errors.push(error)});assert.equal(manager.get().id,'demo');assert.equal(errors.length,1);assert(fs.readFileSync(file).equals(bytes));
});
test('registered manifests resolve locally and malformed IDs or paths cannot escape the skin folder',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bookmark-skins-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.writeFileSync(path.join(root,'skins.json'),JSON.stringify({schemaVersion:1,defaultSkin:'demo',skins:[{id:'demo',manifest:'demo/skin.json'}]}));
 assert.equal(skins.registry(root).defaultSkin,'demo');assert.throws(()=>skins.loadSkin(root,'../outside',{}));
 fs.writeFileSync(path.join(root,'skins.json'),JSON.stringify({schemaVersion:1,defaultSkin:'demo',skins:[{id:'demo',manifest:'../outside.json'}]}));assert.throws(()=>skins.loadSkin(root,'demo',{}));
});
test('alpha regions cover thin visible pixels with a small fringe while leaving remote transparent pixels open',()=>{
 const bitmap=Buffer.alloc(20*20*4);bitmap[(10*20+10)*4+3]=1;
 const regions=skins.regionsFor([{bitmap,width:20,height:20,offsetX:0,offsetY:0}],{width:10,height:10},.5),hit=(x,y)=>regions.some(r=>x>=r.x&&x<r.x+r.width&&y>=r.y&&y<r.y+r.height);
 assert(hit(5,5));assert(hit(4,5));assert(!hit(0,0));assert(!hit(9,9));assert.throws(()=>skins.regionsFor([{bitmap:Buffer.alloc(1600),width:20,height:20,offsetX:0,offsetY:0}],{width:10,height:10},.5));
});
test('missing selection uses the registered default, preserves the saved evidence and rejects removed skins',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bookmark-fallback-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const nativeImage=require('./bookmark-skin-fixture')(root),file=path.join(root,'preference.json');fs.writeFileSync(file,JSON.stringify({version:1,skinId:'missing'}));const bytes=fs.readFileSync(file),errors=[],manager=skins.createSkinManager({root,file,nativeImage,onError:e=>errors.push(e.message)});
 assert.equal(manager.get().id,'demo');assert.equal(manager.requestedId,'demo');assert(fs.readFileSync(file).equals(bytes));assert.equal(errors.length,1);assert.throws(()=>manager.select('unknown'));assert.throws(()=>manager.select('classic'));assert(fs.readFileSync(file).equals(bytes));manager.select('demo');assert.equal(JSON.parse(fs.readFileSync(file)).skinId,'demo');
});
