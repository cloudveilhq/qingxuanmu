const {test}=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createBookmark,clamp,nearTop,bookmarkBounds,load}=require('../src/note-bookmark');
const display={bounds:{x:0,y:0,width:1920,height:1080},workArea:{x:0,y:0,width:1920,height:1040}};
function setup(prepare=async()=>{},skin=null,transition=null){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'bookmark-')),file=path.join(dir,'bookmark.json'),win=new EventEmitter(),screen=new EventEmitter();let b={x:200,y:200,width:465,height:432},cursor={x:230,y:220},visible=true;const sent=[];
 Object.assign(win,{setFocusable:value=>win.focusable=value,setSkipTaskbar:value=>win.skipTaskbar=value,setMinimizable:value=>win.minimizable=value,getBounds:()=>({...b}),isDestroyed:()=>false,isVisible:()=>visible,isMaximized:()=>false,setBounds:value=>{b={...value};win.emit('resize');},setPosition:(x,y)=>{b={...b,x,y};win.emit('move');},setMinimumSize:(...value)=>win.minimum=value,setResizable:value=>win.resizable=value,webContents:{send:(_name,value)=>sent.push(value)}});
 Object.assign(screen,{getDisplayMatching:()=>display,getDisplayNearestPoint:()=>display,getCursorScreenPoint:()=>({...cursor})});
 skin||={id:'synthetic-ornament',size:{width:110,height:40},layers:[{}],regions:[{x:0,y:0,width:110,height:40}]};
 const errors=[];const bookmark=createBookmark({win,screen,file,prepare,skin,transition,onError:error=>errors.push(error.message)});
 return {win,screen,bookmark,file,errors,sent,point:p=>cursor=p,hide:()=>{visible=false;win.emit('hide');},cleanup:()=>{win.emit('closed');fs.rmSync(dir,{recursive:true,force:true});}};
}
async function dock(t){assert(t.bookmark.start('title').accepted);t.point({x:550,y:10});t.bookmark.move();return t.bookmark.end();}
test('drag hanging retains native geometry and expansion changes geometry only after lift',async()=>{
 let release;const phases=[],transition={run:phase=>{phases.push(phase);return ['hang','lift'].includes(phase)?new Promise(r=>release=r):Promise.resolve();},cancel:()=>release?.(),finish:()=>phases.push('finish')};
 const t=setup(async()=>{},null,transition);try{
   const pending=dock(t);await Promise.resolve();assert.equal(t.win.getBounds().width,465);assert.equal(t.bookmark.compact,false);assert(t.bookmark.busy);assert.deepEqual(phases,['hang']);release();await pending;assert(t.bookmark.compact);assert.equal(t.win.getBounds().width,465);assert.equal(t.bookmark.bookmarkBounds.width,110);
   const expanding=t.bookmark.expand();await Promise.resolve();assert.equal(t.win.getBounds().width,465);assert.equal(phases.at(-1),'lift');release();await expanding;assert(!t.bookmark.compact);assert(phases.includes('geometry'));assert(phases.includes('canvas-in'));
   const cancelled=dock(t);await Promise.resolve();t.bookmark.cancel();await cancelled;assert(!t.bookmark.compact);assert.equal(t.win.getBounds().width,465);
 }finally{t.cleanup();}
});
test('active title drag docks on release, preserves size, bookmark moves horizontally and click restores',async()=>{
 const t=setup();try{await dock(t);assert(t.bookmark.compact);assert.deepEqual(t.win.getBounds(),{x:698,y:0,width:110,height:40});assert.deepEqual(t.win.minimum,[110,40]);assert.equal(t.win.resizable,false);
 t.bookmark.start('bookmark');t.point({x:850,y:20});t.bookmark.move();await t.bookmark.end();assert.equal(t.win.getBounds().y,0);assert.equal(load(t.file).x,998);assert(t.bookmark.compact);
 t.bookmark.start('bookmark');await t.bookmark.end();assert(!t.bookmark.compact);assert.equal(t.win.getBounds().width,465);assert.equal(t.win.getBounds().height,432);assert.equal(t.win.resizable,true);assert.deepEqual(t.win.minimum,[360,420]);
 }finally{t.cleanup();}
});
test('programmatic movement, normal resize and tiny clicks never dock',async()=>{
 const t=setup();try{t.win.setPosition(100,0);assert(!t.bookmark.compact);t.bookmark.start('title');t.point({x:400,y:0});t.win.emit('will-resize');await t.bookmark.end();assert(!t.bookmark.compact);assert.equal(t.bookmark.start('title').accepted,true);await t.bookmark.end();assert(!t.bookmark.compact);}finally{t.cleanup();}
});
test('hide or cancel during pending save cannot collapse an invisible or recalled window',async()=>{
 let release;const t=setup(()=>new Promise(r=>release=r));try{t.bookmark.start('title');t.point({x:400,y:0});const pending=t.bookmark.end();assert(t.bookmark.busy);t.hide();release();await pending;assert(!t.bookmark.compact);assert.equal(t.win.getBounds().width,465);}finally{t.cleanup();}
});
test('failed canvas flush leaves full usable window and reports failure',async()=>{
 const t=setup(async()=>{throw Error('disk full');});try{await dock(t);assert(!t.bookmark.compact);assert.equal(t.win.getBounds().width,465);assert.deepEqual(t.errors,['disk full']);assert(!fs.existsSync(t.file));}finally{t.cleanup();}
});
test('quick pointer gestures retain the original press point despite delayed IPC',async()=>{
 const t=setup();try{t.point({x:600,y:10});assert(t.bookmark.start('title',{x:30,y:20}).accepted);await t.bookmark.end();assert(t.bookmark.compact);assert.equal(t.win.getBounds().x,748);}finally{t.cleanup();}
});
test('pulled canvas follows pointer and can redock without releasing the gesture',async()=>{
 const t=setup();try{await dock(t);const b=t.win.getBounds();t.bookmark.start('bookmark',{x:55,y:20});t.point({x:b.x+55,y:80});t.bookmark.move();assert(!t.bookmark.compact);assert.deepEqual(t.win.getBounds(),{x:521,y:60,width:465,height:432});
 t.point({x:b.x+85,y:120});t.bookmark.move();assert.equal(t.win.getBounds().y,100);assert.equal(t.win.getBounds().x,551);
 t.point({x:b.x+85,y:10});t.bookmark.move();assert(t.sent.findLast(v=>v.dockPreview)?.dockPreview);t.point({x:b.x+85,y:160});t.bookmark.move();assert.equal(t.sent.findLast(v=>'dockPreview'in v).dockPreview,null);
 t.point({x:b.x+85,y:10});await t.bookmark.end();assert(t.bookmark.compact);assert.equal(t.win.getBounds().y,0);assert.equal(t.win.getBounds().height,40);
 }finally{t.cleanup();}
});
test('pull threshold distinguishes horizontal positioning, and Escape rolls pull back to bookmark',async()=>{
 const t=setup();try{await dock(t);const b=t.win.getBounds();t.bookmark.start('bookmark',{x:55,y:20});t.point({x:b.x+155,y:43});t.bookmark.move();assert(t.bookmark.compact);t.bookmark.cancel();
 t.bookmark.start('bookmark',{x:55,y:20});t.point({x:b.x+55,y:44});t.bookmark.move();assert(!t.bookmark.compact);t.bookmark.cancel();assert(t.bookmark.compact);assert.deepEqual(t.win.getBounds(),b);assert.equal(t.win.resizable,false);
 }finally{t.cleanup();}
});
test('top work area respects top taskbar, negative-coordinate monitors and DIP geometry',()=>{
 const d={bounds:{x:-1600,y:-100,width:1600,height:1000},workArea:{x:-1560,y:-60,width:1560,height:960}};
 assert(nearTop({y:-80},{x:-500,y:-80},d));assert(!nearTop({y:200},{x:-500,y:0},d));assert.deepEqual(bookmarkBounds({x:-1800,width:400},d,{width:110,height:40}),{x:-1560,y:-60,width:110,height:40});assert.deepEqual(clamp({x:500,y:2000,width:500,height:600},d.workArea),{x:-500,y:300,width:500,height:600});
});
test('expanded geometry follows bookmark to available work area without changing its saved size',async()=>{
 const t=setup();try{await dock(t);for(let i=0;i<3;i++){t.bookmark.expand();assert.equal(t.win.getBounds().width,465);assert.equal(t.win.getBounds().height,432);assert(!t.bookmark.compact);t.bookmark.start('title');t.point({x:600+i*15,y:0});await t.bookmark.end();}assert(t.bookmark.compact);}finally{t.cleanup();}
});

