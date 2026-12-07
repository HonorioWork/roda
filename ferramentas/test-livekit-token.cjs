const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {stripTypeScriptTypes} = require('node:module');
const assert = require('node:assert/strict');

const source = fs.readFileSync(path.resolve(__dirname,'../supabase/functions/lk-token/index.ts'),'utf8')
 .replace(/^import .*;\r?\n/gm,'');
const channelId = '11111111-1111-4111-8111-111111111111';
const userId = '22222222-2222-4222-8222-222222222222';
const otherId = '33333333-3333-4333-8333-333333333333';
const serverId = '44444444-4444-4444-8444-444444444444';
const env = {SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'public-fixture',LK_KEY:'fixture',
 LK_SECRET:'fixture',LK_URL:'wss://fixture.livekit.cloud',SUPABASE_SERVICE_ROLE_KEY:'service-fixture'};
const issued = [], requests = [];
let uploaded=null;
let handler, visibility = false, admin = false, granted = false, revokeDuringSign = false, providerFailure = false, budgetAllowed = false, connected = false, recentRemoval = false, soundAllowed = true;
const db = table => ({
 select(){return this},
 eq(){return this},
 async single(){
  if(table === 'channels') return {data:visibility ? {id:channelId,kind:'voice',server_id:serverId,is_private:true} : null};
  return {data:{username:'fixture'}};
 },
 async maybeSingle(){
  return {data:table === 'members' ? {role:'member'} : granted ? {user_id:otherId} : null};
 }
});
vm.runInNewContext(stripTypeScriptTypes(source), {
 Request,Response,URL,AbortSignal,btoa,atob,TextDecoder,
 Deno:{serve(fn){handler=fn},env:{get:key=>env[key]}},
 createClient:(url,key,options) => {
  if(key==='service-fixture')return {rpc:async(name,args)=>{
   if(name==='roda_put_sound'){
    assert.equal(args.target_server,serverId);
    assert.equal(args.actor,userId);
    uploaded=args;
    return {data:otherId};
   }
   assert.equal(name,'roda_take_soundboard_budget');
   assert.equal(args.actor,userId);
   assert.equal(args.room_name,channelId);
   return {data:budgetAllowed};
  }};
  assert.equal(options.global.headers.Authorization,'Bearer fixture-user');
  return {auth:{getUser:async()=>({data:{user:{id:userId}}})},from:db,
   rpc:async(name,args)=>{
    if(name==='roda_soundboard_pcm'){
     assert.equal(args.target_channel,channelId);
     return {data:args.target_sound===otherId?uploaded?.audio:null};
    }
    if(name==='roda_can_send_sound'){
     assert.equal(args.target_channel,channelId);
     return {data:soundAllowed};
    }
    if(name==='roda_member_can_enter_voice'){
     assert.equal(args.target_channel,channelId);
     assert.equal(args.target_member,otherId);
     return admin||recentRemoval?{data:granted}:{error:{code:"42501"}};
    }
    assert.equal(name,'is_admin');
    assert.equal(args.target_server,serverId);
    return {data:admin};
   }};
 },
 AccessToken:class {
  constructor(key,secret,options){this.options=options}
  addGrant(grant){this.grant=grant}
  async toJwt(){issued.push(this);if(revokeDuringSign)visibility=false;return 'fixture-token'}
 },
 fetch:async(url,options)=>{
  assert.equal(url.origin,'https://fixture.livekit.cloud');
  assert.equal(options.headers.Authorization,'Bearer fixture-token');
  requests.push({path:url.pathname,body:JSON.parse(options.body)});
  if(url.pathname.endsWith('/ListParticipants'))return Response.json({participants:[{identity:userId},{identity:otherId}]});
  if(url.pathname.endsWith('/GetParticipant'))return connected?Response.json({identity:userId,state:'ACTIVE'}):Response.json({}, {status:404});
  return Response.json({}, {status:providerFailure?503:200});
 }
});
const request = (body={channel_id:channelId}) => handler(new Request('https://fixture.invalid/lk-token',{
 method:'POST',headers:{Authorization:'Bearer fixture-user','Content-Type':'application/json'},body:JSON.stringify(body)
}));
const action = {action:'reconcile_private_room',channel_id:channelId,user_id:otherId};
(async()=>{
 assert.equal((await request()).status,403);
 assert.equal(issued.length,0);
 visibility=true;
 assert.equal((await request()).status,200);
 assert.equal(issued[0].options.identity,userId);
 assert.equal(issued[0].options.ttl,'2m');
 assert.equal(issued[0].grant.room,channelId);
 assert.equal(issued[0].grant.canPublishData,false);
 revokeDuringSign=true;
 assert.equal((await request()).status,403);
 revokeDuringSign=false;
 visibility=true;
 assert.equal((await request(action)).status,403);
 assert.equal(requests.length,0);
 recentRemoval=true;
 assert.equal((await request({...action,user_id:undefined})).status,403);
 assert.equal((await (await request(action)).json()).removed,1);
 assert.match(requests.pop().path,/\/RemoveParticipant$/);
 recentRemoval=false;
 admin=true;
 granted=true;
 assert.equal((await request(action)).status,200);
 assert.equal(requests.length,0);
 granted=false;
 assert.equal((await (await request(action)).json()).removed,1);
 assert.match(requests[0].path,/\/RemoveParticipant$/);
 assert.equal(requests[0].body.identity,otherId);
 assert.equal(requests[0].body.room,channelId);
 assert.ok(requests[0].body.revoke_token_ts>=Math.floor(Date.now()/1000));
 assert.equal(issued.at(-1).grant.roomAdmin,true);
 assert.equal(issued.at(-1).grant.room,channelId);
 assert.equal((await request({action:action.action,channel_id:channelId})).status,200);
 assert.equal(requests.length,3);
 providerFailure=true;
 assert.equal((await request(action)).status,502);
 providerFailure=false;
 const sound={action:'send_sound',channel_id:channelId,effect_id:'brilho'};
 const initial=requests.length;
 assert.equal((await request({...sound,effect_id:'bad'})).status,400);
 visibility=false;
 assert.equal((await request(sound)).status,403);
 visibility=true;
 soundAllowed=false;
 assert.equal((await request(sound)).status,403);
 soundAllowed=true;
 assert.equal((await request(sound)).status,429);
 assert.equal(requests.length,initial);
 budgetAllowed=true;
 assert.equal((await request(sound)).status,403);
 assert.match(requests.at(-1).path,/\/GetParticipant$/);
 connected=true;
 assert.equal((await (await request(sound)).json()).sent,true);
 assert.match(requests.at(-1).path,/\/SendData$/);
 assert.equal(requests.at(-1).body.topic,'roda-sound-v2');
 assert.deepEqual(JSON.parse(atob(requests.at(-1).body.data)),{id:'brilho',sender:userId});
 const bytes=Buffer.alloc(44+1600);
 bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
 bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
 bytes.writeUInt32LE(8000,24);bytes.writeUInt32LE(16000,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
 bytes.write('data',36);bytes.writeUInt32LE(1600,40);
 const upload={action:'upload_sound',server_id:serverId,name:'Som local',audio:bytes.toString('base64')};
 admin=false;
 assert.equal((await request(upload)).status,403);
 admin=true;
 assert.equal((await request({...upload,audio:'AAECAw=='})).status,400);
 assert.equal((await request({...upload,audio:'a'.repeat(535000)})).status,400);
 const invalid=Buffer.from(bytes);invalid.writeUInt32LE(1,4);
 assert.equal((await request({...upload,audio:invalid.toString('base64')})).status,400);
 const over=Buffer.alloc(44+20002);bytes.copy(over,0,0,44);over.writeUInt32LE(over.length-8,4);over.writeUInt32LE(over.length-44,40);
 assert.equal((await request({...upload,audio:over.toString('base64')})).status,400);
 assert.equal((await request(upload)).status,201);
 assert.equal(uploaded.milliseconds,100);
 assert.equal(Buffer.from(uploaded.audio,'base64').length,800);
 assert.equal((await request({...sound,effect_id:serverId})).status,404);
 assert.equal((await (await request({...sound,effect_id:otherId})).json()).pcm,uploaded.audio);
 assert.deepEqual(JSON.parse(atob(requests.at(-1).body.data)),{id:otherId,sender:userId,pcm:uploaded.audio});
 console.log('PASS: private room authorization and review, server relay rejects rate-limit and room absence');
})().catch(error=>{console.error(error);process.exitCode=1});
