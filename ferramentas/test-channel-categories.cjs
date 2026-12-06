const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,'supabase/migrations',file),'utf8');
const core=read('20261020_roda_core.sql');
const community=read('20261021_comunidades_base.sql');
const migration=read('20261206010000_channel_categories.sql');
const take=(text,pattern)=>{
  const match=text.match(pattern);
  assert.ok(match);return match[0];
};
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
(async()=>{
  const entry=path.join(root,'bin/roda-postgres-test/package/dist/index.js');
  assert.ok(fs.existsSync(entry),'Extract PGlite into bin/roda-postgres-test first');
  const {PGlite}=await import(pathToFileURL(entry));
  const db=new PGlite();
  try{
    await db.exec(`
     CREATE SCHEMA auth;
     CREATE ROLE anon; CREATE ROLE authenticated;
     CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
       'SELECT nullif(current_setting(''roda.test_uid'',true),'''')::uuid';
     GRANT USAGE ON SCHEMA auth TO authenticated;
     CREATE TABLE servers(id uuid PRIMARY KEY, owner uuid);
     CREATE TABLE members(server_id uuid,user_id uuid,role text);
     ${take(core,/create table if not exists public\.channels \([\s\S]+?\n\);/i)}
     ${take(core,/create or replace function public\.is_member\([\s\S]+?\$\$;/i)}
     ${take(core,/create or replace function public\.is_admin\([\s\S]+?\$\$;/i)}
     ALTER TABLE channels ENABLE ROW LEVEL SECURITY;
     GRANT SELECT, INSERT, UPDATE, DELETE ON channels TO authenticated;
     ${take(core,/create policy channels_read_members[^;]+;/i)}
     ${take(core,/create policy channels_manage_admins[\s\S]+?;/i)}
     ${take(community,/create table if not exists public\.categories \([\s\S]+?create policy categories_manage_admins[^;]+;/i)}
     ${migration}
    `);
    const [serverA,serverB,admin,member,catA,catB,catOther,channel]=[1,2,3,4,5,6,7,8].map(id);
    await db.query('INSERT INTO servers VALUES($1,$3),($2,$4)',[serverA,serverB,admin,member]);
    await db.query("INSERT INTO members VALUES($1,$2,'admin'),($1,$3,'member'),($4,$3,'admin')",[serverA,admin,member,serverB]);
    await db.query("INSERT INTO categories(id,server_id,name,position) VALUES($1,$4,'A',0),($2,$4,'B',1),($3,$5,'Privada',0)",[catA,catB,catOther,serverA,serverB]);
    await db.query("INSERT INTO channels(id,server_id,name) VALUES($1,$2,'geral')",[channel,serverA]);
    const actAs=async user=>{
     await db.exec('RESET ROLE');
     await db.query("SELECT set_config('roda.test_uid',$1,false)",[user]);
     await db.exec('SET ROLE authenticated');
    };
    const assignment='UPDATE channels SET category_id=$1 WHERE id=$2 RETURNING category_id';
    await actAs(admin);
    assert.equal((await db.query('SELECT id FROM categories')).rows.length,2);
    assert.equal((await db.query(assignment,[catA,channel])).rows[0].category_id,catA);
    await assert.rejects(()=>db.query(assignment,[catOther,channel]),{code:'23503'});
    await db.query('SELECT reorder_roda_categories($1,$2::uuid[])',[serverA,[catB,catA]]);
    await assert.rejects(()=>db.query('SELECT reorder_roda_categories($1,$2::uuid[])',[serverA,[catA,catOther]]),{code:'22023'});
    assert.deepEqual((await db.query('SELECT id FROM categories ORDER BY position')).rows.map(row=>row.id),[catB,catA]);
    await actAs(member);
    assert.equal((await db.query(assignment,[catB,channel])).rows.length,0);
    await assert.rejects(()=>db.query('SELECT reorder_roda_categories($1,$2::uuid[])',[serverA,[catA,catB]]),{code:'42501'});
    await actAs(admin);
    await db.query('DELETE FROM categories WHERE id=$1',[catA]);
    assert.deepEqual((await db.query('SELECT server_id,category_id FROM channels')).rows,[{server_id:serverA,category_id:null}]);
    console.log('PASS: PostgreSQL categories: member reads, admin writes, cross-server rejection, atomic order and safe removal');
  }finally{await db.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
