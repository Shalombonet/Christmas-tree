process.env.VITE_API_PROXY = 'http://127.0.0.1:3211';
const { createServer } = await import('vite');
const server = await createServer({ configFile: 'vite.config.js', server: { host: '127.0.0.1', port: 5176, strictPort: true } });
await server.listen();
console.log('E2E web client listening on 5176');
