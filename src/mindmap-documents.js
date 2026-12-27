// Editable DOCX, never a screenshot-only Word wrapper. No editor or disk access.
const {Document,Packer,Paragraph,TextRun}=require('docx');
const rich=require('./note-rich-text');
function readableColor(color){if(!/^#[a-f\d]{6}$/i.test(color||''))return '203040';const rgb=[1,3,5].map(i=>parseInt(color.slice(i,i+2),16));if((rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722)>175)return rgb.map(v=>Math.round(v*.45).toString(16).padStart(2,'0')).join('');return color.slice(1);}
// Word hierarchy is independent of canvas zoom and the node's default pixel size.
function hierarchy(depth){return {size:[44,32,28,24,22][Math.min(depth,4)],font:depth<3?'Microsoft YaHei':'SimSun',bold:depth<3,indent:Math.min(5400,depth*360)};}
async function docx(prepared){
 const byId=new Map(prepared.data.canvas.blocks.map(b=>[b.id,b])),paragraphs=[];
 for(const {id,depth}of prepared.order){const block=byId.get(id),children=[],level=hierarchy(depth);
  for(const run of rich.runs(block)){const style={...block,...run},zh=style.fontZh&&style.fontZh!=='NoteHandwriting'?style.fontZh:level.font,en=style.fontEn&&style.fontEn!=='NoteHandwriting'?style.fontEn:'Calibri';const parts=run.text.split('\n');parts.forEach((text,i)=>{if(i)children.push(new TextRun({break:1}));if(text)children.push(new TextRun({text,bold:run.bold??(block.bold||undefined),italics:!!style.italic,underline:style.underline?{}:undefined,size:run.fontSize!==undefined&&run.fontSize!==(block.fontSize||22)?Math.round(Math.max(16,Math.min(144,level.size*run.fontSize/(block.fontSize||22)))):undefined,color:readableColor(style.color),font:{ascii:en,hAnsi:en,eastAsia:zh,cs:en}}));});}
  if(prepared.references?.some(e=>e.to===id))children.push(new TextRun('〔'+id+'〕'));
  const heading=depth<9?'Heading'+(depth+1):undefined;
  paragraphs.push(new Paragraph({heading,children:children.length?children:[new TextRun(' ')],...(depth>=9?{bullet:{level:Math.min(8,depth-9)},indent:{left:level.indent,hanging:240}}:{}),...(depth>=9?{spacing:{before:100,after:80}}:{}),keepNext:depth===0,keepLines:true}));
 }
 for(const e of prepared.references||[])paragraphs.push(new Paragraph({children:[new TextRun('共享引用：'+byId.get(e.from).text+' → '+byId.get(e.to).text+'〔'+e.to+'〕（正文沿主路径仅出现一次）')]}));
 const document=new Document({title:prepared.title,creator:'轻悬幕',description:'由原生思维导图层级导出，全部文字可编辑。',styles:{paragraphStyles:Array.from({length:9},(_,i)=>{const level=hierarchy(i);return {id:'Heading'+(i+1),name:'heading '+(i+1),basedOn:'Normal',next:'Normal',quickFormat:true,paragraph:{outlineLevel:i,indent:{left:level.indent},spacing:{before:i===0?0:i<3?200:120,after:i===0?240:100}},run:{size:level.size,bold:level.bold,font:level.font}};}),default:{document:{run:{font:'SimSun',size:22,color:'203040'},paragraph:{spacing:{line:300}}}}},sections:[{properties:{page:{margin:{top:1134,bottom:1134,left:1134,right:1134}}},children:paragraphs}]});
 return Packer.toBuffer(document);
}
module.exports={docx,readableColor,hierarchy};
