import { Link } from 'react-router-dom';
import { formatVnd } from '../lib/api';

const roles = { gpu: 'GPU', mainboard: 'Bo mạch chủ' };

export default function BuildAlternatives({ alternative, singles }) {
  if (alternative) return <section className="mt-3">
    <h3 className="h5">Phương án tiết kiệm trong ngân sách</h3>
    <p>{alternative.message} Tổng linh kiện <strong>{formatVnd(alternative.total)}</strong>.</p>
    {alternative.changes.map(({ role, from, to, savings }) => <p key={role}>
      <strong>{roles[role]}</strong>{' · '}{from && <>{from.name} → </>}
      <Link to={'/san-pham/' + to.slug}>{to.name}</Link>
      {savings > 0 && <> · Giảm {formatVnd(savings)}</>}
    </p>)}
    <details>
      <summary>Xem đầy đủ linh kiện của phương án này</summary>
      <ul>{alternative.parts.map(part => <li key={part.sku}>
        <Link to={'/san-pham/' + part.slug}>{part.name}</Link> · {part.quantity > 1 && <>{part.quantity} × </>}{formatVnd(part.price)}
      </li>)}</ul>
    </details>
  </section>;
  if (!singles?.length) return null;
  return <section className="mt-3">
    <h3 className="h5">Linh kiện có thể mua lẻ</h3>
    <p>Giá tính theo từng món. Hãy đối chiếu với máy đang dùng trước khi mua.</p>
    <ul>{singles.map(part => <li key={part.sku}>
      <Link to={'/san-pham/' + part.slug}>{part.name}</Link> · {part.quantity > 1 && <>{part.quantity} × </>}{formatVnd(part.price)}
    </li>)}</ul>
  </section>;
}
