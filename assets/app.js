/* عدة (Odda) — منطق الواجهة (نسخة ثابتة لـ GitHub Pages: بدون سيرفر) */
(function () {
  'use strict';

  const CART_KEY = 'odda_cart_v1';
  const ORDER_KEY = 'odda_last_order';
  const TG_BOT = 'OddaEG_bot';
  const TG_LINK = 'https://t.me/' + TG_BOT;
  // كود كل منتج في صيغة start للبوت: <كود><كمية>t<الإجمالي>c<الخصم>
  const TG_CODE = { 'cv-kit': 'cv', 'application-kit': 'ap', 'interview-kit': 'iv', 'bundle': 'b', 'cv-write': 'cw', 'cv-write-2': 'cx' };
  const NO_DISC = ['cv-write', 'cv-write-2']; // خدمة الكتابة اليدوية خارج خصم ODDA50
  function startPayload(order) {
    if (!order || !order.items || order.items.length !== 1) return '';
    const it = order.items[0];
    const code = TG_CODE[it.id];
    if (!code || !it.qty || it.qty > 5) return '';
    const disc = (order.discount && order.discount.amount > 0) ? order.discount.percent : 0;
    return code + it.qty + 't' + order.total + (disc ? 'c' + disc : '');
  }
  function startLink(order) {
    const p = startPayload(order);
    return TG_LINK + (p ? '?start=' + p : '');
  }
  const PAY_TO = '01024906089';
  // عرض 72 ساعة: كود ODDA50 يخصم 50% (ينتهي 5 ديسمبر 2026 الساعة 6:30 ص بتوقيت القاهرة)
  const COUPONS = [{ code: 'ODDA50', percent: 50, until: '2026-12-05T06:30:00+02:00' }];

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const money = (n) => new Intl.NumberFormat('ar-EG').format(n) + ' ج.م';
  const tgLink = () => TG_LINK;
  function copyText(text) {
    try { navigator.clipboard.writeText(text); return true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (err) {}
      document.body.removeChild(ta); return true;
    }
  }

  function toast(msg) {
    let t = $('.toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
  }

  /* ---------- cart ---------- */
  const cart = {
    read() { try { return JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch (e) { return []; } },
    write(items) { localStorage.setItem(CART_KEY, JSON.stringify(items)); this.paint(); },
    add(id, qty = 1) {
      const items = this.read();
      const found = items.find(i => i.id === id);
      if (found) found.qty += qty; else items.push({ id, qty });
      this.write(items); toast('تمت الإضافة إلى السلة');
    },
    remove(id) { this.write(this.read().filter(i => i.id !== id)); },
    clear() { this.write([]); },
    count() { return this.read().reduce((s, i) => s + i.qty, 0); },
    paint() {
      const c = $('#cart-count'); if (c) { c.textContent = this.count(); c.style.display = this.count() ? 'inline-block' : 'none'; }
    }
  };
  window.OddaCart = cart;

  /* ---------- products ---------- */
  let PRODUCTS = [];
  function loadProducts() { PRODUCTS = window.ODDA_PRODUCTS_FALLBACK || []; return PRODUCTS; }

  function renderProductCards(target) {
    const el = typeof target === 'string' ? $(target) : target;
    if (!el) return;
    el.innerHTML = PRODUCTS.map(p => `
      <article class="card" id="p-${p.id}">
        ${p.cover ? `<img class="cover" src="assets/covers/${p.cover}" alt="" loading="lazy">` : ''}
        <span class="badge">${p.badge || 'منتج رقمي'}</span>
        <h3>${p.name}</h3>
        <p class="muted small">${p.tagline}</p>
        <div class="price">${money(p.price)} <small>${p.compare_at ? 'بدل ' + money(p.compare_at) : ''}</small></div>
        <ul>${(p.features || []).map(f => `<li>${f}</li>`).join('')}</ul>
        <button class="btn block" data-add="${p.id}">أضف إلى السلة</button>
        <a class="small" style="margin-top:10px;text-align:center" href="product.html?id=${p.id}">تفاصيل المنتج</a>
      </article>`).join('');
    $$('[data-add]', el).forEach(b => b.addEventListener('click', () => cart.add(b.dataset.add)));
  }

  /* ---------- checkout ---------- */
  let appliedCoupon = null;

  function paintDiscount(total, base) {
    if (base === undefined) base = total;
    const line = $('#discount-line'); if (!line) return total;
    if (!appliedCoupon || !(base > 0)) { line.style.display = 'none'; return total; }
    const off = Math.round(base * appliedCoupon.percent / 100);
    line.style.display = 'flex';
    $('#discount-label').textContent = `خصم ${appliedCoupon.percent}% (${appliedCoupon.code})`;
    $('#discount-amount').textContent = '− ' + money(off);
    return total - off;
  }

  function applyCoupon() {
    const input = $('#ccoupon'); const msg = $('#coupon-msg');
    const code = ((input && input.value) || '').trim().toUpperCase();
    if (!code) { if (msg) msg.textContent = 'اكتب الكود أولًا.'; return; }
    const hit = COUPONS.find(c => c.code === code && (!c.until || new Date(c.until.length === 10 ? c.until + 'T23:59:59' : c.until) >= new Date()));
    if (!hit) { appliedCoupon = null; if (msg) msg.textContent = 'مفيش كود خصم مفعّل بالكود ده حاليًا.'; renderCart(); return; }
    appliedCoupon = { code: hit.code, percent: hit.percent };
    if (msg) msg.textContent = `تم تطبيق خصم ${hit.percent}%.`;
    renderCart();
  }

  function cartLines() {
    const map = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
    const items = cart.read().map(i => {
      const p = map[i.id] || { name: i.id, price: 0 };
      return { id: i.id, name: p.name, price: p.price, qty: i.qty };
    });
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    return { items, subtotal };
  }

  function renderCart() {
    const box = $('#cart-items'); if (!box) return;
    const items = cart.read();
    if (!items.length) {
      box.innerHTML = '<p class="muted">السلة فارغة. <a href="products.html">تصفّح المنتجات</a>.</p>';
      const t = $('#cart-total'); if (t) t.textContent = money(0);
      const dl = $('#discount-line'); if (dl) dl.style.display = 'none';
      const b = $('#pay-btn'); if (b) b.disabled = true;
      return;
    }
    const map = Object.fromEntries(PRODUCTS.map(p => [p.id, p]));
    box.innerHTML = items.map(i => {
      const p = map[i.id] || { name: i.id, price: 0 };
      return `<div style="display:flex;justify-content:space-between;gap:12px;padding:10px 0;border-bottom:1px solid #EEF2F1">
        <div><strong>${p.name}</strong><div class="small muted">${money(p.price)} × ${i.qty}</div></div>
        <button class="btn ghost" style="padding:6px 12px;font-size:14px" data-remove="${i.id}">حذف</button>
      </div>`;
    }).join('');
    const total = items.reduce((s, i) => s + ((map[i.id] || {}).price || 0) * i.qty, 0);
    const base = items.reduce((s, i) => s + (NO_DISC.includes(i.id) ? 0 : ((map[i.id] || {}).price || 0) * i.qty), 0);
    const payable = paintDiscount(total, base);
    const t = $('#cart-total'); if (t) t.textContent = money(payable);
    const b = $('#pay-btn'); if (b) b.disabled = false;
    $$('[data-remove]', box).forEach(x => x.addEventListener('click', () => { cart.remove(x.dataset.remove); renderCart(); }));
  }

  function submitOrder(e) {
    e.preventDefault();
    const form = e.target;
    const errBox = $('#form-error'); if (errBox) errBox.style.display = 'none';
    const data = Object.fromEntries(new FormData(form).entries());
    const name = (data.name || '').trim();
    const phone = (data.phone || '').trim();
    const email = (data.email || '').trim();
    const fail = (m) => { if (errBox) { errBox.textContent = m; errBox.style.display = 'block'; } };

    if (name.length < 2) return fail('اكتب اسمك الكامل.');
    if (!/^01[0-9]{9}$/.test(phone)) return fail('رقم تليجرام غير صحيح (11 رقمًا يبدأ بـ01).');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('بريد إلكتروني غير صحيح.');

    const lines = cartLines();
    if (!lines.items.length) { toast('السلة فارغة'); return; }
    const subtotal = lines.subtotal;
    const base = lines.items.reduce((s, i) => s + (NO_DISC.includes(i.id) ? 0 : i.price * i.qty), 0);
    const off = appliedCoupon ? Math.round(base * appliedCoupon.percent / 100) : 0;
    const order = {
      id: 'OD-' + Date.now().toString(36).toUpperCase().slice(-6),
      created_at: new Date().toISOString(),
      customer: { name, phone, email, notes: (data.notes || '').trim() },
      items: lines.items,
      subtotal,
      discount: (appliedCoupon && off > 0) ? { code: appliedCoupon.code, percent: appliedCoupon.percent, amount: off } : null,
      total: subtotal - off,
      pay_to: PAY_TO
    };
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); } catch (err) {}
    cart.clear();
    location.href = 'order.html?id=' + encodeURIComponent(order.id);
  }

  /* ---------- order page ---------- */
  function renderOrder() {
    const box = $('#order-body'); if (!box) return;
    const id = new URLSearchParams(location.search).get('id');
    let order = null;
    try { const o = JSON.parse(localStorage.getItem(ORDER_KEY) || 'null'); if (o && (!id || o.id === id)) order = o; } catch (e) {}
    if (!order) {
      box.innerHTML = '<p>مفيش طلب محفوظ على الجهاز ده. <a href="products.html">تصفّح المنتجات</a> وابدأ طلب جديد.</p>';
      return;
    }
    const lines = order.items.map(i => '• ' + i.name + ' × ' + i.qty + ' — ' + (i.price * i.qty) + ' ج.م').join('\n');
    const waText = 'طلب جديد من عدة\nرقم الطلب: ' + order.id + '\nالاسم: ' + order.customer.name + '\nرقم تليجرام: ' + order.customer.phone + '\n'
      + 'المنتجات:\n' + lines + '\n'
      + (order.discount ? 'كود الخصم: ' + order.discount.code + ' (−' + order.discount.amount + ' ج.م)\n' : '')
      + 'الإجمالي: ' + order.total + ' ج.م\nطريقة الدفع: إنستاباي على ' + PAY_TO + '\nمرفق صورة التحويل على إنستاباي.';
    box.innerHTML = `
      <div class="order-box">
        <div class="small muted">رقم الطلب</div>
        <div class="order-id">${order.id}</div>
        <p style="margin-top:14px">المبلغ المطلوب: <strong>${money(order.total)}</strong>${order.discount ? `<div class="small muted">قبل الخصم ${money(order.subtotal)} — خصم ${order.discount.percent}% (${order.discount.code})</div>` : ''}</p>
        <ol>
          <li>حوّل المبلغ على رقم إنستاباي: <strong style="direction:ltr;display:inline-block">${PAY_TO}</strong></li>
          <li>ابعت صورة التحويل على تليجرام مع رقم الطلب.</li>
          <li>بعد التأكد من التحويل تُرسل الملفات على نفس المحادثة.</li>
        </ol>
        <a class="btn amber" id="tg-btn" target="_blank" rel="noopener" href="${startLink(order)}">افتح البوت وأكمل الطلب على تليجرام</a>
        <p class="small muted" style="margin-top:12px">هيفتح بوت المتجر على تليجرام ومعاه تفاصيل طلبك. لو اللينك مفتحش، انسخ النص من الصندوق ده وابعته للبوت.</p>
        <label class="small muted" for="tg-text" style="display:block;margin-top:10px">نص الرسالة الجاهزة</label>
        <textarea id="tg-text" readonly rows="7" style="width:100%;margin-top:6px;font-size:13px;line-height:1.7">${waText.replace(/</g, '&lt;')}</textarea>
        <button class="btn ghost" id="tg-copy" type="button" style="margin-top:8px">انسخ الرسالة</button>
        <p class="small muted" style="margin-top:12px">نراجع التحويل ونرسل الملفات بعد التأكد منه. لا نضمن وقتًا محددًا للإرسال.</p>
      </div>
      <h3>تفاصيل الطلب</h3>
      <table class="t"><thead><tr><th>المنتج</th><th>الكمية</th><th>السعر</th></tr></thead><tbody>
        ${order.items.map(i => `<tr><td>${i.name}</td><td>${i.qty}</td><td>${money(i.price * i.qty)}</td></tr>`).join('')}
      </tbody></table>`;
  }

  /* ---------- lead magnet (تحميل مباشر) ---------- */
  function submitMagnet(e) {
    e.preventDefault();
    const form = e.target;
    const errBox = $('#magnet-error'); if (errBox) errBox.style.display = 'none';
    const data = Object.fromEntries(new FormData(form).entries());
    const name = (data.name || '').trim(), contact = (data.contact || '').trim();
    const fail = (m) => { if (errBox) { errBox.textContent = m; errBox.style.display = 'block'; } };
    if (name.length < 2) return fail('اكتب اسمك.');
    if (!/^01[0-9]{9}$/.test(contact)) return fail('رقم تليجرام غير صحيح (11 رقمًا يبدأ بـ01).');
    const done = $('#magnet-done');
    if (done) {
      done.style.display = 'block';
      const link = done.querySelector('a[data-magnet]');
      if (link) link.href = TG_LINK;
    }
    const btn = $('#magnet-btn'); if (btn) btn.textContent = 'القائمة جاهزة تحت';
    const dl = $('#magnet-download'); if (dl) dl.style.display = 'inline-block';
    toast('القائمة جاهزة للتنزيل.');
  }

  /* ---------- contact form (تليجرام) ---------- */
  function submitLead(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.target).entries());
    const text = 'رسالة من موقع عدة\nالاسم: ' + ((data.name || '').trim()) + '\n'
      + 'وسيلة التواصل: ' + ((data.contact || data.email || '').trim()) + '\n'
      + 'الموضوع: ' + ((data.subject || 'استفسار').trim()) + '\n'
      + 'الرسالة: ' + ((data.message || '').trim());
    copyText(text);
    window.open(TG_LINK, '_blank', 'noopener');
    toast('نسخنا رسالتك وفتحنا تليجرام — الصقها في المحادثة.');
  }

  function renderProductDetail() {
    const el = $('#product-detail');
    const id = new URLSearchParams(location.search).get('id');
    const p = PRODUCTS.find(x => x.id === id) || PRODUCTS[0];
    if (!p) { el.innerHTML = '<p>المنتج غير موجود.</p>'; return; }
    document.title = p.name + ' — عدة';
    el.innerHTML = `
      <div class="grid g2" style="align-items:start">
        <div>
          ${p.cover ? `<img class="detail-cover" src="assets/covers/${p.cover}" alt="">` : ''}
          <span class="badge">${p.badge || 'منتج رقمي'}</span>
          <h1 style="margin-top:12px">${p.name}</h1>
          <p class="muted">${p.tagline}</p>
          <div class="price" style="font-size:32px;font-weight:700;color:var(--teal);margin:14px 0">${money(p.price)}</div>
          <button class="btn" data-add="${p.id}">أضف إلى السلة</button>
          <a class="btn ghost" href="checkout.html" style="margin-inline-start:8px">إتمام الطلب</a>
          <div class="notice info" style="margin-top:18px">ملفات رقمية تُرسل على تليجرام بعد تأكيد التحويل. راجع وصف الحزمة قبل الشراء.</div>
        </div>
        <div class="card">
          <h3>ماذا يوجد في الحزمة</h3>
          <ul>${(p.features || []).map(f => `<li>${f}</li>`).join('')}</ul>
          ${p.note ? `<div class="notice info" style="margin-top:14px">${p.note}</div>` : ''}
          ${p.for_who ? `<h3 style="margin-top:18px">لمن هذا المنتج</h3><p class="muted small">${p.for_who}</p>` : ''}
        </div>
      </div>`;
    const b = $('[data-add]', el); if (b) b.addEventListener('click', () => cart.add(p.id));
  }

  /* ---------- init ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const t = $('.nav-toggle');
    if (t) t.addEventListener('click', () => $('.nav-links').classList.toggle('open'));
    cart.paint();
    loadProducts();
    if ($('#product-grid')) renderProductCards('#product-grid');
    if ($('#product-detail')) renderProductDetail();
    if ($('#cart-items')) renderCart();
    if ($('#order-body')) renderOrder();
    const tgCopy = $('#tg-copy');
    if (tgCopy) tgCopy.addEventListener('click', () => {
      const t = $('#tg-text');
      if (t) { copyText(t.value); toast('اتنسخت — الصقها في تليجرام.'); }
    });
    const pay = $('#pay-form'); if (pay) pay.addEventListener('submit', submitOrder);
    const cbtn = $('#coupon-btn'); if (cbtn) cbtn.addEventListener('click', applyCoupon);
    const lead = $('#lead-form'); if (lead) lead.addEventListener('submit', submitLead);
    const magnet = $('#magnet-form'); if (magnet) magnet.addEventListener('submit', submitMagnet);
    const y = $('#year'); if (y) y.textContent = new Date().getFullYear();
  });
})();
