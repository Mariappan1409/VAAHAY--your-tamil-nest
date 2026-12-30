import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import Navbar from './Navbar'
import Footer from './Footer'
import LoadingSpinner from '../common/LoadingSpinner'

function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-background font-body text-text-primary">
      <Navbar />
      <main className="flex-1">
        <Suspense fallback={<LoadingSpinner className="min-h-[40vh]" label="Loading page" />}>
          <Outlet />
        </Suspense>
      </main>
      <Footer />
    </div>
  )
}

export default MainLayout
