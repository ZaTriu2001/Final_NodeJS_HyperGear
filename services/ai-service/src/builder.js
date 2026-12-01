import { normalize } from '@hypergear/core/validation';
import { matchesGpu } from './build-preferences.js';

const ramFits = (memory, board) => memory.memoryType === board.memoryType &&
  (memory.dimmType ?? 'UDIMM') === (board.dimmType ?? 'UDIMM') &&
  (memory.modules ?? 1) <= (board.memorySlots ?? 4) && memory.capacityGb <= board.maxMemoryGb;
const supportsCpu = (cooler, cpu, slug) => cooler.supportedCpuSlugs
  ? cooler.supportedCpuSlugs.includes(slug) : cooler.coolingWatts >= cpu.power;
const part = (p, variant, quantity = 1) => ({ id: String(p._id ?? p.id), slug: p.slug, name: p.name, category: p.category,
  specs: p.specs, sold: p.sold ?? 0, variant, quantity });
const cost = p => p.variant.price * p.quantity;
const cheapest = p => p.variants.filter(v => v.stock > 0).sort((a, b) => a.price - b.price)[0];
const requiredPsu = (cpu, gpu) => Math.max(gpu?.minimumPsu ?? 0, Math.ceil((cpu.power + (gpu?.power ?? 0) + 100) * 1.3));
export function checkCompatibility(parts) {
  const s = role => parts.find(p => p.specs?.role === role)?.specs;
  const cpu = s('cpu'), board = s('mainboard'), ram = s('ram'), psu = s('psu'), box = s('case'), cooler = s('cooler'), storage = s('storage'), gpu = s('gpu');
  const errors = [];
  if (![cpu, board, ram, psu, box, storage].every(Boolean) || (!cooler && !cpu.bundledCooler)) return ['Thiếu linh kiện để tạo một thùng PC hoàn chỉnh.'];
  const required = {
    cpu: { strings: ['socket'], numbers: ['power'] },
    mainboard: { strings: ['socket', 'memoryType', 'formFactor'], numbers: ['maxMemoryGb'], arrays: ['storageInterfaces'] },
    ram: { strings: ['memoryType'], numbers: ['capacityGb'] },
    storage: { strings: ['storageInterface'], numbers: ['capacityGb'] },
    psu: { numbers: ['wattage'] },
    case: { arrays: ['formFactors'], numbers: ['maxGpuLengthMm', 'maxCoolerHeightMm'] },
    ...(cooler ? { cooler: { arrays: ['sockets'], numbers: cooler.supportedCpuSlugs ? ['heightMm'] : ['coolingWatts', 'heightMm'] } } : {}),
    ...(gpu ? { gpu: { numbers: ['power', 'lengthMm'] } } : {}),
  };
  for (const [role, fields] of Object.entries(required)) {
    const spec = s(role);
    if (parts.filter(p => p.specs?.role === role).length !== 1
      || (fields.strings ?? []).some(k => typeof spec[k] !== 'string' || !spec[k].trim())
      || (fields.numbers ?? []).some(k => !Number.isFinite(spec[k]) || spec[k] <= 0)
      || (fields.arrays ?? []).some(k => !Array.isArray(spec[k]) || !spec[k].length || spec[k].some(x => typeof x !== 'string' || !x.trim()))) errors.push('Thiếu hoặc sai thông số bắt buộc: ' + role + '.');
  }
  if (errors.length) return errors;
  if (cpu.socket !== board.socket) errors.push('Socket CPU và mainboard không khớp.');
  if (board.supportedCpuSlugs && !board.supportedCpuSlugs.includes(parts.find(part => part.specs?.role === 'cpu').slug)) errors.push('Chưa xác nhận mainboard hỗ trợ đúng model CPU.');
  if (!ramFits(ram, board)) errors.push('RAM không phù hợp chuẩn DDR, loại DIMM, số khe hoặc dung lượng mainboard.');
  if (!board.storageInterfaces?.includes(storage.storageInterface)) errors.push('Mainboard không hỗ trợ giao tiếp ổ cứng.');
  if (!box.formFactors?.includes(board.formFactor)) errors.push('Mainboard không vừa case.');
  if (gpu && gpu.lengthMm > box.maxGpuLengthMm) errors.push('GPU dài hơn giới hạn case.');
  if (gpu?.requiresFullTower && !box.fullTower) errors.push('Cần vỏ Full Tower để chừa khoảng trống cho GPU và dây nguồn.');
  if (gpu?.slots && box.expansionSlots && gpu.slots > box.expansionSlots) errors.push('GPU chiếm nhiều khe hơn giới hạn case.');
  if (psu.lengthMm && box.maxPsuLengthMm && psu.lengthMm > box.maxPsuLengthMm) errors.push('Nguồn dài hơn giới hạn case.');
  if (board.epsCount && (psu.epsCount ?? 0) < board.epsCount) errors.push('Nguồn thiếu cáp cấp điện EPS cho mainboard.');
  if (board.auxPcieCount && (psu.pcie8Count ?? 0) < board.auxPcieCount + Number(gpu?.connector === 'pcie8')) errors.push('Nguồn thiếu cáp PCIe 8-pin phụ cho mainboard.');
  if (cooler && (!cooler.sockets.includes(cpu.socket) || !supportsCpu(cooler, cpu, parts.find(p => p.specs?.role === 'cpu').slug) || cooler.heightMm > box.maxCoolerHeightMm)) errors.push('Tản nhiệt không phù hợp CPU hoặc case.');
  if (psu.wattage < requiredPsu(cpu, gpu)) errors.push('Nguồn chưa đủ công suất dự phòng 30% hoặc thấp hơn mức GPU yêu cầu.');
  if (gpu?.connector && !psu.connectors?.includes(gpu.connector)) errors.push('Nguồn thiếu đầu cấp điện phù hợp với GPU.');
  if (!gpu && !cpu.integratedGraphics) errors.push('CPU không có đồ họa tích hợp; cần GPU.');
  return errors;
}
export function buildPc(products, budget, purpose = 'gaming', preferences = {}) {
  if (preferences.multipleGpu) return { available: false, budget, minimumTotal: null, parts: [],
    message: 'Bộ chọn hiện tự động kiểm tra cấu hình một GPU. Với nhiều GPU cần xác nhận sơ đồ khe PCIe, nguồn và làm mát trước khi báo giá.' };
  const candidates = products.filter(p => p.active !== false && p.specs?.role && cheapest(p));
  const byRole = role => candidates.filter(p => p.specs.role === role);
  let best;
  let minimum;
  const workstation = purpose === 'workstation';
  const processors = byRole('cpu').filter(p => Boolean(p.specs.workstation) === workstation &&
    (!preferences.cpuBrand || p.brand?.toLowerCase() === preferences.cpuBrand));
  const boards = byRole('mainboard').filter(p => (!preferences.wifi || p.specs.wifi) && (!preferences.memoryType || p.specs.memoryType === preferences.memoryType) &&
    (!preferences.boardFamily || new RegExp('\\b' + preferences.boardFamily + '(?=[a-z0-9-]|\\b)').test(normalize(p.name))));
  const boxes = byRole('case').filter(p => !preferences.caseColor || p.specs.color === preferences.caseColor);
  const graphics = byRole('gpu').filter(p => (workstation || !p.specs.workstation || preferences.gpuModel) && matchesGpu(p, preferences));
  const gpus = purpose === 'office' && !preferences.minVram && !preferences.gpuModel && !preferences.gpuBrand && preferences.focus !== 'gpu' ? [null, ...graphics] : graphics;
  for (const cpu of processors) for (const board of boards.filter(p => p.specs.socket === cpu.specs.socket)) {
    const memory = byRole('ram').flatMap(product => {
      const variant = cheapest(product);
      const quantities = product.specs.dimmType === 'RDIMM' ? [1, 2, 4, 8] : [1];
      return quantities.filter(quantity => quantity <= variant.stock).map(quantity => {
        const specs = { ...product.specs, capacityGb: product.specs.capacityGb * quantity,
          modules: (product.specs.modules ?? 1) * quantity };
        return part({ ...product, specs }, variant, quantity);
      }).filter(item => ramFits(item.specs, board.specs) && item.specs.capacityGb >= (preferences.minRam ?? 0));
    });
    const drives = byRole('storage').filter(p => board.specs.storageInterfaces?.includes(p.specs.storageInterface) && p.specs.capacityGb >= (preferences.minStorage ?? 0));
    if (!memory.length || !drives.length) continue;
    const air = byRole('cooler').filter(p =>
      p.specs.sockets?.includes(cpu.specs.socket) && supportsCpu(p.specs, cpu.specs, cpu.slug) &&
      (!preferences.cooling || (p.specs.cooling ?? 'air') === preferences.cooling));
    const coolers = cpu.specs.bundledCooler && preferences.cooling !== 'liquid' ? [null, ...air] : air;
    for (const gpu of gpus) for (const box of boxes) for (const cooler of coolers) {
      const psu = byRole('psu').filter(p => p.specs.wattage >= requiredPsu(cpu.specs, gpu?.specs) &&
        (!p.specs.lengthMm || !box.specs.maxPsuLengthMm || p.specs.lengthMm <= box.specs.maxPsuLengthMm) &&
        (!board.specs.epsCount || p.specs.epsCount >= board.specs.epsCount) &&
        (!board.specs.auxPcieCount || p.specs.pcie8Count >= board.specs.auxPcieCount + Number(gpu?.specs.connector === 'pcie8')) &&
        (!gpu?.specs.connector || p.specs.connectors?.includes(gpu.specs.connector))).sort((a,b)=>cheapest(a).price-cheapest(b).price)[0];
      if (!psu) continue;
      for (const storage of drives) for (const ram of memory) {
        const selected = [cpu, board, storage, gpu, psu, box, cooler].filter(Boolean)
          .map(product => part(product, cheapest(product)));
        selected.splice(2, 0, ram);
        if (checkCompatibility(selected).length) continue;
        const total = selected.reduce((sum, p) => sum + cost(p), 0);
        if (!minimum || total < minimum.total) minimum = { total, parts: selected };
        if (total > budget) continue;
        const weights = preferences.focus === 'gpu' ? [1, 6] : preferences.focus === 'cpu' ? [5, 1] : ({ gaming: [1, 3], creative: [3, 1], workstation: [2, 2], office: [1, .1], balanced: [2, 2] }[purpose] ?? [1, 3]);
        const proGraphics = workstation && gpu?.specs.workstation ? 40 + (gpu.specs.vramGb ?? 0) : 0;
        const quality = (cpu.specs.score ?? 50) * weights[0] + (gpu?.specs.score ?? 0) * weights[1] + proGraphics;
        const popularity = selected.reduce((sum,p)=>sum+Math.log1p(p.sold),0);
        const capacity = Math.log2(storage.specs.capacityGb) * 4 + Math.log2(ram.specs.capacityGb) * 6;
        const budgetWeight = total / budget * (preferences.spend ? -2 : purpose === 'office' ? 100 : 1);
        const score = quality + popularity + capacity - budgetWeight;
        if (!best || score > best.score || (score === best.score && total < best.total)) best = { parts: selected, total, score };
      }
    }
  }
  if (!best) {
    const minimumTotal = minimum?.total ?? null;
    const message = minimumTotal
      ? 'Ngân sách hiện tại chưa đủ để lắp trọn thùng PC theo các tiêu chí đã chọn. Cấu hình tương thích cần tối thiểu ' + new Intl.NumberFormat('vi-VN').format(minimumTotal) + 'đ tiền linh kiện.'
      : 'Catalog hiện thiếu linh kiện có đủ thông số, tồn kho hoặc khả năng tương thích cho các yêu cầu đã chọn.';
    return { available: false, budget, minimumTotal, minimumParts: minimum?.parts ?? [], message, parts: [] };
  }
  const demo = best.parts.some(part => part.specs.demo !== false);
  const bundled = !best.parts.some(part => part.specs.role === 'cooler');
  return { available: true, budget, purpose, total: best.total, remaining: budget-best.total, parts: best.parts, compatible: true, checks: ['Socket CPU/mainboard', 'Chuẩn và dung lượng RAM', 'Giao tiếp ổ cứng', 'Kích thước mainboard/GPU/tản nhiệt', 'Công suất nguồn và đầu cấp GPU đã khai báo', ...(bundled ? ['Sử dụng tản nhiệt kèm CPU'] : [])], warning: demo ? 'Thông số tương thích hiện là dữ liệu demo. Cần xác nhận model, BIOS, đầu cắm nguồn và thông số hãng trước khi lắp máy thực tế.' : 'Giá, tồn kho là dữ liệu demo. Đối chiếu BIOS, bộ nhớ QVL và khoảng trống dây cáp trước khi lắp thực tế.' };
}

