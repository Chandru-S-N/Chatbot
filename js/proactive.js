// ============================================================
//  ShopMind AI — Proactive Triggers
// ============================================================

let idleTimer = null;
let cartAbandonTimer = null;
let proactiveShown = false;
let pageVisits = {};

const PROACTIVE_MESSAGES = {
  checkout_idle: {
    msg: `Still deciding? I can help you <strong>complete your order faster</strong> or answer any last questions! 🛒`,
    cta: 'Yes, help me!'
  },
  cart_abandon: {
    msg: `You've got great items in your cart! Want me to <strong>find a discount code</strong> before you check out?`,
    cta: 'Find a deal!'
  },
  repeat_visit: {
    msg: `I noticed you're interested in this product. Want me to <strong>compare it with similar items</strong>? 🔍`,
    cta: 'Compare now'
  },
  long_scroll: {
    msg: `Looking for something specific? I can help you <strong>find the perfect product</strong> with just a few questions! ✨`,
    cta: 'Get recommendations'
  }
};

function showProactive(type, onYes) {
  if (proactiveShown) return;
  proactiveShown = true;

  const popup = document.getElementById('proactivePopup');
  if (!popup) return;

  const data = PROACTIVE_MESSAGES[type];
  popup.querySelector('.proactive-msg').innerHTML = data.msg;
  popup.querySelector('.proactive-yes').textContent = data.cta;

  popup.classList.add('show');

  // Notification badge
  document.getElementById('fabNotif')?.classList.add('show');
  document.querySelector('.fab-notif')?.classList.add('show');

  popup.querySelector('.proactive-yes').onclick = () => {
    popup.classList.remove('show');
    // Open chat if not open
    const panel = document.getElementById('chatPanel');
    if (!panel?.classList.contains('open')) {
      document.getElementById('chatFab')?.click();
    }
    if (onYes) onYes(type);
  };

  popup.querySelector('.proactive-no').onclick = () => {
    popup.classList.remove('show');
  };

  // Auto-hide after 8 seconds
  setTimeout(() => popup.classList.remove('show'), 8000);
}

function startCheckoutIdleTimer(onYes) {
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => showProactive('checkout_idle', onYes), 30000);
}

function startCartAbandonTimer(onYes) {
  clearTimeout(cartAbandonTimer);
  cartAbandonTimer = setTimeout(() => showProactive('cart_abandon', onYes), 60000);
}

function trackProductVisit(productId, onYes) {
  pageVisits[productId] = (pageVisits[productId] || 0) + 1;
  if (pageVisits[productId] >= 2) {
    showProactive('repeat_visit', onYes);
  }
}

function initScrollTracking(onYes) {
  let deepScrollShown = false;
  document.addEventListener('scroll', () => {
    if (deepScrollShown) return;
    const scrollPct = (window.scrollY + window.innerHeight) / document.body.scrollHeight;
    if (scrollPct > 0.85) {
      deepScrollShown = true;
      setTimeout(() => showProactive('long_scroll', onYes), 1500);
    }
  });
}

function resetProactive() {
  proactiveShown = false;
}
