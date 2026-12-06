const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { performance } = require('node:perf_hooks');

const root = path.join(__dirname, '..');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261020_roda_core.sql'), 'utf8');
const statement = pattern => {
  const match = migration.match(pattern);
  assert.ok(match, 'The expected statement must exist in the versioned migration');
  return match[0];
};
const people = [1, 2, 3, 4].map(i => '00000000-0000-4000-8000-00000000000' + i);
const [alice, bob, outsider, other] = people;
const between = '(sender_id=$1 AND recipient_id=$2 OR sender_id=$2 AND recipient_id=$1)';
const order = ' ORDER BY created_at DESC,id DESC LIMIT 60';

(async () => {
  // This test always opens an ephemeral database. It accepts no database URL.
  const entry = path.join(root, 'bin/roda-postgres-test/package/dist/index.js');
  assert.ok(fs.existsSync(entry), 'Extract PGlite 0.3.2 into bin/roda-postgres-test first');
  const { PGlite } = await import(pathToFileURL(entry));
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE SCHEMA auth;
      CREATE ROLE authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
        'SELECT nullif(current_setting(''roda.test_uid'', true), '''')::uuid';
      GRANT USAGE ON SCHEMA auth TO authenticated;
      CREATE TABLE profiles(id uuid PRIMARY KEY);
      ${statement(/create table if not exists public\.direct_messages \([\s\S]+?\n\);/i)}
      ${statement(/create index if not exists direct_messages_sender_time_idx[^;]+;/i)}
      ${statement(/create index if not exists direct_messages_recipient_time_idx[^;]+;/i)}
      ALTER TABLE direct_messages ENABLE ROW LEVEL SECURITY;
      GRANT SELECT ON direct_messages TO authenticated;
      ${statement(/create policy direct_messages_read_participants[^;]+;/i)}
    `);
    for (const id of people) await db.query('INSERT INTO profiles VALUES ($1)', [id]);
    await db.query(`
      INSERT INTO direct_messages(sender_id,recipient_id,content,created_at)
      SELECT CASE WHEN i%2=0 THEN $1::uuid ELSE $2::uuid END,
             CASE WHEN i%2=0 THEN $2::uuid ELSE $1::uuid END,
             CASE WHEN i=1 THEN 'Arquivo antigo 50% confirmado' ELSE 'Mensagem '||i END,
             TIMESTAMPTZ '2026-01-01 00:00:00+00' + (i/10)*INTERVAL '1 second'
      FROM generate_series(1,360) i
    `, [alice,bob]);
    await db.query(`
      INSERT INTO direct_messages(sender_id,recipient_id,content,created_at)
      SELECT $1::uuid,$2::uuid,'Outra conversa '||i,now() FROM generate_series(1,12000) i
    `, [outsider,other]);
    await db.exec('ANALYZE direct_messages');
    const actAs = async id => {
      await db.exec('RESET ROLE');
      await db.query("SELECT set_config('roda.test_uid',$1,false)", [id]);
      await db.exec('SET ROLE authenticated');
    };
    await actAs(alice);
    const recentSql = 'SELECT id,created_at FROM direct_messages WHERE '+between+order;
    const first = (await db.query(recentSql,[alice,bob])).rows;
    const all = new Set(first.map(row=>row.id));
    let page = first;
    while(page.length===60){
      const cursor=page.at(-1);
      page=(await db.query('SELECT id,created_at FROM direct_messages WHERE '+between+
        ' AND (created_at<$3 OR created_at=$3 AND id<$4)'+order,
      [alice,bob,cursor.created_at,cursor.id])).rows;
      for(const row of page){assert.ok(!all.has(row.id));all.add(row.id)}
    }
    assert.equal(all.size,360);
    const matches=await db.query('SELECT id,content FROM direct_messages WHERE '+between+
      ' AND sender_id=$3 AND created_at >= $4 AND created_at < $5 AND content ILIKE $6'+order,
    [alice,bob,bob,'2026-01-01T00:00:00Z','2026-01-02T00:00:00Z','%50\\%%']);
    assert.equal(matches.rows.length,1);
    assert.ok(!first.some(row=>row.id===matches.rows[0].id));
    assert.equal((await db.query(recentSql,[outsider,other])).rows.length,0);
    await actAs(outsider);
    assert.equal((await db.query(recentSql,[alice,bob])).rows.length,0);
    await actAs(alice);
    async function measure(){
      const samples=[];
      for(let i=0;i<9;i++){const start=performance.now();await db.query(recentSql,[alice,bob]);samples.push(performance.now()-start)}
      return samples.sort((a,b)=>a-b)[4];
    }
    const baseline=await measure();
    await db.exec('RESET ROLE; CREATE INDEX dm_candidate ON direct_messages (sender_id,recipient_id,created_at DESC,id DESC); ANALYZE direct_messages');
    await actAs(alice);
    const indexed=await measure();
    assert.deepEqual((await db.query(recentSql,[alice,bob])).rows,first);
    console.log('PASS: PostgreSQL isolated: 360 messages without gaps/duplicates, older search hit, participant RLS');
    console.log(JSON.stringify({messagesInFixture:12360,recentMedianMs:baseline,candidateIndexMedianMs:indexed}));
  } finally {await db.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
