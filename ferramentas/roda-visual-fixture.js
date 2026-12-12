// Injetado apenas no pacote local. Nenhuma API ou dispositivo é acessado.
(() => {
 const profiles=[{id:'lia',username:'Lia',tag_number:1,status:'online',bio:'Organizo as atividades da comunidade.'},
  {id:'caio',username:'Caio',tag_number:12,status:'away',bio:'Jogos cooperativos e desenvolvimento.'},
  {id:'nina',username:'Nina',tag_number:24,status:'online',bio:'Design, café e sessões de desenho.'},
  {id:'rui',username:'Rui',tag_number:31,status:'busy',bio:'Vídeo e acessibilidade.'}];
 profiles.push({id:'bia',username:'Bia',tag_number:42,status:'online'},
  {id:'leo',username:'Leo',tag_number:48,status:'online'},{id:'iris',username:'Íris',tag_number:57,status:'invisible'},
  {id:'teo',username:'Teo',tag_number:61,status:'invisible'});
 const server={id:'roda-local',name:'Comunidade RODA',owner:'lia'};
 const demoServers=[server,{id:'studio',name:'Estúdio Criativo',owner:'nina'},{id:'jogos',name:'Clube de Jogos',owner:'rui'}];
 const channels=[{id:'geral',name:'geral',kind:'text',category_id:'texto'},
  {id:'projetos',name:'projetos',kind:'text',category_id:'texto'},
  {id:'sala',name:'Sala principal',kind:'voice',category_id:'voz'},
  {id:'regras',name:'regras',kind:'text',category_id:'inicio'},
  {id:'avisos',name:'avisos',kind:'text',category_id:'inicio'},
  {id:'apresentacoes',name:'apresentações',kind:'text',category_id:'inicio'},
  {id:'midia',name:'mídia',kind:'text',category_id:'texto'},
  {id:'equipe',name:'equipe',kind:'text',category_id:'texto',is_private:true},
  {id:'estudio',name:'Estúdio',kind:'voice',category_id:'voz'}].map((c,position)=>({...c,position,server_id:server.id}));
 const categories=[['inicio','Primeiros passos'],['texto','Comunidade'],['voz','Canais de voz']]
  .map(([id,name],position)=>({id,name,position,server_id:server.id}));
 const members=demoServers.flatMap(group=>profiles.map(profile=>({server_id:group.id,user_id:profile.id,role:'member',profiles:profile})));
 const sample=[
  ['lia','**Bem-vindo à Comunidade RODA.**\nEste canal é para conversas, ideias e novidades dos projetos.'],
  ['caio','Deixei o roteiro da próxima sessão em #projetos. Alguém quer revisar comigo?'],
  ['nina','Posso revisar hoje. Primeiro vou conferir a organização no celular.'],
  ['nina','@Caio#0012, o roteiro está em https://exemplo.invalid/roteiro'],
  ['rui','Vou passar na Sala principal mais tarde. Podemos testar os controles de vídeo juntos.'],
  ['lia','Combinado. Quem estiver por aqui pode compartilhar a tela na sala.'],
  ['bia','Separei três ideias para a próxima rodada. Podemos começar pelas que cabem em uma sessão curta.'],
  ['leo','Boa! Fico com a lista de materiais. Deixo as revisões em #projetos.'],
  ['nina','**Sugestão para sábado**\nComeçamos pelo protótipo e reservamos quinze minutos no final para juntar o feedback.'],
  ['caio','Às 19h funciona para mim. Se alguém chegar mais tarde, deixo um resumo aqui no canal.']
 ];
 const start=new Date(2026,11,8,19,0).getTime();
 const messages=sample.map(([user_id,content],index)=>({id:'msg-'+index,channel_id:'geral',user_id,content,
  created_at:new Date(start+index*180000+(index<4?-86400000:0)).toISOString(),...(index===7?{reply_to:'msg-6'}:{})}));
 const extraChannels=demoServers.slice(1).map(group=>({id:group.id+'-geral',server_id:group.id,kind:'text',name:'geral',position:0}));
 const demoRoles=[{id:'design',name:'Design',position:5,color:'#ffd000',server_id:server.id}];
 const demoAssignments=[{user_id:'nina',role_id:'design',server_id:server.id}];
 const dataByTable={profiles,categories,members,roles:demoRoles,member_roles:demoAssignments,channels:[...channels,...extraChannels],
  messages:[...messages,...[channels[1],...extraChannels].map(c=>({id:c.id+'-hello',channel_id:c.id,user_id:'nina',
   content:c.id==='projetos'?'Aqui ficam as revisões e os próximos passos dos projetos.':'Este é o canal geral deste servidor de demonstração.',created_at:new Date(start).toISOString()}))],
  direct_messages:messages.slice(1,4).map((message,index)=>({...message,
  sender_id:index%2?'lia':'nina',recipient_id:index%2?'nina':'lia'}))};
 const noWrite={data:null,error:{message:'Esta prévia usa dados fictícios em modo somente leitura.'}};
 const empty={data:null,error:null};
 function query(table){
  const chain={rows:[...(dataByTable[table]||[])],write:false,one:false,
   select(){return this},order(field,{ascending=true}={}){this.rows.sort((a,b)=>String(a[field]??'').localeCompare(String(b[field]??''))*(ascending?1:-1));return this},
   eq(field,value){this.rows=this.rows.filter(row=>row[field]===value);return this},
   in(field,values){this.rows=this.rows.filter(row=>values.includes(row[field]));return this},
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
  if(new URLSearchParams(location.search).has('login'))return;
  const originalServerCover=serverCover;
  serverCover=group=>{
   if(group.id!==server.id)return originalServerCover(group);
   const cover=el('canvas',{className:'server-cover',width:480,height:192,ariaHidden:'true'});
   const ctx=cover.getContext('2d');
   ctx.fillStyle='#243235';ctx.fillRect(0,0,480,192);
   ctx.fillStyle='#ffd000';ctx.beginPath();ctx.arc(356,67,38,0,2*Math.PI);ctx.fill();
   for(const [color,points] of [['#766543',[[0,140],[104,59],[165,115],[255,48],[360,130],[480,84]]],
    ['#283432',[[0,143],[74,107],[150,145],[233,100],[316,147],[404,103],[480,125]]],
    ['#101817',[[0,166],[109,140],[198,167],[323,126],[421,159],[480,136]]]]){
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(0,192);
    for(const [x,y] of points)ctx.lineTo(x,y);
    ctx.lineTo(480,192);ctx.fill();
   }
   return [cover];
  };
  me={id:'lia',email:'lia@example.invalid'};prof=profiles[0];srv=server;servers=demoServers;chs=channels;
  mem=members.filter(member=>member.server_id===server.id);
  roles=demoRoles;
  memberRoles=demoAssignments;
  serverCategories=categories;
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
  if(!document.body.hasAttribute('data-community-preview'))document.querySelector('.brand-bar').append(previewNav);
  if(nativeWindows)document.head.append(el('style',{textContent:'html.native-windows #app {padding-top:var(--brand-row)} html.native-windows .brand-bar {display:flex}'}));
  $('#auth').hidden=true;$('#app').hidden=false;community();
 });
})();
