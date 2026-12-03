import { randomBytes } from 'node:crypto';
import { AssistantSession, Product, publicProduct } from '@hypergear/core/models';
import { auth, cookies, rateLimit, webOrigin } from '@hypergear/core/http';
import { fail, normalize, text } from '@hypergear/core/validation';
import { buildPc, recommendPc } from './builder.js';
import { parsePcBudget, validPcBudget } from '@hypergear/core/pc-budget';
import { generateAnswer } from './gemini.js';
import { cartContext, explainCart, isCartQuestion, personalSiteAnswer, siteContext } from './site-context.js';
import { parseBuildNote } from './build-preferences.js';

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
  const budget = parsePcBudget(input);
  if (budget !== undefined) needs.budget = budget;
  if (/\b(workstation|may tram|threadripper)\b/.test(input)) needs.workstation = true;
  if (/\b(?:chuyen sang|doi sang|lam lai)\b.*\b(?:pc gaming|pc pho thong|thung pc choi game)\b/.test(input)) delete needs.workstation;
  if (needs.workstation) needs.intent = 'desktop';
  if (/\b(chi thung|chi tinh thung|thung pc|thung may|khong kem man|khong gom man)\b/.test(input)) needs.scope = 'tower';
  if (/\b(gom|kem|ca|bao gom)\s+(ca\s+)?(man hinh|phu kien)\b/.test(input) && !/\bkhong (?:kem|gom)\b/.test(input)) needs.scope = 'peripherals';
  if (/\b(game|gaming|choi game|esport)\b/.test(input)) needs.gaming = true;
  if (/\b(ai|agent|llm|ollama|cloud)\b/.test(input)) needs.ai = true;
  const local = /\b(local|chay tren may|chay truc tiep|ollama)\b/.test(input) &&
    !/\b(khong|khong can|khong muon|khong dung)\s+(?:chay\s+)?(?:ai\s+)?(?:local|tren may|ollama)\b/.test(input);
  const cloud = /\b(cloud|api|qua mang)\b/.test(input);
  if (local || cloud) needs.aiMode = local && cloud ? 'hybrid' : local ? 'local' : 'cloud';
  if (/\b(ca hai|ket hop)\b/.test(input) && needs.ai) needs.aiMode = 'hybrid';
  if (needs.aiMode === 'cloud') delete needs.minVram;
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
  if (/\b(build moi toan bo|bo linh kien da co|khong giu linh kien)\b/.test(input)) {
    delete needs.ownedPart;
    delete needs.keep;
  }
  if (/\b(gia dinh|bo qua)\b/.test(input) && !needs.display && needs.gaming) needs.display = 'chưa xác định';
  return needs;
}

export function questionsFor(needs) {
  const questions = [];
  if (!validPcBudget(needs.budget)) questions.push({ label: 'Ngân sách tối đa của bạn là bao nhiêu (1 đồng đến 10 tỷ đồng)?', choices: [] });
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
  return { id: String(product._id), slug: product.slug, name: product.name, brand: product.brand, category: product.category, price: variant?.price, stock: variant?.stock ?? 0, sku: variant?.sku, description: product.shortDescription, specifications: product.description?.slice(1, 10), specs: product.specs, observedAt: product.marketObservedAt };
}

const gpuModels = message => [...clean(message).matchAll(/\b(rtx(?:\s+pro)?|gtx|rx)\s*[- ]?(\d{3,4})(?:\s*(ti|super)(?:\s*(super))?)?\b/g)]
  .map(([,family, number, tier, extra]) => [family, number, tier, extra].filter(Boolean).join(' ').replace(/\s+/g, ' '));

