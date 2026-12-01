import { Cart, Order, Product } from '@hypergear/core/models';
import { normalize } from '@hypergear/core/validation';
import { checkCompatibility } from './builder.js';

const roles = { cpu: 'CPU', mainboard: 'bo mạch chủ', ram: 'RAM', storage: 'SSD', gpu: 'GPU', psu: 'nguồn', case: 'vỏ máy', cooler: 'tản nhiệt' };
const components = new Set(['CPU', 'Mainboard', 'RAM', 'SSD', 'GPU', 'Nguồn', 'Case', 'Tản nhiệt', 'Ổ cứng']);
const money = value => new Intl.NumberFormat('vi-VN').format(value) + 'đ';

const cartActions = /\b(cach|lam sao|the nao|huong dan)\b.*\b(them|xoa|bo|sua|cap nhat|doi so luong)\b/;
const cartMention = /\b(gio hang|gio cua toi|trong gio|gio hien tai)\b/;
const normalizeQuestion = message => normalize(message).replace(/đ/g, 'd');

const policies = [
  { label: 'Giỏ hàng', path: '/gio-hang', topic: { test: input => cartMention.test(input) && cartActions.test(input) }, text: 'Trên trang sản phẩm, chọn phiên bản và bấm Thêm vào giỏ. Vào Giỏ hàng để đổi số lượng hoặc xóa từng món. Giá và tồn kho được kiểm tra lại trước khi thanh toán.' },
  { label: 'Thanh toán', path: '/thanh-toan', topic: /\b(thanh toan|checkout|tra tien|cod|chuyen khoan|cach mua hang|cach dat hang)\b/, text: 'Bạn có thể tạo giỏ khi chưa đăng nhập. Để thanh toán, hãy đăng nhập, chọn địa chỉ, kiểm tra báo giá rồi xác nhận. Thanh toán trên HyperGear là mô phỏng.' },
  { label: 'Giao hàng và địa chỉ', path: '/tai-khoan', topic: /\b(giao hang|van chuyen|phi ship|dia chi|tinh thanh)\b/, text: 'Phí giao hàng là 30.000đ tại TP.HCM và 50.000đ ở các tỉnh/thành khác. Trong tài khoản, bạn có thể lưu tối đa 3 địa chỉ và chọn một địa chỉ mặc định.' },
  { label: 'Điểm loyalty', path: '/tai-khoan', topic: /\b(loyalty|tich diem|doi diem|dung diem|voucher|coupon|ma giam gia|khuyen mai|diem cua toi|con bao nhieu diem)\b/, text: 'Mỗi 100.000đ tiền hàng tích 1.000 điểm, mỗi điểm đổi 1đ. Đơn có dùng điểm sẽ không tích điểm mới. HyperGear áp dụng giảm bằng điểm loyalty.' },
  { label: 'Quản lý tài khoản', path: '/tai-khoan', topic: /\b(tai khoan|dang nhap|dang ky|google|thong tin ca nhan)\b/, text: 'Bạn có thể đăng ký bằng email hoặc đăng nhập bằng Google khi cửa hàng đã cấu hình Google OAuth. Sau khi đăng nhập, mục Tài khoản cho phép xem hồ sơ và địa chỉ.' },
  { label: 'Khôi phục mật khẩu', path: '/quen-mat-khau', topic: /\b(quen mat khau|khoi phuc mat khau|dat lai mat khau)\b/, text: 'Mở Quên mật khẩu và nhập email tài khoản. Nếu email có tài khoản, hệ thống gửi liên kết dùng một lần, hiệu lực 15 phút.' },
  { label: 'Đổi mật khẩu', path: '/tai-khoan', topic: /\bdoi mat khau\b/, text: 'Đăng nhập, vào Tài khoản và chọn Đổi mật khẩu. Bạn cần mật khẩu hiện tại. Sau khi đổi thành công, các phiên cũ sẽ bị thu hồi.' },
  { label: 'Lịch sử đơn hàng', path: '/don-hang', topic: /\b(don hang|don cua toi|tracking|kiem tra don|theo doi don)\b/, text: 'Đăng nhập và mở Đơn hàng để xem lịch sử, chi tiết và trạng thái xử lý. Các trạng thái lần lượt là chờ xác nhận, đã xác nhận, đang giao và đã giao.' },
  { label: 'Tìm linh kiện', path: '/san-pham', topic: /\b(tim kiem|bo loc|loc theo|loc gia|sap xep|xem san pham)\b/, text: 'Mở Sản phẩm để lọc theo danh mục, thương hiệu, giá và đánh giá. Vào trang chi tiết để chọn đúng SKU, xem thông số và tồn kho demo.' },
  { label: 'Hỗ trợ', path: '/#support', topic: /\b(bao hanh|doi tra|hoan tien|huy don|ho tro|lien he)\b/, text: 'Website chưa công bố điều kiện bảo hành, hoàn tiền, hủy đơn hoặc đổi trả theo từng trường hợp. Bạn có thể xem thông tin liên hệ ở mục Hỗ trợ.' },
];

