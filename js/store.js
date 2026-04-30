// ================================================================
//  ShopMind AI — Store Logic
//  Features: Auth display, Products, Cart (qty + coupon), Wishlist,
//            Product Modal, Order Confirmation, Search
// ================================================================

// ─── STATE ───────────────────────────────────────────────────────
let PRODUCTS = [];
let CART = JSON.parse(localStorage.getItem('sm_cart') || '[]');
let WISHLIST = new Set(JSON.parse(localStorage.getItem('sm_wishlist') || '[]'));
let CURRENT_CATEGORY = 'All';
let CURRENT_COUPON = JSON.parse(localStorage.getItem('sm_coupon_active') || 'null');
let MODAL_QTY = 1;

// ─── COUPON DEFINITIONS ──────────────────────────────────────────
const COUPONS = {
  'SAVE15':  { type: 'percent',   value: 15, desc: '15% off your entire order', minOrder: 0 },
  'NEW10':   { type: 'percent',   value: 10, desc: '10% off for new customers', minOrder: 0 },
  'FLASH20': { type: 'percent',   value: 20, desc: '20% off Electronics only',  minOrder: 0, category: 'Electronics' },
  'FREESHIP':{ type: 'shipping',  value: 0,  desc: 'Free shipping on any order', minOrder: 0 },
  'SAVE5':   { type: 'fixed',     value: 5,  desc: '₹5 off your order',         minOrder: 30 },
};

// ─── AUTH DISPLAY ────────────────────────────────────────────────
function initAuthDisplay() {
  const navAuth = document.getElementById('navAuth');
  if (!navAuth) return;

  const user = JSON.parse(localStorage.getItem('sm_user') || 'null');
  if (user) {
    navAuth.innerHTML = `
      <div class="user-menu" id="userMenu">
        <button class="user-btn" onclick="toggleUserMenu()">
          👤 ${user.name.split(' ')[0]}
        </button>
        <div class="user-dropdown" id="userDropdown">
          <div class="user-dropdown-header">
            <div class="user-dropdown-name">${user.name}</div>
            <div class="user-dropdown-email">${user.email}</div>
          </div>
          ${user.role === 'admin' ? `<a href="admin.html">⚙️ Admin Dashboard</a>` : ''}
          <a href="#" onclick="showOrderHistory()">📦 My Orders</a>
          <a href="#" class="danger" onclick="event.stopPropagation(); logout()">🚪 Sign Out</a>
        </div>
      </div>`;
  } else {
    navAuth.innerHTML = `<a href="login.html" class="nav-login-btn">Sign In</a>`;
  }

  // Close dropdown when clicking outside
  document.addEventListener('click', (e) => {
    const menu = document.getElementById('userMenu');
    if (menu && !menu.contains(e.target)) closeUserMenu();
  });
}

function toggleUserMenu() {
  document.getElementById('userDropdown')?.classList.toggle('open');
}

function closeUserMenu() {
  document.getElementById('userDropdown')?.classList.remove('open');
}

function logout() {
  closeUserMenu();
  localStorage.removeItem('sm_token');
  localStorage.removeItem('sm_user');
  localStorage.removeItem('sm_cart');
  localStorage.removeItem('sm_wishlist');
  localStorage.removeItem('sm_coupon_active');
  showToast('You have been signed out. See you soon! 👋');
  setTimeout(() => { window.location.href = 'login.html'; }, 900);
}

function showOrderHistory() {
  closeUserMenu();
  // Open chatbot and prompt order lookup
  const chatFab = document.getElementById('chatFab');
  if (chatFab && !chatFab.classList.contains('open')) chatFab.click();
  setTimeout(() => {
    const input = document.getElementById('chatInput');
    if (input) { input.value = 'Show my recent orders'; input.dispatchEvent(new Event('input', { bubbles: true })); }
    document.getElementById('sendBtn')?.click();
  }, 600);
}

// ─── PRODUCTS ────────────────────────────────────────────────────
async function fetchProducts() {
  try {
    const res = await fetch('/api/products');
    PRODUCTS = await res.json();
  } catch (e) {
    console.warn('[Store] Failed to fetch products, using fallback');
    PRODUCTS = [];
  }
  renderProducts(CURRENT_CATEGORY);
}

function getProducts(category) {
  let list = category === 'All' ? PRODUCTS : PRODUCTS.filter(p => p.category === category);
  const search = document.getElementById('searchInput')?.value.trim().toLowerCase();
  if (search) list = list.filter(p =>
    p.name.toLowerCase().includes(search) ||
    p.category.toLowerCase().includes(search) ||
    (p.description || '').toLowerCase().includes(search)
  );
  return list;
}

