import { normalize } from './validation.js';
import catalog from './market-products.json' with { type: 'json' };
import builderCatalog from './builder-products.json' with { type: 'json' };
import workstationCatalog from './workstation-products.json' with { type: 'json' };

const guidance = {
  GPU: 'Đối chiếu chiều dài, bề dày, công suất nguồn và đầu cắm trước khi lắp vào case.',
  CPU: 'Đối chiếu socket, danh sách CPU và phiên bản BIOS hỗ trợ trên trang của bo mạch chủ.',
  Mainboard: 'Đối chiếu socket, chuẩn bộ nhớ, kích thước bo mạch và số khe mở rộng với linh kiện định dùng.',
  RAM: 'Kiểm tra chuẩn DDR và danh sách bộ nhớ tương thích của bo mạch trước khi bật cấu hình ép xung bộ nhớ.',
  SSD: 'Kiểm tra khe lưu trữ, chuẩn kết nối và khoảng trống cho tản nhiệt trên bo mạch.',
  'Nguồn': 'Chọn công suất và đầu cắm theo GPU, CPU và những thiết bị sẽ lắp trong máy.',
  Case: 'Đối chiếu kích thước bo mạch, card đồ họa, tản nhiệt và nguồn với vỏ máy.',
  'Tản nhiệt': 'Kiểm tra socket, chiều cao tản khí hoặc chiều dài két tản nước trước khi chọn case.',
  Laptop: 'Đối chiếu mã máy, công suất GPU, loại màn hình và bộ nhớ của đúng cấu hình trước khi mua.',
  'Màn hình': 'Kiểm tra cổng kết nối và băng thông cáp để dùng được độ phân giải và tần số quét mong muốn.',
  'Phụ kiện': 'Kiểm tra kết nối, kích thước và hệ điều hành tương thích với thiết bị sẽ sử dụng.',
};

export const marketProducts = [...catalog.products, ...builderCatalog.products, ...workstationCatalog].map(item => {
  const { slug, name, brand, category, price, images, facts, marketUrl, marketSku, observedAt, featuredSource, specSource } = item;
  const { specSource: compatibilitySource, ...compatibility } = item.compatibility ?? builderCatalog.specifications[slug] ?? {};
  const mainFacts = facts.slice(0, 2).map(([key, value]) => key + ' ' + value);
  const shortDescription = mainFacts.length ? mainFacts.join(' · ') : name;
  return {
    slug, name, brand, category, shortDescription, image: images[0], images,
    description: [
      name,
      ...facts.map(([key, value]) => key + ' — ' + value),
      ...(marketSku ? ['Mã tại nhà bán lẻ — ' + marketSku] : []),
      'Thương hiệu — ' + brand,
      'Nhóm sản phẩm — ' + category,
      guidance[category],
      'Giá được ghi nhận từ trang sản phẩm ngày ' + observedAt.split('-').reverse().join('/') + '.',
    ],
    marketUrl, marketObservedAt: observedAt, marketFeatured: Boolean(featuredSource), marketFeaturedSource: featuredSource, marketSpecSource: compatibilitySource ?? specSource ?? '',
    searchText: normalize([name, brand, category, marketSku, ...mainFacts, ...(compatibility.workstation ? ['workstation', 'máy trạm'] : [])].join(' ')),
    ...(compatibility.workstation && { tags: ['Workstation', 'Máy trạm'] }),
    ...(compatibility.role && { specs: { ...compatibility, demo: false } }),
    active: true, sold: 0, rating: 0,
    variants: [{ sku: 'HG-' + slug.slice(3).toUpperCase(), name: 'Phiên bản niêm yết', price,
      costPrice: Math.round(price * .8), stock: 10, image: images[0] }],
  };
});
