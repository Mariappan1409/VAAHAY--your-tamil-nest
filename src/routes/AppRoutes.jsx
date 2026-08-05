import { Routes, Route } from 'react-router-dom'
import { MainLayout } from '../components/layout'
import Home from '../pages/Home'
import About from '../pages/About'
import Shop from '../pages/Shop'
import Categories from '../pages/Categories'
import BecomeSeller from '../pages/BecomeSeller'
import Contact from '../pages/Contact'
import NotFound from '../pages/NotFound'

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<MainLayout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="shop" element={<Shop />} />
        <Route path="categories" element={<Categories />} />
        <Route path="become-seller" element={<BecomeSeller />} />
        <Route path="contact" element={<Contact />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

export default AppRoutes
