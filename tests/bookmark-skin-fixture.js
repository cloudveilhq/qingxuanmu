// Minimal synthetic ornament for persistence tests; no runtime rectangle skin.
const fs=require('node:fs'),path=require('node:path');
module.exports=root=>{
 fs.mkdirSync(path.join(root,'demo'),{recursive:true});
 fs.writeFileSync(path.join(root,'skins.json'),JSON.stringify({schemaVersion:1,defaultSkin:'demo',skins:[{id:'demo',manifest:'demo/skin.json'}]}));
 fs.writeFileSync(path.join(root,'demo/skin.json'),JSON.stringify({schemaVersion:1,id:'demo',canvas:{width:1,height:1},defaultDisplayHeightPx:40,layers:[{id:'part',asset:'part.png',width:1,height:1,offsetX:0,offsetY:0,pivot:{x:0,y:0}}]}));
 fs.writeFileSync(path.join(root,'demo/part.png'),Buffer.from([0]));
 return {createFromPath:()=>({isEmpty:()=>false,getSize:()=>({width:1,height:1}),toBitmap:()=>Buffer.from([0,0,0,255])})};
};
