const callSoundboard=(()=>{
 const topic='roda-sound-v1';
 const sounds=new Map([
  ['brilho',{label:'Brilho',tones:[523.25,659.25,783.99]}],
  ['toque',{label:'Toque',tones:[392,523.25]}],
  ['fim',{label:'Fim de jogo',tones:[493.88,392,293.66]}]
 ]);
 const states=new WeakMap();
 const encoder=new TextEncoder(),decoder=new TextDecoder();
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
 function receive(active,payload,participant,packetTopic){
  if(packetTopic!==topic||!isActive(active)||!(payload instanceof Uint8Array)||payload.length>16||!participant||
     active.remoteParticipants.get(participant.identity)!==participant)return;
  const state=states.get(active);
  if(state?.audio?.state!=='running'||state.muted.has(participant.identity))return;
  const id=decoder.decode(payload),now=performance.now();
  if(!sounds.has(id)||now-state.lastReceive<650||now-(state.lastBySender.get(participant.identity)??-Infinity)<2500)return;
  state.lastReceive=now;
  for(const [identity,last] of state.lastBySender)if(now-last>=2500)state.lastBySender.delete(identity);
  state.lastBySender.set(participant.identity,now);
  play(state,id);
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
  const rows=[...sounds].map(([id,sound])=>el('div',{className:'soundboard-row'},el('b',{textContent:sound.label}),
   el('button',{textContent:'Prévia',ariaLabel:'Ouvir prévia de '+sound.label,onclick:async()=>{
    const now=performance.now();
    if(now-(state.lastPreview??-Infinity)<350)return;
    state.lastPreview=now;
    try{
     // A prévia não muda o consentimento para escutar pacotes remotos.
     const preview={audio:new Audio(),volume:state.volume};
     try{await preview.audio.resume();if(isActive(active))play(preview,id)}
     finally{setTimeout(()=>preview.audio.close().catch(()=>{}),300)}
    }catch{status.textContent='Não foi possível ouvir a prévia.'}
   }}),
   el('button',{textContent:'Enviar',ariaLabel:'Enviar efeito '+sound.label,onclick:async()=>{
    const now=performance.now();
    if(!isActive(active)||now-state.lastSend<2500){status.textContent='Espere antes de enviar outro efeito.';return}
    state.lastSend=now;
    try{
     await active.localParticipant.publishData(encoder.encode(id),{reliable:true,topic});
     if(isActive(active)){play(state,id);status.textContent='Efeito enviado à chamada.'}
    }catch{status.textContent='Não foi possível enviar este efeito.'}
   }})));
  const muteList=[...active.remoteParticipants.values()].map(participant=>{
   const identity=participant.identity;
   const mute=el('input',{type:'checkbox',checked:state.muted.has(identity),onchange:event=>{
    if(event.target.checked)state.muted.add(identity);else state.muted.delete(identity);
   }});
   return el('label',{className:'settings-check'},mute,document.createTextNode(participant.name||'Participante'));
  });
  dialog.append(el('div',{className:'quick-heading'},el('strong',{textContent:'Efeitos da chamada'}),
   el('button',{textContent:'×',ariaLabel:'Fechar efeitos da chamada',onclick:()=>dialog.close()})),
   listen,el('label',{className:'soundboard-volume'},document.createTextNode('Volume dos efeitos'),volume),...rows,
   ...(muteList.length?[el('h3',{textContent:'Silenciar efeitos de'}),...muteList]:[]),status);
  dialog.addEventListener('close',()=>{state.dialog=null;dialog.remove()},{once:true});
  document.body.append(dialog);dialog.showModal();renderListen();
 }
 return {receive,open,close};
})();
