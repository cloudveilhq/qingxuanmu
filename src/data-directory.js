const fs=require('node:fs'),path=require('node:path');

// Legacy names are confined to upgrade detection.
const legacyName='InfiniteCanvas',legacyDevelopmentDirectory='local-data';
function dataPaths({packaged,project,appData,explicit}){
  if(explicit)return {target:path.resolve(explicit),source:null};
  return packaged?{target:path.join(appData,'QingXuanMu'),source:path.join(appData,legacyName)}:
    {target:path.join(project,'qingxuanmu-data'),source:path.join(project,legacyDevelopmentDirectory)};
}
function migrateDataDirectory({source,target},io=fs){
  if(!source||io.existsSync(target)||!io.existsSync(source))return false;
  io.mkdirSync(path.dirname(target),{recursive:true});
  const staging=io.mkdtempSync(target+'.migration-');
  try{
    io.cpSync(source,staging,{recursive:true,force:false,errorOnExist:true});
    io.writeFileSync(path.join(staging,'.qingxuanmu-migration-complete.json'),JSON.stringify({version:1,completedAt:new Date().toISOString()}),{flag:'wx'});
    io.renameSync(staging,target);
    return true;
  }catch(error){
    throw new Error('数据迁移未完成，旧目录未删除；临时副本保留于 '+staging+'。请检查磁盘空间和目录权限后重启。原因：'+error.message,{cause:error});
  }
}
module.exports={dataPaths,migrateDataDirectory,legacyName,legacyDevelopmentDirectory};
