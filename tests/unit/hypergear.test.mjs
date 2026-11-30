import assert from 'node:assert/strict';
import { test } from 'node:test';
import { address, email, integer, normalize, objectId, password, phone, shippingFee, text } from '../../packages/core/src/validation.js';
import { dateWindow } from '../../packages/core/src/reporting.js';
import { AssistantSession, publicOrder, publicProduct, publicUser } from '../../packages/core/src/models.js';
import { calculateEarnedPoints, calculateOrderFinancials } from '../../services/order-service/src/finance.js';
import { checkCompatibility, buildPc } from '../../services/ai-service/src/builder.js';
import { collectNeeds, questionsFor } from '../../services/ai-service/src/assistant.js';
import { generateAnswer } from '../../services/ai-service/src/gemini.js';
import { renderEmail } from '../../services/notification-service/src/render.js';
import { cartLine, readGuestCart, validQuantity } from '../../apps/web/src/state/cart-utils.js';

const badRequest = { status: 400 };
const id = 'a'.repeat(24);
const delivery = { recipient: 'Khách Demo', phone: '0901234567', street: '123 Đường Demo', ward: 'Phường Demo', province: 'Hồ Chí Minh' };
const line = { product: { id, slug: 'test-cpu' }, variant: { sku: 'CPU-BOX' }, quantity: 2 };
const storage = value => ({ getItem: () => value });
const orderLines = [{ unitPrice: 400000, unitCost: 300000, quantity: 2 }, { unitPrice: 230000, unitCost: 170000, quantity: 1 }];
const reportClock = new Date('2026-11-29T18:30:00Z'); // Monday, 30 November in Vietnam
const boundary = (query, now = reportClock) => Object.values(dateWindow(query, now)).map(value => value.toISOString());

test('U01 • text trims surrounding whitespace', () => assert.equal(text('  HyperGear  ', 'Tên'), 'HyperGear'));
test('U02 • text rejects whitespace-only fields', () => assert.throws(() => text('  ', 'Tên'), badRequest));
test('U03 • text enforces the maximum including one-character overflow', () => {
  assert.equal(text('123', 'Tên', 1, 3), '123');
  assert.throws(() => text('1234', 'Tên', 1, 3), badRequest);
});
test('U04 • email is trimmed and case-normalized before lookup', () => assert.equal(email('  CUSTOMER@Example.COM '), 'customer@example.com'));
test('U05 • email rejects an address without a domain suffix', () => assert.throws(() => email('user@example'), badRequest));
test('U06 • email rejects embedded whitespace', () => assert.throws(() => email('customer name@example.com'), badRequest));
test('U07 • phone accepts a formatted Vietnamese local number', () => assert.equal(phone('090.123-4567'), '0901234567'));
test('U08 • phone accepts the +84 international prefix', () => assert.equal(phone('+84 901 234 567'), '+84901234567'));
test('U09 • phone rejects an incorrect number of digits', () => assert.throws(() => phone('090123456'), badRequest));
test('U10 • password accepts a value at the eight-character boundary', () => assert.equal(password('Abc@1234', 'Abc@1234'), 'Abc@1234'));
test('U11 • password rejects missing uppercase letters', () => assert.throws(() => password('abc@1234', 'abc@1234'), badRequest));
test('U12 • password confirmation must match exactly', () => assert.throws(() => password('Abc@1234', 'Abc@1235'), badRequest));
test('U13 • password rejects a Unicode value exceeding 72 bcrypt bytes', () => {
  const value = 'Abc@1234' + 'ế'.repeat(22);
  assert.throws(() => password(value, value), badRequest);
});
test('U14 • address excludes unrelated fields and accepts no district', () => {
  assert.deepEqual(address({ ...delivery, district: 'Quận cũ', role: 'admin', note: '  Gọi trước  ', isDefault: true }), { ...delivery, note: 'Gọi trước', isDefault: true });
});
test('U15 • an explicit null address is a client validation error', () => assert.throws(() => address(null), badRequest));
test('U16 • quantity validator rejects numeric strings and fractions', () => {
  for (const value of ['2', 1.5, Infinity, NaN]) assert.throws(() => integer(value, 'Số lượng', 1, 99), badRequest);
});
test('U17 • integer accepts inclusive limits and rejects unsafe integers', () => {
  assert.equal(integer(99, 'Số lượng', 1, 99), 99);
  assert.throws(() => integer(Number.MAX_SAFE_INTEGER + 1, 'Số lượng'), badRequest);
});
test('U18 • ObjectId accepts hex only and enforces exactly 24 characters', () => {
  assert.equal(objectId(id.toUpperCase()), id.toUpperCase());
  assert.throws(() => objectId('g'.repeat(24)), badRequest);
  assert.throws(() => objectId('a'.repeat(23)), badRequest);
});
test('U19 • search normalization handles both Vietnamese accents and Đ', () => assert.equal(normalize('ĐÈN MÀN HÌNH'), 'den man hinh'));
test('U20 • shipping accepts HCM aliases and charges the other-province tier', () => {
  assert.equal(shippingFee(' TP. Hồ Chí Minh '), 30000);
  assert.equal(shippingFee('Đà Nẵng'), 50000);
});

