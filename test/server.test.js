import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { spawnSync } from 'node:child_process';

let app, db, setClockForTests, isUnlocked, holidayState, validateProductionConfig, server, base;
let folder;
before(async()=>{
  folder=await mkdtemp(path.join(os.tmpdir(),'wish-tree-test-'));
  process.env.DB_PATH=path.join(folder,'test.sqlite'); process.env.NODE_ENV='test';
  ({app,db,setClockForTests,isUnlocked,holidayState,validateProductionConfig}=await import('../server/index.js'));
  server=app.listen(0); await new Promise(resolve=>server.once('listening',resolve)); base=`http://127.0.0.1:${server.address().port}`;
});
after(async()=>{setClockForTests(()=>new Date()); await new Promise(resolve=>server.close(resolve)); db.close(); await rm(folder,{recursive:true,force:true});});
const post=(url,body,headers={})=>fetch(base+url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
const create=async(privacy='link')=>{const r=await post('/api/trees',{name:'Okafor Family Christmas',privacy,timezone:'Africa/Lagos',unlockDate:'2026-12-25'});assert.equal(r.status,201);return r.json()};

test('creation makes a code-only unique slug and stores access keys',async()=>{
  const a=await create(),b=await create(); assert.match(a.slug,/^[abcdefghjkmnpqrstuvwxyz23456789]{10}$/);assert.doesNotMatch(a.slug,/okafor|christmas/i); assert.notEqual(a.slug,b.slug); assert.equal(a.ownerKey.length,64); assert.equal(a.inviteKey.length,64);
});
test('legacy named tree links resolve to their code-only canonical URL',async()=>{
  const tree=await create();
  const id=db.prepare('SELECT id FROM trees WHERE slug=?').get(tree.slug).id;
  db.prepare('INSERT INTO tree_slug_aliases(alias,tree_id) VALUES(?,?)').run('okafor-family-old-link',id);
  const response=await fetch(`${base}/api/trees/okafor-family-old-link`);
  assert.equal(response.status,200);assert.equal((await response.json()).tree.slug,tree.slug);
});
test('family messages require the owner-set Christmas PIN after unlock and PIN changes revoke access',async()=>{
  const tree=await create();
  const pinResponse=await fetch(`${base}/api/trees/${tree.slug}/pin`,{headers:{'x-owner-key':tree.ownerKey}});
  assert.equal(pinResponse.status,200);const pin=(await pinResponse.json()).pin;assert.match(pin,/^\d{4}$/);assert.doesNotMatch(pin,/^(0000|1111|2222|3333|4444|5555|6666|7777|8888|9999|1234|4321)$/);
  await post(`/api/trees/${tree.slug}/wishes`,{author:'Auntie',message:'Only family can read this'});
  setClockForTests(()=>new Date('2026-12-24T22:59:00.000Z'));
  assert.equal((await post(`/api/trees/${tree.slug}/unlock`,{pin})).status,423);
  const locked=await (await fetch(`${base}/api/trees/${tree.slug}`)).text();assert.equal(locked.includes('Only family can read this'),false);
  setClockForTests(()=>new Date('2026-12-24T23:00:00.000Z'));
  const noPin=await (await fetch(`${base}/api/trees/${tree.slug}`)).json();assert.equal(noPin.canRead,false);assert.equal('author' in noPin.wishes[0],false);assert.equal('message' in noPin.wishes[0],false);
  assert.equal((await post(`/api/trees/${tree.slug}/unlock`,{pin:'1111'})).status,403);
  const allowed=await post(`/api/trees/${tree.slug}/unlock`,{pin});assert.equal(allowed.status,200);
  const cookie=allowed.headers.get('set-cookie').split(';')[0];
  const readable=await (await fetch(`${base}/api/trees/${tree.slug}`,{headers:{cookie}})).json();assert.equal(readable.canRead,true);assert.equal(readable.wishes[0].message,'Only family can read this');
  const changed=await post(`/api/trees/${tree.slug}/pin`,{pin:'2468'},{'x-owner-key':tree.ownerKey});assert.equal(changed.status,200);
  const revoked=await (await fetch(`${base}/api/trees/${tree.slug}`,{headers:{cookie}})).json();assert.equal(revoked.canRead,false);assert.equal('message' in revoked.wishes[0],false);
  assert.equal((await post(`/api/trees/${tree.slug}/unlock`,{pin})).status,403);
  const next=await post(`/api/trees/${tree.slug}/unlock`,{pin:'2468'});assert.equal(next.status,200);
  setClockForTests(()=>new Date());
});
test('PIN brute-force limits pause the tree after twenty failures across IPs',async()=>{
  const tree=await create();setClockForTests(()=>new Date('2026-12-24T23:00:00.000Z'));app.set('trust proxy',true);
  try{
    let response;
    for(let i=0;i<20;i++)response=await post(`/api/trees/${tree.slug}/unlock`,{pin:'0000'},{'x-forwarded-for':`198.51.100.${Math.floor(i/5)+1}`});
    assert.equal(response.status,429);assert.match((await response.json()).error,/paused for a little while/);
    const owner=await (await fetch(`${base}/api/trees/${tree.slug}`,{headers:{'x-owner-key':tree.ownerKey}})).json();assert.equal(owner.pinPaused,true);
  }finally{app.set('trust proxy',false);setClockForTests(()=>new Date());}
});
test('sealed text is omitted from locked API responses and unlock uses tree timezone',async()=>{
  setClockForTests(()=>new Date('2026-12-24T22:59:59.000Z'));
  const tree=await create(); await post(`/api/trees/${tree.slug}/wishes`,{author:'Auntie',message:'This is the hidden note',sealed:true});
  const lockedResponse=await fetch(`${base}/api/trees/${tree.slug}?visitor=anon`), lockedText=await lockedResponse.text(),locked=JSON.parse(lockedText); assert.equal(locked.unlocked,false); assert.equal('message' in locked.wishes[0],false);assert.equal(lockedText.includes('This is the hidden note'),false);
  const ownerLocked=await (await fetch(`${base}/api/trees/${tree.slug}?visitor=owner`,{headers:{'x-owner-key':tree.ownerKey}})).json();assert.equal('message' in ownerLocked.wishes[0],false);
  setClockForTests(()=>new Date('2026-12-24T23:00:00.000Z'));
  const opened=await (await fetch(`${base}/api/trees/${tree.slug}?visitor=friend`)).json(); assert.equal(opened.unlocked,true);assert.equal(opened.canRead,false);assert.equal('message' in opened.wishes[0],false);
  assert.equal(isUnlocked({timezone:'Africa/Lagos',unlock_date:'2026-12-25'},new Date('2026-12-24T22:59:59Z')),false);
  assert.equal(isUnlocked({timezone:'Africa/Lagos',unlock_date:'2026-12-25'},new Date('2026-12-24T23:00:00Z')),true);
  assert.equal(isUnlocked({timezone:'Africa/Lagos',unlock_date:'2026-12-25'},new Date('2027-01-01T00:00:00Z')),true);
  assert.equal(holidayState({timezone:'Africa/Lagos',unlock_date:'2026-12-25'},new Date('2026-12-26T12:00:00Z')),'after');
});
test('trees stay link-accessible and owner edits need owner key',async()=>{
  const invite=await create('invite');
  assert.equal((await (await fetch(`${base}/api/trees/${invite.slug}`)).json()).tree.privacy,'link');
  assert.equal((await post(`/api/trees/${invite.slug}/wishes`,{author:'Guest',message:'Link access'})).status,201);
  assert.equal((await fetch(`${base}/api/trees/${invite.slug}`,{headers:{'x-owner-key':'wrong'}})).status,200);
  assert.equal((await fetch(`${base}/api/trees/${invite.slug}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({light:'ice'})})).status,403);
  const view=await create('view'); assert.equal((await post(`/api/trees/${view.slug}/wishes`,{author:'Guest',message:'Link access'})).status,201);
});
test('validates messages and cascades wish deletion when owner deletes tree',async()=>{
  const tree=await create();
  assert.equal((await post(`/api/trees/${tree.slug}/wishes`,{author:'Guest',message:'x'})).status,400);
  assert.equal((await post(`/api/trees/${tree.slug}/wishes`,{author:'Guest',message:'x'.repeat(301)})).status,400);
  assert.equal((await post(`/api/trees/${tree.slug}/wishes`,{author:'',message:'A private anonymous note'})).status,201);
  await post(`/api/trees/${tree.slug}/wishes`,{author:'Guest',message:'A unicode wish: 🎄'});
  assert.equal((await fetch(`${base}/api/trees/${tree.slug}`,{method:'DELETE',headers:{'x-owner-key':'incorrect'}})).status,403);
  assert.equal((await fetch(`${base}/api/trees/${tree.slug}`,{method:'DELETE',headers:{'x-owner-key':tree.ownerKey}})).status,200);
  assert.equal((await fetch(`${base}/api/trees/${tree.slug}`)).status,404);
  assert.equal(db.prepare('SELECT count(*) n FROM wishes WHERE tree_id=?').get(db.prepare('SELECT id FROM trees WHERE slug=?').get(tree.slug)?.id||'deleted').n,0);
});
test('saved anonymous messages persist across visits and personal trees hide message text from visitors',async()=>{
  const family=await create();
  const saved=await post(`/api/trees/${family.slug}/wishes`,{message:'An anonymous message that stays saved'});
  assert.equal(saved.status,201);
  const first=await (await fetch(`${base}/api/trees/${family.slug}?visitor=returning`)).json();
  const returned=await (await fetch(`${base}/api/trees/${family.slug}?visitor=returning`)).json();
  assert.equal(first.wishes.length,1);assert.equal(returned.wishes.length,1);
  assert.equal('author' in returned.wishes[0],false);assert.equal('message' in returned.wishes[0],false);
  const personal=await (await post('/api/trees',{name:'Personal Christmas',kind:'personal'})).json();
  await post(`/api/trees/${personal.slug}/wishes`,{message:'Only my tree owner can read this'});
  const visitor=await (await fetch(`${base}/api/trees/${personal.slug}?visitor=guest`)).json();
  assert.equal(visitor.tree.kind,'personal');assert.equal(visitor.wishes.length,1);assert.equal('message' in visitor.wishes[0],false);
  setClockForTests(()=>new Date('2026-12-25T00:00:00.000Z'));const owner=await (await fetch(`${base}/api/trees/${personal.slug}?visitor=owner`,{headers:{'x-owner-key':personal.ownerKey}})).json();
  assert.equal(owner.wishes[0].message,'Only my tree owner can read this');
  setClockForTests(()=>new Date());
});
test('tree listing is disabled and featured message edits require the owner key',async()=>{
  const invite=await create('invite');
  const wish=await (await post(`/api/trees/${invite.slug}/wishes`,{author:'Guest',message:'A feature-worthy wish'})).json();
  assert.equal((await fetch(`${base}/api/trees/${invite.slug}`,{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({featuredWishId:wish.id})})).status,403);
  assert.equal((await fetch(`${base}/api/trees/${invite.slug}`,{method:'PATCH',headers:{'content-type':'application/json','x-owner-key':invite.ownerKey},body:JSON.stringify({featuredWishId:wish.id})})).status,200);
  assert.equal((await fetch(`${base}/api/public-trees`)).status,404);
  assert.equal((await (await fetch(`${base}/api/trees/${invite.slug}`)).json()).featuredWishId,wish.id);
});
test('wish endpoint applies a per-client spam limit',async()=>{
  const tree=await create(); let limited=false;
  for(let i=0;i<22;i++){const r=await post(`/api/trees/${tree.slug}/wishes`,{author:'Guest',message:`A note ${i}`});if(r.status===429){limited=true;break}}
  assert.equal(limited,true);
});
test('rejects invalid names, dates and timezones without corrupting stored data',async()=>{
  assert.equal((await post('/api/trees',{name:'x'.repeat(73)})).status,400);
  assert.equal((await post('/api/trees',{name:'Bad timezone tree',timezone:'Not/A_Timezone'})).status,400);
  assert.equal((await post('/api/trees',{name:'Bad date tree',unlockDate:'2026-02-31'})).status,400);
  const injected=await post('/api/trees',{name:"Rita'); DROP TABLE trees;-- 🎄"}); assert.equal(injected.status,201);
  const data=await injected.json();assert.match(data.slug,/^[abcdefghjkmnpqrstuvwxyz23456789]{10}$/);assert.equal(db.prepare('SELECT count(*) n FROM trees').get().n>0,true);
});
test('default unlock year comes from the saved tree timezone',async()=>{
  setClockForTests(()=>new Date('2026-12-31T23:30:00.000Z'));
  const response=await post('/api/trees',{name:'New Year in Lagos'});assert.equal(response.status,201);
  const created=await response.json(),page=await (await fetch(`${base}/api/trees/${created.slug}?visitor=lagos`)).json();
  assert.equal(page.tree.unlockDate,'2027-12-25');setClockForTests(()=>new Date());
});
test('development seed script inserts the requested count and is blocked in production',async()=>{
  const tree=await create();
  const run=(mode)=>spawnSync(process.execPath,['scripts/seed-messages.js',tree.slug,'5'],{cwd:path.resolve('.'),encoding:'utf8',env:{...process.env,NODE_ENV:mode}});
  const seeded=run('test');assert.equal(seeded.status,0,seeded.stderr);assert.match(seeded.stdout,/Inserted 5 test messages/);
  assert.equal(db.prepare('SELECT count(*) n FROM wishes WHERE tree_id=(SELECT id FROM trees WHERE slug=?)').get(tree.slug).n,5);
  const production=run('production');assert.notEqual(production.status,0);assert.match(production.stderr,/disabled in production/);
});
test('restore command replaces a local database from a checked SQLite backup',()=>{
  const sourcePath=path.join(folder,'restore-source.sqlite'),targetPath=path.join(folder,'restore-target.sqlite');
  let source=new Database(sourcePath);source.exec('CREATE TABLE proof(value TEXT)');source.prepare('INSERT INTO proof VALUES(?)').run('from-backup');source.close();
  let target=new Database(targetPath);target.exec('CREATE TABLE proof(value TEXT)');target.prepare('INSERT INTO proof VALUES(?)').run('old-value');target.close();
  const restored=spawnSync(process.execPath,['scripts/restore.js',sourcePath],{cwd:path.resolve('.'),encoding:'utf8',env:{...process.env,DB_PATH:targetPath}});
  assert.equal(restored.status,0,restored.stderr);assert.match(restored.stdout,/Restored .*restore-source.sqlite to .*restore-target.sqlite/);
  target=new Database(targetPath,{readonly:true});assert.equal(target.prepare('SELECT value FROM proof').get().value,'from-backup');target.close();
});
test('creation is rate-limited and API does not grant cross-origin browser access',async()=>{
  const health=await fetch(`${base}/api/health`,{headers:{origin:'https://not-this-tree.example'}});
  assert.equal(health.headers.get('access-control-allow-origin'),null);
  let limited=false;
  for(let i=0;i<15;i++){const r=await post('/api/trees',{name:`Rate check ${i}`});if(r.status===429){limited=true;break}}
  assert.equal(limited,true);
});
test('SQLite message rows remain on disk after closing and reopening the database',async()=>{
  const persistencePath=path.join(folder,'persistence.sqlite');let persistence=new Database(persistencePath);
  persistence.exec('CREATE TABLE wishes(id TEXT PRIMARY KEY, tree_id TEXT, message TEXT)');
  persistence.prepare('INSERT INTO wishes VALUES(?,?,?)').run('restart-row','tree-1','This row must survive a restart');
  assert.equal(persistence.prepare('SELECT count(*) n FROM wishes WHERE tree_id=?').get('tree-1').n,1);
  persistence.close();persistence=new Database(persistencePath);
  assert.equal(persistence.prepare('SELECT message FROM wishes WHERE tree_id=?').get('tree-1').message,'This row must survive a restart');
  persistence.close();
});

test('test-only clock override crosses the Lagos unlock boundary',async()=>{
  const tree=db.prepare("SELECT slug FROM trees WHERE unlock_date='2026-12-25' LIMIT 1").get();
  const before=await post('/__test/clock',{now:'2026-12-24T22:59:00.000Z'});assert.equal(before.status,200);
  assert.equal((await (await fetch(`${base}/api/trees/${tree.slug}?visitor=before`)).json()).unlocked,false);
  const after=await post('/__test/clock',{now:'2026-12-24T23:00:00.000Z'});assert.equal(after.status,200);
  assert.equal((await (await fetch(`${base}/api/trees/${tree.slug}?visitor=after`)).json()).unlocked,true);
  await fetch(`${base}/__test/clock`,{method:'DELETE'});
});
test('production config requires contact and PIN secrets; test clock override rejects production mode',()=>{
  const config={OPERATOR_NAME:'Operator',CONTACT_EMAIL:'hello@example.com',WHATSAPP_NUMBER:'2348012345678',BACKUP_RETENTION_DAYS:'5',PIN_PEPPER:'a'.repeat(40),PIN_ENC_KEY:'b'.repeat(64)};
  assert.throws(()=>validateProductionConfig({}),/OPERATOR_NAME, CONTACT_EMAIL, WHATSAPP_NUMBER, BACKUP_RETENTION_DAYS, PIN_PEPPER, PIN_ENC_KEY/);
  assert.equal(validateProductionConfig(config),true);
  assert.throws(()=>validateProductionConfig({...config,CONTACT_EMAIL:'not an email'}),/valid email address/);
  assert.throws(()=>validateProductionConfig({...config,PIN_PEPPER:'short'}),/at least 32 characters/);
  assert.throws(()=>validateProductionConfig({...config,PIN_ENC_KEY:'bad'}),/exactly 32 bytes/);
  const mode=process.env.NODE_ENV;process.env.NODE_ENV='production';
  try { assert.throws(()=>setClockForTests(()=>new Date('2026-12-25T00:00:00Z')),/disabled in production/); }
  finally { process.env.NODE_ENV=mode; setClockForTests(()=>new Date()); }
});test('tree:set-unlock updates one tree; sealed family message stays private then opens',async()=>{
  const tree=db.prepare('SELECT slug,unlock_date,owner_key AS ownerKey FROM trees LIMIT 1').get();
  const run=(...args)=>spawnSync(process.execPath,['scripts/set-unlock.js',...args],{cwd:path.resolve('.'),encoding:'utf8',env:process.env});
  const changed=run(tree.slug,'2026-12-27');assert.equal(changed.status,0,changed.stderr);assert.match(changed.stdout,/will unlock at midnight/);
  assert.equal(db.prepare('SELECT unlock_date FROM trees WHERE slug=?').get(tree.slug).unlock_date,'2026-12-27');
  const id=db.prepare('SELECT id FROM trees WHERE slug=?').get(tree.slug).id;
  db.prepare("INSERT INTO wishes(id,tree_id,author,message,ornament,colour,sealed,kind,created_at) VALUES('unlock-proof',?,'','Family secret','bauble','red',1,'wish',?)").run(id,new Date().toISOString());
  setClockForTests(()=>new Date('2026-12-26T22:59:00.000Z'));
  const locked=await (await fetch(`${base}/api/trees/${tree.slug}?visitor=unlock-before`)).json();assert.equal(locked.unlocked,false);assert.equal('message' in locked.wishes.find(w=>w.id==='unlock-proof'),false);
  setClockForTests(()=>new Date('2026-12-26T23:00:00.000Z'));
  const opened=await (await fetch(`${base}/api/trees/${tree.slug}?visitor=unlock-after`,{headers:{'x-owner-key':tree.ownerKey}})).json();assert.equal(opened.unlocked,true);assert.equal(opened.wishes.find(w=>w.id==='unlock-proof').message,'Family secret');setClockForTests(()=>new Date());
  assert.notEqual(run(tree.slug,'2026-02-31').status,0);
});
