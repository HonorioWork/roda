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

    let body: { action?: unknown; channel_id?: unknown; peer_id?: unknown; user_id?: unknown; effect_id?: unknown };
    try { body = await request.json(); }
    catch { return json({ error: "Envie um pedido válido." }, 400); }

    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "Envie um pedido válido." }, 400);
    const reconcile = body.action === "reconcile_private_room";
    const sendSound = body.action === "send_sound";
    const effect = body.effect_id;
    if (sendSound && (typeof effect !== "string" || !soundEffects.has(effect))) {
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
          data: btoa(JSON.stringify({id: effect, sender: user.id})),
        });
        return result.ok ? json({ sent: true }) : json({ error: "Não foi possível enviar o efeito." }, 502);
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
