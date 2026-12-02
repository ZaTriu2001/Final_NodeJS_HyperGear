import {test} from 'node:test';import assert from 'node:assert/strict';import {once} from 'node:events';import {createRelay} from '../scripts/gemini-relay.mjs';
test('Oregon provider relay rejects public requests and forwards only authorized model calls',async()=>{
 let calls=0;const secret='relay-test-'.repeat(5);const app=createRelay({apiKey:'server-key',secret,model:'gemini-3.5-flash-lite',fetchImpl:async(url,opts)=>{calls++;assert(url.startsWith('https://generativelanguage.googleapis.com/'));assert.equal(opts.headers['x-goog-api-key'],'server-key');return {status:200,json:async()=>({candidates:[{content:{parts:[{text:'OK'}]}}]})};}});
 const server=app.listen(0,'127.0.0.1');await once(server,'listening');const base='http://127.0.0.1:'+server.address().port;
 try{
  assert.equal((await fetch(base+'/healthz')).status,200);
  assert.equal((await fetch(base+'/generate',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,403);assert.equal(calls,0);
  const headers={'Content-Type':'application/json','x-hypergear-service-key':secret};
  assert.equal((await fetch(base+'/generate',{method:'POST',headers,body:JSON.stringify({model:'unauthorized-model',request:{contents:[]}})})).status,400);assert.equal(calls,0);
  const r=await fetch(base+'/generate',{method:'POST',headers,body:JSON.stringify({model:'gemini-3.5-flash-lite',request:{contents:[{role:'user',parts:[{text:'hello'}]}]}})});assert.equal(r.status,200);assert.equal((await r.json()).candidates[0].content.parts[0].text,'OK');assert.equal(calls,1);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
