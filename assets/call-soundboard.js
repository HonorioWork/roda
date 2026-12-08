const callSoundboard=(()=>{
 const topic='roda-sound-v2';
 const sounds=new Map([
  ['brilho',{label:'Brilho',tones:[523.25,659.25,783.99]}],
  ['toque',{label:'Toque',tones:[392,523.25]}],
  ['fim',{label:'Fim de jogo',tones:[493.88,392,293.66]}]
 ]);
 const states=new WeakMap();
 const decoder=new TextDecoder();
 const soundId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const stateFor=active=>{
  if(!states.has(active))states.set(active,{volume:.35,muted:new Set(),lastBySender:new Map(),lastSend:-Infinity,lastReceive:-Infinity});
  return states.get(active);
 };
 const isActive=active=>!!active&&room===active&&active.state==='connected';
 function play(state,id){
  const audio=state.audio,sound=sounds.get(id);
  if(audio?.state!=='running'||!sound||state.volume<=0)return;
  sound.tones.forEach((frequency,index)=>{
   const oscillator=audio.createOscillator(),gain=audio.createGain();
   const start=audio.currentTime+.055*index;
   oscillator.type='sine';oscillator.frequency.value=frequency;
   gain.gain.setValueAtTime(.001,start);
   gain.gain.linearRampToValueAtTime(.15*state.volume,start+.015);
   gain.gain.exponentialRampToValueAtTime(.001,start+.14);
   oscillator.connect(gain);
   gain.connect(audio.destination);
   oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()};
   oscillator.start(start);oscillator.stop(start+.15);
  });
 }
 function playClip(state,pcm){
  const audio=state.audio;
  if(audio?.state!=='running'||state.volume<=0||typeof pcm!=='string'||pcm.length>13336)return;
  let data;
  try{data=atob(pcm)}catch{return}
  if(!data.length||data.length>10000)return;
  const buffer=audio.createBuffer(1,data.length,8000);
  const output=buffer.getChannelData(0);
  for(let i=0;i<data.length;i++)output[i]=(data.charCodeAt(i)-128)/128;
  const source=audio.createBufferSource(),gain=audio.createGain();
  source.buffer=buffer;
  gain.gain.value=state.volume*.65;
  source.connect(gain);gain.connect(audio.destination);
  source.onended=()=>{source.disconnect();gain.disconnect()};
  source.start();
 }
 function receive(active,payload,participant,packetTopic){
  if(packetTopic!==topic||participant||!isActive(active)||!(payload instanceof Uint8Array)||payload.length>13800)return;
  let packet;
  try{packet=JSON.parse(decoder.decode(payload))}catch{return}
  const id=packet?.id,sender=packet?.sender;
  if(typeof id!=='string'||!sounds.has(id)&&!soundId.test(id)||typeof sender!=='string'||!active.remoteParticipants.has(sender))return;
  const state=states.get(active),now=performance.now();
  if(state?.audio?.state!=='running'||state.muted.has(sender)||
     now-state.lastReceive<650||now-(state.lastBySender.get(sender)??-Infinity)<2500)return;
  state.lastReceive=now;
  for(const [identity,last] of state.lastBySender)if(now-last>=2500)state.lastBySender.delete(identity);
  state.lastBySender.set(sender,now);
  if(sounds.has(id))play(state,id);else playClip(state,packet.pcm);
 }
 function close(active){
  if(!active)return;
  const state=states.get(active);states.delete(active);
  if(state?.dialog?.open)state.dialog.close();
  state?.audio?.close().catch(()=>{});
 }
 function open(active){
  if(!isActive(active)||document.querySelector('dialog[open]'))return;
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio){toast('Este navegador não reproduz os efeitos da chamada.');return}
  const state=stateFor(active);
  const dialog=el('dialog',{className:'quick-navigation soundboard-dialog',ariaLabel:'Efeitos da chamada'});
  state.dialog=dialog;
  const status=el('p',{className:'muted',role:'status',textContent:'Ative a escuta para ouvir efeitos nesta chamada.'});
  const listen=el('button',{textContent:'Ativar escuta de efeitos',ariaPressed:'false'});
  const renderListen=()=>{
   const enabled=state.audio?.state==='running';
   listen.textContent=enabled?'Desativar escuta de efeitos':'Ativar escuta de efeitos';
   listen.setAttribute('aria-pressed',String(enabled));
  };
  async function ensureAudio(){
   if(!state.audio)state.audio=new Audio();
   await state.audio.resume();
   if(!isActive(active))return false;
   renderListen();return true;
  }
  listen.onclick=async()=>{
   try{
    if(state.audio?.state==='running'){await state.audio.suspend();status.textContent='Escuta desativada.'}
    else if(await ensureAudio())status.textContent='Escuta ativada nesta chamada.';
    renderListen();
   }catch{status.textContent='O navegador bloqueou a reprodução.'}
  };
  const volume=el('input',{type:'range',min:0,max:.55,step:.05,value:state.volume,ariaLabel:'Volume dos efeitos',oninput:event=>state.volume=Number(event.target.value)});
  const favoritesKey='roda-sound-favorites:'+me.id;
  const favorites=new Set();
  try{
   const saved=JSON.parse(localStorage.getItem(favoritesKey)||'[]');
   if(Array.isArray(saved))for(const id of saved.slice(0,64))if(sounds.has(id)||typeof id==='string'&&soundId.test(id))favorites.add(id);
  }catch{/* Use the default order when storage is unavailable. */}
  const soundList=el('div',{className:'soundboard-list'});
  const rows=new Map();
  const emptyFavorites=el('p',{className:'muted',textContent:'Marque uma estrela para salvar um efeito nos favoritos.'});
  const filter=el('button',{type:'button',textContent:'Só favoritos',ariaPressed:'false'});
  let onlyFavorites=false;
  const reorder=()=>{
   const visible=[...rows.keys()].filter(id=>!onlyFavorites||favorites.has(id))
    .sort((a,b)=>Number(favorites.has(b))-Number(favorites.has(a)));
   soundList.replaceChildren(...(visible.length?visible.map(id=>rows.get(id)):[emptyFavorites]));
  };
  filter.onclick=()=>{onlyFavorites=!onlyFavorites;filter.setAttribute('aria-pressed',String(onlyFavorites));reorder()};
  function addSound(id,sound){
   const favorite=el('button',{type:'button',ariaLabel:'Favoritar '+sound.label});
   function showFavorite(){
    favorite.textContent=favorites.has(id)?'★':'☆';
    favorite.setAttribute('aria-pressed',String(favorites.has(id)));
   }
   showFavorite();
   favorite.onclick=()=>{
    if(favorites.has(id))favorites.delete(id);else favorites.add(id);
    try{
     localStorage.setItem(favoritesKey,JSON.stringify([...favorites].slice(-64)));
    }catch{status.textContent='O navegador não salvou os favoritos para a próxima sessão.'}
    showFavorite();reorder();(favorite.isConnected?favorite:filter).focus();
   };
   rows.set(id,el('div',{className:'soundboard-row'},el('div',{className:'soundboard-card-head'},Icon('volume',16),el('b',{textContent:sound.label}),favorite),
   el('div',{className:'soundboard-card-actions'},
   el('button',{textContent:'Prévia',ariaLabel:'Ouvir prévia de '+sound.label,onclick:async()=>{
    const now=performance.now();
    if(now-(state.lastPreview??-Infinity)<350)return;
    state.lastPreview=now;
    try{
     // A prévia não muda o consentimento para escutar pacotes remotos.
     const preview={audio:new Audio(),volume:state.volume};
     try{
      await preview.audio.resume();
      if(!isActive(active))return;
      if(sounds.has(id))play(preview,id);
      else{
       const {data,error}=await sb.rpc('roda_soundboard_pcm',{target_channel:voiceChannel?.id,target_sound:id});
       if(error||typeof data!=='string')throw new Error('Efeito indisponível');
       if(isActive(active))playClip(preview,data);
      }
     }finally{setTimeout(()=>preview.audio.close().catch(()=>{}),sounds.has(id)?300:1350)}
    }catch{status.textContent='Não foi possível ouvir a prévia.'}
   }}),
   el('button',{textContent:'Enviar',ariaLabel:'Enviar efeito '+sound.label,onclick:async()=>{
    const now=performance.now();
    if(!isActive(active)||now-state.lastSend<2500){status.textContent='Espere antes de enviar outro efeito.';return}
    state.lastSend=now;
    try{
     const target=voiceChannel?.private?{peer_id:voiceChannel.peer?.id}:{channel_id:voiceChannel?.id};
     const {data,error}=await sb.functions.invoke('lk-token',{body:{...target,action:'send_sound',effect_id:id}});
     if(error?.context?.status===429){status.textContent='Espere antes de enviar outro efeito.';return}
     if(error||data?.sent!==true)throw new Error('Envio recusado');
     if(isActive(active)){if(sounds.has(id))play(state,id);else playClip(state,data.pcm);status.textContent='Efeito enviado à chamada.'}
    }catch{status.textContent='Não foi possível enviar este efeito.'}
   }}))));
  }
  for(const [id,sound] of sounds)addSound(id,sound);
  reorder();
  const serverId=voiceChannel?.private?null:voiceServer?.id;
  if(serverId)sb.from('roda_soundboard_sounds').select('id,name').eq('server_id',serverId).order('created_at').limit(12)
   .then(({data})=>{
    if(!dialog.open||!isActive(active)||voiceServer?.id!==serverId)return;
    for(const row of data||[])addSound(row.id,{label:row.name});
    reorder();
   }).catch(()=>{});
  const muteList=[...active.remoteParticipants.values()].map(participant=>{
   const identity=participant.identity;
   const mute=el('input',{type:'checkbox',checked:state.muted.has(identity),onchange:event=>{
    if(event.target.checked)state.muted.add(identity);else state.muted.delete(identity);
   }});
   return el('label',{className:'settings-check'},mute,document.createTextNode(participant.name||'Participante'));
  });
  dialog.append(el('div',{className:'quick-heading'},el('strong',{textContent:'Efeitos da chamada'}),
   el('button',{textContent:'×',ariaLabel:'Fechar efeitos da chamada',onclick:()=>dialog.close()})),
   el('div',{className:'soundboard-settings'},listen,filter,el('label',{className:'soundboard-volume'},document.createTextNode('Volume'),volume)),soundList,
   ...(muteList.length?[el('details',{className:'soundboard-muting'},el('summary',{textContent:'Silenciar participantes'}),...muteList)]:[]),status);
  dialog.addEventListener('close',()=>{state.dialog=null;dialog.remove()},{once:true});
  document.body.append(dialog);dialog.showModal();renderListen();
 }
 return {receive,open,close};
})();
