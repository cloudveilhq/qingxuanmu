require('./smoke-timeout.cjs').install();
// Launch the actual packaged EXE, never the developer entry point or real notes.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),net=require('node:net'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const release=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../out/latest-portable.json'))),root=path.join(release.appDir,'resources/app'),output=path.join(release.work,'verification');fs.mkdirSync(output,{recursive:true});
const data=fs.mkdtempSync(path.join(os.tmpdir(),'qingxuanmu-portable-')),delay=ms=>new Promise(r=>setTimeout(r,ms));let child,ws,mainWs,mainCommand,log='',phase='initial';
const fixture={version:4,activeId:'release',canvases:[{id:'release',title:'发布包隔离验证',blocks:[{id:'release-text',text:'免安装成品验证 中文 Hello',x:40,y:40,width:260,fontSize:22,color:'#e4f8ff'}],shapes:[{id:'release-box',type:'rect',x:30,y:30,width:300,height:160,color:'#66ddee',fill:'none',strokeWidth:2}],view:{x:0,y:0,zoom:1}}]};
require('../src/note-store').saveNote(path.join(data,'sticky-note.json'),fixture);
fs.writeFileSync(path.join(data,'shortcuts.json'),JSON.stringify({...require('../src/shortcut-model').defaults(),global:{note:''}}));
async function until(fn,label){for(let i=0;i<500;i++){const result=await fn();if(result)return result;if(child?.exitCode!==null&&child?.exitCode!==undefined)throw Error('程序提前退出：'+log);await delay(30);}throw Error(label+' timeout');}
async function launch(){
 const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;await new Promise(r=>server.close(r));
 const inspector=net.createServer();await new Promise(r=>inspector.listen(0,'127.0.0.1',r));const mainPort=inspector.address().port;await new Promise(r=>inspector.close(r));
 const env={...process.env,CANVAS_DATA_DIR:data,CANVAS_DISABLE_DESKTOP_WAKE:'1',CANVAS_DISABLE_STARTUP:'1'};delete env.ELECTRON_RUN_AS_NODE;
 child=spawn(path.join(release.appDir,'QingXuanMu.exe'),['--inspect=127.0.0.1:'+mainPort,'--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--mute-audio'],{cwd:os.tmpdir(),env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 child.stdout.on('data',b=>log+=b);child.stderr.on('data',b=>log+=b);child.on('error',e=>log+=e.stack);
 const mainTarget=await until(async()=>{try{return (await(await fetch('http://127.0.0.1:'+mainPort+'/json/list')).json())[0];}catch{return null;}},'main inspector');
 mainWs=new WebSocket(mainTarget.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{mainWs.onopen=resolve;mainWs.onerror=reject;});let mainSeq=0;const mainPending=new Map();mainWs.onmessage=e=>{const v=JSON.parse(e.data);if(v.id){mainPending.get(v.id)?.(v);mainPending.delete(v.id);}};
 mainCommand=expression=>new Promise(resolve=>{const id=++mainSeq;mainPending.set(id,resolve);mainWs.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,returnByValue:true}}));});
 await until(async()=>{const packaged=await mainCommand("process.mainModule && process.mainModule.require('electron').app.isPackaged");return packaged.result?.result?.value===true;},'packaged main ready');
 const target=await until(async()=>{try{return (await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.url.endsWith('/note.html'));}catch{return null;}},'packaged page');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const pending=new Map();ws.onmessage=e=>{const v=JSON.parse(e.data);if(v.id){const p=pending.get(v.id);pending.delete(v.id);if(v.error)p.reject(Error(JSON.stringify(v.error)));else p.resolve(v.result);}};
 const command=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const result=await command('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
 await until(()=>run("typeof ready!=='undefined'&&ready&&!locked"),'editor ready');return {command,run};
}
async function quit(client){const exited=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('正常退出超时，保留测试现场：'+data)),15000);child.once('exit',code=>{clearTimeout(timer);assert.equal(code,0);resolve();});});await mainCommand("process.mainModule.require('electron').app.quit()");mainWs.close();await exited;ws.close();}
async function main(){
 let client=await launch(),{run}=client;
 assert((await run('location.href')).includes('/resources/app/src/note.html'));assert.equal(await run('blocks[0].text'),fixture.canvases[0].blocks[0].text);
 const skins=await run("window.noteApi.bookmarkSkin('list')");assert.equal(skins.length,16);assert(skins.every(s=>s.available&&s.preview));
 for(const s of skins){const loaded=await run(`window.noteApi.bookmarkSkin('load',${JSON.stringify(s.id)})`);assert.equal(loaded.layers.length,3);assert.equal(loaded.soundErrors.length,0);assert.equal(typeof loaded.sounds,'object');}
 await run("window.noteApi.bookmarkSkin('select','14-bell')");
 await run("window.noteApi.bookmarkSkin('audio',{enabled:true,volume:0.31,hoverEnabled:false})");
 await run("window.noteApi.windowDrag('collapse')");await until(()=>run('NoteBookmark.compact&&!NoteBookmark.recovering'),'collapse');
 await run("window.noteApi.windowDrag('expand')");await until(()=>run('!NoteBookmark.compact&&!NoteBookmark.recovering'),'expand');
 const desktop=await run("window.noteApi.desktop('toggle',true)");assert.equal(desktop.enabled,true);assert.equal(desktop.error,'');await run("window.noteApi.desktop('toggle',false)");
 // Redirect only this isolated process's native save dialog; invoke real export IPC.
 for(const format of ['png','docx','md']){
  const file=path.join(output,'实际导出.'+format);
  const patched=await mainCommand(`process.mainModule.require('electron').dialog.showSaveDialog=async()=>({canceled:false,filePath:${JSON.stringify(file)}});true`);assert.equal(patched.result.result.value,true);
  const result=await run(`window.noteApi.${format==='png'?'exportPNG':'exportDocument'}({...NotePNG.capture(),options:{format:${JSON.stringify(format)},range:'all',scale:1}})`);assert.equal(result.saved,true);assert(fs.statSync(file).size>100);
 }
 await run("blocks[0].text='成品正常退出保存 中文 Hello';holders.get(blocks[0].id).querySelector('.rich-text').textContent=blocks[0].text;changed();flush()");
 const picture=await client.command('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(output,'成品隔离画布.png'),Buffer.from(picture.data,'base64'));
 await quit(client);
 assert.equal(require('../src/note-store').loadNote(path.join(data,'sticky-note.json')).canvases[0].blocks[0].text,'成品正常退出保存 中文 Hello');
 phase='restore';client=await launch();run=client.run;assert.equal(await run('blocks[0].text'),'成品正常退出保存 中文 Hello');
 const skin=await run("window.noteApi.bookmarkSkin('get')");assert.equal(skin.id,'14-bell');assert.equal(skin.audio.volume,.31);assert.equal(skin.audio.hoverEnabled,false);await quit(client);
 // The bundled document dependency tree must work outside the developer folder.
 const docx=require(path.join(root,'node_modules/docx/dist/index.cjs'));const buffer=await docx.Packer.toBuffer(new docx.Document({sections:[{children:[new docx.Paragraph('成品中文文档导出')]}]}));assert(buffer.length>1000);fs.writeFileSync(path.join(output,'成品依赖检查.docx'),buffer);
 const report={passed:true,appDir:release.appDir,isolatedData:data,actualPackagedExe:true,workingDirectoryOutsideProject:true,startAndRestore:true,saveAndGracefulQuit:true,skins:16,skinAudioResources:48,bookmarkCollapseExpand:true,desktopHelperStarted:true,desktopNotesShown:false,exportsViaRealIpc:['png','docx','md'],docxRuntimeDependency:true,nativeSaveDialogRedirectedToTestFolder:true,cleanMachineTested:false};
 fs.writeFileSync(path.join(output,'results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}
const watchdog=setTimeout(()=>{console.error('测试超时；现场保留：'+data);process.exitCode=1;ws?.close();child?.stdin?.end();},90000);watchdog.unref();
main().catch(async error=>{console.error(phase,error);fs.writeFileSync(path.join(output,'failure.log'),error.stack+'\n'+log);process.exitCode=1;ws?.close();if(mainWs?.readyState===1){await mainCommand("process.mainModule.require('electron').app.quit()");mainWs.close();}}).finally(()=>{fs.writeFileSync(path.join(output,'app.log'),log);clearTimeout(watchdog);});
