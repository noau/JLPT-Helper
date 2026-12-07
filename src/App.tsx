import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { GrammarList } from './pages/GrammarList'
import { GrammarDetail } from './pages/GrammarDetail'
import { GrammarPractice } from './pages/GrammarPractice'
import { Writing } from './pages/Writing'
import { Reading } from './pages/Reading'
import { Browse } from './pages/Browse'
import { VocabDetail } from './pages/VocabDetail'
import { KanjiDetail } from './pages/KanjiDetail'
import { My } from './pages/My'

export default function App() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Navigate to="/grammar" replace />} />
          <Route path="grammar" element={<GrammarList />} />
          <Route path="grammar/:id" element={<GrammarDetail />} />
          <Route path="practice" element={<GrammarPractice />} />
          <Route path="writing" element={<Writing />} />
          <Route path="reading" element={<Reading />} />
          <Route path="browse" element={<Browse />} />
          <Route path="browse/vocab/:id" element={<VocabDetail />} />
          <Route path="browse/kanji/:char" element={<KanjiDetail />} />
          <Route path="me" element={<My />} />
          <Route path="*" element={<Navigate to="/grammar" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
