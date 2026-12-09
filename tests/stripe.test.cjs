const test=require('node:test'), assert=require('node:assert/strict');
const {Readable}=require('node:stream'), {createHmac}=require('node:crypto');
const checkout=require('../api/checkout'), webhook=require('../api/stripe-webhook');
Object.assign(process.env,{VERCEL_ENV:'preview',VERCEL_URL:'example.vercel.app',STRIPE_SECRET_KEY:'sk_test_fake',STRIPE_WEBHOOK_SECRET:'whsec_fake'});
function res(){return {statusCode:0, setHeader(){},status(n){this.statusCode=n;return this},json(data){this.data=data;return this}}}
const request=(items)=>({method:'POST',headers:{origin:'https://example.vercel.app'},body:{items}});
test('server owns prices and quantities; secure checkout URL',async()=>{
 const old=global.fetch; global.fetch=async(url,opts)=>{assert.equal(url,'https://api.stripe.com/v1/checkout/sessions');assert.equal(opts.body.get('line_items[0][price_data][unit_amount]'),'2900');assert.equal(opts.body.get('line_items[0][quantity]'),'2');assert.equal(opts.body.get('success_url'),'https://example.vercel.app/shop.html?checkout=success');return {ok:true,json:async()=>({livemode:false,url:'https://checkout.stripe.com/c/pay/test'})}};
 try{const r=res();await checkout(request(['Classic Havasu Cap','Classic Havasu Cap']),r);assert.equal(r.statusCode,200)}finally{global.fetch=old}
});
test('unknown, empty and oversized cart rejected; cross-origin rejected',async()=>{
 for(const items of [['constructor'],[],Array(21).fill('Classic Havasu Cap')]){const r=res();await checkout(request(items),r);assert.equal(r.statusCode,400)}
 const r=res();await checkout({...request(['Classic Havasu Cap']),headers:{origin:'https://evil.example'}},r);assert.equal(r.statusCode,403)
});
test('production and live keys refused',async()=>{
 process.env.VERCEL_ENV='production';let r=res();await checkout(request(['Classic Havasu Cap']),r);assert.equal(r.statusCode,503);process.env.VERCEL_ENV='preview';
 process.env.STRIPE_SECRET_KEY='sk_live_fake';r=res();await checkout(request(['Classic Havasu Cap']),r);assert.equal(r.statusCode,503);process.env.STRIPE_SECRET_KEY='sk_test_fake';
});
const event={id:'evt_test',livemode:false,type:'checkout.session.completed',data:{object:{id:'cs_test',livemode:false,payment_status:'paid',metadata:{store:'go2havasu-preview'}}}};
async function deliver(event,{tamper=false,stale=false,missing=false}={}){
 const raw=JSON.stringify(event), t=Math.floor(Date.now()/1000)-(stale?400:0);
 const sig=createHmac('sha256',process.env.STRIPE_WEBHOOK_SECRET).update(t+'.'+raw).digest('hex');
 const req=Readable.from([raw+(tamper?' ':'')]);req.method='POST';req.headers=missing?{}:{'stripe-signature':'t='+t+',v1='+sig};const r=res();await webhook(req,r);return r.statusCode;
}
test('valid paid event and repeated delivery acknowledged',async()=>{assert.equal(await deliver(event),200);assert.equal(await deliver(event),200)});
test('changed bytes, old timestamps, missing signature and live events rejected',async()=>{
 assert.equal(await deliver(event,{tamper:true}),400);assert.equal(await deliver(event,{stale:true}),400);assert.equal(await deliver(event,{missing:true}),400);assert.equal(await deliver({...event,livemode:true}),400);
});
