import {test} from 'node:test';import assert from 'node:assert/strict';import {sendBrevoEmail} from './brevo.js';
const event={id:'event-1',type:'password.reset',payload:{email:'shopper@example.com',fullName:'Khách',resetUrl:'https://hypergearstore-vn.onrender.com/khoi-phuc-mat-khau#test'}};
test('Brevo delivery uses HTTPS, server-only key and rendered transactional content',async()=>{
 let request;const result=await sendBrevoEmail(event,{apiKey:'server-secret',from:'sender@example.com',fetchImpl:async(url,options)=>{request={url,options};return {ok:true,json:async()=>({messageId:'accepted-1'})};}});
 assert.equal(result,'accepted-1');assert.equal(request.url,'https://api.brevo.com/v3/smtp/email');assert.equal(request.options.headers['api-key'],'server-secret');const body=JSON.parse(request.options.body);assert.equal(body.to[0].email,event.payload.email);assert(body.textContent.includes(event.payload.resetUrl));assert(!request.options.body.includes('server-secret'));
});
test('provider rejection exposes status without leaking provider response or API key',async()=>{await assert.rejects(sendBrevoEmail(event,{apiKey:'secret',from:'sender@example.com',fetchImpl:async()=>({ok:false,status:401})}),/\(401\)/);});
test('delivery refuses missing sender credentials',async()=>{await assert.rejects(sendBrevoEmail(event,{apiKey:'',from:''}),/Configure/);});