export function retrieveProducts(products, message, needs) {
  const stop = new Set(['cho', 'toi', 'voi', 'mua', 'nen', 'mot', 'nhu', 'the', 'nao', 'sanh', 'giua', 'nhieu', 'trieu', 'gia', 'muon', 'giup', 'hang', 'may', 'tinh', 'voi', 'nay']);
  const words = [...new Set(clean(message).split(/[^a-z0-9]+/).filter(word => word.length > 2 && !stop.has(word) && (!/^\d+$/.test(word) || /^\d{4}$/.test(word))))];
  const models = [...new Set(gpuModels(message))];
  const capacities = [...new Set([...clean(message).matchAll(/\b(6|8|12|16|24|32|48|96)\s*gb\b/g)].map(match => Number(match[1])))];
  const eligible = products.filter(p => needs.intent !== 'laptop' || p.category === 'Laptop')
    .filter(p => !needs.budget || bestVariant(p)?.price <= needs.budget);
  if (models.length) {
    return models.flatMap(model => {
      const matches = eligible.filter(p => (needs.intent === 'laptop' || p.category === 'GPU') && gpuModels(p.name).includes(model));
      matches.sort((a,b) => (bestVariant(a)?.price ?? Infinity) - (bestVariant(b)?.price ?? Infinity));
      if (models.length === 1 && capacities.length) {
        return capacities.flatMap(capacity => {
          const matched = matches.find(product => product.specs?.vramGb === capacity || new RegExp('\\b' + capacity + '\\s*gb\\b', 'i').test(product.name));
          return matched ? [catalogCard(matched)] : [];
        });
      }
      return matches[0] ? [catalogCard(matches[0])] : [];
    }).slice(0, 6);
  }
  return eligible
    .map(product => {
      const name = clean(product.name + ' ' + product.brand);
      const details = clean(product.category + ' ' + product.shortDescription);
      return { product, score: words.reduce((score, word) => score + (name.includes(word) ? 4 : details.includes(word) ? 1 : 0), 0) };
    })
    .filter(({ score }) => score > 0 || needs.intent === 'laptop')
    .sort((a, b) => b.score - a.score || (b.product.sold ?? 0) - (a.product.sold ?? 0))
    .slice(0, 6).map(({ product }) => catalogCard(product));
}

export function requestMode(message, previous, photo) {
  const input = clean(message);
  if (isCartQuestion(message)) return 'cart';
  if (/\b(so sanh|khac nhau|hay la)\b/.test(input) && gpuModels(input).length > 1) return 'compare';
  if (/\bso sanh\b/.test(input)) return 'compare';
  if (photo || /\b(la gi|de lam gi|co tac dung gi|co phai|giai thich|vi sao|tai sao)\b/.test(input)) return 'knowledge';
  if (/\blaptop\b/.test(input) && !/\b(build|rap)\b.*\bpc\b/.test(input)) return 'laptop';
  if (/\b(build|rap|nang cap|chon cau hinh|tu van)\b.*\b(pc|thung|desktop|may ban|cau hinh)\b/.test(input)) return 'desktop';
  if (/\b(workstation|may tram|threadripper)\b/.test(input)) return 'desktop';
  const parsed = previous.intent === 'desktop' ? parseBuildNote(message) : null;
  if (parsed && (parsed.preferences.multipleGpu || parsePcBudget(input) !== undefined || /\b(trieu|ngan sach|chi tinh|full hd|1080p|2k|4k|qhd|cloud|local|vram|giu|bo qua|chua biet|khong ro|can bang|uu tien|gom man hinh|ca hai|build moi|bo linh kien)\b/.test(input) || /\d\s*tr\b/.test(input) || parsed.applied.length)) return 'desktop';
  if (previous.intent === 'laptop' && /\b(trieu|ngan sach|uu tien)\b/.test(input)) return 'laptop';
  return 'general';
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
  const preferences = { ...needs.buildPreferences, minRam: needs.minRam ?? needs.buildPreferences?.minRam, minVram: needs.minVram ?? needs.buildPreferences?.minVram };
  const used = new Set();
  const ordered = needs.workstation ? [['workstation', 'Máy trạm']] : [...profiles].sort(([a], [b]) => Number(b === needs.priority) - Number(a === needs.priority));
  return ordered.flatMap(([profile, label]) => {
    const build = buildPc(candidates, needs.budget, profile, preferences);
    if (!build.available) return [];
    const key = build.parts.map(part => part.variant.sku + ':' + part.quantity).join('|');
    if (used.has(key)) return [];
    used.add(key);
    return [{
      label, total: build.total, remaining: build.remaining, warning: build.warning + (build.parts.some(part => part.specs.role === 'cooler') ? '' : ' Bộ này dùng tản nhiệt kèm CPU.'),
      parts: build.parts.map(part => ({ id: part.id, slug: part.slug, name: part.name, sku: part.variant.sku, price: part.variant.price, quantity: part.quantity, role: part.specs.role })),
    }];
  });
}

