import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here=path.dirname(fileURLToPath(import.meta.url));
const source=process.env.DB_PATH||path.join(here,'../server/wish-tree.sqlite');
const destination=process.argv[2]||path.join(here,`wish-tree-${new Date().toISOString().replace(/[:.]/g,'-')}.sqlite`);
const db=new Database(source,{readonly:true});
try { await db.backup(destination); console.log(`SQLite backup written to ${destination}`); }
finally { db.close(); }
