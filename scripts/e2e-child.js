import { app, db } from '../server/index.js';
const port=Number(process.env.PORT)||3212;
const server=app.listen(port,'127.0.0.1');
const stop=()=>server.close(()=>{db.close();process.exit(0)});
process.on('SIGTERM',stop);
process.on('SIGINT',stop);
