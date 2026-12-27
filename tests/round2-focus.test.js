const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
test('composer focus capture is asynchronous, validates native output and propagates helper failures',async()=>{
 let callback,options;const context={module:{exports:{}},__dirname:path.resolve(__dirname,'../src'),process:{pid:123},require:name=>name==='node:child_process'?{execFileSync:()=>assert.fail('synchronous capture'),execFile:(_exe,args,opts,done)=>{assert.deepEqual(Array.from(args),['capture','123']);callback=done;options=opts;}}:require(name)};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/focus-return.js'),'utf8'),context);
 const api=context.module.exports.createFocusReturn({isPackaged:false});let completed=false;const pending=api.captureAsync().then(value=>{completed=true;return value;});await Promise.resolve();assert(!completed);assert.equal(options.timeout,3000);assert.equal(options.windowsHide,true);callback(null,'42:17\r\n');assert.equal(await pending,'42:17');
 const own=api.captureAsync();callback(null,'0:0\n');assert.equal(await own,null);
 const bad=api.captureAsync();callback(null,'invalid');await assert.rejects(bad,/前台窗口信息无效/);
 const failure=api.captureAsync();callback(Error('helper timeout'));await assert.rejects(failure,/helper timeout/);
});
