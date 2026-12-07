import { AccessToken } from "npm:livekit-server-sdk@2.9.2";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: Record<string, unknown>, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
});

const soundEffects = new Set(["brilho", "toque", "fim"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function decodeSoundWav(encoded: string) {
  if(encoded.length>524288 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw new Error("Arquivo inválido");
  const bytes=Uint8Array.from(atob(encoded),char=>char.charCodeAt(0));
  const view=new DataView(bytes.buffer);
  const tag=(at:number)=>String.fromCharCode(...bytes.subarray(at,at+4));
  if(bytes.length<44||tag(0)!=="RIFF"||tag(8)!=="WAVE"||view.getUint32(4,true)+8!==bytes.length)throw new Error("WAV inválido");
  let channels=0,rate=0,align=0,start=0,size=0,formatFound=false,dataFound=false;
  for(let at=12;at<bytes.length;){
    if(at+8>bytes.length)throw new Error("Bloco WAV incompleto");
    const length=view.getUint32(at+4,true),body=at+8,next=body+length+(length%2);
    if(next>bytes.length)throw new Error("Bloco WAV excede o arquivo");
    if(tag(at)==="fmt "){
      if(formatFound||length<16||view.getUint16(body,true)!==1||view.getUint16(body+14,true)!==16)throw new Error("Use PCM de 16 bits");
      formatFound=true;
      channels=view.getUint16(body+2,true);rate=view.getUint32(body+4,true);align=view.getUint16(body+12,true);
      if(![1,2].includes(channels)||rate<8000||rate>48000||align!==channels*2||
         view.getUint32(body+8,true)!==rate*align)throw new Error("Formato PCM incompatível");
    }
    if(tag(at)==="data"){
      if(dataFound)throw new Error("Áudio duplicado");
      dataFound=true;start=body;size=length;
    }
    at=next;
  }
  if(!formatFound||!dataFound||size%align)throw new Error("Amostras inválidas");
  const count=size/align;
  if(count/rate<.001||count/rate>1.25)throw new Error("O efeito deve durar até 1,25 segundo");
  const output=new Uint8Array(Math.ceil(count*8000/rate));
  for(let index=0;index<output.length;index++){
    const from=Math.floor(index*rate/8000),to=Math.min(count,Math.floor((index+1)*rate/8000));
    let sum=0;
    for(let frame=from;frame<to;frame++)for(let side=0;side<channels;side++)
      sum+=view.getInt16(start+frame*align+side*2,true);
    output[index]=Math.max(0,Math.min(255,Math.round(sum/Math.max(1,(to-from)*channels)/256+128)));
  }
  return {pcm:btoa(String.fromCharCode(...output)),durationMs:Math.ceil(output.length/8)};
}

async function readVoiceBody(request:Request) {
  const reader=request.body?.getReader();
  if(!reader)return null;
  const decoder=new TextDecoder('utf-8',{fatal:true});
  let text='',size=0;
  try{
    for(;;){
      const {value,done}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>530000){await reader.cancel();throw new Error("Pedido muito grande")}
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  }finally{reader.releaseLock()}
}

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return json({ error: "Use POST para entrar na sala." }, 405);

  try {
    const authorization = request.headers.get("Authorization");
    if (!authorization?.startsWith("Bearer ")) return json({ error: "Entre na sua conta para usar a voz." }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    let supabaseKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!supabaseKey) {
      try {
        supabaseKey = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") || "{}").default;
      } catch { /* configuração padrão ausente */ }
    }
    if (!supabaseUrl || !supabaseKey) return json({ error: "A função de voz está sem a configuração do Supabase." }, 503);

    const supabase = createClient(supabaseUrl, supabaseKey, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) return json({ error: "Sua sessão expirou. Entre novamente." }, 401);

    let body: { action?: unknown; channel_id?: unknown; peer_id?: unknown; user_id?: unknown; effect_id?: unknown; server_id?: unknown; name?: unknown; audio?: unknown };
    try { body = await readVoiceBody(request); }
    catch { return json({ error: "Envie um pedido válido." }, 400); }

    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Envie um pedido válido." }, 400);
    function serviceClient() {
      let serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!serviceKey) {
        try {
          serviceKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
        } catch { /* configuração padrão ausente */ }
      }
      return serviceKey ? createClient(supabaseUrl!, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      }) : null;
    }

    if(body.action==="upload_sound"){
      if(typeof body.server_id!=="string"||!uuid.test(body.server_id)||
         typeof body.name!=="string"||body.name.trim().length<1||body.name.trim().length>40||
         typeof body.audio!=="string")return json({error:"Informe o servidor, nome e arquivo WAV."},400);
      const {data:admin,error:adminError}=await supabase.rpc("is_admin",{target_server:body.server_id});
      if(adminError||admin!==true)return json({error:"Apenas administradores podem cadastrar efeitos."},403);
      let sound;
      try{sound=decodeSoundWav(body.audio)}catch{return json({error:"Use um WAV PCM de 16 bits com até 1,25 segundo e 384 KiB."},400)}
      const service=serviceClient();
      if(!service)return json({error:"Cadastro de efeitos indisponível."},503);
      const {data,error}=await service.rpc("roda_put_sound",{
        target_server:body.server_id,actor:user.id,label:body.name.trim(),audio:sound.pcm,milliseconds:sound.durationMs,
      });
      if(error||typeof data!=="string")return json({error:error?.code==="23514"?"O servidor já tem 12 efeitos.":"Não foi possível cadastrar o efeito."},error?.code==="23514"?409:503);
      return json({id:data,duration_ms:sound.durationMs},201);
    }
    const reconcile = body.action === "reconcile_private_room";
    const sendSound = body.action === "send_sound";
    const effect = body.effect_id;
    if (sendSound && (typeof effect !== "string" || !soundEffects.has(effect) && !uuid.test(effect))) {
      return json({ error: "Efeito desconhecido." }, 400);
    }
    if (body.action !== undefined && !reconcile && !sendSound) return json({ error: "Ação inválida." }, 400);
    const requestedUser = body.user_id;
    if (reconcile && (typeof body.channel_id !== "string" || !uuid.test(body.channel_id) ||
        (requestedUser !== undefined && (typeof requestedUser !== "string" || !uuid.test(requestedUser))))) {
      return json({ error: "Selecione um canal e um membro válidos." }, 400);
    }

    let serverId: string | undefined;
    let roomName = "";
    let channelRoom = false;
    if (typeof body.channel_id === "string" && uuid.test(body.channel_id)) {
      const { data: channel, error } = await supabase.from("channels").select("id,kind,server_id").eq("id", body.channel_id).single();
      if (error || !channel || channel.kind !== "voice") return json({ error: "Você não tem acesso a este canal de voz." }, 403);
      if (reconcile) {
        const { data: admin, error: adminError } = await supabase.rpc("is_admin", { target_server: channel.server_id });
        if (adminError) return json({ error: "Não foi possível verificar a moderação." }, 503);
        if (admin !== true) {
          if (typeof requestedUser !== "string" || requestedUser === user.id) {
            return json({ error: "Apenas administradores podem revisar toda a sala." }, 403);
          }
          const {data: access,error: reviewError} = await supabase.rpc("roda_member_can_enter_voice", {
            target_channel: channel.id,target_member: requestedUser,
          });
          if (reviewError || typeof access !== "boolean") return json({ error: "Você não pode revisar este participante." }, 403);
          if (access) return json({ removed: 0 });
        }
        const { data: state, error: stateError } = await supabase.from("channels").select("is_private").eq("id", channel.id).single();
        if (stateError) return json({ error: "Não foi possível consultar a privacidade do canal." }, 503);
        if (!state?.is_private) return json({ error: "O canal não está privado." }, 409);
        serverId = channel.server_id;
      }
      roomName = channel.id;
      channelRoom = true;
    } else if (typeof body.peer_id === "string" && uuid.test(body.peer_id) && body.peer_id !== user.id) {
      const peerId = body.peer_id;
      const { data: friendship, error } = await supabase.from("friendships").select("id")
        .eq("status", "accepted")
        .or(`and(sender_id.eq.${user.id},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${user.id})`)
        .maybeSingle();
      if (error || !friendship) return json({ error: "A chamada privada está disponível apenas entre amigos." }, 403);
      roomName = `dm-${[user.id, peerId].sort().join("-")}`;
    } else {
      return json({ error: "Selecione uma chamada válida." }, 400);
    }

    let key = Deno.env.get("LK_KEY");
    let secret = Deno.env.get("LK_SECRET");
    let url = Deno.env.get("LK_URL");

    // Somente service_role pode obter as credenciais de mídia do Vault.
    if (!key || !secret || !url) {
      const { data: config } = (await serviceClient()?.rpc("roda_voice_config").single()) || {};
      key ||= config?.lk_key;
      secret ||= config?.lk_secret;
      url ||= config?.lk_url;
    }
    if (!key || !secret || !url) return json({ error: "O servidor de voz ainda não foi configurado." }, 503);
    try { if (new URL(url).protocol !== "wss:") throw new Error(); }
    catch { return json({ error: "O endereço seguro do servidor de voz é inválido." }, 503); }

    if ((reconcile && serverId) || sendSound) {
      const endpoint = new URL(url);
      endpoint.protocol = "https:";
      const management = new AccessToken(key, secret, { ttl: "30s" });
      management.addGrant({ room: roomName, roomAdmin: true });
      const managementJwt = await management.toJwt();
      const roomRequest = (method: string, data: Record<string, unknown>) =>
        fetch(new URL("/twirp/livekit.RoomService/" + method, endpoint), {
          method: "POST",
          headers: { Authorization: "Bearer " + managementJwt, "Content-Type": "application/json" },
          body: JSON.stringify({ room: roomName, ...data }),
          signal: AbortSignal.timeout(6000),
        });
      if (sendSound) {
        async function canSendInChannel() {
          if (!channelRoom) return true;
          const {data,error} = await supabase.rpc("roda_can_send_sound",{target_channel:roomName});
          if (error || typeof data!=="boolean") return null;
          return data;
        }
        const permission=await canSendInChannel();
        if (permission === null) return json({error:"Permissões de efeitos indisponíveis."},503);
        if (!permission) return json({error:"Você não pode enviar efeitos neste canal."},403);
        let pcm:string|null=null;
        if(typeof effect==="string"&&!soundEffects.has(effect)){
          if(!channelRoom)return json({error:"Este efeito pertence a um servidor."},400);
          const {data,error}=await supabase.rpc("roda_soundboard_pcm",{target_channel:roomName,target_sound:effect});
          if(error||typeof data!=="string")return json({error:"Efeito indisponível neste canal."},404);
          pcm=data;
        }
        const service = serviceClient();
        if (!service) return json({ error: "Soundboard indisponível." }, 503);
        const { data: budget, error: budgetError } = await service.rpc("roda_take_soundboard_budget", {
          actor: user.id, room_name: roomName,
        });
        if (budgetError || typeof budget !== "boolean") return json({ error: "Soundboard indisponível." }, 503);
        if (!budget) return json({ error: "Espere antes de enviar outro efeito." }, 429);
        const connected = await roomRequest("GetParticipant", {identity: user.id});
        if (connected.status === 404) return json({ error: "Entre na chamada para enviar efeitos." }, 403);
        if (!connected.ok) return json({ error: "Não foi possível conferir a chamada." }, 502);
        const participant = await connected.json();
        if (participant.identity !== user.id || (participant.state !== "ACTIVE" && participant.state !== 2)) {
          return json({ error: "Entre na chamada para enviar efeitos." }, 403);
        }
        const stillAllowed=await canSendInChannel();
        if (stillAllowed === null) return json({error:"Permissões de efeitos indisponíveis."},503);
        if (!stillAllowed) return json({error:"Você não pode enviar efeitos neste canal."},403);
        const result = await roomRequest("SendData", {
          topic: "roda-sound-v2",
          kind: "RELIABLE",
          data: btoa(JSON.stringify({id: effect, sender: user.id,...(pcm?{pcm}:{})})),
        });
        return result.ok ? json({ sent: true,...(pcm?{pcm}:{}) }) : json({ error: "Não foi possível enviar o efeito." }, 502);
      }
      let identities: string[];
      if (typeof requestedUser === "string") {
        identities = [requestedUser];
      } else {
        const active = await roomRequest("ListParticipants", {});
        if (active.status === 404) return json({ removed: 0 });
        if (!active.ok) return json({ error: "Não foi possível consultar a sala de voz." }, 502);
        const { participants } = await active.json();
        identities = (participants || []).map((entry: { identity: string }) => entry.identity);
      }

      let removed = 0;
      for (const identity of identities) {
        if (!uuid.test(identity) || identity === user.id) continue;
        const verdict = await supabase.rpc("roda_member_can_enter_voice", {target_channel: roomName,target_member: identity});
        if (verdict.error || typeof verdict.data !== "boolean") return json({ error: "Não foi possível conferir o acesso à sala." }, 503);
        if (verdict.data) continue;
        const strictCutoff = endpoint.hostname.endsWith(".livekit.cloud") || Deno.env.get("LK_CLOUD") === "true";
        const response = await roomRequest("RemoveParticipant", {
          identity,
          ...(strictCutoff ? { revoke_token_ts: Math.floor(Date.now() / 1000) + 2 } : {}),
        });
        if (!response.ok && !(response.status === 404 && !strictCutoff)) {
          return json({ error: "A remoção na sala de voz precisa ser repetida.", removed }, 502);
        }
        if (response.ok) removed++;
      }
      return json({ removed });
    }

    const { data: profile } = await supabase.from("profiles").select("username").eq("id", user.id).single();
    const token = new AccessToken(key, secret, {
      identity: user.id,
      name: profile?.username || "Participante",
      ttl: channelRoom ? "2m" : "2h",
    });
    token.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: false });
    const signedToken = await token.toJwt();
    if (channelRoom) {
      const { data: current, error } = await supabase.from("channels").select("id,kind").eq("id", roomName).single();
      if (error || !current || current.kind !== "voice") return json({ error: "Você não tem acesso a este canal de voz." }, 403);
    }
    return json({ token: signedToken, url });
  } catch {
    return json({ error: "Não foi possível preparar a chamada. Tente novamente em instantes." }, 500);
  }
});
