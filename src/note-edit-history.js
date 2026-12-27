// Navigation is persisted separately from the edit signature and never replayed.
(function(root){
 function signature(value,id){const data=typeof value==='string'?JSON.parse(value):value;const board=data.canvases.find(c=>c.id===id);if(!board)return '';const {view,...content}=board;return JSON.stringify(content);}
 function restore(current,record,id){const old=typeof record==='string'?JSON.parse(record):record,previous=old.canvases.find(c=>c.id===id);if(!previous)return current;return {...current,canvases:current.canvases.map(c=>c.id===id?{...previous,view:c.view}:c)};}
 const api={signature,restore};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NoteEditHistory=api;
})(typeof window!=='undefined'?window:globalThis);
