import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './styles/base.css'
import './styles/workspace.css'
import './styles/race.css'
import './styles/replay.css'
import './styles/models.css'

createRoot(document.getElementById('root')!).render(<App />)
