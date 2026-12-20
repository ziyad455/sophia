import { useRouteLocation } from './routing/navigation'
import { LibraryPage } from './pages/LibraryPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { ReaderPage } from './pages/ReaderPage'
import { UploadPage } from './pages/UploadPage'

export default function App() {
  const { pathname } = useRouteLocation()
  const path = pathname.replace(/\/+$/, '') || '/'
  if (path === '/' || path === '/library') return <LibraryPage />
  if (path === '/upload') return <UploadPage />
  if (/^\/reader\/[a-f0-9-]{36}$/i.test(path)) {
    const id = path.slice('/reader/'.length)
    return <ReaderPage key={id} userBookId={id} />
  }
  return <NotFoundPage />
}
