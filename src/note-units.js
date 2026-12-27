// Display/input units only; stored canvas geometry remains CSS pixels.
(function(root){
 const scales={px:1,mm:96/25.4,cm:96/2.54};
 const factor=unit=>{if(!Object.hasOwn(scales,unit))throw Error('尺寸单位不正确');return scales[unit];};
 const toPixels=(value,unit='px')=>Number(value)*factor(unit);
 const fromPixels=(value,unit='px')=>Math.round(Number(value)/factor(unit)*1e6)/1e6;
 function field(input,unit){
  input.dataset.unit=unit;
  if(!input.dataset.pixelMin){input.dataset.pixelMin=input.min;input.dataset.pixelMax=input.max;}
  input.min=fromPixels(input.dataset.pixelMin,unit);input.max=fromPixels(input.dataset.pixelMax,unit);input.step='any';
  let suffix=input.parentElement.querySelector('.unit-suffix');if(!suffix){suffix=input.ownerDocument.createElement('span');suffix.className='unit-suffix';input.after(suffix);}suffix.textContent=unit;
 }
 const api={factor,toPixels,fromPixels,field};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NoteUnits=api;
})(typeof window!=='undefined'?window:globalThis);
