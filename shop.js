(() => {
  const inputs = [...document.querySelectorAll('[data-product]')];
  const button = document.getElementById('checkout'), clear = document.getElementById('clear');
  const message = document.getElementById('message'), total = document.getElementById('cart-total');
  let busy = false;
  const key = 'go2havasu-test-cart';
  try { const saved = JSON.parse(sessionStorage.getItem(key) || '{}'); inputs.forEach(i => { i.value = String(saved[i.dataset.product] || 0); }); } catch {}
  function cart() {
    let count=0, sum=0, valid=true; const items=[];
    for(const input of inputs) {
      const n=Number(input.value);
      if(!Number.isInteger(n)||n<0||n>20||input.value==='') { valid=false; continue; }
      count+=n; sum+=n*Number(input.dataset.price);
      for(let j=0;j<n;j++) items.push(input.dataset.product);
    }
    total.textContent=count+' items · '+sum.toLocaleString('en-US',{style:'currency',currency:'USD'});
    button.disabled=busy||!valid||count<1||count>20;
    clear.disabled=busy;
    inputs.forEach(i=>i.disabled=busy);
    if(!busy) message.textContent=!valid||count>20?'Choose up to 20 items total.':'';
    try { sessionStorage.setItem(key,JSON.stringify(Object.fromEntries(inputs.map(i=>[i.dataset.product,Number(i.value)])))); } catch {}
    return items;
  }
  inputs.forEach(i=>i.addEventListener('input',cart));
  clear.addEventListener('click',()=>{inputs.forEach(i=>i.value='0'); cart();});
  button.addEventListener('click',async()=>{
    const items=cart(); if(button.disabled)return;
    busy=true;cart();message.textContent='Opening Stripe test checkout…';
    try {
      const response=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({items})});
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||'Checkout unavailable');
      if(new URL(data.url).origin!=='https://checkout.stripe.com')throw new Error('Invalid checkout link');
      location.assign(data.url);
    } catch(e){busy=false;cart();message.textContent=e.message||'Checkout unavailable';}
  });
  cart();
  const result=new URLSearchParams(location.search).get('checkout');
  if(result==='success') message.textContent='Returned from Stripe test checkout. This page does not confirm payment; check the Stripe test dashboard.';
  if(result==='cancel') message.textContent='Checkout canceled. Your cart is still available on this tab.';
  if(result) history.replaceState(null,'',location.pathname);
})();