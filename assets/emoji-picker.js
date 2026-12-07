const openRodaEmojiPicker = (() => {
 const groups = {
  Expressões: [['😀','Sorriso'],['😂','Rindo muito'],['😍','Apaixonado'],['😎','Óculos de sol'],['🤔','Pensando'],['😭','Chorando'],['😮','Surpresa'],['🙃','De cabeça para baixo'],['🥳','Festa'],['😴','Sono']],
  Gestos: [['👍','Positivo'],['👏','Palmas'],['🙌','Mãos erguidas'],['🙏','Agradecimento'],['👋','Aceno'],['🤝','Aperto de mãos'],['✌️','Paz'],['🤗','Abraço']],
  Símbolos: [['❤️','Coração'],['🔥','Fogo'],['🎉','Comemoração'],['✨','Brilho'],['✅','Concluído'],['👀','Olhos'],['💀','Caveira']],
  Objetos: [['🎮','Videogame'],['🍕','Pizza'],['☕','Café'],['🎧','Fones de ouvido'],['💻','Computador'],['🌙','Lua'],['🌻','Girassol']]
 };
 const entries=Object.values(groups).flat(),labels=new Map(entries);
 const normalize=text=>text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').trim();

 return function open(input){
  if(!input?.isConnected||input.disabled||document.querySelector('dialog[open]'))return;
  const account=me?.id;
  const key='roda-recent-emoji:'+account;
  const start=input.selectionStart,end=input.selectionEnd;
  let recent=[];
  try{
   const saved=JSON.parse(localStorage.getItem(key)||'[]');
   if(Array.isArray(saved))recent=[...new Set(saved.filter(value=>labels.has(value)))].slice(0,12);
  }catch{}
  let group=recent.length?'Recentes':'Expressões';
  let inserted=false;
  const dialog=el('dialog',{className:'quick-navigation roda-emoji-picker',ariaLabel:'Seletor de emojis'});
  const results=el('div',{className:'roda-emoji-results'});
  const status=el('p',{className:'muted',role:'status'});
  const categories=el('div',{className:'roda-emoji-categories',ariaLabel:'Categorias'});
  const search=el('input',{type:'search',placeholder:'Buscar por nome',ariaLabel:'Buscar emoji'});
  function choose(value){
   if(!input.isConnected||input.disabled||me?.id!==account)return dialog.close();
   if(input.value.length-(end-start)+value.length>input.maxLength&&input.maxLength>=0){
    status.textContent='O limite de caracteres foi atingido.';return;
   }
   input.setRangeText(value,start,end,'end');
   input.dispatchEvent(new Event('input',{bubbles:true}));
   try{localStorage.setItem(key,JSON.stringify([value,...recent.filter(item=>item!==value)].slice(0,12)))}catch{}
   inserted=true;
   dialog.close();
  }
  function render(){
   const term=normalize(search.value),source=term?entries:group==='Recentes'?recent.map(value=>[value,labels.get(value)]):groups[group];
   const found=source.filter(([value,label])=>!term||value.includes(term)||normalize(label).includes(term));
   results.replaceChildren(...found.map(([value,label])=>el('button',{type:'button',textContent:value,title:label,ariaLabel:label,onclick:()=>choose(value)})));
   status.textContent=found.length?found.length+' emoji'+(found.length===1?'':'s'):'Nenhum emoji encontrado.';
   for(const button of categories.children)button.setAttribute('aria-pressed',String(!term&&button.textContent===group));
  }
  for(const category of [...(recent.length?['Recentes']:[]),...Object.keys(groups)]){
   categories.append(el('button',{type:'button',textContent:category,onclick:()=>{group=category;search.value='';render()}}));
  }
  search.oninput=render;
  search.onkeydown=event=>{
   if((event.key==='ArrowDown'||event.key==='Enter')&&results.firstElementChild){
    event.preventDefault();results.firstElementChild.focus();
   }
  };
  results.addEventListener('keydown',event=>{
   const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-6,ArrowDown:6}[event.key];
   if(!delta)return;
   const buttons=Array.from(results.children),index=buttons.indexOf(document.activeElement);
   if(index<0)return;
   event.preventDefault();
   buttons[Math.max(0,Math.min(buttons.length-1,index+delta))]?.focus();
  });
  dialog.append(el('div',{className:'quick-heading'},el('strong',{textContent:'Emojis'}),
   el('button',{type:'button',textContent:'×',ariaLabel:'Fechar emojis',onclick:()=>dialog.close()})),
   search,categories,results,status);
  dialog.addEventListener('close',()=>{dialog.remove();if(inserted&&input.isConnected)input.focus()},{once:true});
  document.body.append(dialog);dialog.showModal();render();search.focus();
 };
})();
