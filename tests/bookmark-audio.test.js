const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {create}=require('../src/bookmark-audio'),skins=require('../src/bookmark-skins');
function setup(){
 let time=0,id=0,created=0;const jobs=new Map(),calls=[];
 const media={src:'',volume:1,paused:true,currentTime:0,duration:.65,play(){this.paused=false;calls.push(this.src);return Promise.resolve();},pause(){this.paused=true;},removeAttribute(){this.src='';},load(){}};
 const player=create({makeAudio:()=>{created++;return media;},now:()=>time,schedule:(fn,ms)=>{const key=++id;jobs.set(key,{fn,at:time+ms});return key;},unschedule:key=>jobs.delete(key)});
 player.configure({sounds:{hover:'hover',expand:'expand',collapse:'collapse'},audio:{enabled:true,hoverEnabled:true,volume:.6}});
 return {player,media,calls,get created(){return created;},async advance(ms){time+=ms;for(const [key,j]of [...jobs])if(j.at<=time){jobs.delete(key);j.fn();}await Promise.resolve();},finish(){media.paused=true;media.onended?.();}};
}
test('hover requires a settled entry, fires once while inside, and has a cross-entry cooldown',async()=>{
 const t=setup();t.player.hover(true);await t.advance(80);t.player.hover(false);await t.advance(100);assert.equal(t.calls.length,0);
 t.player.hover(true);await t.advance(120);assert.deepEqual(t.calls,['hover']);t.finish();
 for(let i=0;i<20;i++)t.player.hover(true);await t.advance(2000);assert.equal(t.calls.length,1);
 t.player.hover(false);t.player.hover(true);await t.advance(120);assert.equal(t.calls.length,2);t.finish();
 t.player.hover(false);t.player.hover(true);await t.advance(120);assert.equal(t.calls.length,2);t.player.dispose();
});
test('one media element is reused; transitions replace hover and duplicate actions are cooled down',async()=>{
 const t=setup();t.player.hover(true);await t.advance(120);assert.equal(t.player.state.playing,'hover');
 assert.equal(await t.player.play('expand'),true);assert.equal(t.player.state.playing,'expand');assert.deepEqual(t.calls,['hover','expand']);
 assert.equal(await t.player.play('expand'),false);await t.player.play('collapse');assert.equal(t.created,1);assert.equal(t.player.state.playing,'collapse');
 t.player.hover(false);t.player.hover(true);await t.advance(1800);assert.equal(t.calls.length,3,'hover must not interrupt a transition');t.player.dispose();
});
test('mute, volume zero and hover-only mute have separate behavior and stop pending/active playback',async()=>{
 const t=setup();t.player.hover(true);t.player.setPreferences({enabled:false,volume:.6,hoverEnabled:true});await t.advance(200);assert.equal(t.created,0);assert.equal(await t.player.play('expand'),false);
 t.player.setPreferences({enabled:true,volume:.23,hoverEnabled:false});t.player.hover(false);t.player.hover(true);await t.advance(200);assert.equal(t.calls.length,0);
 assert.equal(await t.player.play('expand'),true);assert.equal(t.media.volume,.23);
 t.player.setPreferences({enabled:true,volume:0,hoverEnabled:true});assert.equal(t.media.paused,true);assert.equal(await t.player.play('collapse'),false);t.player.dispose();
});
test('switching cancels old playback and pending hover without replaying under a stationary pointer',async()=>{
 const t=setup();t.player.hover(true);t.player.configure({sounds:{hover:'new-hover',expand:'new-expand'},audio:{enabled:true,volume:.4,hoverEnabled:true}});await t.advance(200);assert.equal(t.calls.length,0);
 t.player.hover(true);await t.advance(200);assert.equal(t.calls.length,0);await t.player.play('expand');assert.deepEqual(t.calls,['new-expand']);assert.equal(t.media.volume,.4);t.player.dispose();
});
test('missing and rejected media never reject into window interactions; a newer play survives old rejection',async()=>{
 const t=setup();assert.equal(await t.player.play('unknown'),false);
 let rejectOld;t.media.play=function(){this.paused=false;return this.src==='hover'?new Promise((_,reject)=>rejectOld=reject):Promise.resolve();};
 t.player.hover(true);await t.advance(120);assert.equal(await t.player.play('expand'),true);rejectOld(Error('interrupted'));await Promise.resolve();assert.equal(t.player.state.playing,'expand');
 t.finish();t.media.play=()=>Promise.reject(Error('decoder unavailable'));assert.equal(await t.player.play('collapse'),false);assert.equal(t.player.state.failed,1);t.player.dispose();
});
test('ornament audio defaults, audio persistence and failed-write rollback preserve skin/motion settings',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bookmark-audio-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const nativeImage=require('./bookmark-skin-fixture')(root);const file=path.join(root,'preferences.json');fs.writeFileSync(file,JSON.stringify({version:1,skinId:'demo',motionEnabled:false}));
 const manager=skins.createSkinManager({root,file,nativeImage});assert.deepEqual(manager.audio,{enabled:true,volume:.6,hoverEnabled:true});assert.equal(manager.get().motionEnabled,false);
 manager.setAudioSettings({volume:.23,hoverEnabled:false});manager.select('demo');const restored=skins.createSkinManager({root,file,nativeImage});assert.equal(restored.audio.volume,.23);assert.equal(restored.audio.hoverEnabled,false);assert.equal(restored.get().motionEnabled,false);
 const bytes=fs.readFileSync(file);assert.throws(()=>manager.setAudioSettings({volume:100}));assert.throws(()=>manager.setAudioSettings({enabled:'false'}));assert(fs.readFileSync(file).equals(bytes));
 fs.mkdirSync(file+'.tmp');assert.throws(()=>manager.setAudioSettings({enabled:false}));assert.equal(manager.audio.enabled,true);assert(fs.readFileSync(file).equals(bytes));
});
test('a decoder that neither starts nor rejects times out and cannot hold the player busy',async()=>{
 const t=setup();t.media.play=()=>new Promise(()=>{});const pending=t.player.play('expand');await t.advance(3000);assert.equal(await pending,false);assert.equal(t.player.state.playing,null);assert.equal(t.player.state.failed,1);assert.equal(t.media.paused,true);t.player.dispose();
});
test('bad/missing audio and traversal paths are isolated from the skin artwork loader',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'bookmark-bad-audio-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));fs.writeFileSync(path.join(root,'bad-audio'),'not audio');
 const result=skins.loadSounds(root,{hover:'bad-audio',expand:'missing-audio',collapse:'../outside-audio'});assert.deepEqual(result.sounds,{});assert.deepEqual(result.soundErrors,['hover']);
});

test('skin without audio has no loading errors and playback is a no-op',async()=>{
 const result=skins.loadSounds('',undefined);assert.deepEqual(result,{sounds:{},soundErrors:[]});
 const t=setup();t.player.configure({...result,audio:{enabled:true,volume:.6,hoverEnabled:true}});
 assert.equal(await t.player.play('expand'),false);assert.equal(await t.player.play('collapse'),false);t.player.hover(true);await t.advance(200);assert.equal(t.created,0);assert.equal(t.player.state.failed,0);t.player.dispose();
});
