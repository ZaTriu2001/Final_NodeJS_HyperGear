import { IntegrationSecret } from '@hypergear/core/models';
import { unseal } from '@hypergear/core/secrets';
import { renderEmail } from './render.js';
let cached;
export async function sendGmailEmail(event, { credentials, fetchImpl = fetch } = {}) {
  if (!credentials) {
    const record=await IntegrationSecret.findById('gmail').select('+value');
    if (!record) throw new Error('Gmail sender is not connected.');
    credentials=unseal(record.value);
  }
  if (credentials.sender?.toLowerCase()!==process.env.MAIL_SENDER_EMAIL?.toLowerCase() || !credentials.refreshToken) throw new Error('Gmail sender does not match configuration.');
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(event.payload.email)) throw new Error('Invalid recipient.');
  // Cache only the short-lived access token; refresh credentials stay encrypted at rest.
  if (!cached || cached.expires<Date.now() || cached.refreshToken!==credentials.refreshToken) {
    const token=await fetchImpl('https://oauth2.googleapis.com/token',{method:'POST',signal:AbortSignal.timeout(15000),
      headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({
        client_id:process.env.GOOGLE_CLIENT_ID,client_secret:process.env.GOOGLE_CLIENT_SECRET,
        refresh_token:credentials.refreshToken,grant_type:'refresh_token'}).toString()});
    if (!token.ok) throw new Error('Gmail authorization needs reconnecting.');
    const data=await token.json();if (!data.access_token) throw new Error('Missing Gmail access token.');
    cached={token:data.access_token,expires:Date.now()+(Number(data.expires_in??3600)-60)*1000,refreshToken:credentials.refreshToken};
  }
  const {subject,text}=renderEmail(event);
  const mime=['From: HyperGear <'+credentials.sender+'>','To: '+event.payload.email,
    'Subject: =?UTF-8?B?'+Buffer.from(subject).toString('base64')+'?=',
    'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',
    Buffer.from(text).toString('base64').match(/.{1,76}/g).join('\r\n')].join('\r\n');
  const response=await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{
    method:'POST',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+cached.token,'Content-Type':'application/json'},
    body:JSON.stringify({raw:Buffer.from(mime).toString('base64url')})});
  if (!response.ok) {cached=null;throw new Error('Gmail delivery failed ('+response.status+').');}
  return (await response.json()).id;
}
