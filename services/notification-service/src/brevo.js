import { renderEmail } from './render.js';

export async function sendBrevoEmail(event, { apiKey = process.env.BREVO_API_KEY, from = process.env.EMAIL_FROM, fetchImpl = fetch } = {}) {
  if (!apiKey || !from) throw new Error('Configure BREVO_API_KEY and EMAIL_FROM before email delivery.');
  const rendered = renderEmail(event);
  const response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'api-key': apiKey, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ sender: { name: 'HyperGear', email: from },
      to: [{ email: event.payload.email }], subject: rendered.subject, textContent: rendered.text,
      headers: { 'X-HyperGear-Event': event.id }, tags: ['hypergear', event.type] }),
  });
  if (!response.ok) throw new Error('Email provider rejected delivery (' + response.status + ').');
  return (await response.json()).messageId;
}