export function siteContext(message) {
  const input = normalizeQuestion(message);
  const matched = policies.filter(policy => policy.topic.test(input));
  return matched.map(({ label, path, text }) => ({ label, path, text }));
}

export function isCartQuestion(message) {
  const input = normalizeQuestion(message);
  return cartMention.test(input) && !cartActions.test(input);
}

function refs(lines) {
  if (!Array.isArray(lines)) return [];
  return lines.slice(0, 100).flatMap(line => line && typeof line.sku === 'string' && line.sku.length <= 80 &&
    Number.isSafeInteger(line.quantity) && line.quantity > 0 && line.quantity <= 99 ? [{
      sku: line.sku, quantity: line.quantity,
      ...(typeof line.productId === 'string' && /^[a-f\d]{24}$/i.test(line.productId) ? { productId: line.productId } : {}),
      ...(typeof line.slug === 'string' && line.slug.length <= 160 ? { slug: line.slug } : {}),
    }] : []);
}

export async function cartContext(user, guestLines) {
  const cart = user ? await Cart.findOne({ userId: user._id }).lean() : null;
  const lines = user ? (cart?.lines ?? []).map(line => ({ ...line, productId: String(line.productId) })) : refs(guestLines);
  if (!lines.length) return [];
  const products = await Product.find({ 'variants.sku': { $in: lines.map(line => line.sku) } }).lean();
  return lines.map(line => {
    const product = products.find(item => item.variants.some(variant => variant.sku === line.sku) &&
      (line.productId ? String(item._id) === line.productId : item.slug === line.slug));
    const variant = product?.variants.find(item => item.sku === line.sku);
    if (!product || !variant) return { sku: line.sku, name: line.sku, quantity: line.quantity, unavailable: true, missing: true };
    const capacity = variant.name.match(/(\d+)\s*GB/i)?.[1];
    const specs = product.specs?.role === 'ram' && capacity ? { ...product.specs, capacityGb: Number(capacity) } : product.specs;
    return { sku: line.sku, name: product.name, slug: product.slug, category: product.category, quantity: line.quantity,
      price: variant.price, unavailable: !product.active || variant.stock < line.quantity, specs };
  });
}

