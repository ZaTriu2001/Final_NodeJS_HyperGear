import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatVnd } from '../lib/api';
import { useResource } from '../lib/useResource';
import Feedback from '../components/Feedback';
import { useCart } from '../state/contexts';
import Reviews from '../components/Reviews';
import RecentProducts from '../components/RecentProducts';
import { rememberProduct } from '../lib/recent-products';

export default function ProductPage() {
  const { slug } = useParams();
  const { data: product, loading, error } = useResource('/catalog/products/' + encodeURIComponent(slug));
  const defaultSku = product?.variants.find((variant) => variant.stock > 0)?.sku
    ?? product?.variants[0]?.sku
    ?? '';
  const [selectedSku, setSelectedSku] = useState(defaultSku);
  const [activeImage, setActiveImage] = useState(0);
  const [liveRating, setLiveRating] = useState(null);
  const [purchaseState, setPurchaseState] = useState('');
  const [sticky, setSticky] = useState(false);
  const zoom = useRef(null);
  const buy = useRef(null);
  const { addItem, busy } = useCart();
  useEffect(() => { if (product) rememberProduct(product); }, [product]);
  useEffect(() => {
    if (!product || !buy.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => setSticky(!entry.isIntersecting && entry.boundingClientRect.bottom < 0));
    observer.observe(buy.current);
    return () => observer.disconnect();
  }, [product]);

  if (loading || error) return <div className="container py-5"><Feedback loading={loading} error={error} /></div>;
  if (!product) return <div className="container py-5"><h1>Không tìm thấy sản phẩm</h1><Link to="/san-pham">Quay lại catalog</Link></div>;
  const variant = product.variants.find((item) => item.sku === selectedSku) ?? product.variants.find(item => item.stock > 0) ?? product.variants[0];
  const photo = activeImage === -1 ? variant.image : product.images[activeImage] ?? product.image;
  const marketDate = product.marketObservedAt?.split('-').reverse().join('/');
  async function addProduct() {
    setPurchaseState('pending');
    setPurchaseState(await addItem(product, variant) ? 'success' : 'error');
  }

  return (
    <div className="page-surface product-page">
      <div className="container py-4"><div className="breadcrumb-line"><Link to="/">Trang chủ</Link><i className="bi bi-chevron-right" /><Link to="/san-pham">Sản phẩm</Link><i className="bi bi-chevron-right" /><span>{product.name}</span></div></div>
      <div className="container pb-5"><div className="row g-5">
        <div className="col-lg-6">
          <button className="detail-image" type="button" aria-label="Phóng to ảnh sản phẩm" onClick={() => zoom.current.showModal()}><img key={photo} src={photo} alt={product.name} /></button>
          <dialog className="image-zoom" ref={zoom} aria-label="Ảnh sản phẩm phóng to"><button className="panel-icon ms-auto d-grid" type="button" onClick={() => zoom.current.close()} aria-label="Đóng ảnh">×</button><img src={photo} alt={product.name} /></dialog>
          <div className="thumb-row">{product.images.map((image, index) => <button key={`${image}-${index}`} className={activeImage === index ? 'active' : ''} onClick={() => setActiveImage(index)}><img src={image} alt={`Ảnh minh họa ${index + 1}`} /></button>)}</div>
        </div>
        <div className="col-lg-6">
          <span className="detail-category">{product.brand} • {product.category}</span>
          <h1 className="detail-title">{product.name}</h1>
          <div className="rating detail-rating"><i className="bi bi-star-fill" /> {liveRating?.productId === product.id ? liveRating.rating : product.rating} <span>• {product.sold} đã bán • SKU {variant.sku}</span></div>
          <div className="detail-price">{formatVnd(variant.price)}</div>
          <p className="detail-lead">{product.shortDescription}</p>
          <h2 className="option-title">Chọn phiên bản</h2>
          <div className="variant-options">{product.variants.map((item) => <button key={item.sku} className={variant.sku === item.sku ? 'active' : ''} disabled={item.stock === 0} onClick={() => { setSelectedSku(item.sku); setActiveImage(-1); }}><strong>{item.name}</strong><span>{formatVnd(item.price)}</span><small>{item.stock ? `Còn ${item.stock}` : 'Hết hàng'}</small></button>)}</div>
          <button ref={buy} className="btn btn-hyper btn-lg w-100 mt-4" disabled={!variant.stock || busy} onClick={addProduct}><i className="bi bi-bag-plus me-2" aria-hidden="true" />{!variant.stock ? 'Hết hàng' : purchaseState === 'pending' ? 'Đang thêm…' : purchaseState === 'error' ? 'Thử thêm lại' : 'Thêm vào giỏ hàng'}</button>
          <div className="stock-note"><i className="bi bi-check-circle-fill" /> {product.marketUrl ? 'Giá tham khảo ngày ' + marketDate + ' · Tồn kho dùng cho demo.' : 'Tồn kho được quản lý độc lập theo từng phiên bản.'}</div>
        </div>
      </div></div>
      <section className="product-description"><div className="container"><div className="row g-5"><div className="col-lg-7"><h2>Thông tin sản phẩm</h2>{product.description.map((line, index) => <p key={index}>{line}</p>)}</div><div className="col-lg-5"><div className="account-card">
        {product.marketUrl && <><h3 className="h4">Nguồn thông tin và ảnh</h3><p>Xem ảnh, thông số và giá mới nhất của đúng model tại nhà bán lẻ.</p><a className="btn btn-outline-dark" href={product.marketUrl} target="_blank" rel="noreferrer">Trang sản phẩm gốc</a></>}
        {product.marketSpecSource && <p className="mt-3"><a href={product.marketSpecSource} target="_blank" rel="noreferrer">Thông số từ nhà sản xuất</a></p>}
        <Link className={'btn btn-outline-dark' + (product.marketUrl ? ' ms-2' : '')} to="/build-pc">Tư vấn Build PC</Link>
      </div></div></div></div></section>
      <div className="container pb-5"><Reviews key={product.id} productId={product.id} onRating={setLiveRating}/></div>
      <RecentProducts except={product.slug} />
      {sticky && <div className="product-sticky-cta"><div className="container"><strong>{formatVnd(variant.price)}</strong><button className="btn btn-hyper" type="button" disabled={!variant.stock || busy} onClick={addProduct}>Thêm vào giỏ</button></div></div>}
    </div>
  );
}