async function respond(message, needs, history, photo, signal, mode, context = {}) {
  const accountAction = requestedAccountAction(message);
  if (accountAction) return reply(context.user
    ? (accountAction === 'password' ? 'Mở biểu mẫu bảo mật bên dưới để đổi mật khẩu. Không nhập mật khẩu vào tin nhắn. Sau khi đổi, bạn cần đăng nhập lại.' : 'Kiểm tra và chỉnh sửa thông tin bên dưới, sau đó xác nhận lưu hồ sơ của bạn.')
    : 'Bạn cần đăng nhập để thay đổi thông tin tài khoản.', {
    accountAction: context.user ? accountAction : undefined, privateContext: true,
    ...(accountAction === 'password' && context.user && { siteLinks: [{ label: 'Khôi phục mật khẩu qua email', path: '/quen-mat-khau' }] }),
    ...(!context.user && { siteLinks: [{ label: 'Đăng nhập', path: '/dang-nhap' }] }),
  });
  if (mode === 'cart') {
    const cart = await cartContext(context.user, context.guestCart);
    const compatibility = /\b(tuong thich|lap|ghep|linh kien nay|hop voi nhau|cau hinh)\b/.test(clean(message));
    return reply(explainCart(cart, compatibility), {
      siteLinks: [{ label: 'Xem giỏ hàng', path: '/gio-hang' }], privateContext: true,
    });
  }
  const personal = await personalSiteAnswer(message, context.user);
  if (personal) return reply(personal, { siteLinks: siteContext(message), privateContext: true });
  if (mode === 'desktop') {
    const questions = questionsFor(needs);
    const summary = [needs.workstation ? 'máy trạm' : 'thùng PC', needs.budget ? 'ngân sách ' + money(needs.budget) : '', needs.gaming ? 'gaming' : '', needs.ai ? 'AI Agent' : ''].filter(Boolean).join(', ');
    const clarify = () => reply('Mình đã ghi nhận ' + summary + '. Cho mình thêm vài thông tin để chọn đúng linh kiện.', { questions });
    if (!validPcBudget(needs.budget)) return clarify();
    if (needs.scope === 'peripherals') return reply('Mình cần phần ngân sách tối đa dành riêng cho thùng máy để chừa tiền màn hình và phụ kiện. Ví dụ: “Chỉ tính thùng máy 22 triệu”.');
    if (needs.ownedPart) return reply('Mình đã ghi nhận bạn có linh kiện muốn tận dụng. Cần kiểm tra mã model, kích thước và thông số linh kiện đó trước khi báo giá phần còn thiếu. Hiện mình chưa thể xác minh bộ linh kiện ngoài catalog.');
    const products = await Product.find({ active: true, 'specs.role': { $exists: true } }).lean();
    const purpose = needs.workstation ? 'workstation' : needs.priority ?? (needs.gaming ? 'gaming' : 'balanced');
    const preferences = { ...needs.buildPreferences, minRam: needs.minRam ?? needs.buildPreferences?.minRam,
      minVram: needs.minVram ?? needs.buildPreferences?.minVram };
    const plans = questions.length ? [] : plansFor(products, needs, history.findLast(row => row.plans?.length)?.plans);
    if (!plans.length) {
      if (needs.keep?.length) return questions.length ? clarify() : reply('Chưa có cấu hình hợp lệ khi giữ các linh kiện đã chọn.');
      const result = recommendPc(products, needs.budget, purpose, preferences);
      if (result.available) return questions.length ? clarify() : reply('Mình chưa tìm được phương án phù hợp để báo giá. Hãy cho mình thêm yêu cầu về cấu hình.');
      return reply(result.message, { alternative: result.alternative, singles: result.singles, questions: questions.slice(0, 1) });
    }
    const explanation = await generateAnswer(message, { needs, plans }, { signal, photo });
    return reply('Tìm được ' + plans.length + ' phương án khác nhau trong ' + money(needs.budget) + '. Giá dưới đây chỉ tính thùng máy.', {
      plans, detail: explanation.aiAvailable ? explanation.text : null, notice: explanation.error,
    });
  }
  const current = collectNeeds(message);
  const viewed = typeof context.productSlug === 'string' && /\b(san pham nay|mau nay|linh kien nay|mon nay|card nay)\b/.test(clean(message))
    ? await Product.findOne({ active: true, slug: context.productSlug }).lean() : null;
  const help = photo ? [] : siteContext(message);
  if (help.length && !viewed) return reply(help.map(entry => entry.text).join('\n\n'), { siteLinks: help });
  const products = viewed ? [] : await Product.find({ active: true }).lean();
  const sources = viewed ? [catalogCard(viewed)] : retrieveProducts(products, message, mode === 'laptop' ? { ...needs, intent: 'laptop' } : { ...current, intent: /\blaptop\b/.test(clean(message)) ? 'laptop' : undefined });
  const comparison = mode === 'compare' && sources.length >= 2 ? sources.slice(0, 3) : [];
  const explanation = await generateAnswer(message, sources, {
    history: history.filter(row => !row.privateContext).slice(-8).map(({ role, text }) => ({ role, text })),
    photo, signal,
  });
  const fallback = photo ? 'Gemini chưa phản hồi nên mình chưa phân tích được ảnh. Bạn có thể gửi lại ảnh hoặc nhập model bằng chữ.' :
    sources.length ? 'Mình tìm thấy các sản phẩm dưới đây trong catalog. Bạn có thể mở từng sản phẩm để kiểm tra chi tiết.' :
      'Mình chưa tìm thấy sản phẩm phù hợp trong catalog. Bạn có thể cung cấp tên model, ngân sách hoặc nhu cầu build PC.';
  return reply(explanation.aiAvailable ? explanation.text : fallback, { sources, comparison, notice: explanation.error });
}

