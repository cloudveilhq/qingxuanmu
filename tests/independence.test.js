const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{isBuiltin}=require('node:module');
test('runtime imports stay within this project and the documented dependency list',()=>{
  const root=path.resolve(__dirname,'..'),src=path.join(root,'src'),pkg=require('../package.json');
  assert.deepEqual(pkg.dependencies,{docx:'9.14.0'});
  for(const file of fs.readdirSync(src).filter(name=>name.endsWith('.js'))){
    const source=fs.readFileSync(path.join(src,file),'utf8');
    for(const match of source.matchAll(/\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g)){
      const specifier=match[2];
      if(specifier.startsWith('.')){const resolved=path.resolve(src,specifier);assert(resolved.startsWith(root+path.sep),file+': import leaves project');}
      else assert(isBuiltin(specifier)||['electron','docx','docx/shapes'].includes(specifier),file+': undocumented runtime dependency');
    }
  }
  assert.deepEqual(Object.keys(require('../src/shortcut-model').defaults().global),['note','desktopTag','passthrough']);
});
