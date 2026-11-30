import { randomBytes } from 'node:crypto';
import { AssistantSession, Product, publicProduct } from '@hypergear/core/models';
import { auth, cookies, rateLimit, webOrigin } from '@hypergear/core/http';
import { fail, normalize, text } from '@hypergear/core/validation';
import { buildPc } from './builder.js';
import { generateAnswer } from './gemini.js';

const day = 24 * 60 * 60 * 1000;
const profiles = [['balanced', 'Cân bằng'], ['gaming', 'Ưu tiên gaming'], ['creative', 'Ưu tiên công việc']];
const money = value => new Intl.NumberFormat('vi-VN').format(value) + 'đ';
const clean = value => normalize(value).replace(/đ/g, 'd');
const reply = (text, extra = {}) => ({ role: 'assistant', text, ...extra });

export function collectNeeds(message, previous = {}) {
  const input = clean(message);
  const needs = { ...previous };
  const laptop = /\blaptop\b/.test(input);
  const desktop = /\b(thung(?: may| pc)?|desktop|build pc|bo pc|rap may|may ban)\b/.test(input);
  if (desktop || /\b(build|rap|nang cap)\b.*\bpc\b/.test(input)) needs.intent = 'desktop';
  else if (laptop && (!previous.intent || /\b(chuyen sang|doi sang|muon mua|tu van)\b/.test(input))) needs.intent = 'laptop';
  const budget = input.match(/(\d+(?:[.,]\d+)?)\s*(trieu|tr\b|m\b)/)?.[1];
  const exactBudget = input.match(/\b(?:ngan sach|toi da|gia|duoi)\s*(\d{1,3}(?:[.,]\d{3}){2}|\d{7,9})(?!\d)/)?.[1];
  if (budget) needs.budget = Math.round(Number(budget.replace(',', '.')) * 1e6);
  else if (exactBudget) needs.budget = Number(exactBudget.replace(/[.,]/g, ''));
  if (/\b(chi thung|chi tinh thung|thung pc|thung may|khong kem man|khong gom man)\b/.test(input)) needs.scope = 'tower';
  if (/\b(gom|kem|ca|bao gom)\s+(ca\s+)?(man hinh|phu kien)\b/.test(input) && !/\bkhong (?:kem|gom)\b/.test(input)) needs.scope = 'peripherals';
  if (/\b(game|gaming|choi game|esport)\b/.test(input)) needs.gaming = true;
  if (/\b(ai|agent|llm|ollama|cloud)\b/.test(input)) needs.ai = true;
  if (/\b(ai local|chay local|chay tren may|chay truc tiep|ollama|llm local|local)\b/.test(input)) needs.aiMode = 'local';
  if (/\b(cloud|api|qua mang)\b/.test(input) && !/\b(ai local|chay local|local|ollama)\b/.test(input)) needs.aiMode = 'cloud';
  if (/\b(ca hai|ket hop)\b/.test(input) && needs.ai) needs.aiMode = 'hybrid';
  if (/\b(full hd|1080p|fhd|2k|1440p|qhd|4k|2160p)\b/.test(input)) needs.display = input.match(/\b(full hd|1080p|fhd|2k|1440p|qhd|4k|2160p)\b/)[0];
  if (/\b(khong biet|chua biet|khong ro)\b/.test(input) && previous.gaming && !previous.display) needs.display = 'chưa xác định';
  if (/\b(uu tien game|uu tien gaming)\b/.test(input)) needs.priority = 'gaming';
  if (/\b(uu tien ai|uu tien cong viec|uu tien do hoa)\b/.test(input)) needs.priority = 'creative';
  if (/\b(can bang)\b/.test(input)) needs.priority = 'balanced';
  const ram = input.match(/(?:ram\s*(\d{1,3})\s*gb|(\d{1,3})\s*gb\s*ram)/);
  if (ram) needs.minRam = Number(ram[1] ?? ram[2]);
  const vram = input.match(/(?:vram\s*(\d{1,3})\s*gb|(\d{1,3})\s*gb\s*vram)/);
  if (vram) needs.minVram = Number(vram[1] ?? vram[2]);
  if (/\b(da co|giu lai)\b.*\b(cpu|gpu|ram|ssd|nguon|mainboard|case)\b/.test(input)) needs.ownedPart = message;
  const keep = ['cpu', 'gpu', 'ram', 'ssd', 'nguon', 'mainboard', 'case'].filter(part => new RegExp('\\bgiu (?:nguyen )?' + part + '\\b').test(input));
  if (keep.length) needs.keep = keep.map(part => ({ ssd: 'storage', nguon: 'psu' }[part] ?? part));
  if (/\b(gia dinh|bo qua)\b/.test(input) && !needs.display && needs.gaming) needs.display = 'chưa xác định';
  return needs;
}

