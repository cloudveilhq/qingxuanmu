// Stage only named runtime resources. Never copy the project root or qingxuanmu-data.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),pkg=require('../package.json');
async function build(){
 if(process.platform!=='win32'||process.arch!=='x64')throw Error('本构建入口仅支持 Windows x64');
 const packagerPath=require.resolve('@electron/packager',{paths:[root,path.join(root,'out/package-tools')]});
 const {packager}=await import(require('node:url').pathToFileURL(packagerPath));
 const stamp=new Date().toISOString().replace(/[:.]/g,'-'),work=path.join(root,'out','portable-'+stamp),stage=path.join(work,'app');
 fs.mkdirSync(stage,{recursive:true});
 function copy(relative){const from=path.join(root,relative),to=path.join(stage,relative);fs.mkdirSync(path.dirname(to),{recursive:true});fs.cpSync(from,to,{recursive:true,errorOnExist:true,force:false});}
 for(const relative of ['src','assets','LICENSE','THIRD_PARTY_NOTICES.md','LICENSE-INVENTORY.json'])copy(relative);
 const runtimePackage={name:pkg.name,productName:pkg.productName,version:pkg.version,description:pkg.description,author:'轻悬幕开发者',license:pkg.license,main:pkg.main,dependencies:pkg.dependencies};
 fs.writeFileSync(path.join(stage,'package.json'),JSON.stringify(runtimePackage,null,2));
 // Follow Node's resolved dependency tree, including nested packages and licenses.
 const copied=new Set();function dependency(name,parent){
  const search=require('node:module').createRequire(path.join(parent,'package.json')).resolve.paths('package-dependency');
  const manifest=search.map(base=>path.join(base,name,'package.json')).find(file=>fs.existsSync(file));if(!manifest)throw Error('缺少运行依赖：'+name);
  const dir=path.dirname(manifest);if(copied.has(dir))return;copied.add(dir);const relative=path.relative(root,dir);
  if(relative.startsWith('..')||!relative.startsWith('node_modules'+path.sep))throw Error('运行依赖不在项目内：'+name);
  const to=path.join(stage,relative);fs.mkdirSync(path.dirname(to),{recursive:true});fs.cpSync(dir,to,{recursive:true,filter:file=>file===dir||path.basename(file)!=='node_modules'});
  for(const child of Object.keys(JSON.parse(fs.readFileSync(manifest)).dependencies||{}))dependency(child,dir);
 }
 for(const name of Object.keys(pkg.dependencies))dependency(name,root);
 copy('bookmark-skins/skins.json');
 const registry=require('../bookmark-skins/skins.json');
 for(const entry of registry.skins){
  const manifest=path.join('bookmark-skins',entry.manifest),folder=path.dirname(manifest),skin=JSON.parse(fs.readFileSync(path.join(root,manifest)));
  const files=[manifest,path.join(folder,skin.compositePreview),...skin.layers.map(l=>path.join(folder,l.asset)),...Object.values(skin.sounds||{}).map(f=>path.join(folder,f))];
  for(const file of new Set(files)){const absolute=path.resolve(root,file);if(!absolute.startsWith(root+path.sep+'bookmark-skins'+path.sep))throw Error('皮肤路径超出范围');copy(file);}
 }
 const desktopTagsExe=require('./build-desktop-tags.cjs').buildDesktopTags();
 fs.mkdirSync(path.join(stage,'native'));fs.copyFileSync(desktopTagsExe,path.join(stage,'native/DesktopTags.exe'));
 copy('native/DesktopWake.exe');
 fs.copyFileSync(require('./build-focus-helper.cjs').buildFocusHelper(),path.join(stage,'native/FocusReturn.exe'));
 const result=await packager({dir:stage,name:pkg.productName,executableName:'QingXuanMu',platform:'win32',arch:'x64',electronVersion:pkg.devDependencies.electron,out:work,asar:false,prune:false,icon:path.join(root,'assets/branding/app.ico'),appVersion:pkg.version,buildVersion:pkg.version,win32metadata:{ProductName:pkg.productName,FileDescription:pkg.description,InternalName:pkg.name},overwrite:false});
 const appDir=result[0],readme=`轻悬幕 ${pkg.version} · Windows x64 免安装检查版\r\n\r\n解压整个文件夹，双击「QingXuanMu.exe」。不要只复制 exe。\r\n笔记与设置保存于 %APPDATA%\\QingXuanMu，与程序目录分开。更新时先正常退出，再替换程序文件夹；不要删除上述数据目录。\r\n本包不包含开发者笔记。开发版笔记保存在本项目 qingxuanmu-data，请保留该目录。导入内容请使用原生画布文件保存／读取入口，勿覆盖已有数据。\r\n首次不要与开发版同时运行，以免快捷键和桌面双击监听冲突。\r\n桌面便签依赖 Windows .NET Framework 4.x；本包已附预编译组件，不在用户电脑编译。\r\n本检查版尚未签名，未完成 Windows 10／全新系统验收，不是正式对外发布版。\r\n`;
 fs.writeFileSync(path.join(appDir,'使用说明.txt'),'\ufeff'+readme);
 const manifest=[];function walk(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else manifest.push({file:path.relative(appDir,file).replaceAll('\\','/'),bytes:fs.statSync(file).size,sha256:crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')});}}walk(appDir);
 if(manifest.some(f=>/(^|\/)(qingxuanmu-data|local-data|out|tests|scripts|showcase|\.git|images)(\/|$)/.test(f.file)))throw Error('成品包含禁止分发目录');
 fs.writeFileSync(path.join(work,'manifest.json'),JSON.stringify(manifest,null,2));
 const release={appDir,work,version:pkg.version,files:manifest.length};
 fs.writeFileSync(path.join(root,'out/latest-portable.json'),JSON.stringify(release,null,2));
 console.log(JSON.stringify(release,null,2));
 return release;
}
if(require.main===module)build().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={build};