const optionPart = ({ id, slug, name, specs, variant, quantity }) =>
  ({ id, slug, name, sku: variant.sku, role: specs.role, price: variant.price, quantity });

export function recommendPc(products, budget, purpose, preferences = {}) {
  const { minimumParts, ...result } = buildPc(products, budget, purpose, preferences);
  if (result.available || preferences.multipleGpu) return result;

  const { gpuModel, gpuVariant, boardFamily, ...sameRequirements } = preferences;
  if (gpuModel || boardFamily || purpose === 'workstation') {
    const paths = [
      ...(boardFamily ? [{ purpose, preferences: { ...sameRequirements, gpuModel, gpuVariant }, change: 'đổi dòng bo mạch chủ' }] : []),
      ...(gpuModel ? [{ purpose, preferences: { ...sameRequirements, boardFamily }, change: 'đổi mẫu GPU' }] : []),
      ...(gpuModel && boardFamily ? [{ purpose, preferences: sameRequirements, change: 'đổi cả mẫu GPU lẫn dòng bo mạch chủ' }] : []),
      ...(purpose === 'workstation' && !boardFamily ? [{ purpose: 'creative', preferences: { ...sameRequirements, gpuModel, gpuVariant }, change: 'chuyển sang nền tảng PC đồ họa phổ thông' }] : []),
    ];
    let alternative;
    let changed;
    for (const path of paths) {
      const option = buildPc(products, budget, path.purpose, path.preferences);
      if (!option.available) continue;
      alternative = option;
      changed = path.change;
      break;
    }
    if (alternative) {
      const changes = ['gpu', 'mainboard'].flatMap(role => {
        const before = minimumParts.find(item => item.specs.role === role);
        const after = alternative.parts.find(item => item.specs.role === role);
        if (!after || before?.variant.sku === after.variant.sku) return [];
        return [{ role, from: before ? optionPart(before) : null, to: optionPart(after),
          savings: before ? before.variant.price - after.variant.price : null }];
      });
      return { ...result, alternative: {
        message: 'Nếu bạn đồng ý ' + changed + ', bộ dưới đây đáp ứng các điều kiện còn lại.',
        total: alternative.total, parts: alternative.parts.map(optionPart), changes,
      } };
    }
  }
  const singleRoles = new Set(['storage', 'ram', 'gpu', 'cpu', 'mainboard', 'psu', 'case', 'cooler']);
  const matchesPlatform = p => purpose === 'workstation'
    ? Boolean(p.specs.workstation) : !p.specs.workstation;
  const candidates = products.filter(p => p.active !== false && singleRoles.has(p.specs?.role) && matchesPlatform(p))
    .flatMap(p => {
      const variant = cheapest(p);
      return variant && variant.price <= budget ? [optionPart(part(p, variant))] : [];
    }).sort((a, b) => a.price - b.price);
  const singles = [...new Map(candidates.reverse().map(item => [item.role, item])).values()]
    .sort((a, b) => a.price - b.price).slice(0, 3);
  return { ...result, singles };
}
