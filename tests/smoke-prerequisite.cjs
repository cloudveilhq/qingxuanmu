// Standalone restart/native tests create their real predecessor fixture when absent.
// Paired execution keeps the existing hand-off file and verifies that exact state.
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
exports.ensure=(output,file,name)=>{
 fs.mkdirSync(output,{recursive:true});if(fs.existsSync(path.join(output,file)))return;
 const env={...process.env,ACHE_TEST_OUTPUT:output};delete env.ELECTRON_RUN_AS_NODE;
 const r=spawnSync(process.execPath,[path.join(__dirname,name+'-smoke.cjs')],{env,windowsHide:true,encoding:'utf8',timeout:110000,maxBuffer:4*1024*1024});
 for(const stream of ['stdout','stderr'])fs.writeFileSync(path.join(output,'prerequisite-'+name+'.'+stream+'.log'),r[stream]||'');
 if(r.status!==0)throw Error('Prerequisite '+name+' failed: '+(r.error?.message||r.status)+'; see prerequisite logs in '+output);
 if(!fs.existsSync(path.join(output,file)))throw Error('Prerequisite '+name+' did not produce '+file);
};
