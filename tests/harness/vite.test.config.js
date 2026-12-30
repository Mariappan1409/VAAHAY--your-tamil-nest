import path from 'path'
import { fileURLToPath } from 'url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, '../..')
const apiPort = process.env.TEST_API_PORT || '5055'
const authPort = process.env.TEST_AUTH_PORT || '5056'

export default defineConfig({
  root: rootDir,
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      'firebase/auth': path.resolve(__dirname, 'mockFirebaseBrowserAuth.js'),
    },
  },
  define: {
    'import.meta.env.VITE_FIREBASE_API_KEY': JSON.stringify('test-firebase-api-key'),
    'import.meta.env.VITE_FIREBASE_AUTH_DOMAIN': JSON.stringify('localhost'),
    'import.meta.env.VITE_FIREBASE_PROJECT_ID': JSON.stringify('vaahay-test-project'),
    'import.meta.env.VITE_FIREBASE_STORAGE_BUCKET': JSON.stringify('vaahay-test.appspot.com'),
    'import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID': JSON.stringify('123456789'),
    'import.meta.env.VITE_FIREBASE_APP_ID': JSON.stringify('1:123456789:web:testapp'),
    'import.meta.env.VITE_API_URL': JSON.stringify('/api'),
    'import.meta.env.VITE_SITE_URL': JSON.stringify('http://127.0.0.1:5175'),
  },
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${apiPort}`,
        changeOrigin: true,
      },
      '/__test_auth': {
        target: `http://127.0.0.1:${authPort}`,
        changeOrigin: true,
      },
    },
  },
})
