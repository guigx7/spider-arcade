import '@fontsource-variable/pixelify-sans/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import './styles/fonts.css'
import './styles/index.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { watchInstall } from './services/install'
import { useSettings } from './store/settingsStore'
import { applyTheme } from './themes/themes'

applyTheme(useSettings.getState().theme)
watchInstall()
// O canvas de textos flutuantes precisa da fonte pronta antes do primeiro ponto.
void document.fonts.load('700 24px "Pixelify Sans Variable"')
void document.fonts.load('700 24px "Spidercade Pixel"', '0')

const root = document.getElementById('root')
if (!root) throw new Error('Elemento #root ausente')
createRoot(root).render(<StrictMode><App /></StrictMode>)

// Porta de testes: só existe no servidor de desenvolvimento.
if (import.meta.env.DEV) void import('./dev/testBridge')
