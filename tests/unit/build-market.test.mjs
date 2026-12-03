import assert from 'node:assert/strict';
import { test } from 'node:test';
import { marketProducts } from '../../packages/core/src/market-products.js';
import { buildPc, checkCompatibility, recommendPc } from '../../services/ai-service/src/builder.js';
import { parseBuildNote } from '../../services/ai-service/src/build-preferences.js';
import { explainCart, siteContext } from '../../services/ai-service/src/site-context.js';
import { validPcBudget } from '@hypergear/core/pc-budget';
import { collectNeeds, requestMode, retrieveProducts } from '../../services/ai-service/src/assistant.js';

for (const [budget, purpose] of [[20e6, 'office'], [25e6, 'gaming'], [30e6, 'gaming'], [35e6, 'gaming'], [50e6, 'gaming']]) {
  test('market inventory provides a compatible ' + purpose + ' build under ' + budget, () => {
    const result = buildPc(marketProducts, budget, purpose);
    assert.equal(result.available, true);
    assert(result.total <= budget);
    assert.equal(result.total, result.parts.reduce((sum, part) => sum + part.variant.price, 0));
    assert.deepEqual(checkCompatibility(result.parts), []);
    assert(result.parts.every(part => part.specs.demo === false));
  });
}

test('an insufficient gaming budget reports the cheapest currently compatible build', () => {
  const result = buildPc(marketProducts, 20e6, 'gaming');
  assert.equal(result.available, false);
  assert(result.minimumTotal > 20e6);
  assert.equal(buildPc(marketProducts, result.minimumTotal - 1, 'gaming').available, false);
  assert.equal(buildPc(marketProducts, result.minimumTotal, 'gaming').available, true);
});

test('16 GB local AI VRAM never returns a smaller card', () => {
  assert.equal(buildPc(marketProducts, 25e6, 'balanced', { minVram: 16 }).available, false);
  const result = buildPc(marketProducts, 35e6, 'balanced', { minVram: 16 });
  assert.equal(result.available, true);
  assert(result.parts.find(part => part.specs.role === 'gpu').specs.vramGb >= 16);
});

test('compare, knowledge and photo requests override existing build intent', () => {
  const previous = { intent: 'desktop', budget: 25e6 };
  assert.equal(requestMode('So sánh RTX 5060 và RTX 5060 Ti', previous), 'compare');
  assert.equal(requestMode('RAM là gì?', previous), 'knowledge');
  assert.equal(requestMode('Ảnh này có phải là thùng máy?', previous, {}), 'knowledge');
  assert.equal(requestMode('Dùng cloud, màn hình 2K', previous), 'desktop');
});

test('comparison retrieves exact GPU variants and skips unavailable model references', () => {
  const results = retrieveProducts(marketProducts, 'So sánh RTX 5060 Ti 8GB với 16GB', {});
  assert.deepEqual(results.map(item => item.specs.vramGb), [8, 16]);
  const compared = retrieveProducts(marketProducts, 'So sánh RTX 4060 với RTX 5060', {});
  assert.equal(compared.length, 1);
  assert.match(compared[0].name, /RTX 5060\b(?! Ti)/);
});

test('90 and 100 million budgets allow a stronger GPU than the 50 million build', () => {
  const getGpu = result => result.parts.find(part => part.specs.role === 'gpu');
  const { preferences } = parseBuildNote('GPU phải thật sự rất mạnh');
  const entry = buildPc(marketProducts, 50e6, 'gaming', preferences);
  const premium = buildPc(marketProducts, 90e6, 'gaming', preferences);
  assert(getGpu(premium).specs.score > getGpu(entry).specs.score);
  assert(premium.total > 50e6 && premium.total <= 90e6);
  assert.deepEqual(checkCompatibility(premium.parts), []);
  const extended = buildPc(marketProducts, 100e6, 'gaming', { ...preferences, minRam: 32, minStorage: 1000 });
  assert(extended.total <= 100e6);
  assert(extended.parts.find(part => part.specs.role === 'ram').specs.capacityGb >= 32);
  assert(extended.parts.find(part => part.specs.role === 'storage').specs.capacityGb >= 1000);
  assert.deepEqual(checkCompatibility(extended.parts), []);
});

test('model and variant constraints are binding, and an unknown requirement is flagged', () => {
  const { preferences } = parseBuildNote('RTX 5060 Ti 16GB và SSD tối thiểu 1 TB');
  const result = buildPc(marketProducts, 100e6, 'gaming', preferences);
  assert(result.available);
  assert.match(result.parts.find(part => part.specs.role === 'gpu').name, /RTX 5060 Ti/);
  assert(result.parts.find(part => part.specs.role === 'gpu').specs.vramGb >= 16);
  assert.equal(buildPc(marketProducts, 100e6, 'gaming', { gpuModel: 'rtx 2999' }).available, false);
  const negated = parseBuildNote('Không dùng NVIDIA, GPU mạnh và RAM 32 GB');
  assert.equal(negated.preferences.gpuBrand, undefined);
  assert.equal(negated.needsClarification, true);
  assert.equal(requestMode('RAM 32 GB, SSD 1TB', { intent: 'desktop' }), 'desktop');
});

