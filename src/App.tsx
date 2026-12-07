import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { useThemeSync } from './lib/theme'
import { GrammarLayout } from './pages/GrammarLayout'
import { Today } from './pages/Today'
import { GrammarList } from './pages/GrammarList'
import { GrammarDetail } from './pages/GrammarDetail'
import { PracticeHub } from './pages/PracticeHub'
import { GrammarPractice } from './pages/GrammarPractice'
import { Writing } from './pages/Writing'
import { Reading } from './pages/Reading'
import { Library } from './pages/Library'
import { VocabDetail } from './pages/VocabDetail'
import { KanjiDetail } from './pages/KanjiDetail'
import { My } from './pages/My'

function RedirectWithQuery({ to }: { to: string }) {
  const { search } = useLocation()
  return <Navigate to={`${to}${search}`} replace />
}

function RedirectVocab() {
  const { id } = useParams()
  return <Navigate to={`/library/vocab/${id ?? ''}`} replace />
}

function RedirectKanji() {
  const { char } = useParams()
  return <Navigate to={`/library/kanji/${char ?? ''}`} replace />
}

export default function App() {
  useThemeSync()

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<Today />} />
          <Route path="grammar" element={<GrammarLayout />}>
            <Route path=":id" element={<GrammarDetail />} />
          </Route>
          <Route path="practice" element={<PracticeHub />} />
          <Route path="practice/quiz" element={<GrammarPractice />} />
          <Route path="practice/writing" element={<Writing />} />
          <Route path="practice/reading" element={<Reading />} />
          <Route path="library" element={<Library />} />
          <Route path="library/vocab/:id" element={<VocabDetail />} />
          <Route path="library/kanji/:char" element={<KanjiDetail />} />
          <Route path="me" element={<My />} />

          <Route path="writing" element={<RedirectWithQuery to="/practice/writing" />} />
          <Route path="reading" element={<RedirectWithQuery to="/practice/reading" />} />
          <Route path="browse" element={<RedirectWithQuery to="/library" />} />
          <Route path="browse/vocab/:id" element={<RedirectVocab />} />
          <Route path="browse/kanji/:char" element={<RedirectKanji />} />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  )
}
