const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {stripTypeScriptTypes}=require('node:module');
const assert=require('node:assert/strict');
const source=fs.readFileSync(path.resolve(__dirname,'../supabase/functions/lk-token/index.ts'),'utf8')
 .replace(/^import .*;\r?\n/gm,'');
const channelId='11111111-1111-4111-8111-111111111111';
const userId='22222222-2222-4222-8222-222222222222';
let handler,visibility=false,issued=[];
const env={SUPABASE_URL:'https://fixture.invalid',SUPABASE_ANON_KEY:'public-fixture',LK_KEY:'fixture',LK_SECRET:'fixture',LK_URL:'wss://fixture.invalid'};
const db=table=>({
 select(){return this},
 eq(column,value){assert.equal(column,'id');assert.equal(value,table==='channels'?channelId:userId);return this},
 async single(){return {data:table==='channels'?(visibility?{id:channelId,kind:'voice'}:null):{username:'fixture'}}}
});
vm.runInNewContext(stripTypeScriptTypes(source),{
 Request,Response,URL,
 Deno:{serve(fn){handler=fn},env:{get:key=>env[key]}},
 createClient:(url,key,options)=>{
  assert.equal(options.global.headers.Authorization,'Bearer fixture-user');
  return {auth:{getUser:async()=>({data:{user:{id:userId}}})},from:db};
 },
 AccessToken:class{
  constructor(key,secret,options){this.options=options}
  addGrant(grant){this.grant=grant}
  async toJwt(){issued.push(this);return 'fixture-token'}
 }
});
const request=()=>handler(new Request('https://fixture.invalid/lk-token',{method:'POST',
 headers:{Authorization:'Bearer fixture-user','Content-Type':'application/json'},body:JSON.stringify({channel_id:channelId})}));
(async()=>{
 assert.equal((await request()).status,403);
 assert.equal(issued.length,0);
 visibility=true;
 assert.equal((await request()).status,200);
 assert.equal(issued[0].options.identity,userId);
 assert.equal(issued[0].options.ttl,'10m');
 assert.equal(issued[0].grant.room,channelId);
 assert.equal(issued[0].grant.canPublishData,true);
 console.log('PASS: token handler denies invisible channels before signing, scopes allowed channel and data grant');
})().catch(error=>{console.error(error);process.exitCode=1});
