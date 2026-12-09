// Test-only Stripe Checkout. Never expose the key or trust browser prices.
const catalog = Object.freeze({
  'Classic Havasu Cap': 2900,
  'Sunset Logo Tee': 2700,
  'Lake Morning Mug': 1800
});
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') { res.setHeader('Allow','POST'); return res.status(405).json({error:'Method not allowed'}); }
  const secret = process.env.STRIPE_SECRET_KEY;
  const host = process.env.VERCEL_URL;
  if (process.env.VERCEL_ENV !== 'preview' || !/^sk_test_[A-Za-z0-9]+$/.test(secret || '') ||
      !/^[a-z0-9-]+\.vercel\.app$/.test(host || '') ||
      !/^whsec_[A-Za-z0-9]+$/.test(process.env.STRIPE_WEBHOOK_SECRET || '')) {
    return res.status(503).json({error:'Test checkout is not configured yet.'});
  }
  const origin = 'https://' + host;
  const allowed = [origin];
  if (/^[a-z0-9-]+\.vercel\.app$/.test(process.env.VERCEL_BRANCH_URL || '')) allowed.push('https://' + process.env.VERCEL_BRANCH_URL);
  if (!allowed.includes(req.headers.origin)) return res.status(403).json({error:'Invalid request origin'});
  let items;
  try { items = req.body?.items; } catch { return res.status(400).json({error:'Invalid JSON'}); }
  if (!Array.isArray(items) || !items.length || items.length > 20) return res.status(400).json({error:'Cart must contain 1–20 items.'});
  const quantities = new Map();
  for (const name of items) {
    if (typeof name !== 'string' || !Object.hasOwn(catalog,name)) return res.status(400).json({error:'Unknown product'});
    quantities.set(name, (quantities.get(name) || 0) + 1);
  }
  const params = new URLSearchParams({
    mode:'payment', 'payment_method_types[0]':'card',
    success_url:origin + '/shop.html?checkout=success',
    cancel_url:origin + '/shop.html?checkout=cancel',
    'shipping_address_collection[allowed_countries][0]':'US',
    'metadata[store]':'go2havasu-preview'
  });
  let i = 0;
  for (const [name, quantity] of quantities) {
    const prefix = 'line_items[' + i++ + ']';
    params.set(prefix+'[price_data][currency]','usd');
    params.set(prefix+'[price_data][unit_amount]',String(catalog[name]));
    params.set(prefix+'[price_data][product_data][name]',name);
    params.set(prefix+'[quantity]',String(quantity));
  }
  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions',{
      method:'POST', headers:{Authorization:'Bearer '+secret,'Content-Type':'application/x-www-form-urlencoded'},
      body:params, signal:AbortSignal.timeout(10000)
    });
    const data = await response.json();
    if (!response.ok || data.livemode !== false || typeof data.url !== 'string' || new URL(data.url).origin !== 'https://checkout.stripe.com') throw new Error('Unexpected Stripe response');
    return res.status(200).json({url:data.url});
  } catch { return res.status(502).json({error:'Unable to start test checkout. Please try again.'}); }
};
