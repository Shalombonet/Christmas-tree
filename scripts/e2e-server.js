import os from 'node:os';
import path from 'node:path';
import { rmSync } from 'node:fs';
process.env.NODE_ENV = 'test';
process.env.PORT = '3211';
process.env.DB_PATH = path.join(os.tmpdir(), 'a-wish-tree-e2e-launch.sqlite');
for (const suffix of ['', '-wal', '-shm']) rmSync(process.env.DB_PATH + suffix, {force:true});
const { app } = await import('../server/index.js');
app.listen(Number(process.env.PORT), '127.0.0.1', () => console.log('E2E API listening on 3211'));