function filterCategory(cat) {
  CURRENT_CATEGORY = cat;
  document.querySelectorAll('.category-chip').forEach(c => c.classList.toggle('active', c.dataset.cat === cat));
  document.querySelectorAll('.nav-links a').forEach(a => a.classList.remove('active'));
  renderProducts(cat);
}

function handleSearch(val) {
  renderProducts(CURRENT_CATEGORY);
}

function renderProducts(category) {
  const grid = document.getElementById('productsGrid');
  if (!grid) return;
  const products = getProducts(category);
  if (!products.length) {
    grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:60px 0;color:var(--text-muted)">
      <div style="font-size:3rem;margin-bottom:12px">🔍</div>
      <p>No products found. Try a different search or category.</p>
    </div>`;
    return;
  }
  grid.innerHTML = products.map(p => {
    const price = parseFloat(p.price) || 0;
    const origPrice = p.original_price ? parseFloat(p.original_price) : null;
    const rating = parseFloat(p.rating) || 0;
    const reviews = parseInt(p.reviews) || 0;
    const inWishlist = WISHLIST.has(String(p.id));
    const savings = origPrice ? Math.round((1 - price/origPrice)*100) : 0;
    return `
    <div class="product-card" id="product-${p.id}" onclick="openProductModal(${p.id})">
      <div class="product-img">
        ${p.badge ? `<span class="product-badge ${p.badge}">${p.badge === 'sale' ? `🔥 Sale${savings?` -${savings}%`:''}` : '✨ New'}</span>` : ''}
        <span style="font-size:4.5rem">${p.emoji || '📦'}</span>
        <button class="wishlist-btn ${inWishlist ? 'active' : ''}" onclick="toggleWishlist(event, ${p.id})" title="${inWishlist ? 'Remove from wishlist' : 'Add to wishlist'}"></button>
      </div>
      <div class="product-info">
        <div class="product-category">${p.category}</div>
        <div class="product-name">${p.name}</div>
        <div class="product-rating">
          <span class="stars">${'★'.repeat(Math.floor(rating))}${'☆'.repeat(5-Math.floor(rating))}</span>
          <span class="rating-count">(${reviews.toLocaleString()})</span>
        </div>
        <div class="product-footer">
          <div class="product-price">
            ₹${price.toFixed(2)}
            ${origPrice ? `<span class="original">₹${origPrice.toFixed(2)}</span>` : ''}
          </div>
          <button class="add-cart-btn" onclick="event.stopPropagation(); addToCart({id:${p.id},name:'${p.name.replace(/'/g,"\\'")}',emoji:'${p.emoji || '📦'}',price:${price}})">Add +</button>
        </div>
      </div>
    </div>`;
  }).join('');
}

// ─── WISHLIST ─────────────────────────────────────────────────────
function toggleWishlist(event, productId) {
  event.stopPropagation();
  const id = String(productId);
  const inList = WISHLIST.has(id);
  if (inList) {
    WISHLIST.delete(id);
    showToast('💔 Removed from wishlist');
  } else {
    WISHLIST.add(id);
    showToast('❤️ Added to wishlist!');
  }
  localStorage.setItem('sm_wishlist', JSON.stringify([...WISHLIST]));

  // Update the button in the DOM
  const card = document.getElementById('product-' + id);
  if (card) {
    const btn = card.querySelector('.wishlist-btn');
    if (btn) btn.classList.toggle('active', !inList);
  }
}

// ─── PRODUCT MODAL ────────────────────────────────────────────────
function openProductModal(productId) {
  const p = PRODUCTS.find(x => x.id == productId);
  if (!p) return;
  MODAL_QTY = 1;

  const price = parseFloat(p.price) || 0;
  const origPrice = p.original_price ? parseFloat(p.original_price) : null;
  const rating = parseFloat(p.rating) || 0;
  const reviews = parseInt(p.reviews) || 0;
  const savings = origPrice ? (origPrice - price).toFixed(2) : null;
  const inWishlist = WISHLIST.has(String(p.id));

  const related = PRODUCTS.filter(x => x.category === p.category && x.id != p.id).slice(0, 5);

  document.getElementById('modalBody').innerHTML = `
    <div class="modal-layout">
      <div class="modal-img">
        ${p.badge ? `<div class="modal-badge ${p.badge === 'sale' ? 'product-badge sale' : 'product-badge new'}">${p.badge === 'sale' ? '🔥 Sale' : '✨ New'}</div>` : ''}
        <span style="font-size:7rem">${p.emoji || '📦'}</span>
      </div>
      <div class="modal-info">
        <div class="modal-category">${p.category}</div>
        <div class="modal-name">${p.name}</div>
        <div class="modal-rating">
          <span class="stars">${'★'.repeat(Math.floor(rating))}${'☆'.repeat(5-Math.floor(rating))}</span>
          <span class="modal-rating-count">${rating} · ${reviews.toLocaleString()} reviews</span>
        </div>
        <div class="modal-price-row">
          <span class="modal-price-current">₹${price.toFixed(2)}</span>
          ${origPrice ? `<span class="modal-price-original">₹${origPrice.toFixed(2)}</span>` : ''}
          ${savings ? `<span class="modal-price-save">Save ₹${savings}</span>` : ''}
        </div>
        <div class="modal-description">${p.description || 'No description available.'}</div>
        <div class="modal-qty-row">
          <span class="qty-label">Quantity</span>
          <div class="qty-control">
            <button class="qty-btn" onclick="changeModalQty(-1)">−</button>
            <div class="qty-value" id="modalQtyVal">1</div>
            <button class="qty-btn" onclick="changeModalQty(1)">+</button>
          </div>
        </div>
        <div class="modal-actions">
          <button class="modal-add-btn" onclick="modalAddToCart(${p.id})">Add to Cart 🛒</button>
          <button class="modal-wish-btn" id="modalWishBtn" onclick="modalToggleWishlist(${p.id})" title="Add to wishlist">
            ${inWishlist ? '❤️' : '🤍'}
          </button>
        </div>
      </div>
    </div>
    ${related.length ? `
    <div class="modal-related">
      <div class="modal-related-title">You might also like</div>
      <div class="modal-related-row">
        ${related.map(r => {
          const rp = parseFloat(r.price);
          return `
          <div class="related-card" onclick="closeProductModal(); setTimeout(()=>openProductModal(${r.id}),150)">
            <div class="related-card-img">${r.emoji || '📦'}</div>
            <div class="related-card-info">
              <div class="related-card-name">${r.name}</div>
              <div class="related-card-price">₹${rp.toFixed(2)}</div>
            </div>
          </div>`;
        }).join('')}
      </div>
    </div>` : ''}
  `;

  document.getElementById('productModal').classList.add('open');
  document.body.style.overflow = 'hidden';
}

function changeModalQty(delta) {
  MODAL_QTY = Math.max(1, Math.min(10, MODAL_QTY + delta));
  document.getElementById('modalQtyVal').textContent = MODAL_QTY;
}

function modalAddToCart(productId) {
  const p = PRODUCTS.find(x => x.id == productId);
  if (!p) return;
  for (let i = 0; i < MODAL_QTY; i++) {
    addToCart({ id: p.id, name: p.name, emoji: p.emoji || '📦', price: parseFloat(p.price) });
  }
  closeProductModal();
}

function modalToggleWishlist(productId) {
  const btn = document.getElementById('modalWishBtn');
  const id = String(productId);
  if (WISHLIST.has(id)) {
    WISHLIST.delete(id);
    if (btn) btn.textContent = '🤍';
    showToast('💔 Removed from wishlist');
  } else {
    WISHLIST.add(id);
    if (btn) btn.textContent = '❤️';
    showToast('❤️ Added to wishlist!');
  }
  localStorage.setItem('sm_wishlist', JSON.stringify([...WISHLIST]));
  const card = document.getElementById('product-' + id);
  if (card) card.querySelector('.wishlist-btn')?.classList.toggle('active', WISHLIST.has(id));
}

function closeProductModal() {
  document.getElementById('productModal').classList.remove('open');
  document.body.style.overflow = '';
}

function handleModalClick(e) {
  if (e.target === document.getElementById('productModal')) closeProductModal();
}

// ─── CART ─────────────────────────────────────────────────────────
function addToCart(item) {
  const price = parseFloat(item.price) || 0;
  const existing = CART.find(c => c.id == item.id);
  if (existing) { existing.qty = (existing.qty || 1) + 1; }
  else { CART.push({ id: item.id, name: item.name, emoji: item.emoji || '📦', price, qty: 1 }); }
  saveCart();
  updateCartBadge();
  renderCartItems();
  showToast(`✅ ${item.name} added to cart!`);
}

function removeFromCart(id) {
  CART = CART.filter(c => c.id != id);
  saveCart();
  updateCartBadge();
  renderCartItems();
}

function updateCartQty(id, delta) {
  const item = CART.find(c => c.id == id);
  if (!item) return;
  item.qty = Math.max(1, (item.qty || 1) + delta);
  if (item.qty === 0) { removeFromCart(id); return; }
  saveCart();
  renderCartItems();
}

function saveCart() { localStorage.setItem('sm_cart', JSON.stringify(CART)); }

function updateCartBadge() {
  const total = CART.reduce((sum, c) => sum + (c.qty || 1), 0);
  const badge = document.getElementById('cartBadge');
  if (badge) {
    badge.textContent = total;
    badge.classList.toggle('visible', total > 0);
  }
}

function openCart() {
  document.getElementById('cartOverlay').classList.add('open');
  document.getElementById('cartSidebar').classList.add('open');
  document.body.style.overflow = 'hidden';
  renderCartItems();
  checkAutoCoupon();
}

function closeCart() {
  document.getElementById('cartOverlay').classList.remove('open');
  document.getElementById('cartSidebar').classList.remove('open');
  document.body.style.overflow = '';
}

function renderCartItems() {
  const el = document.getElementById('cartItems');
  if (!el) return;

  if (!CART.length) {
    el.innerHTML = `<div class="cart-empty"><div class="icon">🛒</div><p>Your cart is empty.<br>Discover something amazing!</p></div>`;
    updateTotals();
    return;
  }

  el.innerHTML = CART.map(item => {
    const price = parseFloat(item.price) || 0;
    const qty = item.qty || 1;
    return `
    <div class="cart-item">
      <span class="cart-item-emoji">${item.emoji || '📦'}</span>
      <div class="cart-item-info">
        <div class="cart-item-name">${item.name}</div>
        <div class="cart-item-qty-row">
          <button class="cart-qty-btn" onclick="updateCartQty(${item.id}, -1)">−</button>
          <span class="cart-qty-num">${qty}</span>
          <button class="cart-qty-btn" onclick="updateCartQty(${item.id}, 1)">+</button>
          <span class="cart-item-price">₹${(price * qty).toFixed(2)}</span>
        </div>
      </div>
      <button class="cart-item-remove" onclick="removeFromCart(${item.id})" title="Remove">🗑️</button>
    </div>`;
  }).join('');

  updateTotals();
}

function updateTotals() {
  const subtotal = CART.reduce((s, c) => s + (parseFloat(c.price) || 0) * (c.qty || 1), 0);
  let discount = 0;
  let shippingText = subtotal >= 75 ? 'Free' : '₹5.99';
  let shippingCost = subtotal >= 75 ? 0 : 5.99;

  if (CURRENT_COUPON) {
    const coupon = COUPONS[CURRENT_COUPON];
    if (coupon) {
      if (coupon.type === 'percent') {
        if (coupon.category) {
          // Category-specific discount
          const eligible = CART.filter(c => {
            const prod = PRODUCTS.find(p => p.id == c.id);
            return prod && prod.category === coupon.category;
          });
          discount = eligible.reduce((s, c) => s + parseFloat(c.price) * (c.qty||1), 0) * (coupon.value / 100);
        } else {
          discount = subtotal * (coupon.value / 100);
        }
      } else if (coupon.type === 'fixed') {
        discount = coupon.value;
      } else if (coupon.type === 'shipping') {
        shippingCost = 0; shippingText = 'Free 🎉';
      }
    }
  }

  const grandTotal = Math.max(0, subtotal - discount + shippingCost);
  const el = id => document.getElementById(id);

  if (el('cartSubtotal')) el('cartSubtotal').textContent = `₹${subtotal.toFixed(2)}`;
  if (el('cartShipping')) el('cartShipping').textContent = shippingText;
  if (el('cartTotal')) el('cartTotal').textContent = `₹${grandTotal.toFixed(2)}`;

  const savings = discount + (subtotal >= 75 && !CURRENT_COUPON ? 5.99 : 0);
  if (el('cartSavings')) el('cartSavings').textContent = savings > 0 ? `🎉 You're saving ₹${savings.toFixed(2)}!` : '';

  const checkoutBtn = el('checkoutBtn');
  if (checkoutBtn) checkoutBtn.disabled = !CART.length;

  // Show/hide coupon active tag
  renderCouponStatus();
}

