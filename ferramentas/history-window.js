// Experimental history renderer. The browser benchmark loads it explicitly.
window.createHistoryWindow = function createHistoryWindow(box, rows, renderRow) {
 const top = document.createElement('div');
 const content = document.createElement('div');
 const bottom = document.createElement('div');
 top.setAttribute('aria-hidden','true');
 bottom.setAttribute('aria-hidden','true');
 box.replaceChildren(top,content,bottom);
 box.style.display='block';
 box.style.overflowAnchor='none';

 const estimate=64, overscan=480;
 const measured=new Map(),mounted=new Map();
 let entries=rows,offsets,indices,scheduled=0,disposed=false;
 const rebuild=()=>{
  offsets=new Float64Array(entries.length+1);
  indices=new Map();
  entries.forEach((item,index)=>{
   indices.set(item.id,index);
   offsets[index+1]=offsets[index]+(measured.get(item.id)??estimate);
  });
 };
 function indexAt(y){
  let low=0,high=entries.length;
  while(low<high){
   const middle=(low+high)>>1;
   if(offsets[middle+1]<=y)low=middle+1;else high=middle;
  }
  return Math.min(low,Math.max(0,entries.length-1));
 }
 function anchor(){
  const index=indexAt(box.scrollTop);
  return {id:entries[index]?.id,offset:box.scrollTop-offsets[index]};
 }
 function restore(previous){
  const index=indices.get(previous.id);
  if(index!==undefined)box.scrollTop=offsets[index]+previous.offset;
 }
 function update(){
  if(disposed)return;
  const selection=getSelection();
  if(selection?.anchorNode&&box.contains(selection.anchorNode)&&!selection.isCollapsed)return;
  const start=entries.length?indexAt(Math.max(0,box.scrollTop-overscan)):0;
  const end=entries.length?Math.min(entries.length,indexAt(box.scrollTop+box.clientHeight+overscan)+1):0;
  const visible=entries.slice(start,end);
  const keep=new Set(visible.map(item=>item.id));
  for(const [id,row] of mounted){
   if(!keep.has(id)){observer.unobserve(row);row.remove();mounted.delete(id)}
  }
  let next=content.firstElementChild;
  for(const item of visible){
   let row=mounted.get(item.id);
   if(!row){
    row=document.createElement('div');
    row.dataset.windowId=item.id;
    row.style.paddingBottom='2px';
    row.append(renderRow(item));
    mounted.set(item.id,row);
    observer.observe(row);
   }
   if(row===next)next=next.nextElementSibling;
   else content.insertBefore(row,next);
  }
  top.style.height=offsets[start]+'px';
  bottom.style.height=(offsets[entries.length]-offsets[end])+'px';
 }
 function schedule(){
  if(!scheduled&&!disposed)scheduled=requestAnimationFrame(()=>{scheduled=0;update()});
 }
 const observer=new ResizeObserver(records=>{
  const previous=anchor();
  const last=offsets[entries.length];
  const atEnd=box.scrollTop+box.clientHeight>=last-4;
  let changed=false;
  for(const record of records){
   const id=record.target.dataset.windowId;
   const height=record.borderBoxSize[0]?.blockSize??record.target.offsetHeight;
   if(height>0&&indices.has(id)&&measured.get(id)!==height){measured.set(id,height);changed=true}
  }
  if(!changed)return;
  rebuild();
  update();
  if(atEnd)box.scrollTop=box.scrollHeight;
  else restore(previous);
  schedule();
 });
 const keyboard=event=>{
  if(event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
  const row=event.target.closest('[data-window-id]');
  if(!row||!box.contains(row)||event.target!==row.firstElementChild||!getSelection().isCollapsed)return;
  const index=indices.get(row.dataset.windowId)+(event.key==='ArrowDown'?1:-1);
  if(index<0||index>=entries.length)return;
  event.preventDefault();
  scrollTo(index);
 };
 function scrollTo(index,focus=true){
  const item=entries[index];
  if(!item)return;
  box.scrollTop=Math.max(0,(offsets[index]+offsets[index+1]-box.clientHeight)/2);
  update();
  if(focus)mounted.get(item.id)?.firstElementChild.focus({preventScroll:true});
 }
 box.addEventListener('scroll',schedule,{passive:true});
 box.addEventListener('keydown',keyboard);
 document.addEventListener('selectionchange',schedule);
 rebuild();update();
 return {
  scrollTo,
  replace(items){
   const previous=anchor();
   const atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<4;
   const nextIds=new Set(items.map(item=>item.id));
   for(const id of measured.keys())if(!nextIds.has(id))measured.delete(id);
   entries=items;rebuild();update();
   if(atEnd)box.scrollTop=box.scrollHeight;
   else restore(previous);
   update();
  },
  dispose(){
   disposed=true;
   cancelAnimationFrame(scheduled);
   observer.disconnect();
   box.removeEventListener('scroll',schedule);
   box.removeEventListener('keydown',keyboard);
   document.removeEventListener('selectionchange',schedule);
  }
 };
};