test('native hover transitions work without renderer events, deduplicate stays and preserve transparent holes',async()=>{
 const t=setup(async()=>{},{size:{width:110,height:40},layers:[{}],regions:[{x:40,y:10,width:30,height:20}]});try{await dock(t);const b=t.win.getBounds(),events=()=>t.sent.filter(v=>v.hover);t.point({x:b.x+10,y:b.y+15});t.bookmark.checkPresence();assert.equal(events().length,0);t.point({x:b.x+39,y:b.y+15});t.bookmark.checkPresence();assert.equal(events().at(-1).hover.inside,true);const count=events().length;t.bookmark.checkPresence();assert.equal(events().length,count);t.point({x:b.x+10,y:b.y+15});t.bookmark.checkPresence();assert.equal(events().at(-1).hover.inside,false);t.bookmark.expand();const stopped=events().length;t.point({x:b.x+50,y:b.y+15});t.bookmark.checkPresence();assert.equal(events().length,stopped);}finally{t.cleanup();}
});
test('compact bookmark repairs only lost topmost, never raises on blur or polling, and cannot activate or minimize',async()=>{
 const t=setup();let top=false,raises=0,focuses=0;t.win.setAlwaysOnTop=(value,level)=>{top=value;assert.equal(level,'screen-saver');};t.win.moveTop=()=>raises++;t.win.focus=()=>focuses++;try{await dock(t);assert(top);assert.equal(raises,0);assert.equal(t.win.focusable,false);assert.equal(t.win.skipTaskbar,true);assert.equal(t.win.minimizable,false);top=false;t.win.emit('always-on-top-changed',{},false);assert(top);const before=raises;t.win.emit('blur');assert.equal(raises,before);for(let i=0;i<25;i++)t.bookmark.checkPresence();assert.equal(raises,before);assert.equal(focuses,0);t.bookmark.expand();assert.equal(t.win.focusable,true);assert.equal(t.win.skipTaskbar,true);assert.equal(t.win.minimizable,true);const after=raises;t.win.emit('blur');t.bookmark.checkPresence();assert.equal(raises,after);}finally{t.cleanup();}
});

