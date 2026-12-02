export function providerConfigured() {
  return Boolean((process.env.GEMINI_RELAY_URL&&process.env.GEMINI_RELAY_SECRET)||process.env.GEMINI_API_KEY);
}
export async function providerRequest(payload,{signal}={}) {
  const model=process.env.GEMINI_MODEL??'gemini-flash-lite-latest';
  if(!/^[a-zA-Z0-9._-]+$/.test(model))throw new Error('Invalid model');
  const timeout=AbortSignal.timeout(process.env.GEMINI_RELAY_URL?85000:35000),abort=signal?AbortSignal.any([timeout,signal]):timeout;
  if(process.env.GEMINI_RELAY_URL&&process.env.GEMINI_RELAY_SECRET){
    const url=new URL(process.env.GEMINI_RELAY_URL);
    if(url.protocol!=='https:'||url.username||url.password)throw new Error('Invalid relay origin');
    return fetch(new URL('/generate',url),{method:'POST',signal:abort,
      headers:{'Content-Type':'application/json','x-hypergear-service-key':process.env.GEMINI_RELAY_SECRET},
      body:JSON.stringify({model,request:payload})});
  }
  return fetch('https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent',{
    method:'POST',signal:abort,headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},body:JSON.stringify(payload)});
}
