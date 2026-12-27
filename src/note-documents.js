// Flow documents preserve editable text and actual groups, not canvas geometry.
const {Document,Packer,Paragraph,TextRun,Table,TableRow,TableCell,WidthType,BorderStyle,LevelFormat}=require('docx');
const {ShapeRun}=require('docx/shapes'),rich=require('./note-rich-text'),geometry=require('./note-shape-geometry'),model=require('./note-model');
const containers=require('./note-document-containers');
const {readableColor,hierarchy}=require('./mindmap-documents');
const labels={rect:'矩形',ellipse:'椭圆',arrow:'箭头',polyline:'折线',polygon:'多边形',regular:'正多边形',star:'星形'};
const escape=text=>String(text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/([\\`*_{}\[\]#!|])/g,'\\$1');
function lines(block){let offset=0;return block.text.split('\n').map(text=>{const start=offset;offset+=text.length+1;const list=text.match(/^(\s*)([-*+]|\d+[.)])\s+/),heading=text.match(/^(#{1,6})\s+/),prefix=list?.[0]||heading?.[0]||'';return {text,prefix,list,heading,runs:rich.slice(rich.runs(block),start+prefix.length,start+text.length)};});}
function wordColor(color,paper){
 if(!paper)return readableColor(color);const light=[0,2,4].reduce((sum,at,i)=>sum+parseInt(paper.slice(at,at+2),16)*[.2126,.7152,.0722][i],0);
 return light<100?(color&&/^#[a-f\d]{6}$/i.test(color)&&readableColor(color)!==color.slice(1)?color.slice(1):'E4F8FF'):readableColor(color);
}
function wordText(block,{grouped=false,numbering=[],paper=null}={}){const sequences=new Map();return lines(block).map(line=>{
 let list={},prefix='';if(line.list){const depth=Math.min(8,Math.floor(line.list[1].length/2));if(/^\d/.test(line.list[2])){const start=parseInt(line.list[2],10);if(start<=1000000){let sequence=sequences.get(depth);if(!sequence||sequence.next!==start){const reference='canvas-list-'+numbering.length;numbering.push({reference,levels:Array.from({length:9},(_,level)=>({level,format:LevelFormat.DECIMAL,text:'%'+(level+1)+'.',start:level===depth?start:1,style:{paragraph:{indent:{left:(level+1)*360,hanging:240}}}}))});sequence={reference,next:start};sequences.set(depth,sequence);}list={numbering:{reference:sequence.reference,level:depth}};sequence.next++;}else prefix=line.prefix;}else{list={bullet:{level:depth}};sequences.clear();}}else sequences.clear();
 const children=line.runs.map(run=>{const s={...block,...run};return new TextRun({text:run.text,bold:line.heading?(run.bold??(block.bold||undefined)):!!s.bold,italics:!!s.italic,underline:s.underline?{}:undefined,size:line.heading?Math.round(Math.max(16,Math.min(144,hierarchy(Math.min(5,line.heading[1].length+(grouped?1:0))).size*(run.fontSize||block.fontSize||22)/(block.fontSize||22)))):Math.round(Math.max(8,Math.min(36,(s.fontSize||22)*12/22))*2),color:wordColor(s.color,paper),font:{ascii:s.fontEn&&s.fontEn!=='NoteHandwriting'?s.fontEn:'Calibri',hAnsi:s.fontEn&&s.fontEn!=='NoteHandwriting'?s.fontEn:'Calibri',eastAsia:s.fontZh&&s.fontZh!=='NoteHandwriting'?s.fontZh:'Microsoft YaHei'}});});if(prefix)children.unshift(new TextRun(prefix));
 return new Paragraph({heading:line.heading?'Heading'+Math.min(6,line.heading[1].length+(grouped?1:0)):undefined,...list,alignment:block.textAlign||'left',spacing:{after:100,line:300},children:children.length?children:[new TextRun(' ')]});
 });}

function wordShape(item,maxWidth=520){
 const box=model.bounds(item),scale=Math.min(1,Math.max(1,maxWidth)/Math.max(1,box.width),360/Math.max(1,box.height)),preset=['rect','ellipse'].includes(item.type),width=(preset?item.width:box.width)*scale,height=(preset?item.height:box.height)*scale;
 const options={transformation:{width:Math.max(1,width),height:Math.max(1,height),...(preset?{rotation:item.rotation||0}:{})},line:{color:readableColor(item.color||'#9deaff'),width:(item.strokeWidth||2)*.75*scale,join:'round',...(item.type==='arrow'&&item.arrowStyle!=='tapered'?{endArrow:'arrow'}:{})},fill:geometry.closed(item)&&item.fill&&item.fill!=='none'?item.fill.slice(1):undefined,altText:{name:labels[item.type]||'图形',description:'独立可编辑的画布图形'}};
 return new Paragraph({spacing:{after:160},children:[new ShapeRun({...options,...(preset?{type:item.type==='rect'?'rectangle':'ellipse'}:{type:'custom',path:geometry.path(item,model.arrowPoints)})})]});
}
async function docx(prepared){
 const numbering=[],children=[];
 const defaultBorder={style:BorderStyle.SINGLE,size:4,color:'D8E4EA'};
 function boxed(parts,{width=9906,border=defaultBorder,margins={top:120,bottom:120,left:160,right:160},fill}={}){
  return new Table({width:{size:width,type:WidthType.DXA},columnWidths:[width],borders:{top:border,bottom:border,left:border,right:border},rows:[new TableRow({children:[new TableCell({margins,shading:fill?{fill}:undefined,children:parts.at(-1) instanceof Paragraph?parts:[...parts,new Paragraph({spacing:{after:0,before:0,line:20,lineRule:'exact'},children:[new TextRun({text:'',size:2})]})]})]})]});
 }
 function render(node,context={width:9906,grouped:false,paper:null}){
  if(node.kind==='group'){const inner={...context,width:Math.max(360,context.width-320),grouped:true};return [boxed([new Paragraph({heading:'Heading2',children:[new TextRun(node.label)]}),...node.children.flatMap(n=>render(n,inner))],{width:context.width})];}
  const item=node.item;
  if(item.type==='rect'&&node.children.length&&containers.hasText(node)){
   const width=Math.max(360,Math.min(context.width,Math.round(item.width*15))),margins=containers.margins(node,width),border={style:BorderStyle.SINGLE,size:Math.max(2,Math.min(96,Math.round((item.strokeWidth??2)*6))),color:readableColor(item.color||'#9deaff')},fill=item.fill&&item.fill!=='none'?item.fill.slice(1):undefined,inner={...context,width:Math.max(120,width-margins.left-margins.right),paper:fill||context.paper};
   return [boxed(node.children.flatMap(n=>render(n,inner)),{width,border,margins,fill})];
  }
  const own=item.type?[wordShape(item,Math.min(520,context.width/15))]:wordText(item,{grouped:context.grouped,numbering,paper:context.paper});
  return [...own,...node.children.flatMap(n=>render(n,context))];
 }
 for(const node of containers.build(prepared))children.push(...render(node),new Paragraph({spacing:{after:80},children:[]}));
 return Packer.toBuffer(new Document({title:prepared.title,creator:'轻悬幕',description:'普通画布按空间阅读顺序及真实分组导出；文字和图形可编辑。',styles:{paragraphStyles:Array.from({length:6},(_,i)=>{const h=hierarchy(i);return {id:'Heading'+(i+1),name:'heading '+(i+1),basedOn:'Normal',next:'Normal',quickFormat:true,paragraph:{outlineLevel:i,spacing:{before:i?180:0,after:i?100:200}},run:{size:h.size,bold:h.bold,font:h.font}};}),default:{document:{run:{font:'Microsoft YaHei',size:24,color:'203040'}}}},numbering:{config:numbering},sections:[{properties:{page:{margin:{top:1000,bottom:1000,left:1000,right:1000}}},children}]}));
}
function markdownBlock(block){return lines(block).map(line=>{const content=line.runs.map(run=>{const style={...block,...run},match=run.text.match(/^(\s*)([\s\S]*?)(\s*)$/);if(!match[2])return match[1]+match[3];let text=escape(match[2]);if(style.underline)text='<u>'+text+'</u>';if(style.italic)text='*'+text+'*';if(style.bold)text='**'+text+'**';return match[1]+text+match[3];}).join('');return (line.list?line.prefix:line.heading?'#'.repeat(Math.min(6,line.heading[1].length))+' ':'')+content;}).join('  \n');}
function markdown(prepared,links){const output=[];for(const unit of prepared.units){const parts=unit.items.map(item=>item.type?'!['+(labels[item.type]||'图形')+']('+links[item.id]+')':markdownBlock(item));output.push(unit.grouped?['**'+unit.label+'**',...parts].join('\n\n').split('\n').map(line=>'> '+line).join('\n'):parts.join('\n\n'));}return output.join('\n\n')+'\n';}
module.exports={docx,markdown,wordShape,wordText,labels};
