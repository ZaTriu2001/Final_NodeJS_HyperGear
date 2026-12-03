import { normalize } from '@hypergear/core/validation';

export function parseBuildNote(note) {
  if (!note?.trim()) return { preferences: {}, applied: [], needsClarification: false };
  const original = normalize(note).replace(/đ/g, 'd');
  const negation = /\bkhong (?:can |muon |lay |dung |chon |uu tien )+(?:cpu |gpu |ram )?(?:amd|intel|nvidia|ddr4|ddr5|wi[ -]?fi|tan nuoc|tan khi|aio|(?:rtx|rx|gtx) *\d{3,4}(?: *ti| *super)?|(?:chay )?local)\b/g;
  const input = original.replace(negation, '');
  const preferences = {};
  const applied = [];
  const want = (key, value, label) => { preferences[key] = value; applied.push(label); };
  const ram = input.match(/\bram\s*(?:toi thieu\s*)?(\d{1,3})\s*gb|(\d{1,3})\s*gb\s*ram\b/);
  const vram = input.match(/\bvram\s*(?:toi thieu\s*)?(\d{1,3})\s*gb|(\d{1,3})\s*gb\s*vram\b/);
  const ssd = input.match(/\bssd\s*(?:toi thieu\s*)?(\d{1,4}(?:[.,]\d+)?)\s*(tb|gb)|(\d{1,4}(?:[.,]\d+)?)\s*(tb|gb)\s*ssd\b/);
  if (ram) want('minRam', Number(ram[1] ?? ram[2]), 'RAM ≥ ' + (ram[1] ?? ram[2]) + ' GB');
  if (vram) want('minVram', Number(vram[1] ?? vram[2]), 'VRAM ≥ ' + (vram[1] ?? vram[2]) + ' GB');
  if (ssd) want('minStorage', Number((ssd[1] ?? ssd[3]).replace(',', '.')) * ((ssd[2] ?? ssd[4]) === 'tb' ? 1000 : 1), 'SSD ≥ ' + (ssd[1] ?? ssd[3]) + ' ' + (ssd[2] ?? ssd[4]).toUpperCase());
  if (/\b(ddr4|ddr5)\b/.test(input)) {
    const memory = input.match(/\bddr[45]\b/)[0].toUpperCase();
    want('memoryType', memory, 'RAM ' + memory);
  }
  if (/\b((cpu|nen)\s*(amd|ryzen)|ryzen)\b/.test(input)) want('cpuBrand', 'amd', 'CPU AMD Ryzen');
  else if (/\b((cpu|nen)\s*intel|core ultra)\b/.test(input)) want('cpuBrand', 'intel', 'CPU Intel');
  const model = input.match(/\b(rtx(?:\s+pro)?|gtx|rx)\s*[- ]?(\d{3,4})(?:\s*(ti|super)(?:\s*(super))?)?\b/);
  if (model) {
    const name = model.slice(1).filter(Boolean).join(' ').replace(/\s+/g, ' ');
    if (/\bmax[- ]q\b/.test(input)) want('gpuVariant', 'max-q', 'Phiên bản GPU Max-Q');
    want('gpuModel', name, 'GPU ' + name.toUpperCase());
    const modelVram = input.slice(model.index + model[0].length).match(/^\s+(\d{1,3})\s*gb\b/);
    if (!vram && modelVram) want('minVram', Number(modelVram[1]), 'VRAM ≥ ' + modelVram[1] + ' GB');
  } else if (/\b(nvidia|geforce|cuda)\b/.test(input)) want('gpuBrand', 'nvidia', 'GPU NVIDIA');
  else if (/\b(radeon|gpu\s*amd|gpu\s*rx)\b/.test(input)) want('gpuBrand', 'amd', 'GPU AMD');
  if (/\b(ai local|chay local|ollama|llm local)\b/.test(input) && !/\bkhong (?:chay |dung )?local\b/.test(input)) {
    want('focus', 'gpu', 'Ưu tiên GPU cho AI local');
    if (!preferences.minVram) want('minVram', 16, 'VRAM ≥ 16 GB (mốc gợi ý cho AI local khi chưa biết model)');
  } else if (/\b(4k|gpu|vga|card do hoa|card man hinh)\b/.test(input) && /\b(manh|uu tien|4k|toi da|cao nhat)\b/.test(input)) {
    want('focus', 'gpu', 'Ưu tiên hiệu năng GPU');
  } else if (/\b(cpu|render cpu|compile|bien dich)\b/.test(input) && /\b(manh|uu tien|render|compile|bien dich)\b/.test(input)) {
    want('focus', 'cpu', 'Ưu tiên hiệu năng CPU');
  }
  const board = input.match(/\b(?:mainboard|main|bo mach chu)\s+(?:(?:asus|msi|gigabyte|asrock)\s+)?(wrx90|trx50|[abhxz]\d{3})/);
  if (board) want('boardFamily', board[1], 'Bo mạch ' + board[1].toUpperCase());
  if (/\b(wi[ -]?fi|khong day tren main)\b/.test(input) && !/\bkhong (?:can )?wi[ -]?fi\b/.test(input)) want('wifi', true, 'Bo mạch chủ có Wi-Fi');
  if (/\b(case|vo)\s*(?:may )?(?:mau )?(trang|den)\b/.test(input)) {
    const color = input.match(/\b(?:case|vo)\s*(?:may )?(?:mau )?(trang|den)\b/)[1];
    want('caseColor', color, 'Vỏ màu ' + (color === 'trang' ? 'trắng' : 'đen'));
  }
  if (/\b(tan nuoc|aio|tan khi)\b/.test(input)) {
    const liquid = /\b(tan nuoc|aio)\b/.test(input);
    want('cooling', liquid ? 'liquid' : 'air', liquid ? 'Tản nhiệt nước' : 'Tản nhiệt khí');
  }
  if (/\b(gan het|sat ngan sach|dung het|sat tran)\b/.test(input)) want('spend', true, 'Ưu tiên dùng sát ngân sách sau hiệu năng');
  const multiGpu = input.match(/\b([2-9])\s*(?:card|gpu|vga)\b|\b(dual[- ]gpu|multi[- ]gpu|da gpu|nhieu gpu)\b/);
  if (multiGpu) preferences.multipleGpu = true;
  const manualReview = original !== input || /\b(fps|im lang|do on|whisper|all white|toan trang|thung mini|itx|thanh phan cu|da co|giu lai|khong lay|khong dung (?:amd|intel|nvidia|ddr4|ddr5))\b/.test(input);
  return { preferences, applied, needsClarification: !applied.length || manualReview || Boolean(multiGpu) };
}

export function matchesGpu(product, preferences) {
  const name = normalize(product.name);
  const chips = name.match(/\b(rtx(?:\s+pro)?|gtx|rx)\s*[- ]?(\d{3,4})(?:\s*(ti|super)(?:\s*(super))?)?\b/)?.slice(1).filter(Boolean).join(' ').replace(/\s+/g, ' ');
  if (preferences.gpuModel && chips !== preferences.gpuModel) return false;
  if (preferences.gpuVariant === 'max-q' && !/\bmax[- ]q\b/.test(name)) return false;
  if (preferences.gpuBrand === 'nvidia' && !/\b(rtx|gtx|nvidia|geforce)\b/.test(name)) return false;
  if (preferences.gpuBrand === 'amd' && !/\b(rx|radeon)\b/.test(name)) return false;
  return !preferences.minVram || product.specs.vramGb >= preferences.minVram;
}
