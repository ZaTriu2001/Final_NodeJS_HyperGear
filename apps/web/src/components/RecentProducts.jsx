import { Link } from 'react-router-dom';
import { formatVnd } from '../lib/api';

import { readRecent } from '../lib/recent-products';

export default function RecentProducts({ except }) {
  const items = readRecent().filter(item => item.slug !== except).slice(0, 4);
  if (!items.length) return null;
  return <section className="container py-5 recent-products"><h2>Sản phẩm đã xem</h2>
    <div className="recent-grid">{items.map(item => <Link key={item.slug} to={'/san-pham/' + item.slug}>
      <img src={item.image} alt="" loading="lazy" /><div><small>{item.category}</small><strong>{item.name}</strong><span>{formatVnd(item.price)}</span></div>
    </Link>)}</div>
  </section>;
}
