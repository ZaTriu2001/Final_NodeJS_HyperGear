import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, formatVnd } from '../lib/api';
import { useCart } from '../state/contexts';

function Dialog({ open, onClose, className, title, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    if (open && !dialog.current.open) dialog.current.showModal();
    if (!open && dialog.current.open) dialog.current.close();
  }, [open]);
  return <dialog ref={dialog} className={'showcase-dialog ' + className} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section><header><h2>{title}</h2><button type="button" className="panel-icon" aria-label={'Đóng ' + title} onClick={onClose}>×</button></header>
      {children}
    </section>
  </dialog>;
}

export function CartDrawer({ open, onClose }) {
  const { items, subtotal, count, busy, removeItem, updateQuantity, error } = useCart();
  return <Dialog open={open} onClose={onClose} className="cart-drawer" title={'Giỏ hàng · ' + count}>
    <div className="drawer-content">
      {!items.length && <p>Giỏ hàng đang trống. Khám phá catalog để chọn linh kiện.</p>}
      {error && <p className="alert alert-danger" role="alert">{error}</p>}
      {items.map(({ key, product, variant, quantity }) => <article className="drawer-item" key={key}>
        <img src={variant.image || product.image} alt="" />
        <div>{product.active === false ? <strong>{product.name}</strong> : <Link to={'/san-pham/' + product.slug} onClick={onClose}>{product.name}</Link>}<small>{product.active === false ? 'Đã ngừng bán. Xóa khỏi giỏ để tiếp tục.' : variant.name}</small>
          <strong>{formatVnd(quantity * variant.price)}</strong>
          <div className="drawer-quantity">
            <button className="panel-icon" disabled={busy || !variant.stock || quantity <= 1} onClick={() => updateQuantity(key, quantity - 1)} aria-label={'Giảm số lượng ' + product.name}>−</button>
            <output>{quantity}</output>
            <button className="panel-icon" disabled={busy || quantity >= Math.min(99, variant.stock)} onClick={() => updateQuantity(key, quantity + 1)} aria-label={'Tăng số lượng ' + product.name}>+</button>
            <button className="panel-icon" disabled={busy} onClick={() => removeItem(key)} aria-label={'Xóa ' + product.name}><i className="bi bi-trash3" /></button>
          </div>
        </div>
      </article>)}
    </div>
    <footer>
      <p>Tạm tính <strong>{formatVnd(subtotal)}</strong></p>
      {items.length > 0 && <Link to="/thanh-toan" onClick={onClose} className="btn btn-hyper">Đi đến thanh toán</Link>}
      <Link to={items.length ? '/gio-hang' : '/san-pham'} onClick={onClose} className="btn btn-outline-dark">{items.length ? 'Xem giỏ hàng đầy đủ' : 'Xem sản phẩm'}</Link>
    </footer>
  </Dialog>;
}

export function SearchDialog({ open, onClose }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [response, setResponse] = useState(null);
  const [recent, setRecent] = useState(() => {
    try { return JSON.parse(localStorage.getItem('hypergear-search-history') ?? '[]'); } catch { return []; }
  });
  const term = query.trim();
  useEffect(() => {
    if (!open || term.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api('/catalog/products?q=' + encodeURIComponent(term) + '&limit=5', { signal: controller.signal });
        setResponse({ term, items: data.items });
      } catch (error) { if (error.name !== 'AbortError') setResponse({ term, error: error.message }); }
    }, 230);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [term, open]);

  function search(value, destination) {
    if (value) {
      const next = [value, ...recent.filter(item => item !== value)].slice(0, 6);
      setRecent(next);
      localStorage.setItem('hypergear-search-history', JSON.stringify(next));
    }
    onClose();
    navigate(destination ?? '/san-pham?q=' + encodeURIComponent(value));
  }

  return <Dialog open={open} onClose={onClose} className="search-dialog" title="Tìm sản phẩm">
    <form onSubmit={event => { event.preventDefault(); search(term); }} className="search-input">
      <input autoFocus type="search" value={query} onChange={event => setQuery(event.target.value)} maxLength={100} placeholder="VD: ROG, RTX, DDR5" aria-label="Từ khóa tìm sản phẩm" />
      <button className="btn btn-hyper">Tìm kiếm</button>
    </form>
    <div className="search-results">
      {term.length < 2 ? <>
        <p>Danh mục</p><div className="bot-chips">{['GPU', 'CPU', 'Mainboard', 'RAM', 'Màn hình'].map(category => <button key={category} onClick={() => search('', '/san-pham?category=' + encodeURIComponent(category))}>{category}</button>)}</div>
        {recent.length > 0 && <><p className="mt-3">Tìm kiếm gần đây</p><div className="bot-chips">{recent.map(value => <button key={value} onClick={() => { setQuery(value); search(value); }}>{value}</button>)}</div></>}
      </> : response?.term !== term ? <p role="status">Đang tìm sản phẩm…</p> : response.error ?
        <p role="alert">{response.error}</p> : response.items.length ?
          response.items.map(product => <button className="search-result" key={product.id} onClick={() => search(term, '/san-pham/' + product.slug)}>
            <img src={product.image} alt="" /><span><strong>{product.name}</strong><small>{product.category}</small></span>
            <b>{formatVnd(Math.min(...product.variants.map(variant => variant.price)))}</b>
          </button>) : <p>Chưa có sản phẩm phù hợp. Hãy thử từ khóa ngắn hơn.</p>}
    </div>
  </Dialog>;
}
