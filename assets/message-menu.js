(() => {
 let menu=null,origin=null;
 const close=(restore=false)=>{menu?.remove();menu=null;if(restore&&origin?.isConnected)origin.focus();origin=null};
 const open=(message,x,y,trigger=message)=>{
  const actions=[...message.querySelectorAll('.tools button')].filter(button=>!button.disabled&&!button.hidden);
  if(!actions.length)return;
  close();origin=trigger;
  menu=el('div',{className:'message-context-menu',role:'menu',ariaLabel:'Ações da mensagem'});
  menu.append(...actions.map(action=>el('button',{role:'menuitem',className:action.classList.contains('dg')?'dg':'',textContent:action.textContent,onclick:()=>{close(true);if(message.isConnected)action.click()}})));
  document.body.append(menu);
  const bounds=menu.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(x,innerWidth-bounds.width-8))+'px';
  menu.style.top=Math.max(8,Math.min(y,innerHeight-bounds.height-8))+'px';
  menu.querySelector('button').focus();
  menu.onkeydown=event=>{
   if(event.key==='Escape'){event.preventDefault();close(true);return}
   if(event.key==='Tab'){close();return}
   if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
   event.preventDefault();const buttons=[...menu.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);
   buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length].focus();
  };
 };
 document.addEventListener('click',event=>{
  const trigger=event.target.closest('.message-menu-trigger');
  if(!trigger)return;
  const rect=trigger.getBoundingClientRect();
  open(trigger.closest('.msg'),rect.right-180,rect.bottom,trigger);
 });
 document.addEventListener('contextmenu',event=>{
  const message=event.target.closest('.msg');
  if(!message||!message.querySelector('.tools button')||event.target.closest('input,textarea,a')||getSelection()?.toString())return;
  event.preventDefault();open(message,event.clientX,event.clientY);
 });
 document.addEventListener('keydown',event=>{
  if(event.key!=='ContextMenu'&&!(event.shiftKey&&event.key==='F10'))return;
  const message=event.target.closest('.msg');if(!message)return;
  event.preventDefault();const rect=message.getBoundingClientRect();open(message,rect.left+24,rect.top+24);
 });
 document.addEventListener('pointerdown',event=>{if(menu&&!menu.contains(event.target))close()});
 addEventListener('resize',()=>close());
 document.addEventListener('wheel',event=>{if(menu&&!menu.contains(event.target))close()},{passive:true});
})();
