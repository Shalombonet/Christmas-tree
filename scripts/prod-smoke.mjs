import os from 'node:os';
import path from 'node:path';
import { rm } from 'node:fs/promises';

const database = path.join(os.tmpdir(), `wish-tree-og-${process.pid}.sqlite`);
process.env.NODE_ENV = 'production';
process.env.PORT = '3213';
process.env.DB_PATH = database;
process.env.PUBLIC_ORIGIN = 'https://preview.example';
process.env.OPERATOR_NAME = 'Smoke Test Operator';
process.env.WHATSAPP_NUMBER = '2348012345678';
process.env.BACKUP_RETENTION_DAYS = '5';
process.env.PIN_PEPPER = 'smoke-test-pepper-value-at-least-32-bytes-long';
process.env.PIN_ENC_KEY = 'b'.repeat(64);
const { app, db } = await import('../server/index.js');
const server = app.listen(3213, '127.0.0.1');
try {
  const root = 'http://127.0.0.1:3213';
  const clockOverride = await fetch(`${root}/__test/clock`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({now:'2026-12-25T00:00:00.000Z'}) });
  if (clockOverride.status !== 404) throw new Error('Production exposed a test clock override endpoint.');
  const created = await fetch(`${root}/api/trees`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({ name:'OG Preview Family Tree' }) });
  if (!created.ok) throw new Error(`Tree creation returned ${created.status}`);
  const { slug } = await created.json();
  const page = await fetch(`${root}/tree/${slug}`);
  const html = await page.text();
  if (!html.includes('<title>A Wish Tree</title>')) throw new Error('Page title missing or incorrect');
  if (!html.includes('content="https://preview.example/og-image.svg"')) throw new Error('Absolute Open Graph image missing');
  if (!html.includes('property="og:title" content="A Wish Tree"') || !html.includes('name="twitter:title" content="A Wish Tree"')) throw new Error('Social title metadata missing or incorrect');
  console.log('Production title, Open Graph and Twitter titles, absolute image, and disabled production clock verified.');
} finally {
  await new Promise(resolve => server.close(resolve));
  db.close();
  for (const suffix of ['', '-wal', '-shm']) await rm(database + suffix, { force:true });
}
