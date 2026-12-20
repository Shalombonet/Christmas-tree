import express from 'express';
import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
try { process.loadEnvFile(path.join(here,'../.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
export function validateProductionConfig(env=process.env) {
  const required = ['OPERATOR_NAME','WHATSAPP_NUMBER','BACKUP_RETENTION_DAYS'];
  const missing = required.filter(key => !env[key]?.trim());
  if (missing.length) throw new Error(`Production configuration is incomplete. Set: ${missing.join(', ')}.`);
  if (env.CONTACT_EMAIL?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.CONTACT_EMAIL)) throw new Error('CONTACT_EMAIL must be a valid email address when provided.');
  if (env.WHATSAPP_NUMBER.replace(/\D/g,'').length < 7) throw new Error('WHATSAPP_NUMBER must include an international number with country code.');
  return true;
}
if (process.env.NODE_ENV === 'production') validateProductionConfig();
export const db = new Database(process.env.DB_PATH || path.join(here, 'wish-tree.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`CREATE TABLE IF NOT EXISTS trees(
 id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT UNIQUE NOT NULL, owner_key TEXT NOT NULL, invite_key TEXT NOT NULL,
 style TEXT NOT NULL, light TEXT NOT NULL, animation TEXT NOT NULL, topper TEXT NOT NULL, privacy TEXT NOT NULL,
 timezone TEXT NOT NULL DEFAULT 'Africa/Lagos', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wishes(
 id TEXT PRIMARY KEY, tree_id TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE, author TEXT NOT NULL, message TEXT NOT NULL,
 ornament TEXT NOT NULL, colour TEXT NOT NULL, sealed INTEGER NOT NULL DEFAULT 0, kind TEXT NOT NULL DEFAULT 'wish', created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visits(tree_id TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE, visitor TEXT NOT NULL, PRIMARY KEY(tree_id,visitor));`);
function addColumn(table, column, definition) {
  const columns = db.pragma(`table_info(${table})`).map(x => x.name);
  if (!columns.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}
addColumn('trees', 'ornament_theme', "TEXT NOT NULL DEFAULT 'classic'");
addColumn('trees', 'unlock_date', "TEXT NOT NULL DEFAULT '2026-12-25'");
addColumn('trees', 'public', 'INTEGER NOT NULL DEFAULT 0');
addColumn('trees', 'featured_wish_id', 'TEXT');
addColumn('trees', 'kind', "TEXT NOT NULL DEFAULT 'family'");
addColumn('wishes', 'pos_x', 'REAL NOT NULL DEFAULT 50');
addColumn('wishes', 'pos_y', 'REAL NOT NULL DEFAULT 50');
db.exec(`CREATE TABLE IF NOT EXISTS tree_slug_aliases(
 alias TEXT PRIMARY KEY, tree_id TEXT NOT NULL REFERENCES trees(id) ON DELETE CASCADE
); CREATE INDEX IF NOT EXISTS idx_trees_slug ON trees(slug); CREATE INDEX IF NOT EXISTS idx_wishes_tree_created ON wishes(tree_id,created_at); CREATE INDEX IF NOT EXISTS idx_visits_tree ON visits(tree_id);`);
const treeCodeAlphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
function newTreeCode(){return Array.from({length:10},()=>treeCodeAlphabet[crypto.randomInt(treeCodeAlphabet.length)]).join('');}
for(const existing of db.prepare('SELECT id,slug FROM trees').all()){
  if(new RegExp(`^[${treeCodeAlphabet}]{10}$`).test(existing.slug)) continue;
  let code; do { code=newTreeCode(); } while(db.prepare('SELECT 1 FROM trees WHERE slug=?').get(code)||db.prepare('SELECT 1 FROM tree_slug_aliases WHERE alias=?').get(code));
  db.prepare('UPDATE trees SET slug=? WHERE id=?').run(code,existing.id);
  db.prepare('INSERT OR REPLACE INTO tree_slug_aliases(alias,tree_id) VALUES(?,?)').run(existing.slug,existing.id);
}

const app = express();
app.disable('x-powered-by');
if(process.env.FLY_APP_NAME) app.set('trust proxy',1);
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options':'nosniff', 'X-Frame-Options':'DENY', 'Referrer-Policy':'strict-origin-when-cross-origin', 'Permissions-Policy':'camera=(), microphone=(), geolocation=()' });
  if(req.path.startsWith('/api/')) res.set('Cache-Control','no-store');
  if(process.env.NODE_ENV==='production') res.set({ 'Content-Security-Policy':"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'", 'Strict-Transport-Security':'max-age=63072000; includeSubDomains; preload' });
  next();
});
app.use(express.json({ limit:'16kb', strict:true }));
const styleOptions = ['classic','snow','minimal','gold','traditional'];
const lightOptions = ['warm','rainbow','ice','gold'];
const animationOptions = ['twinkle','steady','alternate','chase'];
const topperOptions = ['star','silver','angel','glow'];
const ornamentOptions = ['bauble','heart','snowflake','star','stocking','tag','bell'];
const colourOptions = ['red','gold','silver','green','blue','champagne','pink'];
const themeOptions = ['classic','gold','red','snowflake','star','bell'];
const privacyOptions = ['link'];
const MAX_NAME = 72;
let clock = () => new Date();
export function setClockForTests(fn) {
  if (process.env.NODE_ENV === 'production') throw new Error('Server clock overrides are disabled in production.');
  if (typeof fn !== 'function') throw new TypeError('Test clock must be a function.');
  clock = fn;
}
export function isUnlocked(tree, now = clock()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone:tree.timezone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(now);
  const p = Object.fromEntries(parts.map(x => [x.type,x.value]));
  return `${p.year}-${p.month}-${p.day}` >= tree.unlock_date;
}
export function holidayState(tree, now = clock()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone:tree.timezone, year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(now);
  const p = Object.fromEntries(parts.map(x => [x.type,x.value]));
  const day = `${p.year}-${p.month}-${p.day}`;
  return day === tree.unlock_date ? 'christmas' : (day > tree.unlock_date ? 'after' : 'before');
}
const clean = (v,n=120) => typeof v === 'string' ? v.trim().slice(0,n) : '';
const validTimezone = value => { try { new Intl.DateTimeFormat('en-US', { timeZone:value }); return true; } catch { return false; } };
const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0,10) === value;
const getTree = slug => db.prepare('SELECT * FROM trees WHERE slug=? UNION ALL SELECT t.* FROM trees t JOIN tree_slug_aliases a ON a.tree_id=t.id WHERE a.alias=? LIMIT 1').get(slug,slug);
if (process.env.NODE_ENV === 'test') {
  app.post('/__test/clock', (req,res) => {
    const value = new Date(req.body?.now);
    if (!Number.isFinite(value.getTime())) return res.status(400).json({error:'Provide a valid ISO timestamp.'});
    clock = () => new Date(value);
    res.json({ok:true,now:value.toISOString()});
  });
  app.delete('/__test/clock', (_req,res) => { clock = () => new Date(); res.json({ok:true}); });
  app.post('/__test/trees/:slug/wishes/bulk', (req,res) => {
    const t=getTree(clean(req.params.slug,100)), messages=req.body?.messages;
    if (!t) return res.status(404).json({error:'Tree not found.'});
    if (!Array.isArray(messages) || messages.length>80) return res.status(400).json({error:'Provide up to 80 test messages.'});
    if (req.body?.reset===true) db.prepare('DELETE FROM wishes WHERE tree_id=?').run(t.id);
    const insert=db.prepare('INSERT INTO wishes(id,tree_id,author,message,ornament,colour,sealed,kind,created_at,pos_x,pos_y) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
    const add=db.transaction(rows=>rows.map((item,i)=>{const id=crypto.randomUUID();insert.run(id,t.id,clean(item.author,36),clean(item.message,300)||`Test message ${i+1}`,pick(item.ornament,ornamentOptions,'bauble'),pick(item.colour,colourOptions,'red'),item.sealed?1:0,'wish',clock().toISOString(),50+(i%4-1.5)*10,75-Math.floor(i/4)*4);return id}));
    res.status(201).json({ids:add(messages)});
  });
}
const rateMap = new Map();
function rateLimit(kind, limit, windowMs) {
  return (req,res,next) => {
    const time = Date.now();
    const key = crypto.createHash('sha256').update(`${kind}:${req.ip}`).digest('hex');
    if (rateMap.size > 5000) for (const [storedKey, stored] of rateMap) if (time - stored.start > windowMs) rateMap.delete(storedKey);
    const entry = rateMap.get(key) || { start:time, count:0 };
    if (time - entry.start > windowMs) { entry.start = time; entry.count = 0; }
    entry.count++; rateMap.set(key, entry);
    if (entry.count > limit) return res.status(429).json({ error:'That was a lot of Christmas cheer at once. Please try again in a little while.' });
    next();
  };
}
const pick = (value, choices, fallback) => choices.includes(value) ? value : fallback;
const safeTree = t => ({ name:t.name, slug:t.slug, kind:t.kind || 'family', style:t.style, light:t.light, animation:t.animation, topper:t.topper, ornamentTheme:t.ornament_theme, privacy:'link', timezone:t.timezone, unlockDate:t.unlock_date, public:!!t.public });

app.get('/api/health', (_,res) => res.json({ ok:true, time:clock().toISOString() }));
app.get('/api/config',(_,res)=>res.json({operatorName:clean(process.env.OPERATOR_NAME,200)||null,operatorAddress:clean(process.env.OPERATOR_ADDRESS,300)||null,backupRetention:clean(process.env.BACKUP_RETENTION_DAYS,120)||null,contactEmail:clean(process.env.CONTACT_EMAIL,200)||null,whatsappNumber:(process.env.WHATSAPP_NUMBER||'').replace(/\D/g,'').slice(0,20)||null}));
app.post('/api/trees', rateLimit('create-tree', 20, 60*60*1000), (req,res) => {
  const name = clean(req.body?.name, MAX_NAME);
  if (name.length < 2 || name !== req.body?.name?.trim()) return res.status(400).json({ error:'Tree names must be 2 to 72 characters.' });
  const id = crypto.randomUUID(), ownerKey = crypto.randomBytes(32).toString('hex'), inviteKey = crypto.randomBytes(32).toString('hex');
  let slug; do { slug=newTreeCode(); } while(getTree(slug));
  const timezone = clean(req.body.timezone,64) || 'Africa/Lagos';
  if (!validTimezone(timezone)) return res.status(400).json({ error:'Choose a valid time zone.' });
  const unlockYear = Number(new Intl.DateTimeFormat('en-US',{timeZone:timezone,year:'numeric'}).format(clock()));
  const unlockDate = req.body.unlockDate || `${unlockYear}-12-25`;
  if (!validDate(unlockDate)) return res.status(400).json({ error:'Choose a valid unlock date.' });
  db.prepare(`INSERT INTO trees(id,name,slug,owner_key,invite_key,style,light,animation,topper,privacy,timezone,created_at,ornament_theme,unlock_date,kind)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(id,name,slug,ownerKey,inviteKey,pick(req.body.style,styleOptions,'classic'),pick(req.body.light,lightOptions,'warm'),pick(req.body.animation,animationOptions,'twinkle'),pick(req.body.topper,topperOptions,'star'),pick(req.body.privacy,privacyOptions,'link'),timezone,clock().toISOString(),pick(req.body.ornamentTheme,themeOptions,'classic'),unlockDate,req.body.kind==='personal'?'personal':'family');
  res.status(201).json({ slug, ownerKey, inviteKey });
});
app.get('/api/trees/:slug', (req,res) => {
  const t = getTree(clean(req.params.slug,100)); if (!t) return res.status(404).json({ error:'That tree could not be found.' });
  const visitor = clean(req.query.visitor,80) || 'guest';
  db.prepare('INSERT OR IGNORE INTO visits VALUES(?,?)').run(t.id,visitor);
  const owner = req.get('x-owner-key') === t.owner_key, open = isUnlocked(t), state = holidayState(t);
  const rows = db.prepare('SELECT id,author,message,ornament,colour,sealed,kind,created_at,pos_x,pos_y FROM wishes WHERE tree_id=? ORDER BY created_at').all(t.id);
  const wishes = rows.map((w,i) => {
    const ring=Math.floor(i/8), slot=i%8, angle=slot*Math.PI/4-Math.PI/2, radius=Math.min(28,12+ring*2.4);
    const result={...w,pos_x:w.pos_x===50?50+Math.cos(angle)*radius:w.pos_x,pos_y:w.pos_y===50?Math.min(86,24+ring*8):w.pos_y,sealed:!!w.sealed};
    if((w.sealed&&!open) || (t.kind==='personal'&&!owner)) delete result.message;
    if ((t.kind==='personal'&&!owner) || !w.author || (!owner&&w.sealed&&!open)) delete result.author;
    return result;
  });
  const visitors = db.prepare('SELECT count(*) n FROM visits WHERE tree_id=?').get(t.id).n;
  const contributors = db.prepare('SELECT count(DISTINCT author) n FROM wishes WHERE tree_id=?').get(t.id).n;
  res.json({ tree:safeTree(t), wishes, visitors, contributors, unlocked:open, holidayState:state, serverTime:clock().toISOString(), owner, inviteKey:owner?t.invite_key:null, featuredWishId:t.featured_wish_id });
});
app.get('/api/public-trees', (_,res) => {
  const trees = db.prepare("SELECT name,slug,style,created_at FROM trees WHERE public=1 AND privacy='link' ORDER BY created_at DESC LIMIT 60").all();
  res.json({ trees });
});
app.post('/api/trees/:slug/wishes', rateLimit('create-wish', 16, 60*60*1000), (req,res) => {
  const t = getTree(clean(req.params.slug,100)); if (!t) return res.status(404).json({ error:'Tree not found.' });
  const owner = req.get('x-owner-key') === t.owner_key;
  const author = typeof req.body?.author === 'string' ? req.body.author.trim().slice(0,36) : '', message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  if (message.length < 2 || message.length > 300) return res.status(400).json({ error:'Messages must be 2 to 300 characters.' });
  const count = db.prepare('SELECT count(*) n FROM wishes WHERE tree_id=?').get(t.id).n;
  const ring = Math.floor(count / 8), slot = count % 8, angle = (slot / 8) * Math.PI * 2 - Math.PI / 2;
  const radius = Math.min(28, 12 + ring * 2.4), posX = 50 + Math.cos(angle) * radius, posY = Math.min(86, 24 + ring * 8);
  const id = crypto.randomUUID();
  db.prepare('INSERT INTO wishes(id,tree_id,author,message,ornament,colour,sealed,kind,created_at,pos_x,pos_y) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,t.id,author,message,pick(req.body.ornament,ornamentOptions,'bauble'),pick(req.body.colour,colourOptions,'red'),req.body.sealed?1:0,pick(req.body.kind,['wish','memory','greeting','secret'],'wish'),clock().toISOString(),posX,posY);
  res.status(201).json({ id, posX, posY });
});
app.patch('/api/trees/:slug', (req,res) => {
  req.body ||= {};
  const t = getTree(clean(req.params.slug,100)); if (!t) return res.status(404).json({ error:'Tree not found.' });
  if (req.get('x-owner-key') !== t.owner_key) return res.status(403).json({ error:'Only the tree keeper can make that change.' });
  const name = req.body.name === undefined ? t.name : clean(req.body.name,MAX_NAME);
  if (name.length < 2) return res.status(400).json({ error:'Tree names must be 2 to 72 characters.' });
  const timezone = req.body.timezone === undefined ? t.timezone : clean(req.body.timezone,64);
  const unlockDate = req.body.unlockDate === undefined ? t.unlock_date : req.body.unlockDate;
  if (!validTimezone(timezone) || !validDate(unlockDate)) return res.status(400).json({ error:'The time zone or unlock date is invalid.' });
  const privacy = 'link', makePublic = req.body.public === undefined ? t.public : (req.body.public ? 1 : 0);
  const featured = req.body.featuredWishId === undefined ? t.featured_wish_id : req.body.featuredWishId;
  if(featured && !db.prepare('SELECT 1 FROM wishes WHERE id=? AND tree_id=?').get(featured,t.id)) return res.status(400).json({error:'Choose a wish on this tree to feature.'});
  db.prepare(`UPDATE trees SET name=?,style=?,light=?,animation=?,topper=?,privacy=?,timezone=?,unlock_date=?,ornament_theme=?,public=?,featured_wish_id=? WHERE id=?`).run(
    name,pick(req.body.style,styleOptions,t.style),pick(req.body.light,lightOptions,t.light),pick(req.body.animation,animationOptions,t.animation),pick(req.body.topper,topperOptions,t.topper),privacy,timezone,unlockDate,pick(req.body.ornamentTheme,themeOptions,t.ornament_theme),makePublic,featured,t.id);
  res.json({ ok:true });
});
app.post('/api/trees/:slug/invites/rotate', (req,res) => {
  const t = getTree(clean(req.params.slug,100)); if (!t || req.get('x-owner-key') !== t.owner_key) return res.status(403).json({ error:'Only the tree keeper can manage invitations.' });
  const key = crypto.randomBytes(32).toString('hex'); db.prepare('UPDATE trees SET invite_key=? WHERE id=?').run(key,t.id); res.json({ inviteKey:key });
});
app.delete('/api/trees/:slug/wishes/:id', (req,res) => {
  const t = getTree(clean(req.params.slug,100)); if (!t || req.get('x-owner-key') !== t.owner_key) return res.status(403).json({ error:'Only the tree keeper can remove a wish.' });
  db.prepare('UPDATE trees SET featured_wish_id=NULL WHERE id=? AND featured_wish_id=?').run(t.id,clean(req.params.id,40));
  db.prepare('DELETE FROM wishes WHERE id=? AND tree_id=?').run(clean(req.params.id,40),t.id); res.json({ ok:true });
});
app.delete('/api/trees/:slug', (req,res) => {
  const t = getTree(clean(req.params.slug,100)); if (!t || req.get('x-owner-key') !== t.owner_key) return res.status(403).json({ error:'Only the tree keeper can remove this tree.' });
  db.prepare('DELETE FROM trees WHERE id=?').run(t.id); res.json({ ok:true });
});
app.use('/api',(req,res)=>res.status(404).json({error:'That Wish Tree page could not be found.'}));
app.use((error,req,res,next)=>{
  if(res.headersSent)return next(error);
  const status=error.status===413?413:400;
  res.status(status).json({error:status===413?'That message is too large.':'We could not understand that request.'});
});

const port = Number(process.env.PORT) || 3001;
if (process.env.NODE_ENV === 'production') {
  const escapeHtml = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  app.get('/tree/:slug', async (req,res,next) => {
    try {
      const tree=getTree(clean(req.params.slug,100)); if(!tree){const html=await readFile(path.join(here,'../dist/index.html'),'utf8');return res.status(404).type('html').send(html);}
      if(tree.slug!==req.params.slug)return res.redirect(308,`/tree/${tree.slug}${req.url.includes('?')?req.url.slice(req.url.indexOf('?')):''}`);
      const html=await readFile(path.join(here,'../dist/index.html'),'utf8'), origin=process.env.PUBLIC_ORIGIN||`${req.protocol}://${req.get('host')}`;
      const title='A Wish Tree', description=escapeHtml(`Come leave a message and make ${tree.name} yours this Christmas.`), image=`${origin}/og-image.svg`;
      const page=html.replace(/<title>[^<]*<\/title>/,`<title>${title}</title>`)
        .replace('</head>','<meta name="robots" content="noindex,nofollow"/></head>')
        .replace(/<meta property="og:title" content="[^"]*"\/>/,`<meta property="og:title" content="${title}"/>`)
        .replace(/<meta property="og:description" content="[^"]*"\/>/,`<meta property="og:description" content="${description}"/>`)
        .replace(/<meta property="og:image" content="[^"]*"\/>/,`<meta property="og:image" content="${image}"/>`)
        .replace(/<meta name="twitter:title" content="[^"]*"\/>/,`<meta name="twitter:title" content="${title}"/>`)
        .replace(/<meta name="twitter:description" content="[^"]*"\/>/,`<meta name="twitter:description" content="${description}"/>`)
        .replace(/<meta name="twitter:image" content="[^"]*"\/>/,`<meta name="twitter:image" content="${image}"/>`);
      res.type('html').send(page);
    } catch(error) { next(error); }
  });
  app.get('/sitemap.xml',(req,res)=>{const origin=process.env.PUBLIC_ORIGIN||`${req.protocol}://${req.get('host')}`;res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${escapeHtml(origin)}/</loc></url></urlset>`)});
  app.use(express.static(path.join(here,'../dist'), { maxAge:'1y', immutable:true, setHeaders(res,file) { if (file.endsWith('index.html')) res.setHeader('Cache-Control','no-cache'); } }));
  app.get(/.*/,(req,res)=>res.sendFile(path.join(here,'../dist/index.html')));
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  if (process.argv.includes('--migrate')) { console.log('SQLite migrations applied.'); db.close(); }
  else app.listen(port,()=>console.log(`A Wish Tree server listening on http://localhost:${port}`));
}
export { app };
