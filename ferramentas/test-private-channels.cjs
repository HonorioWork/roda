const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,'supabase/migrations',file),'utf8');
const core=read('20261020_roda_core.sql');
const readStates=read('20261022_read_states.sql');
const attachments=read('20261023_message_attachments.sql');
const take=(text,pattern)=>{
 const match=text.match(pattern);assert.ok(match);return match[0];
};
const uuid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
 const entry=path.join(root,'bin/roda-postgres-test/package/dist/index.js');
 assert.ok(fs.existsSync(entry),'Extract PGlite into bin/roda-postgres-test first');
 const {PGlite}=await import(pathToFileURL(entry));
 const db=new PGlite();
 try{
  await db.exec(`
   CREATE SCHEMA auth; CREATE SCHEMA storage;
   CREATE ROLE anon; CREATE ROLE authenticated;
   CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
     'SELECT nullif(current_setting(''roda.test_uid'',true),'''')::uuid';
   CREATE FUNCTION storage.foldername(path text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
     'SELECT string_to_array(path, ''/'')[1:1]';
   GRANT USAGE ON SCHEMA auth,storage TO authenticated;
   CREATE TABLE profiles(id uuid PRIMARY KEY);
   CREATE TABLE servers(id uuid PRIMARY KEY,owner uuid);
   ${take(core,/create table if not exists public\.members\s*\([\s\S]+?\n\);/i)}
   ${take(core,/create table if not exists public\.channels\s*\([\s\S]+?\n\);/i)}
   ${take(core,/create table if not exists public\.messages\s*\([\s\S]+?\n\);/i)}
   ALTER TABLE messages ADD COLUMN attachment_path text;
   CREATE TABLE direct_messages(sender_id uuid,recipient_id uuid,attachment_path text);
   CREATE TABLE storage.objects(bucket_id text,name text);
   CREATE TABLE call_presence(channel_id uuid,user_id uuid);
   CREATE TABLE voice_states(channel_id uuid,user_id uuid);
   ${take(core,/create or replace function public\.is_member\([\s\S]+?\$\$;/i)}
   ${take(core,/create or replace function public\.is_admin\([\s\S]+?\$\$;/i)}
   ${take(core,/create or replace function public\.channel_server\([\s\S]+?\$\$;/i)}
   ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
   ALTER TABLE messages ENABLE ROW LEVEL SECURITY;
   ALTER TABLE call_presence ENABLE ROW LEVEL SECURITY;
   ALTER TABLE voice_states ENABLE ROW LEVEL SECURITY;
   ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
   GRANT SELECT,INSERT,UPDATE,DELETE ON channels,messages,call_presence,voice_states TO authenticated;
   GRANT SELECT ON direct_messages,storage.objects TO authenticated;
   ${take(core,/create policy channels_read_members[\s\S]+?create policy messages_delete_own_or_admin[^;]+;/i)}
   ${take(core,/create policy call_presence_read_members[^;]+;/i)}
   CREATE POLICY voice_fixture ON voice_states FOR ALL TO authenticated USING(true);
   ${readStates}
   ${take(attachments,/create policy roda_message_files_read_allowed[^;]+;/i)}
   ${read('20261206020000_channel_access.sql')}
  `.replace("string_to_array(path, ''/'')[1:1]","(string_to_array(path, ''/''))[1:1]"));
  const [a,b,admin,guest,outsider,privateText,privateVoice,publicText]=Array.from({length:8},(_,i)=>uuid(i+1));
  for(const item of [admin,guest,outsider])await db.query('INSERT INTO profiles VALUES ($1)',[item]);
  await db.query('INSERT INTO servers VALUES($1,$3),($2,$4)',[a,b,admin,outsider]);
  await db.query("INSERT INTO members(server_id,user_id,role) VALUES($1,$2,'admin'),($1,$3,'member'),($4,$5,'admin'),($4,$2,'admin')",[a,admin,guest,b,outsider]);
  await db.query("INSERT INTO channels(id,server_id,name,kind,is_private) VALUES($1,$4,'privado','text',true),($2,$4,'voz privada','voice',true),($3,$4,'geral','text',false)",[privateText,privateVoice,publicText,a]);
  const file=admin+'/fixture.txt';
  await db.query("INSERT INTO messages(channel_id,user_id,content,attachment_path) VALUES($1,$3,'Mensagem reservada',$4),($2,$3,'Mensagem geral',NULL)",[privateText,publicText,admin,file]);
  await db.query("INSERT INTO storage.objects VALUES('message-files',$1)",[file]);
  await db.query('INSERT INTO call_presence VALUES($1,$2)',[privateVoice,admin]);
  const actAs=async user=>{
   await db.exec('RESET ROLE');
   await db.query("SELECT set_config('roda.test_uid',$1,false)",[user]);
   await db.exec('SET ROLE authenticated');
  };
  const grant='INSERT INTO channel_access_members VALUES ($1,$2,$3)';
  const search="SELECT id FROM messages WHERE channel_id=$1 AND content ILIKE '%reservada%'";
  const voiceLookup="SELECT id FROM channels WHERE id=$1 AND kind='voice'";
  await actAs(guest);
  assert.deepEqual((await db.query('SELECT id FROM channels')).rows,[{id:publicText}]);
  assert.equal((await db.query(search,[privateText])).rows.length,0);
  assert.equal((await db.query('SELECT name FROM storage.objects')).rows.length,0);
  assert.equal((await db.query(voiceLookup,[privateVoice])).rows.length,0);
  await assert.rejects(()=>db.query(grant,[a,privateText,guest]),{code:'42501'});
  await assert.rejects(()=>db.query("INSERT INTO messages(channel_id,user_id,content,attachment_path) VALUES($1,$2,'Anexo de outra pessoa',$3)",[publicText,guest,file]),{code:'23514'});
  await actAs(admin);
  await assert.rejects(()=>db.query('UPDATE channels SET server_id=$1 WHERE id=$2',[b,privateText]),{code:'23514'});
  await assert.rejects(()=>db.query('UPDATE messages SET channel_id=$1 WHERE channel_id=$2',[publicText,privateText]),{code:'23514'});
  await assert.rejects(()=>db.query(grant,[a,privateText,outsider]),{code:'23503'});
  await db.query(grant,[a,privateText,guest]);await db.query(grant,[a,privateVoice,guest]);
  await actAs(guest);
  assert.equal((await db.query(search,[privateText])).rows.length,1);
  assert.equal((await db.query('SELECT name FROM storage.objects')).rows.length,1);
  assert.equal((await db.query(voiceLookup,[privateVoice])).rows.length,1);
  assert.equal((await db.query('SELECT * FROM call_presence')).rows.length,1);
  await actAs(admin);
  await db.query('DELETE FROM channel_access_members WHERE user_id=$1',[guest]);
  await actAs(guest);
  assert.equal((await db.query(search,[privateText])).rows.length,0);
  assert.equal((await db.query('SELECT name FROM storage.objects')).rows.length,0);
  assert.equal((await db.query(voiceLookup,[privateVoice])).rows.length,0);
  assert.equal((await db.query('SELECT * FROM call_presence')).rows.length,0);
  await actAs(outsider);
  assert.equal((await db.query('SELECT id FROM channels')).rows.length,0);
  console.log('PASS: PostgreSQL isolated — private channel, search, Storage policy, voice lookup, grants and revocation');
 }finally{await db.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