test('U21 • gross revenue multiplies each item price by its quantity', () => assert.equal(calculateOrderFinancials(orderLines).revenue, 1030000));
test('U22 • profit deducts snapshot cost and loyalty discount exactly once', () => {
  assert.deepEqual(calculateOrderFinancials(orderLines, 20000), { revenue: 1030000, costOfGoods: 770000, loyaltyDiscount: 20000, amountPaid: 1010000, profit: 240000 });
});
test('U23 • discount cannot exceed gross merchandise revenue', () => {
  const summary = calculateOrderFinancials(orderLines, 2000000);
  assert.equal(summary.amountPaid, 0);
  assert.equal(summary.profit, -770000);
});
test('U24 • a negative discount never raises the amount paid', () => assert.equal(calculateOrderFinancials(orderLines, -1000).loyaltyDiscount, 0));
test('U25 • the project loyalty rule floors incomplete 100,000 VND blocks', () => {
  assert.equal(calculateEarnedPoints(99999, false), 0);
  assert.equal(calculateEarnedPoints(199999, false), 1000);
});
test('U26 • redeeming any loyalty points disables earning for the order', () => assert.equal(calculateEarnedPoints(1030000, true), 0));
test('U27 • today uses Vietnam midnight even before UTC date rollover', () => assert.deepEqual(boundary({ range: 'today' }), ['2026-11-29T17:00:00.000Z', '2026-11-30T17:00:00.000Z']));
test('U28 • yesterday excludes the start of the current Vietnam day', () => assert.deepEqual(boundary({ range: 'yesterday' }), ['2026-11-28T17:00:00.000Z', '2026-11-29T17:00:00.000Z']));
test('U29 • a Sunday report week begins on the previous Monday', () => assert.deepEqual(boundary({ range: 'week' }, new Date('2026-11-29T08:00:00Z')), ['2026-11-22T17:00:00.000Z', '2026-11-29T17:00:00.000Z']));
test('U30 • month starts correctly when Vietnam has crossed a UTC month boundary', () => assert.deepEqual(boundary({ range: 'month' }, new Date('2026-11-30T19:00:00Z')), ['2026-11-30T17:00:00.000Z', '2026-12-01T17:00:00.000Z']));
test('U31 • default report includes the entire local calendar year', () => assert.deepEqual(boundary({}), ['2025-12-31T17:00:00.000Z', '2026-12-31T17:00:00.000Z']));
test('U32 • a same-day custom range includes the full valid leap day', () => assert.deepEqual(boundary({ start: '2024-02-29', end: '2024-02-29' }), ['2024-02-28T17:00:00.000Z', '2024-02-29T17:00:00.000Z']));
test('U33 • date range rejects a nonexistent leap day and an inverted interval', () => {
  assert.throws(() => dateWindow({ start: '2025-02-29', end: '2025-03-01' }), badRequest);
  assert.throws(() => dateWindow({ start: '2026-11-02', end: '2026-11-01' }), badRequest);
});
test('U34 • custom interval requires two dates and rejects overly long ranges', () => {
  assert.throws(() => dateWindow({ start: '2026-01-01' }), badRequest);
  assert.throws(() => dateWindow({ start: '2020-01-01', end: '2026-01-01' }), badRequest);
});

