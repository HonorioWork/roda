const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {checkPublished} = require('./verificar-roda-beta.cjs');

const root = path.resolve(__dirname, '..');
const supabase = 'https://roda-test.example.invalid';
const web = 'https://roda-beta.example.invalid';
const output = execFileSync(process.execPath, [path.join(__dirname, 'preparar-roda-teste.cjs')], {
 encoding: 'utf8', env: {...process.env, RODA_TEST_SUPABASE_URL:supabase,
  RODA_TEST_SUPABASE_KEY:'sb_publishable_fixture', RODA_BETA_WEB_URL:web}
}).trim();
const read = file => fs.readFileSync(path.join(output, file), 'utf8');
const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');

(async () => {
 const manifest = JSON.parse(read('pacote-beta.json'));
 assert.equal(manifest.web, web);
 assert.deepEqual(JSON.parse(read('web/roda-beta.json')), {build:manifest.build, supabase});
 assert.match(read('web/index.html'), /roda-test\.example\.invalid/);
 assert.match(read('Abrir-Roda-Beta.cmd'), /roda-beta\.example\.invalid/);
 assert.equal(fs.existsSync(path.join(output, 'web', 'configuracao')), false);
 assert.equal(Object.keys(manifest).includes('key'), false);
 const manifestPath=path.join(output,'pacote-beta.json');
 const remote=cfg=>async (requested,options)=>{
  assert.equal(requested.origin,web);
  assert.equal(options.redirect,'error');
  return requested.pathname.endsWith('.json')?Response.json(cfg):new Response(read('web/index.html'));
 };
 await checkPublished(manifestPath,remote({build:manifest.build,supabase}));
 await assert.rejects(checkPublished(manifestPath,remote({build:'outdated',supabase})),/outra versão/);


 const dist = path.join(root,'bin/roda-postgres-test/package/dist');
 const {PGlite} = await import(pathToFileURL(path.join(dist,'index.js')));
 const db = new PGlite();
 try {
  await db.exec(`
   CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
   CREATE SCHEMA auth; CREATE SCHEMA storage; CREATE SCHEMA vault;
   CREATE TABLE auth.users(id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb, last_sign_in_at timestamptz);
   CREATE TABLE storage.buckets(id text PRIMARY KEY, name text, public boolean, file_size_limit bigint);
   CREATE TABLE storage.objects(bucket_id text, name text);
   ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
   CREATE TABLE vault.decrypted_secrets(name text, decrypted_secret text);
   CREATE PUBLICATION supabase_realtime;
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    'SELECT nullif(current_setting(''roda.test_uid'',true),'''')::uuid';
   CREATE FUNCTION storage.foldername(path text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
    'SELECT (string_to_array(path, ''/''))[1:1]';
   CREATE FUNCTION storage.allow_any_operation(ops text[]) RETURNS boolean LANGUAGE sql STABLE AS
     'SELECT coalesce(current_setting(''roda.storage_operation'',true) = any(ops),false)';
   GRANT USAGE ON SCHEMA auth,storage TO authenticated;
   GRANT SELECT ON storage.objects TO authenticated;
  `);
  // PGlite provides native gen_random_uuid but cannot load its pgcrypto bundle on this host.
  const generated = read('configuracao/instalar-beta-vazio.sql');
  assert.match(generated,/create extension if not exists pgcrypto;/);
  const setup = generated.replace('create extension if not exists pgcrypto;','');
  await db.exec(setup);
  await assert.rejects(db.exec(setup), /projeto Supabase vazio/);
  await db.exec('rollback');
  const [admin,member,outsider,server,other,firstRole,nextRole,foreignRole]=Array.from({length:8},(_,i)=>uuid(i+1));
  for(const [id,email] of [[admin,'admin'],[member,'member'],[outsider,'out']]) {
   await db.query("insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,'{}')",[id,email+'@example.invalid']);
  }
  await db.query("insert into servers(id,name,owner,invite_code) values ($1,'Beta A',$3,'fixture-a'),($2,'Beta B',$4,'fixture-b')",[server,other,admin,outsider]);
  await db.query("insert into members(server_id,user_id) values($1,$2)",[server,member]);
  await db.query("insert into roles(id,server_id,name) values ($1,$4,'Primeiro'),($2,$4,'Segundo'),($3,$5,'Outro')",[firstRole,nextRole,foreignRole,server,other]);
  const identity=async id=>{
   await db.exec('reset role');
   await db.query("select set_config('roda.test_uid',$1,false)",[id]);
   await db.exec('set role authenticated');
  };
  const assign=(id,role)=>db.query('select public.roda_set_member_role($1,$2,$3)',[server,id,role]);
  const assigned=async()=> (await db.query('select role_id from member_roles where server_id=$1 and user_id=$2',[server,member])).rows.map(row=>row.role_id);
  await identity(admin);
  await assign(member,firstRole);
  const reorder=(order,expected)=>db.query('select roda_reorder_roles($1,$2,$3)',[server,order,expected]);
  const roleOrder=async()=> (await db.query('select id from roles where server_id=$1 order by position desc,id',[server])).rows.map(row=>row.id);
  await assert.rejects(reorder([nextRole,foreignRole],[firstRole,nextRole]),{code:'22023'});
  assert.deepEqual(await roleOrder(),[firstRole,nextRole]);
  await reorder([nextRole,firstRole],[firstRole,nextRole]);
  assert.deepEqual(await roleOrder(),[nextRole,firstRole]);
  await assert.rejects(reorder([firstRole,nextRole],[firstRole,nextRole]),{code:'40001'});
  const audit=await db.query("select action,target_type,actor_id from audit_log where server_id=$1 order by id",[server]);
  assert.deepEqual(audit.rows.map(row=>row.action),['insert','update','update']);
  assert.ok(audit.rows.every(row=>row.actor_id===admin));
  await assert.rejects(db.query("insert into audit_log(server_id,actor_id,action) values ($1,$2,'fabricado')",[server,admin]),{code:'42501'});
  await identity(member);
  await assert.rejects(reorder([firstRole,nextRole],[nextRole,firstRole]),{code:'42501'});
  assert.deepEqual((await db.query('select id from audit_log')).rows,[]);
  await identity(outsider);
  assert.deepEqual((await db.query('select id from audit_log')).rows,[]);
  await identity(admin);

  await assert.rejects(assign(member,foreignRole), {code:'23503'});
  await assert.rejects(assign(admin,firstRole), {code:'42501'});
  await assert.rejects(db.query('insert into member_roles values ($1,$2,$3)',[server,member,foreignRole]), {code:'23503'});
  await assert.rejects(db.query('insert into member_roles values ($1,$2,$3)',[server,outsider,nextRole]), {code:'23503'});
  assert.deepEqual(await assigned(),[firstRole]);
  await identity(member);
  await assert.rejects(assign(member,nextRole), {code:'42501'});
  await identity(outsider);
  await assert.rejects(assign(member,nextRole), {code:'42501'});
  await identity(admin);
  await assign(member,nextRole);
  assert.deepEqual(await assigned(),[nextRole]);
  await assign(member,null);
  assert.deepEqual(await assigned(),[]);
  await db.exec('reset role');
  const channel=uuid(9),file=admin+'/imagem.png';
  await db.query("insert into channels(id,server_id,name,kind,is_private) values ($1,$2,'Privado','text',true)",[channel,server]);
  await db.query("insert into storage.objects values ('message-files',$1)",[file]);
  await db.query("insert into messages(channel_id,user_id,content,attachment_path) values ($1,$2,'Teste',$3)",[channel,admin,file]);
  await db.query('insert into channel_access_members values ($1,$2,$3)',[server,channel,member]);
  await identity(member);
  const files=async operation=>{
   await db.query("select set_config('roda.storage_operation',$1,false)",[operation]);
   return (await db.query('select name from storage.objects')).rows.map(row=>row.name);
  };
  assert.deepEqual(await files('object.get_authenticated'),[file]);
  for(const operation of ['object.sign','object.sign_many','render.image_sign'])assert.deepEqual(await files(operation),[]);
  await identity(admin);
  assert.deepEqual(await files('object.sign'),[]);
  assert.deepEqual(await files('object.get_authenticated'),[file]);
  await db.query('delete from channel_access_members where channel_id=$1 and user_id=$2',[channel,member]);
  await identity(member);
  assert.deepEqual(await files('object.get_authenticated'),[]);

  await identity(admin);
  const newInvite=async()=> (await db.query('insert into roda_server_invites(server_id,duration_hours,max_uses) values ($1,1,1) returning code',[server])).rows[0].code;
  const active=await newInvite(),expired=await newInvite(),revoked=await newInvite();
  await db.query('delete from roda_server_invites where code=$1',[revoked]);
  await db.exec('reset role');
  await db.query("update roda_server_invites set created_at=now()-interval '2 hours' where code=$1",[expired]);
  const lastUser=uuid(10);
  await db.query("insert into auth.users(id,email,raw_user_meta_data) values($1,'last@example.invalid','{}')",[lastUser]);
  const join=code=>db.query('select join_by_code($1) as id',[code]);
  await identity(outsider);
  assert.deepEqual((await db.query('select code from roda_server_invites')).rows,[]);
  await assert.rejects(db.query('insert into roda_server_invites(server_id,duration_hours,max_uses) values ($1,1,1)',[server]),{code:'42501'});
  await assert.rejects(join(expired),/inválido ou expirado/);
  await assert.rejects(join(revoked),/inválido ou expirado/);
  assert.equal((await join(active)).rows[0].id,server);
  assert.equal((await join(active)).rows[0].id,server);
  await identity(lastUser);
  await assert.rejects(join(active),/inválido ou expirado/);
  assert.equal((await join('fixture-a')).rows[0].id,server);
  await identity(admin);
  assert.equal((await db.query('select used from roda_server_invites where code=$1',[active])).rows[0].used,1);
  const roleFor=(user,role)=>db.query('update members set role=$3 where server_id=$1 and user_id=$2',[server,user,role]);
  const removeMember=user=>db.query('delete from members where server_id=$1 and user_id=$2 returning user_id',[server,user]);
  const room=uuid(11),category=uuid(12);
  await db.query("insert into categories(id,server_id,name) values($1,$2,'Equipe')",[category,server]);
  await db.query("insert into channels(id,server_id,name,kind,is_private,category_id) values($1,$2,'Voz equipe','voice',true,$3)",[room,server,category]);
  await db.query("update channels set category_id=$1 where id=$2",[category,channel]);
  await assign(member,firstRole);
  const addRoleAccess=(column,target,role)=>db.query('insert into roda_role_channel_access(server_id,role_id,'+column+') values($1,$2,$3)',[server,role,target]);
  await assert.rejects(addRoleAccess('category_id',category,foreignRole),{code:'23503'});
  await addRoleAccess('category_id',category,firstRole);
  const voiceAccess=async()=> (await db.query('select roda_member_can_enter_voice($1,$2) as ok',[room,member])).rows[0].ok;
  assert.equal(await voiceAccess(),true);
  await identity(member);
  assert.deepEqual(await files('object.get_authenticated'),[file]);
  assert.equal((await db.query('select id from channels where id=$1',[room])).rows.length,1);
  assert.equal((await db.query('select id from messages where channel_id=$1',[channel])).rows.length,1);
  await assert.rejects(voiceAccess(),{code:'42501'});
  await identity(admin);
  await db.query('insert into channel_access_members(server_id,channel_id,user_id,allowed) values($1,$2,$3,false)',[server,room,member]);
  assert.equal(await voiceAccess(),false);
  await db.query('update channel_access_members set allowed=true where user_id=$1 and channel_id=$2',[member,room]);
  assert.equal(await voiceAccess(),true);
  await db.query('delete from channel_access_members where user_id=$1 and channel_id=$2',[member,room]);
  await db.query('update channels set inherit_access=false where id=$1',[room]);
  assert.equal(await voiceAccess(),false);
  await addRoleAccess('channel_id',room,firstRole);
  assert.equal(await voiceAccess(),true);
  await db.query('delete from roda_role_channel_access where role_id=$1',[firstRole]);
  assert.equal(await voiceAccess(),false);
  await roleFor(outsider,'admin');
  await identity(outsider);
  await assert.rejects(roleFor(admin,'member'),{code:'42501'});
  await assert.rejects(roleFor(member,'admin'),{code:'42501'});
  assert.equal((await removeMember(admin)).rows.length,0);
  await assert.rejects(db.query('update members set server_id=$3 where server_id=$1 and user_id=$2',[server,member,other]),{code:'23514'});
  await assert.rejects(db.query('update roles set can_moderate_members=true where id=$1',[nextRole]),{code:'42501'});
  await identity(admin);
  await db.query('update roles set can_moderate_members=true where id=$1',[nextRole]);
  await assign(member,nextRole);
  await assign(lastUser,nextRole);
  await identity(outsider);
  await assert.rejects(assign(lastUser,nextRole),{code:'42501'});
  await assert.rejects(db.query('update roles set position=100 where id=$1',[nextRole]),{code:'42501'});
  await assert.rejects(db.query('delete from roles where id=$1',[nextRole]),{code:'42501'});
  await identity(member);
  assert.equal((await removeMember(lastUser)).rows.length,0);
  assert.equal((await removeMember(outsider)).rows.length,0);
  assert.equal((await removeMember(admin)).rows.length,0);
  await identity(admin);
  await assign(lastUser,firstRole);
  await db.query('insert into channel_access_members(server_id,channel_id,user_id) values($1,$2,$3)',[server,room,member]);
  await identity(member);
  const allowedSound=async()=> (await db.query('select roda_can_send_sound($1) as ok',[room])).rows[0].ok;
  assert.equal(await allowedSound(),true);
  assert.equal((await db.query("update servers set soundboard_mode='disabled' where id=$1 returning id",[server])).rows.length,0);
  await identity(admin);
  await assert.rejects(db.query("update servers set soundboard_mode='role', soundboard_role_id=$2 where id=$1",[server,foreignRole]),{code:'23503'});
  await db.query("update servers set soundboard_mode='role',soundboard_role_id=$2 where id=$1",[server,firstRole]);
  await identity(member);
  assert.equal(await allowedSound(),false);
  await identity(admin);
  await db.query("update servers set soundboard_role_id=$2 where id=$1",[server,nextRole]);
  await identity(member);
  assert.equal(await allowedSound(),true);
  await identity(admin);
  await db.query("update servers set soundboard_mode='disabled',soundboard_role_id=null where id=$1",[server]);
  assert.equal(await allowedSound(),false);
  await identity(member);
  assert.equal(await allowedSound(),false);
  await assert.rejects(db.query('select roda_member_can_enter_voice($1,$2)',[room,lastUser]),{code:'42501'});
  assert.equal((await removeMember(lastUser)).rows.length,1);
  assert.equal((await db.query('select roda_member_can_enter_voice($1,$2) as ok',[room,lastUser])).rows[0].ok,false);
  await assert.rejects(db.query('select roda_member_can_enter_voice($1,$2)',[room,admin]),{code:'42501'});
  await identity(outsider);
  assert.equal((await removeMember(member)).rows.length,1);
  await identity(admin);
  assert.equal((await removeMember(outsider)).rows.length,1);
  assert.equal((await removeMember(admin)).rows.length,0);
  const budget=async (actor,name)=> (await db.query('select roda_take_soundboard_budget($1,$2) as allowed',[actor,name])).rows[0].allowed;
  await assert.rejects(budget(admin,room),{code:'42501'});
  await db.exec('reset role; set role service_role');
  assert.equal(await budget(admin,room),true);
  assert.equal(await budget(admin,room),false);
  assert.equal(await budget(member,room),false);
  assert.equal(await budget(admin,channel),false);
  assert.equal(await budget(member,channel),true);
  console.log('PASS: clean Beta bootstrap, rerun guard, atomic assignment, member and role boundaries, authenticated attachments and bounded invitations, member authority');
 } finally {
  await db.close();
 }
})().catch(error=>{
 console.error(error.stack);
 process.exitCode=1;
});
