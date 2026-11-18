import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const reservedPorts = new Set([3000, 8000, 8080]);
const rawApiPort = Number(process.env.API_PORT);
const rawEnvPort = Number(process.env.PORT);
const apiPort =
  Number.isInteger(rawApiPort) && rawApiPort >= 1 && rawApiPort <= 65535
    ? rawApiPort
    : Number.isInteger(rawEnvPort) &&
        rawEnvPort >= 1 &&
        rawEnvPort <= 65535 &&
        !reservedPorts.has(rawEnvPort)
      ? rawEnvPort
      : 3001;

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: 3000,
    proxy: {
      '/api': {
        target: `http://localhost:${apiPort}`,
        changeOrigin: true
      }
    }
  }
});