// ─── COUPON ───────────────────────────────────────────────────────
const COUPON_DEFS = COUPONS; // alias

function applyCoupon() {
  const input = document.getElementById('couponInput');
  const code = (input?.value || '').trim().toUpperCase();
  if (!code) { setCouponStatus('error', '⚠️ Please enter a coupon code.'); return; }

  const coupon = COUPONS[code];
  if (!coupon) { setCouponStatus('error', '❌ Invalid coupon code. Try SAVE15, NEW10, or FLASH20.'); return; }

  // Check min order
  const subtotal = CART.reduce((s, c) => s + (parseFloat(c.price) || 0) * (c.qty || 1), 0);
  if (coupon.minOrder && subtotal < coupon.minOrder) {
    setCouponStatus('error', `❌ Minimum order of ₹${coupon.minOrder} required.`); return;
  }

  CURRENT_COUPON = code;
  localStorage.setItem('sm_coupon_active', JSON.stringify(code));
  if (input) input.value = '';
  setCouponStatus('success', `✅ Coupon applied: ${coupon.desc}`);
  updateTotals();
  showToast(`🏷️ Coupon ${code} applied!`);
}

function removeCoupon() {
  CURRENT_COUPON = null;
  localStorage.removeItem('sm_coupon_active');
  setCouponStatus('', '');
  updateTotals();
  showToast('Coupon removed');
}