test('maximized title click stays maximized; drag cancellation and bookmark expansion preserve restore size',async()=>{const t=setup();const get=t.win.getBounds,set=t.win.setBounds;let maximized=false,normal=get();Object.assign(t.win,{isMaximized:()=>maximized,getNormalBounds:()=>({...normal}),maximize:()=>{normal=get();maximized=true;set(display.workArea);},unmaximize:()=>{maximized=false;set(normal);}});try{const original=get();t.win.maximize();t.point({x:20,y:20});t.bookmark.start('title',{x:20,y:20});await t.bookmark.end();assert(maximized);assert.deepEqual(t.bookmark.normalBounds(),original);t.bookmark.start('title',{x:20,y:20});t.point({x:180,y:140});t.bookmark.move();assert(!maximized);assert.equal(get().width,original.width);t.bookmark.cancel();assert(maximized);assert.deepEqual(t.win.getNormalBounds(),original);await t.bookmark.collapse();assert(t.bookmark.compact&&!maximized);await t.bookmark.expand();assert(maximized);assert.equal(t.win.getNormalBounds().width,original.width);assert.equal(t.win.getNormalBounds().height,original.height);}finally{t.cleanup();}});
test('autostart prepares a hidden compact bookmark and restores full geometry',async()=>{
 const t=setup();try{t.hide();t.bookmark.showInitial();assert(t.bookmark.compact);assert.equal(t.win.getBounds().y,0);assert.equal(t.win.getBounds().width,110);assert.equal(t.win.isVisible(),false);await t.bookmark.expand(true);assert.equal(t.win.getBounds().width,465);assert.equal(t.win.getBounds().height,432);}finally{t.cleanup();}
});
