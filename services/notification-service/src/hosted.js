import 'dotenv/config';
import mongoose from 'mongoose';
import { setTimeout as delay } from 'node:timers/promises';
import { Outbox, EmailDelivery, IntegrationSecret, initModels } from '@hypergear/core/models';
import { sendBrevoEmail } from './brevo.js';
import { sendGmailEmail } from './gmail.js';

const since = new Date(process.env.EMAIL_DELIVERY_START_AT);
const gmail = process.env.MAIL_PROVIDER === 'gmail';
if (!Number.isFinite(+since) || (gmail ? !process.env.MAIL_SENDER_EMAIL : (!process.env.BREVO_API_KEY || !process.env.EMAIL_FROM))) {
  throw new Error('Hosted mail requires BREVO_API_KEY, EMAIL_FROM and EMAIL_DELIVERY_START_AT.');
}
await mongoose.connect(process.env.MONGODB_URI);
await initModels();
console.log('Hosted email worker ready');
while (true) {
  try {
    if (gmail && !await IntegrationSecret.exists({ _id: 'gmail' })) { await delay(5000); continue; }
    const events = await Outbox.find({ publishedAt: null, createdAt: { $gte: since } }).sort({ createdAt: 1 }).limit(20);
    for (const event of events) {
      await EmailDelivery.updateOne({ _id: event.id }, { $setOnInsert: { status: 'pending', attempts: 0 } }, { upsert: true });
      const delivery = await EmailDelivery.findOneAndUpdate({ _id: event.id, status: 'pending',
        $or: [{ lockedUntil: { $exists: false } }, { lockedUntil: { $lt: new Date() } }] },
      { $set: { lockedUntil: new Date(Date.now() + 120000) }, $inc: { attempts: 1 } }, { returnDocument: 'after' });
      if (!delivery) {
        if ((await EmailDelivery.findById(event.id))?.status === 'sent') {
          await Outbox.updateOne({ _id: event.id }, { $set: { publishedAt: new Date() }, $unset: { payload: 1 } });
        }
        continue;
      }
      try {
        if (event.type === 'password.reset' && Date.now() - +event.createdAt > 15 * 60000) {
          await EmailDelivery.updateOne({ _id: event.id }, { $set: { status: 'failed', error: 'Expired password reset' }, $unset: { lockedUntil: 1 } });
          continue;
        }
        await (gmail ? sendGmailEmail : sendBrevoEmail)({ id: event.id, type: event.type, payload: event.payload });
        await EmailDelivery.updateOne({ _id: event.id }, { $set: { status: 'sent', sentAt: new Date() }, $unset: { lockedUntil: 1, error: 1 } });
        await Outbox.updateOne({ _id: event.id }, { $set: { publishedAt: new Date() }, $unset: { payload: 1 } });
      } catch {
        await EmailDelivery.updateOne({ _id: event.id }, { $set: { status: delivery.attempts >= 5 ? 'failed' : 'pending',
          error: 'Email delivery failed', lockedUntil: new Date(Date.now() + 30000) } });
      }
    }
  } catch { console.error('Hosted email worker will retry database connection.'); }
  await delay(5000);
}