export function questionsFor(needs) {
  const questions = [];
  if (!needs.budget || needs.budget < 1e6 || needs.budget > 300e6) questions.push({ label: 'Ngân sách tối đa của bạn là bao nhiêu (1–300 triệu đồng)?', choices: ['25 triệu', '35 triệu', '50 triệu'] });
  if (!needs.scope) questions.push({ label: 'Ngân sách chỉ tính thùng máy hay gồm màn hình và phụ kiện?', choices: ['Chỉ tính thùng máy', 'Gồm màn hình'] });
  if (needs.ai && !needs.aiMode) questions.push({ label: 'AI Agent chủ yếu gọi API/cloud, chạy mô hình trên máy hay kết hợp?', choices: ['Dùng API/cloud', 'Chạy AI local', 'Kết hợp cả hai'] });
  if (needs.gaming && !needs.display) questions.push({ label: 'Bạn chơi game nào và dùng màn hình Full HD, 2K hay 4K?', choices: ['Full HD', '2K', '4K', 'Chưa biết'] });
  if (['local', 'hybrid'].includes(needs.aiMode) && !needs.minVram) questions.push({ label: 'Bạn có yêu cầu VRAM tối thiểu nào cho mô hình chạy trên máy?', choices: ['8 GB VRAM', '12 GB VRAM', '16 GB VRAM', '24 GB VRAM'] });
  return questions.slice(0, 3);
}

function bestVariant(product) {
  return product.variants.filter(variant => variant.stock > 0).sort((a, b) => a.price - b.price)[0];
}

function catalogCard(product) {
  const variant = bestVariant(product);
  return { id: String(product._id), slug: product.slug, name: product.name, brand: product.brand, category: product.category, price: variant?.price, stock: variant?.stock ?? 0, sku: variant?.sku, description: product.shortDescription, specs: product.specs };
}

function retrieveProducts(products, message, needs) {
  const stop = new Set(['cho', 'toi', 'voi', 'mua', 'nen', 'mot', 'nhu', 'the', 'nao', 'sanh', 'giua', 'nhieu', 'trieu', 'gia', 'muon', 'giup', 'hang', 'may', 'tinh', 'voi', 'nay']);
  const words = [...new Set(clean(message).split(/[^a-z0-9]+/).filter(word => word.length > 2 && !stop.has(word) && !/^\d+$/.test(word)))];
  return products.filter(p => needs.intent !== 'laptop' || p.category === 'Laptop')
    .map(product => {
      const name = clean(product.name + ' ' + product.brand);
      const details = clean(product.category + ' ' + product.shortDescription);
      return { product, score: words.reduce((score, word) => score + (name.includes(word) ? 4 : details.includes(word) ? 1 : 0), 0) };
    })
    .filter(({ product, score }) => (score > 0 || needs.intent === 'laptop') && (needs.intent !== 'laptop' || !needs.budget || bestVariant(product)?.price <= needs.budget))
    .sort((a, b) => b.score - a.score || (b.product.sold ?? 0) - (a.product.sold ?? 0))
    .slice(0, 6).map(({ product }) => catalogCard(product));
}

