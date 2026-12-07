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
  console.log('PASS: clean Beta bootstrap, rerun guard, atomic assignment, member and role boundaries, authenticated attachments without signing');
 } finally {
  await db.close();
 }
})().catch(error=>{
 console.error(error.message);
 process.exitCode=1;
});
