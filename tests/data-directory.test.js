const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {dataPaths,migrateDataDirectory}=require('../src/data-directory');
function fixture(t,packaged=false){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-migration-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 return {root,...dataPaths({packaged,project:root,appData:path.join(root,'appdata')})};
}
for(const packaged of [false,true])test('copies '+(packaged?'packaged':'development')+' data once with exact bytes and preserves the source',t=>{
 const f=fixture(t,packaged),bytes=Buffer.from([0,1,2,255]);fs.mkdirSync(path.join(f.source,'desktop-tags'),{recursive:true});fs.writeFileSync(path.join(f.source,'sticky-note.json'),'synthetic notes');fs.writeFileSync(path.join(f.source,'desktop-tags','sample.png'),bytes);
 assert.equal(migrateDataDirectory(f),true);assert.equal(fs.readFileSync(path.join(f.target,'sticky-note.json'),'utf8'),'synthetic notes');assert.deepEqual(fs.readFileSync(path.join(f.target,'desktop-tags','sample.png')),bytes);assert.deepEqual(fs.readFileSync(path.join(f.source,'desktop-tags','sample.png')),bytes);
 const marker=path.join(f.target,'.qingxuanmu-migration-complete.json'),before=fs.readFileSync(marker);assert.equal(JSON.parse(before).version,1);
 fs.writeFileSync(path.join(f.source,'sticky-note.json'),'later legacy change');assert.equal(migrateDataDirectory(f),false);assert.equal(fs.readFileSync(path.join(f.target,'sticky-note.json'),'utf8'),'synthetic notes');assert.deepEqual(fs.readFileSync(marker),before);
});
test('an existing destination is never overwritten, even without a marker',t=>{
 const f=fixture(t);fs.mkdirSync(f.target);fs.mkdirSync(f.source);fs.writeFileSync(path.join(f.target,'keep.json'),'current');fs.writeFileSync(path.join(f.source,'keep.json'),'old');assert.equal(migrateDataDirectory(f),false);assert.equal(fs.readFileSync(path.join(f.target,'keep.json'),'utf8'),'current');
});
test('a missing source does not create a destination',t=>{const f=fixture(t);assert.equal(migrateDataDirectory(f),false);assert(!fs.existsSync(f.target));});
test('an explicit data path bypasses every legacy filesystem probe',t=>{
 const f=fixture(t),paths=dataPaths({packaged:true,project:f.root,appData:f.root,explicit:path.join(f.root,'isolated')});assert.equal(paths.source,null);assert.equal(migrateDataDirectory(paths,{existsSync(){assert.fail('explicit path probed legacy data');}}),false);
});
for(const operation of ['cpSync','writeFileSync','renameSync'])test(operation+' failure keeps old data and partial evidence without installing a destination',t=>{
 const f=fixture(t);fs.mkdirSync(f.source);fs.writeFileSync(path.join(f.source,'keep.json'),'original');const io={...fs,[operation](){throw Error('simulated disk failure');}};
 assert.throws(()=>migrateDataDirectory(f,io),/数据迁移未完成.*simulated disk failure/);assert(!fs.existsSync(f.target));assert.equal(fs.readFileSync(path.join(f.source,'keep.json'),'utf8'),'original');assert.equal(fs.readdirSync(f.root).filter(name=>name.startsWith('qingxuanmu-data.migration-')).length,1);
});
