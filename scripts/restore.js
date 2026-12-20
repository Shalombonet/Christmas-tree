import Database from 'better-sqlite3';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.dirname(path.dirname(fileURLToPath(import.meta.url)));
try { process.loadEnvFile(path.join(root,'.env')); } catch (error) { if (error.code!=='ENOENT') throw error; }
const backupPath=process.argv[2];
if(!backupPath){console.error('Usage: npm run restore -- <backup-file>');process.exit(2)}
const sourcePath=path.resolve(backupPath),targetPath=path.resolve(process.env.DB_PATH||path.join(root,'server','wish-tree.sqlite'));
if(sourcePath===targetPath){console.error('The backup file must be different from the configured database file.');process.exit(2)}
const source=new Database(sourcePath,{readonly:true,fileMustExist:true});
try {
  const check=source.pragma('integrity_check').map(row=>Object.values(row)[0]);
  if(check.length!==1||check[0]!=='ok')throw new Error(`Backup integrity check failed: ${check.join('; ')}`);
  await source.backup(targetPath);
  console.log(`Restored ${sourcePath} to ${targetPath}.`);
} finally { source.close(); }