function plansFor(products, needs, priorPlans) {
  const first = priorPlans?.[0];
  const locks = needs.keep?.length ? first?.parts.filter(part => needs.keep.includes(part.role)) ?? [] : [];
  if (needs.keep?.length && locks.length !== needs.keep.length) return [];
  const candidates = products.flatMap(product => {
    const role = product.specs?.role;
    if (!role) return [];
    const lock = locks.find(part => part.role === role);
    if (lock && lock.id !== String(product._id)) return [];
    return product.variants.filter(variant => variant.stock > 0 && (!lock || variant.sku === lock.sku)).map(variant => {
      const specs = { ...product.specs };
      if (role === 'ram') {
        const capacity = variant.name.match(/(\d+)\s*GB/i)?.[1];
        if (capacity) specs.capacityGb = Number(capacity);
      }
      return { ...product, specs, variants: [variant] };
    });
  });
  const preferences = { minRam: needs.minRam, minVram: needs.minVram };
  const used = new Set();
  const ordered = [...profiles].sort(([a], [b]) => Number(b === needs.priority) - Number(a === needs.priority));
  return ordered.flatMap(([profile, label]) => {
    const build = buildPc(candidates, needs.budget, profile, preferences);
    if (!build.available) return [];
    const key = build.parts.map(part => part.variant.sku).join('|');
    if (used.has(key)) return [];
    used.add(key);
    return [{
      label, total: build.total, remaining: build.remaining, warning: build.warning,
      parts: build.parts.map(part => ({ id: part.id, slug: part.slug, name: part.name, sku: part.variant.sku, price: part.variant.price, role: part.specs.role })),
    }];
  });
}

async function respond(message, needs, history, photo, signal) {
  if (needs.intent === 'desktop') {
    const questions = questionsFor(needs);
    const summary = ['thùng PC', needs.budget ? 'ngân sách ' + money(needs.budget) : '', needs.gaming ? 'gaming' : '', needs.ai ? 'AI Agent' : ''].filter(Boolean).join(', ');
    if (questions.length) return reply('Mình đã ghi nhận ' + summary + '. Cho mình thêm vài thông tin để chọn đúng linh kiện.', { questions });
    if (needs.scope === 'peripherals') return reply('Mình cần phần ngân sách tối đa dành riêng cho thùng máy để chừa tiền màn hình và phụ kiện. Ví dụ: “Chỉ tính thùng máy 22 triệu”.');
    if (needs.ownedPart) return reply('Mình đã ghi nhận bạn có linh kiện muốn tận dụng. Cần kiểm tra mã model, kích thước và thông số linh kiện đó trước khi báo giá phần còn thiếu. Hiện mình chưa thể xác minh bộ linh kiện ngoài catalog.');
    const products = await Product.find({ active: true, 'specs.role': { $exists: true } }).lean();
    const plans = plansFor(products, needs, history.findLast(row => row.plans?.length)?.plans);
    if (!plans.length) return reply('Chưa có bộ thùng PC đủ hàng và đạt các tiêu chí đã xác minh trong ngân sách. Bạn có thể nới ngân sách hoặc điều chỉnh yêu cầu RAM/VRAM.');
    const explanation = await generateAnswer(message, { needs, plans }, { signal, photo });
    return reply('Tìm được ' + plans.length + ' phương án khác nhau trong ' + money(needs.budget) + '. Giá dưới đây chỉ tính thùng máy.', {
      plans, detail: explanation.aiAvailable ? explanation.text : null, notice: explanation.error,
    });
  }
  const products = await Product.find({ active: true }).lean();
  const sources = retrieveProducts(products, message, needs);
  const comparison = /\bso sanh\b/.test(clean(message)) ? sources.slice(0, 3) : [];
  const explanation = await generateAnswer(message, sources, {
    history: history.slice(-8).map(({ role, text }) => ({ role, text })),
    photo, signal,
  });
  const fallback = photo ? 'Gemini chưa phản hồi nên mình chưa phân tích được ảnh. Bạn có thể gửi lại ảnh hoặc nhập model bằng chữ.' :
    sources.length ? 'Mình tìm thấy các sản phẩm dưới đây trong catalog. Bạn có thể mở từng sản phẩm để kiểm tra chi tiết.' :
      'Mình chưa tìm thấy sản phẩm phù hợp trong catalog. Bạn có thể cung cấp tên model, ngân sách hoặc nhu cầu build PC.';
  return reply(explanation.aiAvailable ? explanation.text : fallback, { sources, comparison, notice: explanation.error });
}

