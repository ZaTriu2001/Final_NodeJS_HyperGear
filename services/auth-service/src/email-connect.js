import { Router } from 'express';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import { IntegrationSecret } from '@hypergear/core/models';
import { auth, admin, cookies, webOrigin, rateLimit } from '@hypergear/core/http';
import { seal } from '@hypergear/core/secrets';

export const emailConnect = Router();
emailConnect.use(auth, admin);
const callback = webOrigin + '/api/auth/email/callback';
const oauth = () => new OAuth2Client(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, callback);
emailConnect.get('/start', rateLimit(10), async (req, res) => {
  if (!process.env.MAIL_SENDER_EMAIL || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return res.status(503).send('Chưa cấu hình người gửi email.');
  const client=oauth(), state=randomBytes(32).toString('hex'), nonce=randomBytes(32).toString('hex');
  const {codeVerifier,codeChallenge}=await client.generateCodeVerifierAsync();
  res.cookie('hg_mail_oauth',Buffer.from(JSON.stringify({state,nonce,codeVerifier,owner:req.user.id})).toString('base64url'),
    {httpOnly:true,sameSite:'lax',secure:webOrigin.startsWith('https:'),maxAge:600000,path:'/api/auth/email'});
  res.redirect(client.generateAuthUrl({scope:['openid','email','https://www.googleapis.com/auth/gmail.send'],
    state,nonce,code_challenge:codeChallenge,code_challenge_method:'S256',access_type:'offline',prompt:'consent',
    login_hint:process.env.MAIL_SENDER_EMAIL}));
});
emailConnect.get('/callback', async (req,res) => {
  try {
    const saved=JSON.parse(Buffer.from(cookies(req).hg_mail_oauth??'','base64url').toString());
    res.clearCookie('hg_mail_oauth',{path:'/api/auth/email'});
    const state=String(req.query.state??'');
    if (saved.owner!==req.user.id||state.length!==saved.state.length||!timingSafeEqual(Buffer.from(state),Buffer.from(saved.state))||!req.query.code) throw Error();
    const client=oauth(),{tokens}=await client.getToken({code:String(req.query.code),codeVerifier:saved.codeVerifier});
    const profile=(await client.verifyIdToken({idToken:tokens.id_token,audience:process.env.GOOGLE_CLIENT_ID})).getPayload();
    if (!profile.email_verified||profile.nonce!==saved.nonce||profile.email?.toLowerCase()!==process.env.MAIL_SENDER_EMAIL.toLowerCase()||!tokens.refresh_token||!tokens.scope?.split(' ').includes('https://www.googleapis.com/auth/gmail.send')) throw Error();
    await IntegrationSecret.updateOne({_id:'gmail'},{$set:{value:seal({refreshToken:tokens.refresh_token,sender:profile.email})}},{upsert:true});
    res.set('Cache-Control','no-store').type('html').send('<!doctype html><html lang="vi"><meta charset="utf-8"><title>HyperGear email</title><h1>Đã kết nối email HyperGear</h1><p>Thông tin ủy quyền đã được mã hóa và lưu trên máy chủ. Có thể đóng trang này và trở lại website.</p><a href="/admin">Về trang quản trị</a></html>');
  } catch {res.status(400).send('Chưa kết nối được email. Kiểm tra người gửi, quyền gmail.send và thử kết nối lại từ tài khoản admin.');}
});
