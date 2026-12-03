import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { api, formatVnd } from '../lib/api';
import { useAuth, useCart } from '../state/contexts';
import { cartLine } from '../state/cart-utils';
import BuildAlternatives from './BuildAlternatives';
import BotAccountAction from './BotAccountAction';

const samples = ['Kiểm tra tương thích các linh kiện trong giỏ hàng', 'Build thùng PC 25 triệu để chơi game và dùng AI Agent', 'Cách dùng điểm loyalty khi thanh toán?'];
const welcomeKey = 'hypergear-bot-greeting';

async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12 * 1024 * 1024) {
    throw new Error('Chọn ảnh JPEG, PNG hoặc WebP dưới 12 MB.');
  }
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', .75).split(',')[1];
    if (data.length > 900000) throw new Error('Ảnh vẫn quá lớn sau khi nén.');
    return { mimeType: 'image/jpeg', data };
  } finally {
    bitmap.close();
  }
}

function Comparison({ rows }) {
  return <div className="table-responsive"><table className="table bot-comparison">
    <caption>So sánh dữ liệu có trong catalog</caption>
    <thead><tr><th>Sản phẩm</th><th>Giá từ</th><th>Còn hàng</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.id}><th scope="row">{row.name}</th>
      <td>{row.price ? formatVnd(row.price) : '—'}</td><td>{row.stock ? 'Có' : 'Hết'}</td></tr>)}</tbody>
  </table></div>;
}

function PlanCards({ plans }) {
  const { addBuild, busy } = useCart();
  const [confirm, setConfirm] = useState(-1);
  const [result, setResult] = useState('');
  const [selected, setSelected] = useState(0);
  const plan = plans[selected];
  async function add() {
    const added = await addBuild(plan.parts);
    setConfirm(-1);
    setResult(added ? 'Đã thêm cấu hình vào giỏ.' : 'Chưa thêm được cả bộ. Kiểm tra giá và tồn kho, rồi yêu cầu Hyper Bot cập nhật cấu hình.');
  }
  return <section className="bot-plan">
    <div className="bot-chips" aria-label="Phương án cấu hình">
      {plans.map((item, index) => <button type="button" key={item.label} aria-pressed={selected === index} onClick={() => { setSelected(index); setConfirm(-1); setResult(''); }}>{item.label}</button>)}
    </div>
    <p><strong>{formatVnd(plan.total)}</strong> · Còn {formatVnd(plan.remaining)}</p>
    <ul>{plan.parts.map(part => <li key={part.sku}><Link to={'/san-pham/' + part.slug}>{part.name}</Link><span>{part.quantity > 1 && <>{part.quantity} × </>}{formatVnd(part.price)}</span></li>)}</ul>
    <small>{plan.warning}</small>
    <div className="bot-chips mt-2">
      {confirm === selected ? <><button type="button" disabled={busy} onClick={add}>Xác nhận thêm cả bộ</button><button type="button" onClick={() => setConfirm(-1)}>Hủy</button></> :
        <button type="button" onClick={() => setConfirm(selected)}>Thêm cả bộ vào giỏ</button>}
    </div>
    {result && <p role="status">{result}</p>}
  </section>;
}