test('U35 • account cart payload serializes only the server lookup fields', () => assert.deepEqual(cartLine(line), { productId: id, sku: 'CPU-BOX', quantity: 2 }));
test('U36 • a legacy cart line without a Mongo id is resolved by slug', () => assert.deepEqual(cartLine({ ...line, product: { id: 'legacy', slug: 'test-cpu' } }), { slug: 'test-cpu', sku: 'CPU-BOX', quantity: 2 }));
test('U37 • corrupt local cart JSON restores to an empty cart', () => assert.deepEqual(readGuestCart(storage('{broken')), []));
test('U38 • guest cart restores valid lines while dropping invalid quantities', () => assert.deepEqual(readGuestCart(storage(JSON.stringify([null, { ...line, quantity: 1.5 }, { ...line, quantity: 0 }, line]))), [line]));
test('U39 • persisted guest cart is bounded at 100 items', () => assert.equal(readGuestCart(storage(JSON.stringify(Array(101).fill(line)))).length, 100));
test('U40 • storage access failure does not throw during cart restore', () => assert.deepEqual(readGuestCart({ getItem() { throw new Error('storage unavailable'); } }), []));
test('U41 • quantity cannot exceed the smaller of stock and per-line cap', () => {
  assert.equal(validQuantity(3, 3), true);
  assert.equal(validQuantity(4, 3), false);
  assert.equal(validQuantity(100, 200), false);
});
test('U42 • quantity rejects zero, numeric strings and zero-stock items', () => {
  assert.equal(validQuantity(0, 3), false);
  assert.equal(validQuantity('1', 3), false);
  assert.equal(validQuantity(1, 0), false);
});
test('U43 • customer profile never includes password hash or Google id', () => {
  const result = publicUser({ _id: id, passwordHash: 'internal', googleId: 'internal' });
  assert.equal(result.hasPassword, true);
  assert.equal(Object.hasOwn(result, 'passwordHash'), false);
  assert.equal(Object.hasOwn(result, 'googleId'), false);
});
test('U44 • public catalog strips variant cost and search index fields', () => {
  const result = publicProduct({ _id: id, newArrival: true, searchText: 'index', variants: [{ sku: 'CPU-BOX', price: 999, costPrice: 800 }] });
  assert.equal(result.isNew, true);
  assert.deepEqual(result.variants, [{ sku: 'CPU-BOX', price: 999 }]);
  assert.equal(Object.hasOwn(result, 'searchText'), false);
});
test('U45 • customer order retains purchase snapshot and removes margins and request keys', () => {
  const result = publicOrder({ _id: id, profit: 199, costOfGoods: 800, idempotencyKey: 'internal', requestHash: 'internal', lines: [{ sku: 'CPU-BOX', unitPrice: 999, unitCost: 800 }] });
  assert.deepEqual(result.lines, [{ sku: 'CPU-BOX', unitPrice: 999 }]);
  for (const field of ['profit', 'costOfGoods', 'idempotencyKey', 'requestHash']) assert.equal(Object.hasOwn(result, field), false);
});
test('U46 • assistant session schema expires documents at expiresAt', () => {
  assert(AssistantSession.schema.indexes().some(([keys, options]) => keys.expiresAt === 1 && options.expireAfterSeconds === 0));
});