function setCouponStatus(type, msg) {
  const el = document.getElementById('couponStatus');
  if (!el) return;
  el.className = 'coupon-status ' + type;
  el.textContent = msg;
}

function renderCouponStatus() {
  const el = document.getElementById('couponInput')?.parentElement?.parentElement;
  const existing = document.querySelector('.coupon-active-tag');
  if (existing) existing.remove();

  if (CURRENT_COUPON) {
    const coupon = COUPONS[CURRENT_COUPON];
    const tag = document.createElement('div');
    tag.className = 'coupon-active-tag';
    tag.innerHTML = `
      <span>🏷️ </span>
      <span class="coupon-code-text">${CURRENT_COUPON}</span>
      <span>— ${coupon?.desc || ''}</span>
      <button class="coupon-remove-btn" onclick="removeCoupon()" title="Remove coupon">✕</button>`;
    if (el) el.appendChild(tag);
  }
}

function checkAutoCoupon() {
  // Auto-apply coupon from chatbot (stored as sm_pending_coupon)
  const pending = localStorage.getItem('sm_pending_coupon');
  if (pending && !CURRENT_COUPON) {
    const code = pending.trim().toUpperCase();
    if (COUPONS[code]) {
      CURRENT_COUPON = code;
      localStorage.setItem('sm_coupon_active', JSON.stringify(code));
      localStorage.removeItem('sm_pending_coupon');
      setCouponStatus('success', `✅ Coupon from chat applied: ${COUPONS[code].desc}`);
      updateTotals();
      showToast(`🏷️ Coupon ${code} auto-applied from chat!`);
    }
  }
}

