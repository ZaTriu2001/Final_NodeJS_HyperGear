import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import Header from './components/Header';
import Footer from './components/Footer';
import HomePage from './pages/HomePage';
import CatalogPage from './pages/CatalogPage';
import ProductPage from './pages/ProductPage';
import CartPage from './pages/CartPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import NotFoundPage from './pages/NotFoundPage';
import AccountPage from './pages/AccountPage';
import RecoveryPage from './pages/RecoveryPage';
import CheckoutPage from './pages/CheckoutPage';
import OrdersPage from './pages/OrdersPage';
import RequireAuth from './components/RequireAuth';
import { CartDrawer, SearchDialog } from './components/StorePanels';
import './showcase.css';
const AdminPage = lazy(() => import('./pages/AdminPage'));
const PcBuilderPage = lazy(() => import('./pages/PcBuilderPage'));
const HyperBot = lazy(() => import('./components/HyperBot'));
import { useCart } from './state/contexts';

export default function App() {
  const { message, error, reload } = useCart();
  const { pathname } = useLocation();
  const [theme, setTheme] = useState(() => localStorage.getItem('hypergear-theme') === 'light' ? 'light' : 'dark');
  const [panel, setPanel] = useState('');
  const [bot, setBot] = useState(() => sessionStorage.getItem('hypergear-bot-open') === '1');
  const canChat = !/^\/(admin|thanh-toan)(\/|$)/.test(pathname);
  useEffect(() => {
    document.documentElement.dataset.bsTheme = theme;
    localStorage.setItem('hypergear-theme', theme);
  }, [theme]);
  useEffect(() => { sessionStorage.setItem('hypergear-bot-open', bot ? '1' : '0'); }, [bot]);
  useEffect(() => {
    const openCart = () => setPanel('cart');
    const openBot = () => setBot(true);
    window.addEventListener('hypergear:cart-added', openCart);
    window.addEventListener('hypergear:open-bot', openBot);
    return () => {
      window.removeEventListener('hypergear:cart-added', openCart);
      window.removeEventListener('hypergear:open-bot', openBot);
    };
  }, []);
  return (
    <div className="app-shell">
      <Header theme={theme} onTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} onSearch={() => setPanel('search')} onCart={() => setPanel('cart')} />
      {(message || error) && <div className={'cart-feedback ' + (error ? 'is-error' : '')} role={error ? 'alert' : 'status'}>{error || message}{error && <button className="btn btn-sm btn-link" onClick={() => reload().catch(() => {})}>Thử lại</button>}</div>}
      <main className="store-main" key={pathname}>
        <Suspense fallback={<div className="container py-5" role="status">Đang tải trang…</div>}><Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/san-pham" element={<CatalogPage />} />
          <Route path="/san-pham/:slug" element={<ProductPage />} />
          <Route path="/linh-kien-cao-cap" element={<Navigate to="/san-pham" replace />} />
          <Route path="/gio-hang" element={<CartPage />} />
          <Route path="/dang-nhap" element={<LoginPage />} />
          <Route path="/dang-ky" element={<RegisterPage />} />
          <Route path="/quen-mat-khau" element={<RecoveryPage />} />
          <Route path="/khoi-phuc-mat-khau" element={<RecoveryPage key="reset" reset />} />
          <Route path="/tai-khoan" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="/thanh-toan" element={<CheckoutPage />} />
          <Route path="/don-hang" element={<RequireAuth><OrdersPage /></RequireAuth>} />
          <Route path="/don-hang/:id" element={<RequireAuth><OrdersPage /></RequireAuth>} />
          <Route path="/admin" element={<RequireAuth admin><AdminPage /></RequireAuth>} />
          <Route path="/build-pc" element={<PcBuilderPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes></Suspense>
      </main>
      <Footer />
      <CartDrawer open={panel === 'cart'} onClose={() => setPanel('')} />
      <SearchDialog open={panel === 'search'} onClose={() => setPanel('')} />
      <Suspense fallback={null}><HyperBot visible={canChat} open={bot} onOpen={() => setBot(true)} onClose={() => setBot(false)} /></Suspense>
    </div>
  );
}

