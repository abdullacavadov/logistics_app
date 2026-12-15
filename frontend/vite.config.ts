import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// npm scripts run from the frontend directory; the application .env is in the repository root.
const projectRoot = '..'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, '')
  const appName = env.APP_NAME?.trim()

  if (!appName || appName.includes('${')) {
    throw new Error('APP_NAME must be set in the project root .env file.')
  }

  const htmlAppName = appName
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')

  return {
    envDir: projectRoot,
    define: {
      __APP_NAME__: JSON.stringify(appName),
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'inject-app-name-into-html',
        transformIndexHtml(html: string) {
          return html.replaceAll('__APP_NAME__', htmlAppName)
        },
      },
    ],
    server: {
      port: 5173,
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
        '/sanctum': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: true,
        },
      },
    },
  }
})