test('cart support distinguishes policy and existing cart, and identifies incomplete or incompatible builds', () => {
  assert.equal(requestMode('Cách thêm linh kiện vào giỏ hàng?', {}), 'general');
  assert.equal(siteContext('Cách thêm linh kiện vào giỏ hàng?')[0].path, '/gio-hang');
  assert.equal(requestMode('Bạn kiểm tra linh kiện trong giỏ hàng có tương thích?', {}), 'cart');
  assert.match(explainCart([], true), /trống/);
  const cart = [{ name: 'DDR5', quantity: 1, specs: { role: 'ram', memoryType: 'DDR5' } },
    { name: 'H610 DDR4', quantity: 1, specs: { role: 'mainboard', memoryType: 'DDR4' } }];
  assert.match(explainCart(cart, true), /khác chuẩn DDR/);
  assert.match(explainCart(cart, true), /Chưa có linh kiện/);
  assert.doesNotMatch(explainCart(cart, true), /đã qua các kiểm tra/);
});

test('budgets are exact VND from 1 to 10 billion and Hyper Bot accepts common formats', () => {
  for (const [message, amount] of [
    ['10 tỷ', 10_000_000_000], ['1 tỷ 234 triệu', 1_234_000_000], ['2,35 tỷ', 2_350_000_000],
    ['Build workstation ngân sách là 1.256.432.109', 1_256_432_109],
    ['32.654.321đ', 32_654_321], ['7 024 163 VNĐ', 7_024_163], ['700k', 700_000],
  ]) assert.equal(collectNeeds(message).budget, amount, message);
  assert(!validPcBudget(10_000_000_001));
  assert(!validPcBudget(1234.5));
  assert(validPcBudget(1));
  assert(validPcBudget(10_000_000_000));
  assert.equal(requestMode('2 tỷ', { intent: 'desktop' }), 'desktop');
  assert.equal(requestMode('Build workstation ngân sách 10 tỷ', {}), 'desktop');
});

test('below minimum, provide honest shortfall and only independently affordable items', () => {
  const budget = 7_900_001;
  const result = recommendPc(marketProducts, budget, 'gaming');
  assert.equal(result.available, false);
  assert.match(result.message, /chưa đủ để lắp trọn thùng PC/);
  assert(result.minimumTotal > budget);
  assert(result.singles.length > 0);
  assert(result.singles.every(item => item.price <= budget));
  assert.equal(recommendPc(marketProducts, 1, 'gaming').singles.length, 0);
});

test('budget fallback names changed parts and keeps the compatible replacement under arbitrary cap', () => {
  const budget = 39_002_163;
  const { preferences } = parseBuildNote('RTX 5090 và main X870');
  const result = recommendPc(marketProducts, budget, 'gaming', preferences);
  assert(!result.available);
  assert(result.alternative.total <= budget);
  assert.equal(result.alternative.total, result.alternative.parts.reduce((sum, part) => sum + part.price * part.quantity, 0));
  assert.match(result.alternative.changes.find(change => change.role === 'gpu').from.name, /RTX 5090/);
  assert(result.alternative.changes.find(change => change.role === 'mainboard').savings > 0);
});

test('workstation builds only compatible RDIMM up to slot count and prices every DIMM', () => {
  const budget = 2_335_521_487;
  const result = recommendPc(marketProducts, budget, 'workstation', { minRam: 256, minVram: 96 });
  assert(result.available && result.total <= budget);
  assert.equal(result.total, result.parts.reduce((sum, part) => sum + part.variant.price * part.quantity, 0));
  assert.deepEqual(checkCompatibility(result.parts), []);
  const ram = result.parts.find(part => part.specs.role === 'ram');
  const board = result.parts.find(part => part.specs.role === 'mainboard');
  assert(ram.quantity > 1 && ram.quantity <= board.specs.memorySlots);
  assert.equal(ram.specs.dimmType, 'RDIMM');
  assert(ram.specs.capacityGb >= 256);
  assert(result.parts.find(part => part.specs.role === 'gpu').specs.vramGb >= 96);
  assert(checkCompatibility(result.parts.map(part => part === ram ? { ...part, specs: { ...part.specs, dimmType: 'UDIMM' } } : part)).length);
  assert(checkCompatibility(result.parts.map(part => part === ram ? { ...part, specs: { ...part.specs, modules: 10 } } : part)).length);
  const multi = recommendPc(marketProducts, 10e9, 'workstation', parseBuildNote('Lắp 2 GPU').preferences);
  assert(!multi.available);
  assert.match(multi.message, /nhiều GPU/);
});
