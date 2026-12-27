const {execFile}=require('node:child_process'),{normalizeFonts}=require('./font-picker');
const FONT_KEY='SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts';
const localizedNames={'Microsoft YaHei':'微软雅黑','Microsoft YaHei UI':'微软雅黑 UI',SimSun:'宋体',NSimSun:'新宋体',SimHei:'黑体',KaiTi:'楷体',FangSong:'仿宋',DengXian:'等线','Microsoft JhengHei':'微软正黑体','Microsoft JhengHei UI':'微软正黑体 UI'};
function parseRegistryFonts(output){
  const names=new Set();
  for(const line of output.split(/\r?\n/)){
    const match=/^\s{4}(.+?)\s{2,}REG_SZ\s{2,}(\S.*?)\s*$/.exec(line);
    if(!match||/\.fon$/i.test(match[2]))continue;
    const registered=match[1].replace(/\s+\((?:TrueType|OpenType)\)$/i,'');
    for(const name of registered.split(' & '))names.add(name.trim());
  }
  return [...names].map(name=>{
    const family=name.replace(/\s+(?:Bold(?: Italic)?|Italic|Light(?: Italic)?|Semibold(?: Italic)?|Semilight(?: Italic)?|Medium(?: Italic)?|Regular|Normal|ExtraLight|Heavy|Thin)$/i,'');
    const aliases=name===family?[family]:[family,name],local=localizedNames[family];if(local)aliases.push(local);return {family,aliases};
  });
}
function createFontCatalog(run=execFile){
  if(process.platform!=='win32')return async()=>normalizeFonts([]);
  let pending;
  return ()=>pending||(pending=Promise.all(['HKLM','HKCU'].map(hive=>new Promise((resolve,reject)=>{
    run('reg.exe',['query',hive+'\\'+FONT_KEY],{windowsHide:true,timeout:10000,maxBuffer:2*1024*1024,encoding:'utf8'},(error,stdout,stderr)=>{
      if(hive==='HKCU'&&error?.code===1&&/unable to find|找不到/i.test(stderr)){resolve([]);return;}
      if(error){reject(Error('本机字体列表读取失败（'+hive+'），可重新打开便签重试'));return;}
      resolve(parseRegistryFonts(stdout));
    });
  }))).then(values=>normalizeFonts(values.flat())).catch(error=>{pending=null;throw error;}));
}
const listFonts=createFontCatalog();module.exports={listFonts,createFontCatalog,parseRegistryFonts};
