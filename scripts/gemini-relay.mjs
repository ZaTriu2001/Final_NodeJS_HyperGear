import express from 'express';
import helmet from 'helmet';
import { timingSafeEqual } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function createRelay({ apiKey, secret, model='gemini-3.5-flash-lite', fetchImpl=fetch, probeOnStart=false }) {
  if (!apiKey || !secret || secret.length<32) throw new Error('Configure Gemini key and a strong relay secret.');
  const app=express();app.disable('x-powered-by');app.use(helmet());
  let providerReady=null,upstreamStatus=null;
  app.get('/healthz',(_req,res)=>res.json({status:'ok',service:'hypergear-ai-provider',providerReady,upstreamStatus}));
  if(probeOnStart){
    fetchImpl('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
      method:'POST',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},
      body:JSON.stringify({contents:[{role:'user',parts:[{text:'Reply with OK.'}]}],generationConfig:{maxOutputTokens:16}})})
      .then(response=>{upstreamStatus=response.status;providerReady=response.ok;console.log('Gemini startup probe HTTP '+response.status);})
      .catch(()=>{providerReady=false;console.error('Gemini startup probe did not respond.');});
  }
  app.post('/generate',(req,res,next)=>{
    const provided=Buffer.from(req.get('x-hypergear-service-key')??''),expected=Buffer.from(secret);
    if(provided.length!==expected.length||!timingSafeEqual(provided,expected))return res.status(403).json({message:'Forbidden'});
    next();
  },express.json({limit:'960kb'}),async(req,res)=>{
    if(req.body.model!==model||!req.body.request||!Array.isArray(req.body.request.contents))return res.status(400).json({message:'Invalid provider request'});
    try{
      const response=await fetchImpl('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
        method:'POST',signal:AbortSignal.timeout(25000),headers:{'Content-Type':'application/json','x-goog-api-key':apiKey},body:JSON.stringify(req.body.request)});
      const data=await response.json();res.set('Cache-Control','no-store').status(response.status).json(data);
    }catch{res.status(503).json({error:{status:'UNAVAILABLE',message:'AI provider did not respond.'}});}
  });
  app.use((_req,res)=>res.status(404).json({message:'Not found'}));
  app.use((error,_req,res,_next)=>res.status(error.status===413?413:400).json({message:'Invalid request body'}));
  return app;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  createRelay({apiKey:process.env.GEMINI_API_KEY,secret:process.env.GEMINI_RELAY_SECRET,model:process.env.GEMINI_MODEL,probeOnStart:true})
    .listen(Number(process.env.PORT??10000),'0.0.0.0',()=>console.log('HyperGear AI provider ready'));
}