const specs = {
  cpu: { socket: 'AM5', power: 105, score: 80, integratedGraphics: true },
  mainboard: { socket: 'AM5', memoryType: 'DDR5', formFactor: 'ATX', maxMemoryGb: 64, storageInterfaces: ['NVMe'] },
  ram: { memoryType: 'DDR5', capacityGb: 32 },
  storage: { storageInterface: 'NVMe', capacityGb: 1000 },
  gpu: { power: 190, lengthMm: 300, vramGb: 12, score: 90 },
  psu: { wattage: 650 },
  case: { formFactors: ['ATX'], maxGpuLengthMm: 340, maxCoolerHeightMm: 160 },
  cooler: { sockets: ['AM5'], coolingWatts: 130, heightMm: 150 },
};
const pcParts = () => Object.entries(specs).map(([role, fields], index) => ({
  _id: String(index + 1), name: role, slug: role,
  specs: { role, ...structuredClone(fields) }, variants: [{ sku: role + '-1', price: 1000000, stock: 2 }],
}));
function patchedPc(role, override) {
  const parts = pcParts();
  Object.assign(parts.find(part => part.specs.role === role).specs, override);
  return parts;
}
const compatibility = (role, values, expected) => assert.match(checkCompatibility(patchedPc(role, values)).join(' '), expected);

test('U47 • a complete 8-part reference build passes compatibility', () => assert.deepEqual(checkCompatibility(pcParts()), []));
test('U48 • CPU and motherboard socket mismatch is rejected', () => compatibility('cpu', { socket: 'LGA1700' }, /Socket CPU/));
test('U49 • a DDR4 kit cannot be used with a DDR5 board', () => compatibility('ram', { memoryType: 'DDR4' }, /RAM/));
test('U50 • RAM capacity cannot exceed the board maximum', () => compatibility('ram', { capacityGb: 96 }, /RAM/));
test('U51 • mainboard must support the storage interface', () => compatibility('storage', { storageInterface: 'SATA' }, /giao tiếp/));
test('U52 • an ATX board cannot fit a Mini-ITX-only case', () => compatibility('case', { formFactors: ['ITX'] }, /Mainboard không vừa/));
test('U53 • a GPU exactly at the case limit fits, one extra mm fails', () => {
  assert.deepEqual(checkCompatibility(patchedPc('gpu', { lengthMm: 340 })), []);
  compatibility('gpu', { lengthMm: 341 }, /GPU dài/);
});
test('U54 • cooler must meet CPU socket, heat and height constraints', () => {
  compatibility('cooler', { sockets: ['LGA1700'] }, /Tản nhiệt/);
  compatibility('cooler', { coolingWatts: 100 }, /Tản nhiệt/);
  compatibility('cooler', { heightMm: 161 }, /Tản nhiệt/);
});
test('U55 • PSU needs the required 30% wattage headroom', () => {
  assert.deepEqual(checkCompatibility(patchedPc('psu', { wattage: 514 })), []);
  compatibility('psu', { wattage: 513 }, /30%/);
});
test('U56 • an office build without a GPU needs integrated graphics', () => {
  const withoutGpu = parts => parts.filter(p => p.specs.role !== 'gpu');
  assert.deepEqual(checkCompatibility(withoutGpu(pcParts())), []);
  assert.match(checkCompatibility(withoutGpu(patchedPc('cpu', { integratedGraphics: false }))).join(' '), /cần GPU/);
});
test('U57 • missing numeric product specs fail compatibility instead of guessing', () => compatibility('gpu', { lengthMm: undefined }, /thông số bắt buộc/));
test('U58 • exact budget succeeds and being one VND short returns unavailable', () => {
  assert.equal(buildPc(pcParts(), 8000000).total, 8000000);
  assert.equal(buildPc(pcParts(), 7999999).available, false);
});
test('U59 • out-of-stock cheaper variants are excluded from build pricing', () => {
  const parts = pcParts();
  parts[0].variants.push({ sku: 'CPU-OUT', price: 1, stock: 0 });
  assert.equal(buildPc(parts, 8000000).parts.find(part => part.specs.role === 'cpu').variant.sku, 'cpu-1');
});
test('U60 • required RAM/VRAM can rule out a nominally compatible build', () => {
  assert.equal(buildPc(pcParts(), 8000000, 'balanced', { minRam: 32, minVram: 12 }).available, true);
  assert.equal(buildPc(pcParts(), 8000000, 'balanced', { minRam: 64 }).available, false);
  assert.equal(buildPc(pcParts(), 8000000, 'balanced', { minVram: 16 }).available, false);
});