// Account operations use first-party authenticated APIs. Never send credentials to the model.
export function requestedAccountAction(message) {
  const value = clean(message);
  if (/\b(mat khau|password)\b/.test(value)) return 'password';
  if (/\b(doi|sua|cap nhat|thay doi|dat lai)\b/.test(value)) {
    if (/\b(mat khau|password)\b/.test(value)) return 'password';
    if (/\b(ho so|thong tin|ho ten|ten|so dien thoai|sdt)\b/.test(value)) return 'profile';
  }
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
    const accountAction = requestedAccountAction(message);
    const photo = accountAction ? undefined : validatedPhoto(req.body.photo);
    const now = new Date();
    await AssistantSession.deleteOne({ _id: req.chatOwner, expiresAt: { $lte: now } });
    const session = await AssistantSession.findOneAndUpdate({ _id: req.chatOwner }, {
      $setOnInsert: { expiresAt: new Date(+now + day), needs: {}, messages: [], revision: 0 },
    }, { upsert: true, returnDocument: 'after' }).lean();
    const mode = requestMode(message, session.needs, photo);
    const needs = ['laptop', 'desktop'].includes(mode)
      ? { ...collectNeeds(message, session.needs.intent === mode ? session.needs : {}), intent: mode }
      : session.needs;
    if (mode === 'desktop') {
      needs.buildPreferences = { ...needs.buildPreferences, ...parseBuildNote(message).preferences };
      if (needs.aiMode === 'cloud' && !needs.minVram) delete needs.buildPreferences.minVram;
    }
    const controller = new AbortController();
    res.once('close', () => { if (!res.writableFinished) controller.abort(); });
    const answer = await respond(message, needs, session.messages, photo, controller.signal, mode, {
      user: req.user, guestCart: req.body.cart, productSlug: req.body.productSlug,
    });
    if (controller.signal.aborted) return;
    const safeMessage = accountAction ? (accountAction === 'password' ? 'Yêu cầu đổi mật khẩu bằng biểu mẫu bảo mật.' : 'Yêu cầu cập nhật hồ sơ tài khoản.') : message;
    const messages = [...session.messages, { role: 'user', text: safeMessage, hasPhoto: Boolean(photo), privateContext: Boolean(answer.privateContext) }, answer].slice(-24);
    const saved = await AssistantSession.updateOne({ _id: req.chatOwner, revision: session.revision, expiresAt: { $eq: session.expiresAt, $gt: new Date() } }, {
      $set: { messages, needs }, $inc: { revision: 1 },
    });
    if (!saved.modifiedCount) fail(409, 'Hội thoại đã đổi ở cửa sổ khác. Mở lại Hyper Bot rồi thử tiếp.');
    res.json({ messages, expiresAt: session.expiresAt });
  });
}

export async function legacyChat(message) {
  const needs = collectNeeds(message);
  if (requestMode(message, {}) === 'desktop') {
    const answer = await respond(message, needs, [], undefined, undefined, 'desktop');
    return { answer: { provider: 'rules', aiAvailable: false, text: answer.text, ...answer }, sources: [], retrieval: 'pc-builder' };
  }
  const products = await Product.find({ active: true }).lean();
  const cards = retrieveProducts(products, message, needs);
  const ids = new Set(cards.map(card => card.id));
  const sources = products.filter(product => ids.has(String(product._id))).map(publicProduct);
  return { answer: await generateAnswer(message, cards), sources, retrieval: 'mongodb-catalog' };
}