function validatedPhoto(photo) {
  if (!photo) return;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(photo.mimeType) || typeof photo.data !== 'string' ||
    photo.data.length > 900000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(photo.data)) fail(400, 'Ảnh cần ở định dạng JPEG, PNG hoặc WebP và nhỏ hơn 660 KB sau nén.');
  const bytes = Buffer.from(photo.data, 'base64');
  const signatures = {
    'image/jpeg': bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255,
    'image/png': bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')),
    'image/webp': bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP',
  };
  if (!signatures[photo.mimeType]) fail(400, 'Định dạng ảnh không khớp nội dung tệp.');
  return { mimeType: photo.mimeType, data: photo.data };
}

async function sessionOwner(req, res, next) {
  if (cookies(req).hg_session) {
    try { await new Promise((resolve, reject) => auth(req, res, error => error ? reject(error) : resolve())); }
    catch (error) { if (error.status !== 401) throw error; }
  }
  if (req.user) req.chatOwner = 'user:' + req.user.id;
  else {
    let token = cookies(req).hg_assistant;
    if (!/^[a-f0-9]{64}$/.test(token ?? '')) {
      token = randomBytes(32).toString('hex');
      res.cookie('hg_assistant', token, { httpOnly: true, sameSite: 'lax', secure: webOrigin.startsWith('https:'), maxAge: day });
    }
    req.chatOwner = 'guest:' + token;
  }
  next();
}

export function installAssistant(app) {
  app.get('/assistant', sessionOwner, async (req, res) => {
    const session = await AssistantSession.findOne({ _id: req.chatOwner, expiresAt: { $gt: new Date() } }).lean();
    res.json({ messages: session?.messages ?? [], expiresAt: session?.expiresAt ?? null });
  });
  app.delete('/assistant', sessionOwner, async (req, res) => {
    await AssistantSession.deleteOne({ _id: req.chatOwner });
    res.json({ messages: [] });
  });
  app.post('/assistant', sessionOwner, rateLimit(100), async (req, res) => {
    const message = text(req.body.message, 'Câu hỏi', 2, 1000);
    const photo = validatedPhoto(req.body.photo);
    const now = new Date();
    await AssistantSession.deleteOne({ _id: req.chatOwner, expiresAt: { $lte: now } });
    const session = await AssistantSession.findOneAndUpdate({ _id: req.chatOwner }, {
      $setOnInsert: { expiresAt: new Date(+now + day), needs: {}, messages: [], revision: 0 },
    }, { upsert: true, returnDocument: 'after' }).lean();
    const needs = collectNeeds(message, session.needs);
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableFinished) controller.abort(); });
    const answer = await respond(message, needs, session.messages, photo, controller.signal);
    if (controller.signal.aborted) return;
    const messages = [...session.messages, { role: 'user', text: message, hasPhoto: Boolean(photo) }, answer].slice(-24);
    const saved = await AssistantSession.updateOne({ _id: req.chatOwner, revision: session.revision, expiresAt: { $eq: session.expiresAt, $gt: new Date() } }, {
      $set: { messages, needs }, $inc: { revision: 1 },
    });
    if (!saved.modifiedCount) fail(409, 'Hội thoại đã đổi ở cửa sổ khác. Mở lại Hyper Bot rồi thử tiếp.');
    res.json({ messages, expiresAt: session.expiresAt });
  });
}

export async function legacyChat(message) {
  const needs = collectNeeds(message);
  if (needs.intent === 'desktop') {
    const answer = await respond(message, needs, []);
    return { answer: { provider: 'rules', aiAvailable: false, text: answer.text, ...answer }, sources: [], retrieval: 'pc-builder' };
  }
  const products = await Product.find({ active: true }).lean();
  const cards = retrieveProducts(products, message, needs);
  const ids = new Set(cards.map(card => card.id));
  const sources = products.filter(product => ids.has(String(product._id))).map(publicProduct);
  return { answer: await generateAnswer(message, cards), sources, retrieval: 'mongodb-catalog' };
}