const pcRequest = 'Hãy build cho tôi 1 thùng PC giá 25 triệu với mục đích chơi game nặng và làm việc nhiều với AI Agent';
test('U61 • the reported 25-million AI gaming prompt remains a desktop request', () => {
  const needs = collectNeeds(pcRequest);
  assert.equal(needs.intent, 'desktop');
  assert.equal(needs.budget, 25000000);
  assert.equal(needs.gaming, true);
  assert.equal(needs.ai, true);
});
test('U62 • ambiguous AI Agent workload prompts a local/cloud clarification', () => assert(questionsFor(collectNeeds(pcRequest)).some(question => question.choices.includes('Chạy AI local'))));
test('U63 • ambiguous AI Agent gaming build asks monitor resolution', () => assert(questionsFor(collectNeeds(pcRequest)).some(question => question.choices.includes('2K'))));
test('U64 • follow-up answers preserve budget and desktop intent', () => {
  const needs = collectNeeds('Chỉ tính thùng máy, dùng API/cloud, màn hình 2K', collectNeeds(pcRequest));
  assert.deepEqual([needs.budget, needs.intent, needs.aiMode, needs.display], [25000000, 'desktop', 'cloud', '2k']);
  assert.deepEqual(questionsFor(needs), []);
});
test('U65 • assistant asks at most three clarification questions at once', () => {
  const questions = questionsFor({ intent: 'desktop', ai: true, gaming: true });
  assert.equal(questions.length, 3);
  assert(questions.some(question => question.label.includes('Ngân sách')));
});
test('U66 • budget accepts decimal Vietnamese notation and dot-grouped VND', () => {
  assert.equal(collectNeeds('25,5 triệu').budget, 25500000);
  assert.equal(collectNeeds('Ngân sách 25.500.000').budget, 25500000);
});
test('U67 • explicitly including a monitor records a peripherals scope', () => assert.equal(collectNeeds('Build PC 30 triệu gồm cả màn hình').scope, 'peripherals'));
test('U68 • explicit request to switch to a laptop replaces previous desktop intent', () => {
  assert.equal(collectNeeds('Đổi sang laptop', { intent: 'desktop' }).intent, 'laptop');
});
test('U69 • explicit cloud and local in the same answer records a hybrid workload', () => {
  assert.equal(collectNeeds('Dùng cloud và chạy local', { intent: 'desktop', ai: true }).aiMode, 'hybrid');
});
test('U70 • explicitly excluding local AI keeps a cloud workload', () => {
  assert.equal(collectNeeds('Dùng API cloud, không chạy local', { ai: true }).aiMode, 'cloud');
});
test('U71 • changing to an entirely new build clears the owned-part constraint', () => {
  const initial = collectNeeds('Đã có GPU RTX 4060', { intent: 'desktop' });
  assert(initial.ownedPart);
  assert.equal(collectNeeds('Build mới toàn bộ, bỏ linh kiện đã có', initial).ownedPart, undefined);
});
test('U72 • an explicit minimum VRAM suppresses the same clarification', () => {
  const needs = collectNeeds('Chạy AI local, cần 16 GB VRAM', { budget: 40000000, scope: 'tower' });
  assert.equal(needs.minVram, 16);
  assert.deepEqual(questionsFor(needs), []);
});

