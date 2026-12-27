// A separate Node watchdog also runs when Electron blocks in a native dialog.
const fs=require('node:fs'),path=require('node:path'),{spawn,spawnSync}=require('node:child_process');
function timeoutMs(value=process.env.SMOKE_TIMEOUT_MS){
 const ms=value===undefined?90000:Number(value);
 if(!Number.isSafeInteger(ms)||ms<=0||ms>2147483647)throw Error('SMOKE_TIMEOUT_MS must be a positive integer <= 2147483647');
 return ms;
}
function killTree(pid){
 if(process.platform==='win32'){
  const result=spawnSync('taskkill',['/PID',String(pid),'/T','/F'],{windowsHide:true,encoding:'utf8',timeout:10000});
  if(result.status===0)return;
  console.error('Smoke process-tree cleanup failed:',result.error?.message||result.stderr);
 }
 try{process.kill(pid,'SIGKILL');}catch(error){if(error.code!=='ESRCH')throw error;}
}
function install(){
 const timeout=timeoutMs(),root=path.resolve(__dirname,'..','tmp');fs.mkdirSync(root,{recursive:true});
 const isolated=fs.mkdtempSync(path.join(root,'smoke-'));
 process.env.CANVAS_DATA_DIR||=path.join(isolated,'data');
 process.env.ACHE_TEST_OUTPUT||=path.join(isolated,'output');
 fs.mkdirSync(process.env.CANVAS_DATA_DIR,{recursive:true});fs.mkdirSync(process.env.ACHE_TEST_OUTPUT,{recursive:true});
 const watcher=spawn(process.execPath,[__filename,String(process.pid),String(timeout),path.basename(process.argv[1]),process.env.ACHE_TEST_OUTPUT],{env:{...process.env,ELECTRON_RUN_AS_NODE:'1'},windowsHide:true,stdio:['ignore','inherit','inherit','ipc']});
 watcher.on('error',error=>{console.error('Smoke watchdog failed to start:',error);process.exit(1);});
 watcher.on('exit',code=>{if(code!==0){console.error('Smoke watchdog exited unexpectedly:',code);process.exit(1);}});
 watcher.unref();watcher.channel.unref();
 return {timeout};
}
if(require.main===module){
 const [pid,ms,label,output]=process.argv.slice(2);
 const timer=setTimeout(()=>{
  const message=`SMOKE TOTAL TIMEOUT: ${label} exceeded ${ms} ms; terminating process tree ${pid}. Evidence: ${output}`;
  console.error(message);try{fs.writeFileSync(path.join(output,'timeout-'+pid+'.log'),message+'\n');}catch(error){console.error('Could not preserve timeout report:',error.message);}
  killTree(Number(pid));process.exit(1);
 },timeoutMs(ms));
 process.on('disconnect',()=>{clearTimeout(timer);process.exit(0);});
}
module.exports={install,timeoutMs,killTree};
