import 'dotenv/config';
import { Product } from '@hypergear/core/models';
import { appBase, auth, admin, rateLimit, start } from '@hypergear/core/http';
import { integer, text, fail } from '@hypergear/core/validation';
import { MIN_PC_BUDGET, MAX_PC_BUDGET } from '@hypergear/core/pc-budget';
import { recommendPc } from './builder.js';
import { generateAnswer } from './gemini.js';
import { installAssistant, legacyChat } from './assistant.js';
import { parseBuildNote } from './build-preferences.js';
const app = appBase('ai-service', { jsonLimit: '960kb' });
installAssistant(app);
app.get('/config', (_req,res)=>res.json({ geminiConfigured: Boolean(process.env.GEMINI_API_KEY), model: process.env.GEMINI_MODEL ?? 'gemini-flash-lite-latest' }));
app.post('/admin/provider-health', auth, admin, rateLimit(5), async (_req,res) => {
  if (!process.env.GEMINI_API_KEY) return res.status(503).json({ configured: false });
  const model=process.env.GEMINI_MODEL??'gemini-flash-lite-latest';
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) return res.status(400).json({message:'Invalid model configuration'});
  try {
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},
      body:JSON.stringify({contents:[{role:'user',parts:[{text:'Reply with OK.'}]}],generationConfig:{maxOutputTokens:16}})});
    const data=await response.json().catch(()=>({}));
    const message=String(data.error?.message??'').replace(/\b(?:AQ\.[A-Za-z0-9_-]+|AIza[A-Za-z0-9_-]+)\b/g,'[redacted]').slice(0,700);
    res.set('Cache-Control','no-store').json({configured:true,model,upstreamStatus:response.status,available:response.ok,
      ...(response.ok?{}:{errorCode:data.error?.status,message})});
  } catch {res.status(503).json({configured:true,available:false,message:'Provider did not respond.'});}
});
app.post('/pc-builder', rateLimit(20), async (req,res)=> {
  const budget = integer(req.body.budget, 'Ngân sách', MIN_PC_BUDGET, MAX_PC_BUDGET), purpose = req.body.purpose ?? 'gaming';
  if (!['gaming','office','creative','workstation'].includes(purpose)) fail(400, 'Mục đích không hợp lệ.');
  const question = req.body.message ? text(req.body.message,'Yêu cầu',1,1000) : '';
  const { preferences, applied, needsClarification } = parseBuildNote(question);
  const result = recommendPc(await Product.find({ active: true, 'specs.role': { $exists: true } }).lean(), budget, purpose, preferences);
  result.parts = result.parts.map(p=>({ ...p, variant: (({ costPrice, ...v })=>v)(p.variant) }));
  const preferenceNotice = needsClarification ? 'Còn yêu cầu chưa thể kiểm chứng tự động. Hỏi Hyper Bot với model, dung lượng hoặc điều kiện cụ thể để làm rõ.' : '';
  const answer = !result.available ? null : question
    ? await generateAnswer(question, { ...result, applied, preferenceNotice })
    : { provider: 'rules', aiAvailable: false, text: 'Cấu hình được chọn theo ngân sách, mục đích, giá và tồn kho catalog.' };
  res.json({ ...result, applied, preferenceNotice, answer });
});
app.post('/chat', rateLimit(30), async (req,res)=> {
  const message = text(req.body.message, 'Câu hỏi', 2, 1000);
  res.json(await legacyChat(message));
});
start(app, Number(process.env.PORT ?? 3005)).catch(error=>{console.error(error.message);process.exit(1);});
