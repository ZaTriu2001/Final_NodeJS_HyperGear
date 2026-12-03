import { Link } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { useEffect, useRef, useState } from 'react';
import { useResource } from '../lib/useResource';
import Pagination from '../components/Pagination';
import Feedback from '../components/Feedback';
import RecentProducts from '../components/RecentProducts';

function ProductSection({ title, eyebrow, query = '', link = '/san-pham' }) {
  const [page, setPage] = useState(1);
  const section = useRef(null);
  useEffect(() => {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const element = section.current;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      element.classList.add('has-arrived');
      observer.disconnect();
    }, { threshold: .08 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const { data, loading, error } = useResource('/catalog/products?limit=4&page=' + page + '&' + query);
  return (
    <section className="section-space" ref={section}>
      <div className="container">
        <div className="section-heading">
          <div><span>{eyebrow}</span><h2>{title}</h2></div>
          <Link to={link}>Xem tất cả <i className="bi bi-arrow-right" /></Link>
        </div>
        <div className="row g-3 g-xl-4">
          <Feedback loading={loading} error={error}>{data?.items.map((product) => (
            <div className="col-6 col-lg-3" key={product.id}><ProductCard product={product} /></div>
          ))}</Feedback>
          {data && <Pagination page={page} totalPages={data.totalPages} onChange={setPage} label={'Phân trang ' + title} />}
        </div>
      </div>
    </section>
  );
}

export default function HomePage() {
  const { data: facets } = useResource('/catalog/facets');
  const categories = facets?.categories ?? [];
  return (
    <>
      <section className="hero-section">
        <img className="hero-scene" src="/hypergear-hero.webp" alt="" fetchPriority="high" />
        <div className="hero-grid" />
        <div className="container position-relative">
          <div className="row align-items-center min-vh-hero">
            <div className="col-lg-7 py-5 hero-copy">
              <span className="hero-kicker"><i className="bi bi-lightning-charge-fill" /> HYPERGEAR</span>
              <h1>Lên cấu hình.<br /><em>Lên hạng.</em></h1>
              <p>Linh kiện cho dàn máy chơi game, stream và sáng tạo. Chọn đúng phiên bản, kiểm tra tồn kho và đặt hàng ngay.</p>
              <div className="d-flex flex-wrap gap-3">
                <Link className="btn btn-hyper" to="/san-pham">Khám phá sản phẩm</Link>
                <button type="button" className="btn btn-ghost" onClick={() => window.dispatchEvent(new Event('hypergear:open-bot'))}>Hỏi Hyper Bot</button>
              </div>
              <div className="hero-stats">
                <div><strong>{facets?.total ?? '…'}</strong><span>Sản phẩm</span></div>
                <div><strong>{categories.length || '…'}</strong><span>Danh mục</span></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="category-strip">
        <div className="container">
          <div className="category-grid">
            {categories.map((category) => (
              <Link key={category} to={`/san-pham?category=${encodeURIComponent(category)}`}>
                <i className={`bi ${category === 'Laptop' ? 'bi-laptop' : category === 'Màn hình' ? 'bi-display' : category === 'Phụ kiện' ? 'bi-mouse' : 'bi-cpu'}`} />
                <span>{category}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <ProductSection title="Sản phẩm mới" eyebrow="VỪA CẬP BẾN" query="sort=newest" />

      <section className="build-banner" id="build-pc">
        <div className="container">
          <div className="row align-items-center g-4">
            <div className="col-lg-7">
              <span className="hero-kicker">HYPER BOT</span>
              <h2>Chọn từng linh kiện.<br />Tính cả cấu hình.</h2>
              <p>Cho Hyper Bot biết ngân sách và nhu cầu. Hyper Bot sẽ hỏi thêm khi cần, rồi đối chiếu giá, tồn kho và thông số trong catalog.</p>
              <Link className="btn btn-light" to="/build-pc">Tư vấn cấu hình với AI</Link>
            </div>
            <div className="col-lg-5"><div className="ai-orbit"><i className="bi bi-cpu-fill" /><span /><span /><span /></div></div>
          </div>
        </div>
      </section>

      <ProductSection title="Bán chạy nhất" eyebrow="LỰA CHỌN CỦA CỘNG ĐỒNG" query="sort=bestselling" />
      <ProductSection title="Laptop hiệu năng cao" eyebrow="LÀM VIỆC & CHIẾN GAME" query="category=Laptop" link="/san-pham?category=Laptop" />
      <ProductSection title="Bộ vi xử lý CPU" eyebrow="KHAI PHÁ SỨC MẠNH" query="category=CPU" link="/san-pham?category=CPU" />

      <ProductSection title="Màn hình" eyebrow="KHÔNG GIAN HIỂN THỊ" query={"category=" + encodeURIComponent("Màn hình")} link={"/san-pham?category=" + encodeURIComponent("Màn hình")} />
      <RecentProducts />
      <section className="service-band">
        <div className="container"><div className="row g-4">
          {[
            ['bi-shield-check', 'Chính hãng', 'Nguồn gốc minh bạch'],
            ['bi-truck', 'Giao toàn quốc', 'Đóng gói an toàn'],
            ['bi-arrow-repeat', 'Đổi trả rõ ràng', 'Quy trình nhanh chóng'],
            ['bi-headset', 'Tư vấn chuyên sâu', 'Hiểu đúng trước khi mua'],
          ].map(([icon, title, text]) => <div className="col-6 col-lg-3" key={title}><div className="service-item"><i className={`bi ${icon}`} /><div><strong>{title}</strong><span>{text}</span></div></div></div>)}
        </div></div>
      </section>
    </>
  );
}
