import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './contexts/AuthContext'
import ProtectedRoute from './components/ProtectedRoute'
import Home from './pages/Home'
import AboutPage from './pages/AboutPage'
import GalleryPage from './pages/GalleryPage'
import TourPage from './pages/TourPage'
import VideosPage from './pages/VideosPage'
import PressPage from './pages/PressPage'
import ReviewsPage from './pages/ReviewsPage'
import TechPage from './pages/TechPage'
import MediaPage from './pages/MediaPage'
import AdminLogin from './pages/admin/AdminLogin'
import AdminDashboard from './pages/admin/AdminDashboard'

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/gallery" element={<GalleryPage />} />
          <Route path="/tour" element={<TourPage />} />
          <Route path="/videos" element={<VideosPage />} />
          <Route path="/press" element={<PressPage />} />
          <Route path="/media" element={<MediaPage />} />
          <Route path="/tech" element={<TechPage />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route
            path="/admin"
            element={
              <ProtectedRoute>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