// Allow chatbot.js to trigger coupon application
window.applyPendingCoupon = function(code) {
  localStorage.setItem('sm_pending_coupon', code);
  showToast(`🏷️ Coupon ${code} copied! It will be applied when you open your cart.`);
};

// ─── CHECKOUT ─────────────────────────────────────────────────────
async function handleCheckout() {
  if (!CART.length) return;

  const orderId = 'ORD-' + Math.floor(1000 + Math.random() * 9000);
  const subtotal = CART.reduce((s, c) => s + (parseFloat(c.price) || 0) * (c.qty || 1), 0);
  const today = new Date();
  const eta = new Date(today.getTime() + 4 * 24 * 60 * 60 * 1000);
  const fmt = d => d.toISOString().split('T')[0];

  const user = JSON.parse(localStorage.getItem('sm_user') || 'null');
  const token = localStorage.getItem('sm_token');
  try {
    await fetch('/api/order', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        id: orderId,
        user_id: user?.id || null,
        total: subtotal.toFixed(2),
        status: 1,
        order_date: fmt(today),
        eta: fmt(eta),
        coupon_code: CURRENT_COUPON || null,
        items: CART.map(c => ({ name: c.name, emoji: c.emoji || null, price: c.price, qty: c.qty || 1 }))
      })
    });
  } catch (_) { /* offline — still show confirmation */ }

  // Show confirmation
  document.getElementById('confirmOrderId').textContent = orderId;
  document.getElementById('orderConfirmModal').classList.add('open');
  closeCart();

  // Clear cart + coupon
  CART = [];
  CURRENT_COUPON = null;
  localStorage.removeItem('sm_coupon_active');
  saveCart();
  updateCartBadge();
}

// ─── TOAST ────────────────────────────────────────────────────────
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  clearTimeout(toastTimer);
  t.textContent = msg;
  t.classList.add('show');
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

// ─── INIT ─────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initAuthDisplay();
  fetchProducts();
  updateCartBadge();
  // Restore active coupon
  if (CURRENT_COUPON && !COUPONS[CURRENT_COUPON]) {
    CURRENT_COUPON = null;
    localStorage.removeItem('sm_coupon_active');
  }
  // Close modal on Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeProductModal();
  });
});
