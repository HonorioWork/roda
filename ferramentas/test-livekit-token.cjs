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
 LK_SECRET:'fixture',LK_URL:'wss://fixture.livekit.cloud'};
const issued = [], requests = [];
let handler, visibility = false, admin = false, granted = false, revokeDuringSign = false, providerFailure = false;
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
 Request,Response,URL,AbortSignal,
 Deno:{serve(fn){handler=fn},env:{get:key=>env[key]}},
 createClient:(url,key,options) => {
  assert.equal(options.global.headers.Authorization,'Bearer fixture-user');
  return {auth:{getUser:async()=>({data:{user:{id:userId}}})},from:db,
   rpc:async(name,args)=>{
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
 assert.equal(issued[0].grant.canPublishData,true);
 revokeDuringSign=true;
 assert.equal((await request()).status,403);
 revokeDuringSign=false;
 visibility=true;
 assert.equal((await request(action)).status,403);
 assert.equal(requests.length,0);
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
 console.log('PASS: join denies revoked credentials, room review enforces admin and member access, provider failure is visible');
})().catch(error=>{console.error(error);process.exitCode=1});
