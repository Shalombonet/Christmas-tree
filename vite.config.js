import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({ envDir: false, plugins: [react()], server: { proxy: { '/api': process.env.VITE_API_PROXY || 'http://localhost:3001' } } });
