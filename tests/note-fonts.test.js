const test=require('node:test'),assert=require('node:assert/strict'),picker=require('../src/font-picker'),{createFontCatalog}=require('../src/note-fonts'),model=require('../src/note-model'),files=require('../src/note-files');
test('font matching searches aliases, keeps matching options only and completes a case-insensitive prefix',()=>{const fonts=picker.normalizeFonts([{family:'Microsoft YaHei',aliases:['微软雅黑']},{family:'Arial',aliases:['Arial']},{family:'Arial',aliases:['arial']},{family:'url(https://evil)',aliases:[]}]);assert.equal(fonts.length,3);assert.equal(picker.matches(fonts,'微软')[0].family,'Microsoft YaHei');assert.deepEqual(picker.matches(fonts,'AR').map(f=>f.family),['Arial']);assert.equal(picker.completion(picker.matches(fonts,'mic')[0],'mic'),'microsoft YaHei');assert.equal(picker.matches(fonts,'不存在').length,0);});
test('Chinese and English font names and per-canvas defaults survive library and JSON export/import',()=>{const c={id:'a',title:'字体',blocks:[{id:'t',x:0,y:0,width:220,text:'你好 Hello 123',fontZh:'Microsoft YaHei',fontEn:'Courier New'}],shapes:[],view:{x:0,y:0,zoom:1},textStyle:{fontZh:'Microsoft YaHei',fontEn:'Arial'}};const loaded=model.normalizeLibrary({version:3,activeId:'a',canvases:[c]});assert.deepEqual(loaded.canvases[0],c);assert.deepEqual(files.importCanvases(files.exportCanvas(c))[0].textStyle,c.textStyle);assert.equal(files.importCanvases(files.exportCanvas(c))[0].blocks[0].fontEn,'Courier New');for(const bad of ['Arial; color:red','url(https://evil)','<script>','x'.repeat(121),' A']){assert.equal(picker.validFamily(bad),false);assert.throws(()=>model.normalizeCanvas({...c,blocks:[{...c.blocks[0],fontZh:bad}]}));}assert.throws(()=>model.normalizeCanvas({...c,textStyle:[]}));});
test('system font query uses fixed reg.exe arguments, caches success and retries failures',async()=>{
  if(process.platform!=='win32')return;
  const {parseRegistryFonts}=require('../src/note-fonts');
  const sample=[
    'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts',
    '    Arial (TrueType)    REG_SZ    arial.ttf',
    '    Arial Bold (TrueType)    REG_SZ    arialbd.ttf',
    '    Microsoft YaHei & Microsoft YaHei UI (TrueType)    REG_SZ    msyh.ttc',
    '    Courier 10,12,15    REG_SZ    COURE.FON',
    '    sdk_init_timestamp    REG_DWORD    0x1'
  ].join(String.fromCharCode(13,10));
  const parsed=parseRegistryFonts(sample);assert.deepEqual(parsed.map(x=>x.family),['Arial','Arial','Microsoft YaHei','Microsoft YaHei UI']);assert(parsed.some(x=>x.family==='Microsoft YaHei'&&x.aliases.includes('微软雅黑')));
  let calls=0;const read=createFontCatalog((exe,args,options,done)=>{
    calls++;assert.equal(exe,'reg.exe');assert.deepEqual(args.slice(0,1),['query']);assert.equal(options.windowsHide,true);
    done(null,args[1].startsWith('HKLM')?sample:'');
  });
  const first=await read();assert.equal(await read(),first);assert.equal(calls,2);assert(first.some(x=>x.family==='Microsoft YaHei'));assert.equal(first.filter(x=>x.family==='Arial').length,1);
  const optional=createFontCatalog((_exe,args,_options,done)=>{
    if(args[1].startsWith('HKCU')){const error=Error('missing');error.code=1;done(error,'','ERROR: The system was unable to find the specified registry key or value.');}
    else done(null,sample);
  });
  assert((await optional()).some(x=>x.family==='Arial'));
  let attempt=0;const retry=createFontCatalog((_exe,_args,_options,done)=>{attempt++;if(attempt===1)done(Error('failure'));else done(null,'');});
  await assert.rejects(retry(),/字体列表读取失败/);assert.equal((await retry())[0].family,'NoteHandwriting');assert.equal(attempt,4);
});
