export async function api(path, options = {}) {
  let response;
  try { response = await fetch('/api' + path, { credentials: 'same-origin', ...options,
    headers: { 'Content-Type': 'application/json', 'X-HyperGear-Client': 'web', ...options.headers },
    ...(options.body === undefined ? {} : { body: JSON.stringify(options.body) }) });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Kết nối bị gián đoạn. Vui lòng thử lại. Nếu vừa xác nhận đặt hàng, hãy kiểm tra lịch sử đơn hàng trước khi thử tiếp.', { cause: error });
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(data.message ?? 'Không thể kết nối dịch vụ. Hãy thử lại.'); error.status = response.status; throw error; }
  return data;
}
export const formatVnd = value => new Intl.NumberFormat('vi-VN').format(value ?? 0) + 'đ';
export const dateTime = value => new Date(value).toLocaleString('vi-VN');
