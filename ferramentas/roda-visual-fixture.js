// Injetado apenas no pacote local. Nenhuma API ou dispositivo é acessado.
(() => {
 const profiles=[{id:'lia',username:'Lia',tag_number:1,status:'online',bio:'Organizo as atividades da comunidade.'},
  {id:'caio',username:'Caio',tag_number:12,status:'away',bio:'Jogos cooperativos e desenvolvimento.'},
  {id:'nina',username:'Nina',tag_number:24,status:'online',bio:'Design, café e sessões de desenho.'},
  {id:'rui',username:'Rui',tag_number:31,status:'busy',bio:'Vídeo e acessibilidade.'}];
 const server={id:'roda-local',name:'Comunidade RODA',owner:'lia'};
 const channels=[{id:'geral',name:'geral',kind:'text',category_id:'texto'},
  {id:'projetos',name:'projetos',kind:'text',category_id:'texto'},
  {id:'sala',name:'Sala principal',kind:'voice',category_id:'voz'}];
 const sample=[
  ['lia','**Bem-vindo à Comunidade RODA.**\nEste canal é para conversas, ideias e novidades dos projetos.'],
  ['caio','Deixei o roteiro da próxima sessão em #projetos. Alguém quer revisar comigo?'],
  ['nina','Posso revisar hoje. Primeiro vou conferir a organização no celular.'],
  ['nina','@Caio#0012, o roteiro está em https://exemplo.invalid/roteiro'],
  ['rui','Vou passar na Sala principal mais tarde. Podemos testar os controles de vídeo juntos.'],
  ['lia','Combinado. Quem estiver por aqui pode compartilhar a tela na sala.']
 ];
 const messages=sample.map(([user_id,content],index)=>({id:'msg-'+index,channel_id:'geral',user_id,content,
  created_at:new Date(Date.now()-(sample.length-index)*180000).toISOString()}));
 const dataByTable={profiles,messages,direct_messages:messages.slice(1,4).map((message,index)=>({...message,
  sender_id:index%2?'lia':'nina',recipient_id:index%2?'nina':'lia'}))};
 const noWrite={data:null,error:{message:'Esta prévia usa dados fictícios em modo somente leitura.'}};
 const empty={data:null,error:null};
 function query(table){
  const chain={rows:[...(dataByTable[table]||[])],write:false,one:false,
   select(){return this},order(field,{ascending=true}={}){this.rows.sort((a,b)=>String(a[field]??'').localeCompare(String(b[field]??''))*(ascending?1:-1));return this},
   eq(field,value){this.rows=this.rows.filter(row=>row[field]===value);return this},
   ilike(field,value){const term=value.replace(/^%|%$/g,'').toLowerCase();this.rows=this.rows.filter(row=>row[field]?.toLowerCase().includes(term));return this},
   limit(count){this.rows=this.rows.slice(0,count);return this},or(){return this},gte(){return this},lt(){return this},abortSignal(){return this},
   maybeSingle(){this.one=true;return this},single(){return this.maybeSingle()},
   insert(){this.write=true;return this},update(){return this.insert()},upsert(){return this.insert()},delete(){return this.insert()},
   then(resolve,reject){return Promise.resolve(this.write?noWrite:{data:this.one?this.rows[0]??null:this.rows,error:null}).then(resolve,reject)}
  };
  return chain;
 }
 function channel(){return {on(){return this},subscribe(){return this},presenceState(){return {}},untrack(){return Promise.resolve(empty)}}}
 window.supabase={createClient:()=>({from:query,channel,removeChannel:async()=>{},rpc:async()=>empty,
  auth:{onAuthStateChange(){},signOut:async()=>empty},functions:{invoke:async()=>noWrite},
  storage:{from:()=>({upload:async()=>noWrite,download:async()=>noWrite,remove:async()=>noWrite})}})};
 window.LivekitClient={Track:{Source:{Camera:'camera',Microphone:'microphone',ScreenShare:'screen_share',ScreenShareAudio:'screen_share_audio'}}};

 addEventListener('load',()=>{
  me={id:'lia',email:'lia@example.invalid'};prof=profiles[0];srv=server;servers=[server];chs=channels;
  mem=profiles.map(profile=>({user_id:profile.id,role:'member',profiles:profile}));
  roles=[{id:'design',name:'Design',position:5,color:'#ffd000'}];
  memberRoles=[{user_id:'nina',role_id:'design'}];
  serverCategories=[{id:'texto',name:'Canais de texto'},{id:'voz',name:'Canais de voz'}];
  profiles.forEach(profile=>{names[profile.id]=profile.username;profileCache.set(profile.id,profile)});
  presenceReady=true;livePresence=new Map(profiles.map(profile=>[profile.id,{status:profile.status}]));
  fetchFriends=async()=>profiles.slice(1).map(peer=>({id:'amigo-'+peer.id,status:'accepted',peer,commonServers:[server]}));
  const mark=document.createElement('span');
  mark.className='preview-label';mark.textContent='Prévia';
  mark.title='Prévia local com dados fictícios';
  mark.style.cssText='font-size:11px;letter-spacing:0;color:var(--mut)';
  document.head.append(el('style',{textContent:'@media(max-width:767px){.brand-bar{padding-inline:6px;gap:5px}.brand-bar nav button{font-size:10px;min-height:27px;padding:2px 5px}}'}));
  document.querySelector('.brand-bar').append(mark);
  function community(){
   viewMode='server';srv=server;ch=channels[0];$('#title').textContent=ch.name;drawSrvs();drawChs();drawMem();void textView(ch);
  }
  function sampleCall(){
   viewMode='server';srv=server;ch=channels[2];$('#title').textContent=ch.name;
   if(voiceStage){voiceView(ch);return}
   voiceView(ch);voiceStage=$('#view>.voice-screen');voiceChannel=ch;voiceServer=server;
   voiceStage.querySelector('#tiles').replaceChildren();
   const people=profiles.map((profile,index)=>({identity:profile.id,name:profile.username,isLocal:index===0,isMicrophoneEnabled:index!==3,
    isSpeaking:index===1,videoTrackPublications:new Map(),audioTrackPublications:new Map()}));
   const publisher=people[1];
   const streamCanvas=document.createElement('canvas');streamCanvas.width=640;streamCanvas.height=360;
   const ctx=streamCanvas.getContext('2d'),stream=streamCanvas.captureStream(3);
   function paint(){
    ctx.fillStyle='#172231';ctx.fillRect(0,0,640,360);ctx.fillStyle='#f5f5f5';ctx.font='bold 30px system-ui';
    ctx.fillText('Compartilhamento de teste',32,60);
    ['#ffd000','#329598','#9e6bc1','#456ba1','#dc765f'].forEach((color,i)=>{ctx.fillStyle=color;ctx.fillRect(55+i*113,257-i*27,62,52+i*27)});
   }
   paint();
   const track={attach(){const video=document.createElement('video');video.srcObject=stream;video.autoplay=true;setTimeout(paint,120);return video},detach(){return []}};
   publisher.videoTrackPublications.set('screen',{track,trackSid:'screen',source:'screen_share'});publisher.isScreenShareEnabled=true;
   room={state:'connected',localParticipant:people[0],remoteParticipants:new Map(people.slice(1).map(person=>[person.identity,person])),canPlaybackAudio:false};
   const stop=()=>{stream.getTracks().forEach(media=>media.stop());room=null;voiceChannel=null;voiceStage=null;updateVoiceDock();community()};
   voiceStage.querySelector('#ctl').append(el('button',{className:'cb dg',textContent:'Sair da prévia',onclick:stop},Icon('phone-off',18)));
   drawSrvs();drawChs();drawMem();draw();
  }
  const previewNav=el('nav',{ariaLabel:'Telas de demonstração'});
  previewNav.style.cssText='display:flex;gap:5px;margin-left:auto';
  for(const [label,action] of [['Comunidade',community],['Amigos',()=>showFriends()],['Chamada',sampleCall],['Configurações',()=>openSettings('appearance')]]){
   previewNav.append(el('button',{type:'button',textContent:label,onclick:action}));
  }
  document.querySelector('.brand-bar').append(previewNav);
  $('#auth').hidden=true;$('#app').hidden=false;community();
 });
})();