function mockGemini(t, fetchResponse, { key = 'unit-test-only', model = 'gemini-unit-test' } = {}) {
  for (const [name, value] of Object.entries({ GEMINI_API_KEY: key, GEMINI_MODEL: model })) {
    const previous = process.env[name];
    if (value) process.env[name] = value;
    else delete process.env[name];
    t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
  }
  return t.mock.method(globalThis, 'fetch', fetchResponse);
}

test('U73 • missing Gemini key skips the network and returns a rules answer', async t => {
  const request = mockGemini(t, () => assert.fail('Unexpected network call'), { key: '' });
  const response = await generateAnswer('RAM là gì?', []);
  assert.deepEqual([response.provider, response.aiAvailable, request.mock.callCount()], ['rules', false, 0]);
});
test('U74 • Gemini request puts the photo, history and catalog in the documented fields', async t => {
  const request = mockGemini(t, async () => Response.json({ candidates: [{ content: { parts: [{ text: 'RAM giữ dữ liệu tạm thời.' }] } }] }));
  const photo = { mimeType: 'image/webp', data: 'dGVzdA==' };
  const history = [{ role: 'user', text: 'Tư vấn linh kiện.' }];
  const catalog = [{ sku: 'RAM-32', price: 1000000 }];
  const response = await generateAnswer('RAM là gì?', catalog, { photo, history });
  const [url, options] = request.mock.calls[0].arguments;
  assert.equal(new URL(url).hostname, 'generativelanguage.googleapis.com');
  assert.equal(options.headers['x-goog-api-key'], 'unit-test-only');
  const parts = JSON.parse(options.body).contents[0].parts;
  assert.deepEqual(JSON.parse(parts[0].text), { catalog, history, question: 'RAM là gì?' });
  assert.deepEqual(parts[1].inlineData, photo);
  assert.equal(response.provider, 'gemini');
});
test('U75 • Gemini 429 is exposed as a reversible quota fallback', async t => {
  mockGemini(t, async () => new Response(null, { status: 429 }));
  const response = await generateAnswer('CPU là gì?', []);
  assert.equal(response.aiAvailable, false);
  assert.match(response.error, /hạn mức/);
});
test('U76 • Gemini blank candidates result in an honest rules fallback', async t => {
  mockGemini(t, async () => Response.json({ candidates: [] }));
  const response = await generateAnswer('GPU là gì?', []);
  assert.equal(response.provider, 'rules');
  assert.equal(response.aiAvailable, false);
});
test('U77 • a malformed Gemini model setting should fall back without blocking the assistant', async t => {
  const request = mockGemini(t, () => assert.fail('Unexpected network call'), { model: 'invalid model' });
  const response = await generateAnswer('GPU là gì?', []);
  assert.equal(response.aiAvailable, false);
  assert.equal(request.mock.callCount(), 0);
});
test('U78 • reset email includes the supplied one-time link and time limit', () => {
  const result = renderEmail({ type: 'password.reset', payload: { fullName: 'QA', resetUrl: 'http://localhost/khoi-phuc?token=sample' } });
  assert.match(result.text, /token=sample/);
  assert.match(result.text, /15 phút/);
});
const receipt = { orderId: 'ORDER-QA', fullName: 'QA', totalPaid: 120000, lines: [{ productName: 'RAM Demo', variantName: '32 GB', quantity: 2 }] };
test('U79 • placed email identifies the order with the line and simulated payment status', () => {
  const result = renderEmail({ type: 'order.placed', payload: receipt });
  assert.match(result.subject, /ORDER-QA/);
  assert.match(result.text, /32 GB × 2/);
  assert.match(result.text, /mô phỏng/);
});
test('U80 • confirmation email differs from receipt and indicates preparation for shipping', () => {
  const result = renderEmail({ type: 'order.confirmed', payload: receipt });
  assert.match(result.subject, /Đã xác nhận/);
  assert.match(result.text, /chuẩn bị giao/);
});
