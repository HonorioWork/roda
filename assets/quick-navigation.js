// Search only destinations already available to this session; reuse normal navigation.
function openQuickNavigation(){
 if(!me||document.querySelector('dialog[open]'))return;
 const previous=document.activeElement;
 const dialog=el('dialog',{className:'quick-navigation',ariaLabel:'Navegação rápida'});
 const input=el('input',{placeholder:'Servidores, canais, amigos ou configurações',ariaLabel:'Buscar destino',role:'combobox',ariaExpanded:'true',ariaControls:'quick-results',autocomplete:'off'});
 const list=el('div',{id:'quick-results',role:'listbox',ariaLabel:'Destinos'});
 const status=el('p',{className:'quick-status',role:'status'});
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const entries=[
  {label:'Início',group:'Navegação',run:showHome},
  {label:'Configurações',group:'Navegação',run:()=>openSettings('account')},
  ...servers.map(server=>({label:server.name,group:'Servidor',run:()=>pickSrv(server)})),
  ...chs.map(channel=>({label:channel.name,group:channel.kind==='voice'?'Canal de voz':'Canal de texto',run:()=>{pickCh(channel);shut()}})),
  ...friendsCache.filter(friend=>friend.status==='accepted'&&friend.peer).map(friend=>({label:tagged(friend.peer),group:'Mensagem direta',run:()=>openDM(friend.peer)}))
 ];
 let visible=[],selected=0;
 const close=()=>{dialog.close();dialog.remove();if(previous?.isConnected)previous.focus()};
 const select=()=>{
  [...list.children].forEach((item,index)=>item.setAttribute('aria-selected',String(index===selected)));
  const item=list.children[selected];
  if(item){input.setAttribute('aria-activedescendant',item.id);item.scrollIntoView({block:'nearest'})}
  else input.removeAttribute('aria-activedescendant');
 };
 const activate=async index=>{
  const entry=visible[index];if(!entry)return;
  close();try{await entry.run()}catch{toast('Não foi possível abrir esse destino. Tente novamente.')}
 };
 const render=()=>{
  const query=normalize(input.value);visible=entries.filter(entry=>normalize(entry.label+' '+entry.group).includes(query)).slice(0,40);selected=0;
  list.replaceChildren(...visible.map((entry,index)=>el('div',{id:'quick-result-'+index,role:'option',className:'quick-result',onmousedown:event=>event.preventDefault(),onclick:()=>activate(index)},el('span',{textContent:entry.label}),el('small',{textContent:entry.group}))));
  status.textContent=visible.length?visible.length+' destinos · ↑ ↓ selecionar · Enter abrir · Esc fechar':'Nenhum destino encontrado entre os itens carregados.';select();
 };
 input.oninput=render;input.onkeydown=event=>{
  if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();if(visible.length)selected=(selected+(event.key==='ArrowDown'?1:-1)+visible.length)%visible.length;select()}
  if(event.key==='Enter'){event.preventDefault();activate(selected)}
 };
 dialog.addEventListener('cancel',event=>{event.preventDefault();close()});
 dialog.append(el('div',{className:'quick-heading'},el('strong',{textContent:'Ir para…'}),el('button',{textContent:'×',ariaLabel:'Fechar navegação rápida',onclick:close})),input,list,status);
 document.body.append(dialog);dialog.showModal();render();input.focus();
}
const quickButton=el('button',{className:'icon-button quick-trigger',title:'Navegação rápida — Ctrl+K / ⌘K',ariaLabel:'Navegação rápida',onclick:openQuickNavigation},Icon('search',18));
document.querySelector('#notif-btn').before(quickButton);
addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&me&&!document.querySelector('#app').hidden){event.preventDefault();openQuickNavigation()}});
