import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
try { process.loadEnvFile(path.join(root,'.env')); } catch (error) { if (error.code!=='ENOENT') throw error; }
const [slug,date]=process.argv.slice(2);
if (!slug || !date) { console.error('Usage: npm run tree:set-unlock -- <slug> <YYYY-MM-DD>'); process.exit(2); }
const parsedDate=new Date(`${date}T00:00:00Z`);
if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0,10)!==date) { console.error('Unlock date must be a real ISO calendar date in YYYY-MM-DD format.'); process.exit(2); }
const database=process.env.DB_PATH||path.join(root,'server','wish-tree.sqlite');
const db=new Database(database);
try {
 const update=db.prepare('UPDATE trees SET unlock_date=? WHERE slug=?').run(date,slug);
 if (update.changes!==1) { console.error(`Expected one tree with slug "${slug}"; updated ${update.changes}.`); process.exitCode=1; }
 else console.log(`Tree "${slug}" will unlock at midnight on ${date} in its saved timezone.`);
} finally { db.close(); }
