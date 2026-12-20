import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.NODE_ENV === 'production') throw new Error('seed:messages is disabled in production.');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
try { process.loadEnvFile(path.join(root, '.env')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const [slug, rawCount] = process.argv.slice(2);
const count = Number(rawCount);
if (!slug || !Number.isInteger(count) || count < 1 || count > 500) {
  console.error('Usage: npm run seed:messages -- <slug> <count> (count: 1–500)');
  process.exit(2);
}
const db = new Database(process.env.DB_PATH || path.join(root, 'server', 'wish-tree.sqlite'));
try {
  const tree = db.prepare('SELECT id FROM trees WHERE slug=?').get(slug);
  if (!tree) throw new Error(`No tree found with slug "${slug}".`);
  const insert = db.prepare('INSERT INTO wishes(id,tree_id,author,message,ornament,colour,sealed,kind,created_at,pos_x,pos_y) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
  const add = db.transaction(() => {
    for (let i = 0; i < count; i++) insert.run(crypto.randomUUID(), tree.id, `Test sender ${i + 1}`, `Test message ${i + 1}`, 'bauble', 'red', 1, 'wish', new Date().toISOString(), 50, 50);
  });
  add();
  console.log(`Inserted ${count} test messages for "${slug}".`);
} finally { db.close(); }
