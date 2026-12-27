const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),output=path.join(root,'out','layout-preview-test-'+Date.now());
fs.mkdirSync(output,{recursive:true});
const env={...process.env,LAYOUT_PREVIEW_OUTPUT:output};delete env.ELECTRON_RUN_AS_NODE;
const stdout=fs.openSync(path.join(output,'stdout.log'),'w'),stderr=fs.openSync(path.join(output,'stderr.log'),'w');
const result=spawnSync(require('electron'),[path.join(__dirname,'layout-preview-smoke.cjs')],{cwd:root,env,timeout:45000,windowsHide:true,stdio:['ignore',stdout,stderr]});
fs.closeSync(stdout);fs.closeSync(stderr);
console.log(fs.readFileSync(path.join(output,'stdout.log'),'utf8'));console.log('Preview artifacts: '+output);
if(result.status!==0){console.error(fs.readFileSync(path.join(output,'stderr.log'),'utf8')||result.error?.message);process.exitCode=1;}