export function explainCart(items, compatibility) {
  if (!items.length) return 'Giỏ hàng hiện đang trống. Hãy thêm linh kiện rồi gửi lại câu hỏi.';
  const lines = items.map(item => '• ' + item.name + ' × ' + item.quantity + (item.unavailable ? ' (chưa đủ tồn kho hoặc đã ngừng bán)' : ''));
  const subtotal = items.reduce((sum, item) => sum + (item.price ?? 0) * item.quantity, 0);
  if (!compatibility) return ['Giỏ hiện tại có ' + items.length + ' dòng, tạm tính ' + money(subtotal) + ' trước phí giao hàng và điểm loyalty.', ...lines].join('\n');
  const checked = items.filter(item => item.specs?.role && !item.unavailable).map(item => item.specs.dimmType === 'RDIMM' &&
    item.specs.role === 'ram' ? { ...item, specs: { ...item.specs, capacityGb: item.specs.capacityGb * item.quantity,
      modules: (item.specs.modules ?? 1) * item.quantity } } : item);
  const role = value => checked.find(item => item.specs.role === value)?.specs;
  const missing = ['cpu', 'mainboard', 'ram', 'storage', 'psu', 'case'].filter(value => !role(value));
  if (!role('cooler') && !role('cpu')?.bundledCooler) missing.push('cooler');
  if (role('cpu')?.integratedGraphics === false && !role('gpu')) missing.push('gpu');
  const unknown = items.filter(item => item.missing || (!item.specs?.role && components.has(item.category)));
  const notes = [];
  if (unknown.length) notes.push('Chưa đủ thông số đã xác minh cho ' + unknown.map(item => item.name).join(', ') + '.');
  if (items.some(item => item.unavailable)) notes.push('Có món cần cập nhật tồn kho trước khi chốt cấu hình.');
  if (missing.length) notes.push('Chưa có linh kiện đã xác minh cho ' + missing.map(value => roles[value]).join(', ') + '.');
  const duplicates = Object.keys(roles).filter(value => checked.filter(item => item.specs.role === value).length > 1);
  if (duplicates.length) notes.push('Có nhiều lựa chọn ở nhóm ' + duplicates.map(value => roles[value]).join(', ') + '; cần chọn món dùng cho một máy.');
  const cpu = role('cpu'), board = role('mainboard'), ram = role('ram'), gpu = role('gpu'), box = role('case');
  const issues = missing.length || duplicates.length ? [
    cpu?.socket && board?.socket && cpu.socket !== board.socket && 'Socket CPU và bo mạch chủ không khớp.',
    ram?.memoryType && board?.memoryType && ram.memoryType !== board.memoryType && 'RAM và bo mạch chủ khác chuẩn DDR.',
    ram && board && (ram.dimmType ?? 'UDIMM') !== (board.dimmType ?? 'UDIMM') && 'RAM và bo mạch chủ không cùng loại DIMM (UDIMM/RDIMM).',
    gpu && box && gpu.lengthMm > box.maxGpuLengthMm && 'GPU dài hơn giới hạn vỏ máy.',
  ].filter(Boolean) : checkCompatibility(checked);
  if (issues.length) notes.push(...issues);
  if (checked.some(item => item.quantity !== 1 && item.specs.dimmType !== 'RDIMM')) notes.push('Kiểm tra trên từng SKU. Giỏ có dòng số lượng khác 1, cần chốt số lượng cho một máy trước khi lắp.');
  if (!notes.length) notes.push('Các linh kiện đã qua các kiểm tra tương thích có dữ liệu của HyperGear. Kiểm tra phiên bản BIOS, danh sách RAM hỗ trợ và khoảng đi dây trước khi lắp.');
  return ['Mình đã đọc giỏ hàng hiện tại của bạn.', ...lines, '', ...notes].join('\n');
}

export async function personalSiteAnswer(message, user) {
  const input = normalizeQuestion(message);
  if (/\b(diem cua toi|con bao nhieu diem|so du diem|bao nhieu diem loyalty)\b/.test(input)) {
    return user ? 'Bạn đang có ' + new Intl.NumberFormat('vi-VN').format(user.loyaltyPoints) + ' điểm loyalty.' : 'Bạn cần đăng nhập để xem số điểm loyalty của mình.';
  }
  if (!/\b(don cua toi|don gan nhat|don moi nhat|don hang cua toi|don hang dang o dau)\b/.test(input)) return null;
  if (!user) return 'Bạn cần đăng nhập để xem đơn hàng của mình.';
  const orders = await Order.find({ userId: user._id }).sort({ createdAt: -1 }).limit(3).select('_id status totalPaid').lean();
  const statuses = { pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', shipping: 'Đang giao', delivered: 'Đã giao' };
  return orders.length ? ['Các đơn gần đây của bạn:', ...orders.map(order =>
    '• ' + order._id + ' · ' + (statuses[order.status] ?? 'Đang cập nhật') + ' · ' + money(order.totalPaid))].join('\n') : 'Tài khoản này chưa có đơn hàng.';
}
