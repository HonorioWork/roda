// Renders the visible range while keeping stable message IDs and measured row heights.
window.createHistoryWindow = function createHistoryWindow(box, rows, renderRow, onSelectionBoundary) {
 const top = document.createElement('div');
 const content = document.createElement('div');
 const bottom = document.createElement('div');
 top.setAttribute('aria-hidden','true');
 bottom.setAttribute('aria-hidden','true');
 box.replaceChildren(top,content,bottom);
 const oldDisplay=box.style.display,oldAnchor=box.style.overflowAnchor,oldTabIndex=box.tabIndex;
 if(box.tabIndex<0)box.tabIndex=0;
 box.style.display='block';
 box.style.overflowAnchor='none';
 content.setAttribute('role','list');
 content.className='msg-history-window';

 const estimate=64, overscan=480;
 const measured=new Map(),mounted=new Map();
 let entries=rows,offsets,indices,scheduled=0,disposed=false,parked=false,parkedScroll=0;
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
  const inset=Number.parseFloat(getComputedStyle(box).paddingTop)||0;
  const position=box.scrollTop-inset;
  const index=indexAt(position);
  return {id:entries[index]?.id,offset:position-offsets[index]};
 }
 function visualAnchor(){
  const boundary=box.getBoundingClientRect().top;
  const row=Array.from(content.children).find(element=>element.getBoundingClientRect().bottom>boundary);
  if(!row)return anchor();
  return {id:row.dataset.windowId,offset:boundary-row.getBoundingClientRect().top,visual:true};
 }
 function restore(previous){
  const index=indices.get(previous.id);
  if(index!==undefined){
   const inset=Number.parseFloat(getComputedStyle(box).paddingTop)||0;
   box.scrollTop=inset+offsets[index]+previous.offset;
  }
 }
 function update(){
  if(disposed||parked)return;
  const selection=getSelection();
  if(selection?.anchorNode&&box.contains(selection.anchorNode)&&!selection.isCollapsed){
   const topEdge=Number.parseFloat(top.style.height)||0;
   const bottomEdge=offsets[entries.length]-(Number.parseFloat(bottom.style.height)||0);
   if(onSelectionBoundary&&(box.scrollTop<topEdge+80&&topEdge>0||
        box.scrollTop+box.clientHeight>bottomEdge-80&&bottomEdge<offsets[entries.length]))onSelectionBoundary();
   return;
  }
  const start=entries.length?indexAt(Math.max(0,box.scrollTop-overscan)):0;
  const end=entries.length?Math.min(entries.length,indexAt(box.scrollTop+box.clientHeight+overscan)+1):0;
  const visible=entries.slice(start,end);
  const keep=new Set(visible.map(item=>item.id));
  for(const [id,row] of mounted){
   if(!keep.has(id)){
    if(row.contains(document.activeElement))box.focus({preventScroll:true});
    observer.unobserve(row);row.remove();mounted.delete(id);
   }
  }
  let next=content.firstElementChild;
  for(const item of visible){
   let row=mounted.get(item.id);
   if(!row){
    row=document.createElement('div');
    row.dataset.windowId=item.id;
    row.setAttribute('role','listitem');
    row.style.paddingBottom='2px';
    row.append(renderRow(item));
    row.message=item;
    mounted.set(item.id,row);
    observer.observe(row);
   }
   if(row.message!==item&&JSON.stringify(row.message)!==JSON.stringify(item)){
    const focused=row.firstElementChild===document.activeElement;
    row.replaceChildren(renderRow(item));
    if(focused)row.firstElementChild.focus({preventScroll:true});
   }
   row.message=item;
   row.setAttribute('aria-posinset',String(indices.get(item.id)+1));
   row.setAttribute('aria-setsize',String(entries.length));
   if(row===next)next=next.nextElementSibling;
   else content.insertBefore(row,next);
  }
  top.style.height=offsets[start]+'px';
  bottom.style.height=(offsets[entries.length]-offsets[end])+'px';
 }
 function schedule(){
  if(!scheduled&&!disposed&&!parked)scheduled=requestAnimationFrame(()=>{scheduled=0;update()});
 }
 const observer=new ResizeObserver(records=>{
  if(parked||disposed)return;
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
  if(disposed)return;
  if(atEnd)box.scrollTop=box.scrollHeight;
  else restore(previous);
  schedule();
 });
 const keyboard=event=>{
  if(parked||event.key!=='ArrowDown'&&event.key!=='ArrowUp')return;
  if(event.target===box){event.preventDefault();scrollTo(indexAt(box.scrollTop));return}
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
 function restoreVisual(position){
  restore(position);update();
  const row=mounted.get(position.id);
  if(position.visual&&row){
   box.scrollTop+=row.getBoundingClientRect().top-box.getBoundingClientRect().top+position.offset;
   update();
  }
 }
 box.addEventListener('scroll',schedule,{passive:true});
 box.addEventListener('keydown',keyboard);
 document.addEventListener('selectionchange',schedule);
 rebuild();update();
 return {
  scrollTo,
  suspend(){
   if(parked)return;
   parked=true;parkedScroll=box.scrollTop;
   observer.disconnect();
   top.remove();content.remove();bottom.remove();
   box.style.display=oldDisplay;box.style.overflowAnchor=oldAnchor;box.tabIndex=oldTabIndex;
  },
  resume(){
   if(!parked)return;
   parked=false;
   box.replaceChildren(top,content,bottom);
   box.style.display='block';box.style.overflowAnchor='none';box.tabIndex=0;
   box.scrollTop=parkedScroll;
   for(const row of mounted.values())observer.observe(row);
   update();
  },
  anchor:visualAnchor,
  restore:restoreVisual,
  reveal(id){
   const index=indices.get(id);
   if(index===undefined)return false;
   scrollTo(index,false);
   return mounted.has(id);
  },
  nodes(){return Array.from(mounted,([id,row])=>[id,row.firstElementChild])},
  replace(items){
   const previous=visualAnchor();
   const atEnd=box.scrollHeight-box.scrollTop-box.clientHeight<4;
   const nextIds=new Set(items.map(item=>item.id));
   for(const id of measured.keys())if(!nextIds.has(id))measured.delete(id);
   entries=items;rebuild();
   if(disposed)return;
   if(atEnd){update();box.scrollTop=box.scrollHeight;update()}
   else restoreVisual(previous);
  },
  dispose(){
   disposed=true;
   cancelAnimationFrame(scheduled);
   observer.disconnect();
   box.removeEventListener('scroll',schedule);
   box.removeEventListener('keydown',keyboard);
   document.removeEventListener('selectionchange',schedule);
   box.style.display=oldDisplay;box.style.overflowAnchor=oldAnchor;box.tabIndex=oldTabIndex;
  }
 };
};
