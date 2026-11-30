import 'dotenv/config';
import { Product } from '@hypergear/core/models';
import { appBase, rateLimit, start } from '@hypergear/core/http';
import { integer, text, fail } from '@hypergear/core/validation';
import { buildPc } from './builder.js';
import { generateAnswer } from './gemini.js';
import { installAssistant, legacyChat } from './assistant.js';
const app = appBase('ai-service', { jsonLimit: '960kb' });
installAssistant(app);
app.get('/config', (_req,res)=>res.json({ geminiConfigured: Boolean(process.env.GEMINI_API_KEY), model: process.env.GEMINI_MODEL ?? 'gemini-flash-lite-latest' }));
app.post('/pc-builder', rateLimit(20), async (req,res)=> {
  const budget = integer(req.body.budget, 'Ngân sách', 1000000, 300000000), purpose = req.body.purpose ?? 'gaming';
  if (!['gaming','office','creative'].includes(purpose)) fail(400, 'Mục đích không hợp lệ.');
  const result = buildPc(await Product.find({ active: true, 'specs.role': { $exists: true } }).lean(), budget, purpose);
  result.parts = result.parts.map(p=>({ ...p, variant: (({ costPrice, ...v })=>v)(p.variant) }));
  const question = req.body.message ? text(req.body.message,'Yêu cầu',1,1000) : 'Giải thích ngắn vì sao bộ PC này phù hợp nhu cầu ' + purpose + ' và ngân sách.';
  res.json({ ...result, answer: result.available ? await generateAnswer(question, result) : null });
});
app.post('/chat', rateLimit(30), async (req,res)=> {
  const message = text(req.body.message, 'Câu hỏi', 2, 1000);
  res.json(await legacyChat(message));
});
start(app, Number(process.env.PORT ?? 3005)).catch(error=>{console.error(error.message);process.exit(1);});
