// Durable desktop-note operations. Preview never writes; each confirmed edit is one history step.
const crypto=require('node:crypto');
const clone=value=>JSON.parse(JSON.stringify(value));
const validSkin=value=>typeof value==='string'&&/^[a-i]-(day|night)$/.test(value);
function members(tags,tag){return tag.stackId?tags.filter(t=>t.state==='desktop'&&t.stackId===tag.stackId).sort((a,b)=>a.stackOrder-b.stackOrder):[tag];}
function dissolve(tags){for(const tag of tags.filter(t=>t.state==='desktop'&&t.stackId)){if(tags.filter(t=>t.state==='desktop'&&t.stackId===tag.stackId).length<2){delete tag.stackId;delete tag.stackOrder;}}return tags;}
function createActions({store,now=Date.now}){
 const past=[],future=[];
 function edit(fn){const before=store.get().tags,next=clone(before);fn(next);dissolve(next);if(JSON.stringify(before)===JSON.stringify(next))return false;store.setTags(next);past.push({before,after:clone(next)});while(past.length>30||past.reduce((total,item)=>total+JSON.stringify(item).length,0)>8000000)past.shift();future.length=0;return true;}
 function history(direction){const from=direction==='undo'?past:future,to=direction==='undo'?future:past;if(!from.length)return false;const entry=from.at(-1),wanted=direction==='undo'?entry.before:entry.after,other=direction==='undo'?entry.after:entry.before,current=store.get().tags;const changed=new Set(wanted.filter(tag=>JSON.stringify(tag)!==JSON.stringify(other.find(t=>t.id===tag.id))).map(t=>t.id));store.setTags(current.map(tag=>changed.has(tag.id)?clone(wanted.find(t=>t.id===tag.id)||tag):tag));from.pop();to.push(entry);return true;}
 function requireTag(tags,id,states=['desktop']){const tag=tags.find(t=>t.id===id&&states.includes(t.state));if(!tag)throw Error('便签已关闭或不存在');return tag;}
 return {
  get canUndo(){return !!past.length;},get canRedo(){return !!future.length;},history,
  skin(id,skin,all=false){if(!validSkin(skin))throw Error('无效的便签皮肤');return edit(tags=>{const target=requireTag(tags,id);for(const tag of all?tags.filter(t=>t.state==='desktop'): [target])tag.skin=skin;});},
  remove(id){return edit(tags=>{const tag=requireTag(tags,id,['desktop','recovery']);Object.assign(tag,{state:'deleted',deletedFrom:tag.state,deletedAt:new Date(now()).toISOString(),expiresAt:new Date(now()+7*86400000).toISOString()});});},
  restore(ids,place=tag=>({x:tag.x,y:tag.y})){return edit(tags=>{for(const id of ids){const tag=requireTag(tags,id,['deleted']);tag.state=tag.deletedFrom==='recovery'?'recovery':'desktop';if(tag.stackId&&!tags.some(t=>t.id!==id&&t.state==='desktop'&&t.stackId===tag.stackId)){delete tag.stackId;delete tag.stackOrder;}Object.assign(tag,place(tag));delete tag.deletedAt;delete tag.expiresAt;delete tag.deletedFrom;}});},
  move(id,x,y,{whole=false,targetId}={}){if(![x,y].every(v=>Number.isFinite(v)&&Math.abs(v)<=1e6))throw Error('便签位置无效');return edit(tags=>{const tag=requireTag(tags,id),group=members(tags,tag);if(whole&&group.length>1){const dx=x-tag.x,dy=y-tag.y;for(const item of group){item.x+=dx;item.y+=dy;}return;}const oldStack=tag.stackId;delete tag.stackId;delete tag.stackOrder;tag.x=x;tag.y=y;
   if(targetId){const target=requireTag(tags,targetId);if(target.id===id||oldStack&&target.stackId===oldStack)return;const targetGroup=members(tags,target),stack=target.stackId||crypto.randomUUID();for(const [index,item] of targetGroup.entries()){item.stackId=stack;item.stackOrder=index+1;item.x=target.x;item.y=target.y;}tag.stackId=stack;tag.stackOrder=0;tag.x=target.x;tag.y=target.y;}
  });},
  front(id){return edit(tags=>{const tag=requireTag(tags,id),group=members(tags,tag),top=group[0];if(top.id===id)return;const order=tag.stackOrder;tag.stackOrder=top.stackOrder;top.stackOrder=order;});},
  forget(ids){const excluded=new Set(ids);for(const list of [past,future])for(const entry of list){entry.before=entry.before.filter(t=>!excluded.has(t.id));entry.after=entry.after.filter(t=>!excluded.has(t.id));}},
 };
}
module.exports={createActions,validSkin,members,dissolve};
