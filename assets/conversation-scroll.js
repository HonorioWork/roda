// Bounded, in-memory positions only; no message bodies or cross-account reuse.
const conversationScrollPositions=new Map();
function restoreConversationScroll(box,conversation){
 const key=(me?.id||'guest')+':'+conversation;
 const previous=conversationScrollPositions.get(key);
 if(previous)box.scrollTop=previous.bottom?box.scrollHeight:previous.top;
 const save=()=>{
  if(!box.isConnected||box.dataset?.historyPreview)return;
  conversationScrollPositions.delete(key);
  conversationScrollPositions.set(key,{top:box.scrollTop,bottom:box.scrollHeight-box.clientHeight-box.scrollTop<70});
  while(conversationScrollPositions.size>50)conversationScrollPositions.delete(conversationScrollPositions.keys().next().value);
 };
 box.addEventListener('scroll',save,{passive:true});
 return !!previous;
}
