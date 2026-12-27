const test=require('node:test'),assert=require('node:assert/strict'),{plan}=require('../src/quick-note');
const options={blocks:[],items:[],lastId:null,area:{x:0,y:0,width:800,height:500},bounds:b=>({...b,height:b.height||40}),hasText:text=>!!text.trim()};
test('quick note reuses only its own empty text box',()=>{
 const empty={id:'quick',text:'',x:10,y:10,width:36};assert.equal(plan({...options,blocks:[empty],lastId:'quick'}).reuse,empty);
 assert(plan({...options,blocks:[empty],lastId:'other'}).point);assert(plan({...options,blocks:[{...empty,text:'hello'}],lastId:'quick'}).point);
});
test('new quick note goes below the preceding note and avoids occupied areas',()=>{
 const last={id:'last',text:'记下了',x:30,y:20,width:180};const result=plan({...options,blocks:[last],items:[last],lastId:'last'});assert.deepEqual(result.point,{x:30,y:80});
 const occupied={x:0,y:65,width:300,height:130};const next=plan({...options,blocks:[last],items:[last,occupied],lastId:'last'});assert.notDeepEqual(next.point,result.point);
});
test('a full viewport places a note beyond existing content and requests panning',()=>{
 const result=plan({...options,items:[{x:0,y:0,width:800,height:500}]});assert.equal(result.pan,true);assert(result.point.y>500);
});
