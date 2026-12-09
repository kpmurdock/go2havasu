const {createHmac,timingSafeEqual} = require('node:crypto');
// Do not access req.body: Stripe signs the original bytes, not parsed JSON.
module.exports = async function handler(req,res) {
  res.setHeader('Cache-Control','no-store');
  if(req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).json({error:'Method not allowed'}); }
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if(process.env.VERCEL_ENV !== 'preview' || !/^whsec_[A-Za-z0-9]+$/.test(secret || '')) return res.status(503).json({error:'Webhook not configured'});
  const header = req.headers['stripe-signature'];
  if(typeof header !== 'string' || header.length > 4096) return res.status(400).json({error:'Missing or invalid signature'});
  const parts = header.split(',').map(x => x.trim().split('='));
  const timestamps = parts.filter(x => x[0] === 't');
  const t = timestamps[0]?.[1];
  if(timestamps.length !== 1 || !/^\d{1,12}$/.test(t || '') || Math.abs(Date.now()/1000 - Number(t)) > 300) return res.status(400).json({error:'Invalid timestamp'});
  const chunks = []; let size = 0;
  try {
    for await(const chunk of req) {
      const bytes = Buffer.from(chunk); size += bytes.length;
      if(size > 1024*1024) return res.status(413).json({error:'Payload too large'});
      chunks.push(bytes);
    }
  } catch { return res.status(400).json({error:'Invalid body'}); }
  const raw = Buffer.concat(chunks);
  const expected = createHmac('sha256',secret).update(t+'.').update(raw).digest();
  const valid = parts.some(([key,value]) => key === 'v1' && /^[a-f0-9]{64}$/i.test(value || '') && timingSafeEqual(expected,Buffer.from(value,'hex')));
  if(!valid) return res.status(400).json({error:'Invalid signature'});
  let event;
  try { event = JSON.parse(raw.toString('utf8')); } catch { return res.status(400).json({error:'Invalid JSON'}); }
  if(event?.livemode !== false) return res.status(400).json({error:'Test events only'});
  const session = event.data?.object;
  if(['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type) &&
      session?.metadata?.store === 'go2havasu-preview' && session.livemode === false && session.payment_status === 'paid') {
    // Acknowledge only: no shipping, emails or inventory writes in this preview.
    // Repeated delivery has no side effects. Stripe Dashboard is the test order record.
    console.info('Verified paid test checkout', {eventId:event.id,sessionId:session.id});
  }
  return res.status(200).json({received:true});
};