export default function HyperBot({ visible, open, onOpen, onClose }) {
  const { pathname } = useLocation();
  const { user, ready } = useAuth();
  const { items, busy: cartBusy } = useCart();
  const identity = ready ? (user?.id ?? 'guest') : '';
  const [thread, setThread] = useState({ owner: '', messages: [] });
  const [draft, setDraft] = useState('');
  const [photo, setPhoto] = useState(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [greeting, setGreeting] = useState(() => !localStorage.getItem(welcomeKey));
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState('');
  const [error, setError] = useState('');
  const [version, reload] = useState(0);
  const controller = useRef(null);
  const transcript = useRef(null);
  const launcher = useRef(null);
  const input = useRef(null);
  const messages = thread.owner === identity ? thread.messages : [];
  const shown = messages;

  useEffect(() => {
    if (!greeting || !visible) return;
    const timer = setTimeout(() => { setGreeting(false); localStorage.setItem(welcomeKey, '1'); }, 6500);
    return () => clearTimeout(timer);
  }, [greeting, visible]);
  useEffect(() => {
    if (!identity || !open) return;
    const request = new AbortController();
    api('/ai/assistant', { signal: request.signal }).then(data => setThread({ owner: identity, ...data }))
      .catch(error => { if (error.name !== 'AbortError') setError(error.message); });
    return () => request.abort();
  }, [identity, open, version]);
  useEffect(() => {
    if (open && visible) input.current?.focus();
  }, [open, visible]);
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight;
  }, [shown.length, pending, open]);
  useEffect(() => () => controller.current?.abort(), [identity]);
  useEffect(() => {
    if (thread.owner !== identity || !thread.expiresAt) return;
    const timer = setTimeout(() => setThread(current => current === thread ? { owner: identity, messages: [] } : current),
      Math.max(0, Date.parse(thread.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [thread, identity]);

  function close() {
    setGreeting(false);
    localStorage.setItem(welcomeKey, '1');
    onClose();
    launcher.current?.focus();
  }
  async function send(value = draft) {
    const message = value.trim() || (photo ? 'Hãy phân tích ảnh linh kiện này.' : '');
    if (message.length < 2 || controller.current || busy || photoBusy || thread.owner !== identity) return;
    if (!user && cartBusy) { setError('Giỏ hàng đang đồng bộ. Hãy gửi lại câu hỏi sau khi tải xong.'); return; }
    const request = new AbortController();
    controller.current = request;
    setBusy(true); setError(''); setPending(message);
    try {
      const productSlug = pathname.match(/^\/san-pham\/([a-z0-9-]+)$/i)?.[1];
      const data = await api('/ai/assistant', { method: 'POST', body: {
        message, photo, productSlug, ...(!user && { cart: items.map(cartLine) }),
      }, signal: request.signal });
      setThread({ owner: identity, ...data }); setDraft(''); setPhoto(null);
    } catch (error) {
      if (error.name !== 'AbortError') {
        setDraft(message); setError(error.message);
        if (error.status === 409) reload(n => n + 1);
      }
    } finally {
      if (controller.current === request) {
        controller.current = null; setBusy(false); setPending('');
      }
    }
  }
  async function clear() {
    if (!window.confirm('Xóa cuộc trò chuyện Hyper Bot hiện tại?')) return;
    setBusy(true); setError('');
    try {
      await api('/ai/assistant', { method: 'DELETE' });
      setThread({ owner: identity, messages: [] }); setDraft(''); setPhoto(null);
    } catch (error) { setError(error.message); }
    finally { setBusy(false); }
  }

  if (!visible) return null;
  const last = shown.at(-1);
  return <aside className="hyper-bot" aria-label="Trợ lý Hyper Bot">
    {open && <section className="bot-panel" aria-labelledby="hyper-bot-name" onKeyDown={event => { if (event.key === 'Escape') close(); }}>
      <header className="bot-header">
        <img src="/hyper-bot.webp" alt="" width="42" height="42" />
        <div><h2 id="hyper-bot-name">Hyper Bot</h2><small>Tư vấn linh kiện HyperGear</small></div>
        <button type="button" className="panel-icon" onClick={clear} disabled={busy || !shown.length} aria-label="Xóa hội thoại"><i className="bi bi-trash3" /></button>
        <button type="button" className="panel-icon" onClick={close} aria-label="Thu nhỏ Hyper Bot"><i className="bi bi-dash-lg" /></button>
      </header>
      <div className="bot-transcript" ref={transcript} role="log" aria-label="Hội thoại Hyper Bot" aria-live="polite">
        {thread.owner !== identity && !error && <p role="status">Đang tải hội thoại…</p>}
        {thread.owner === identity && !shown.length && <div className="bot-intro"><p>Mình là Hyper Bot. Bạn muốn build PC, nâng cấp hay so sánh linh kiện?</p>
          <div className="bot-chips">{samples.map(sample => <button key={sample} type="button" disabled={busy} onClick={() => send(sample)}>{sample}</button>)}</div>
        </div>}
        {shown.map((message, index) => <article key={index} className={'bot-message ' + message.role}>
          <p className="pre-wrap">{message.text}</p>
          {message === last && message.accountAction && <BotAccountAction key={identity + ':' + index} action={message.accountAction} />}
          {message.hasPhoto && <small>Đã gửi ảnh</small>}
          {message.questions?.map(question => <div key={question.label}><p>{question.label}</p>
            {message === last && <div className="bot-chips">{question.choices.map(choice => <button key={choice} disabled={busy} onClick={() => send(choice)}>{choice}</button>)}</div>}
          </div>)}
          <BuildAlternatives alternative={message.alternative} singles={message.singles} />
          {message.plans?.length > 0 && <PlanCards plans={message.plans} />}
          {message.comparison?.length >= 2 && <Comparison rows={message.comparison} />}
          {message.sources?.length > 0 && <div className="bot-chips">{message.sources.map(product => <Link key={product.id} to={'/san-pham/' + product.slug} onClick={close}>{product.name}</Link>)}</div>}
          {message.siteLinks?.length > 0 && <div className="bot-chips">{message.siteLinks.map(link => <Link key={link.label} to={link.path} onClick={close}>{link.label}</Link>)}</div>}
          {message.detail && <details><summary>Vì sao chọn cấu hình này?</summary><p className="pre-wrap">{message.detail}</p></details>}
          {message.notice && <small>{message.notice}</small>}
        </article>)}
        {pending && <><article className="bot-message user"><p>{pending}</p></article><p role="status" className="bot-progress">Đang kiểm tra yêu cầu và catalog…</p></>}
        {error && <div role="alert"><p>{error}</p>{thread.owner !== identity && <button onClick={() => { setError(''); reload(n => n + 1); }}>Tải lại hội thoại</button>}</div>}
      </div>
      <form className="bot-composer" onSubmit={event => { event.preventDefault(); send(); }}>
        {photo && <div className="bot-photo"><img src={'data:image/jpeg;base64,' + photo.data} alt="Ảnh chuẩn bị gửi" /><button type="button" onClick={() => setPhoto(null)} aria-label="Bỏ ảnh">Bỏ ảnh</button></div>}
        <div>
          <label className="panel-icon bot-attach"><i className="bi bi-image" /><span className="visually-hidden">Đính kèm ảnh</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy || photoBusy} onChange={async event => {
              const file = event.currentTarget.files[0]; event.currentTarget.value = '';
              if (!file) return;
              setPhotoBusy(true); setError('');
              try { setPhoto(await preparePhoto(file)); } catch (error) { setError(error.message); } finally { setPhotoBusy(false); }
            }} />
          </label>
          <input ref={input} className="form-control" value={draft} maxLength={1000} onChange={event => setDraft(event.target.value)} placeholder={photoBusy ? 'Đang nén ảnh…' : 'Hỏi Hyper Bot…'} aria-label="Tin nhắn cho Hyper Bot" />
          {pending ? <button type="button" className="panel-icon" onClick={() => { controller.current?.abort(); setDraft(pending); }} aria-label="Dừng trả lời"><i className="bi bi-stop-fill" /></button> :
            <button className="panel-icon bot-send" disabled={busy || photoBusy || (!photo && draft.trim().length < 2) || thread.owner !== identity} aria-label="Gửi tin nhắn"><i className="bi bi-send-fill" /></button>}
        </div>
        <small>Nội dung cần AI xử lý được gửi tới Gemini. Hội thoại lưu tối đa 24 giờ.</small>
      </form>
    </section>}
    {greeting && !open && pathname === '/' && <div className="bot-greeting"><button type="button" onClick={onOpen}>Cần tư vấn linh kiện? Mình là Hyper Bot.</button><button type="button" onClick={close} aria-label="Đóng lời chào">×</button></div>}
    <button type="button" ref={launcher} className="bot-launcher" onClick={open ? close : onOpen} aria-expanded={open} aria-label={open ? 'Thu nhỏ cửa sổ Hyper Bot' : 'Mở Hyper Bot'}>
      <img src="/hyper-bot.webp" alt="" width="54" height="54" />
    </button>
  </aside>;
}
