// ============================================================
//  ShopMind AI — Core Chatbot Controller
// ============================================================

const SM = {
  persona: 'shopper',
  messages: [],
  isStreaming: false,
  frustrationScore: 0,
  messageCount: 0,
  ratingShown: false,
  userScrolledUp: false,  // smart auto-scroll: pause when user reads up

  // Loaded from localStorage on init
  currentUser: null,

  FRUSTRATION_WORDS: ['angry','terrible','awful','worst','useless','broken','scam',
    'refund','furious','ridiculous','hate','frustrated','disappointed','horrible','mad'],

  QUICK_REPLIES: {
    start:    ['Track my order 📦', 'Show me deals 🏷️', 'Return policy ↩️', 'Get a discount 🎁'],
    loggedIn: ['My orders 📦', 'Show me deals 🏷️', 'Talk to a human 👤', 'Get a discount 🎁'],
    post:     ['Tell me more', 'Browse products 🛍️', 'Talk to a human 👤', 'Thank you! 👍']
  },

  // ── INIT ─────────────────────────────────────────────────────
  init() {
    // Load auth
    this.currentUser = JSON.parse(localStorage.getItem('sm_user') || 'null');

    // IMPORTANT: Force panel closed FIRST before anything else runs
    this.forceClose();

    this.setupListeners();
    this.renderUserBadge();
    this.showWelcome();

    if (typeof initScrollTracking === 'function')
      initScrollTracking(t => this.handleProactiveIntent(t));
    if (typeof startCartAbandonTimer === 'function')
      startCartAbandonTimer(t => this.handleProactiveIntent(t));

    // Smart auto-scroll: detect when user scrolls up
    const messages = document.getElementById('messagesContainer');
    if (messages) {
      messages.addEventListener('scroll', () => {
        const atBottom = messages.scrollHeight - messages.scrollTop - messages.clientHeight < 60;
        this.userScrolledUp = !atBottom;
      });
    }
  },

  // Immediately force the panel into a closed state (no animation)
  forceClose() {
    const panel = document.getElementById('chatPanel');
    const fab   = document.getElementById('chatFab');
    if (panel) {
      panel.classList.remove('open');
      panel.removeAttribute('style');  // Remove any leftover inline styles
    }
    const fabIcon = fab?.querySelector('.fab-icon');
    if (fabIcon) fabIcon.textContent = '🤖';
    fab?.classList.remove('open');
  },

  // ── USER BADGE IN HEADER ──────────────────────────────────────
  renderUserBadge() {
    const u = this.currentUser;
    // Inject a small user pill into the chat header
    const headerTop = document.querySelector('.chat-header-top');
    if (!headerTop) return;

    // Remove existing badge if re-rendered
    document.getElementById('smUserBadge')?.remove();

    const badge = document.createElement('div');
    badge.id = 'smUserBadge';
    badge.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:.7rem;margin-left:auto;margin-right:8px;';

    if (u) {
      const roleColors = { admin:'#6366f1', salesman:'#f59e0b', delivery:'#10b981', customer:'#3b82f6' };
      const roleEmoji  = { admin:'🛡️', salesman:'🏷️', delivery:'🚚', customer:'👤' };
      badge.innerHTML = `
        <span style="padding:2px 8px;border-radius:99px;background:rgba(99,102,241,.1);color:${roleColors[u.role]||'#64748b'};font-weight:600;border:1px solid rgba(99,102,241,.15)">
          ${roleEmoji[u.role]||'👤'} ${u.name.split(' ')[0]}
        </span>
        <a href="login.html" onclick="SM.signOut(event)" style="color:#64748b;text-decoration:none;font-size:.65rem" title="Sign out">✕</a>`;
    } else {
      badge.innerHTML = `<a href="login.html" style="color:#6366f1;text-decoration:none;font-weight:600;background:rgba(99,102,241,.1);padding:2px 10px;border-radius:99px;border:1px solid rgba(99,102,241,.2)">Sign In</a>`;
    }
    headerTop.appendChild(badge);

    // Also update the navbar auth area if present
    this.renderNavAuth();
  },

  renderNavAuth() {
    const area = document.getElementById('navAuth');
    if (!area) return;
    const u = this.currentUser;
    if (u) {
      const roleLinks = {
        admin:    '<a href="admin.html" style="color:#a78bfa;font-weight:600">⚙️ Admin</a>',
        salesman: '<a href="salesman.html" style="color:#f59e0b;font-weight:600">🏷️ Portal</a>',
        delivery: '<a href="delivery.html" style="color:#10b981;font-weight:600">🚚 Portal</a>',
        customer: ''
      };
      area.innerHTML = `
        ${roleLinks[u.role] || ''}
        <span style="color:#334155;font-size:.82rem">Hi, <strong style="color:#0f172a">${u.name.split(' ')[0]}</strong></span>
        <button onclick="SM.signOut()" style="background:rgba(239,68,68,.08);color:#ef4444;border:1px solid rgba(239,68,68,.2);padding:5px 12px;border-radius:8px;font-size:.78rem;cursor:pointer;font-family:inherit">Sign Out</button>`;
    } else {
      area.innerHTML = `<a href="login.html" style="background:linear-gradient(135deg,#6d28d9,#7c3aed);color:#fff;padding:7px 18px;border-radius:10px;font-weight:600;font-size:.82rem;text-decoration:none">Sign In</a>`;
    }
  },

  signOut(e) {
    if (e) e.preventDefault();
    localStorage.removeItem('sm_token');
    localStorage.removeItem('sm_user');
    window.location.href = 'login.html';
  },

  // ── LISTENERS ────────────────────────────────────────────────
  setupListeners() {
    // FAB open/close
    document.getElementById('chatFab')?.addEventListener('click', () => this.togglePanel());
    document.getElementById('closeChat')?.addEventListener('click', () => this.togglePanel(false));
    document.getElementById('minimizeChat')?.addEventListener('click', () => this.togglePanel(false));

    // Clear chat
    document.getElementById('clearChatBtn')?.addEventListener('click', () => this.clearChat());

    // Download chat
    document.getElementById('downloadChatBtn')?.addEventListener('click', () => this.downloadChat());

    // Send
    document.getElementById('sendBtn')?.addEventListener('click', () => this.sendMessage());

    // Textarea
    const input = document.getElementById('chatInput');
    if (input) {
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this.sendMessage(); }
      });
      input.addEventListener('input', () => {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 120) + 'px';
        // Character counter
        const counter = document.getElementById('charCounter');
        if (counter) {
          const len = input.value.length;
          counter.textContent = `${len} / 1000`;
          counter.classList.toggle('counter-warn', len > 800);
          counter.classList.toggle('counter-limit', len >= 1000);
        }
      });
    }

    // Voice
    document.getElementById('voiceBtn')?.addEventListener('click', () => {
      if (typeof toggleVoice === 'function') {
        toggleVoice(
          (t, final) => {
            const inp = document.getElementById('chatInput');
            if (inp) inp.value = t;
            if (final) setTimeout(() => this.sendMessage(), 400);
          },
          err => this.appendSystem(err)
        );
      }
    });

    // Persona chips
    document.querySelectorAll('.persona-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        document.querySelectorAll('.persona-chip').forEach(c => c.classList.remove('active'));
        chip.classList.add('active');
        this.persona = chip.dataset.persona;
        this.appendSystem(`Switched to ${chip.textContent.trim()} mode.`);
      });
    });

    // Language dropdown
    document.getElementById('langBtn')?.addEventListener('click', e => {
      e.stopPropagation();
      document.getElementById('langDropdown')?.classList.toggle('open');
    });
    document.querySelectorAll('.lang-option').forEach(opt => {
      opt.addEventListener('click', () => {
        if (typeof setVoiceLang === 'function') setVoiceLang(opt.dataset.lang);
        const btn = document.getElementById('langBtn');
        if (btn) btn.innerHTML = `${opt.dataset.flag} <span>▾</span>`;
        document.querySelectorAll('.lang-option').forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        document.getElementById('langDropdown')?.classList.remove('open');
      });
    });
    document.addEventListener('click', () =>
      document.getElementById('langDropdown')?.classList.remove('open')
    );

    // Cart events — restart abandon timer
    window.addEventListener('cartUpdated', e => {
      if (e.detail.length > 0 && typeof startCartAbandonTimer === 'function')
        startCartAbandonTimer(t => this.handleProactiveIntent(t));
    });

    // 📸 Camera / Image upload for return verification
    document.getElementById('cameraBtn')?.addEventListener('click', () => {
      document.getElementById('imageUploadInput')?.click();
    });
    document.getElementById('imageUploadInput')?.addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = async (ev) => {
        const dataUrl = ev.target.result;
        const base64 = dataUrl.split(',')[1];
        this.appendImageUser(dataUrl);
        await this.sendImageMessage(base64, file.type);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });
  },

  appendImageUser(dataUrl) {
    const container = document.getElementById('messagesContainer');
    if (!container) return;
    const wrap = document.createElement('div');
    wrap.className = 'msg-row user';
    wrap.innerHTML = `
      <div class="msg-content">
        <div class="msg-bubble" style="padding:6px;background:linear-gradient(135deg,#6366f1,#8b5cf6);border-radius:16px 16px 4px 16px">
          <img src="${dataUrl}" alt="Return photo" style="max-width:200px;border-radius:10px;display:block" />
          <div style="font-size:.7rem;color:rgba(255,255,255,.8);margin-top:4px;text-align:center">📸 Product return photo</div>
        </div>
      </div>`;
    container.appendChild(wrap);
    this.scrollBottom();
  },

  async sendImageMessage(base64, mimeType) {
    const container = document.getElementById('messagesContainer');
    const u = this.currentUser;
    this.appendSystem('🔍 Analyzing your product image...');
    try {
      const resp = await fetch('/api/chat/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: base64, mimeType,
          sessionId: sessionStorage.getItem('sm_session_id'),
          userId: u?.id || null
        })
      });
      const data = await resp.json();
      container?.querySelector('.msg-system:last-child')?.remove();
      const card = document.createElement('div');
      card.className = 'msg-row bot';
      card.innerHTML = `
        <div class="bot-avatar" style="font-size:1.2rem">🤖</div>
        <div class="msg-content"><div class="msg-bubble">
          <div style="background:linear-gradient(135deg,rgba(99,102,241,.08),rgba(139,92,246,.08));border:1.5px solid rgba(99,102,241,.2);border-radius:12px;padding:12px 14px;margin:4px 0">
            <div style="font-size:.72rem;font-weight:700;color:#6366f1;letter-spacing:.05em;margin-bottom:6px">📸 RETURN VERIFICATION RESULT</div>
            <div style="font-size:.85rem;line-height:1.6;color:#1e293b">${(data.assessment || 'Could not analyze.').replace(/\n/g,'<br>')}</div>
          </div>
        </div></div>`;
      container?.appendChild(card);
      this.scrollBottom();
    } catch(_) {
      container?.querySelector('.msg-system:last-child')?.remove();
      this.appendSystem('❌ Image analysis failed. Please try again.');
    }
  },

  // ── PANEL TOGGLE ─────────────────────────────────────────────
  togglePanel(open) {
    const panel   = document.getElementById('chatPanel');
    const fab     = document.getElementById('chatFab');
    const notif   = document.getElementById('fabNotif');
    const popup   = document.getElementById('proactivePopup');

    const isOpen  = panel?.classList.contains('open');
    const shouldOpen = open !== undefined ? open : !isOpen;

    // Remove any inline style overrides so CSS classes take effect
    panel?.removeAttribute('style');

    panel?.classList.toggle('open', shouldOpen);
    fab?.classList.toggle('open', shouldOpen);

    const fabIcon = fab?.querySelector('.fab-icon');
    if (fabIcon) fabIcon.textContent = shouldOpen ? '✕' : '🤖';

    notif?.classList.remove('show');
    popup?.classList.remove('show');
  },

  // ── WELCOME ──────────────────────────────────────────────────
  showWelcome() {
    if (this.messages.length > 0) return;
    const h = new Date().getHours();
    const greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
    const u = this.currentUser;

    let welcomeMsg, qrType;

    if (u && u.role === 'customer') {
      welcomeMsg =
        `${greet}, **${u.name.split(' ')[0]}**! 👋 Welcome back to **ShopMind AI**.\n\n` +
        `I know you — you can ask me to track your orders, find products, or grab a deal. What can I do for you today?`;
      qrType = 'loggedIn';
    } else if (u && u.role === 'admin') {
      welcomeMsg =
        `${greet}, **${u.name}**! 🛡️ You're logged in as **Admin**.\n\n` +
        `Ask me anything about store orders, products, or customers. Or head to the [Admin Dashboard](admin.html).`;
      qrType = 'start';
    } else if (u && u.role === 'salesman') {
      welcomeMsg =
        `${greet}, **${u.name.split(' ')[0]}**! 🏷️ You're logged in as **Salesman**.\n\n` +
        `Need product insights, stock info, or order help? I'm here! Or visit your [Salesman Portal](salesman.html).`;
      qrType = 'start';
    } else if (u && u.role === 'delivery') {
      welcomeMsg =
        `${greet}, **${u.name.split(' ')[0]}**! 🚚 You're logged in as a **Delivery Agent**.\n\n` +
        `Ask me about delivery statuses or visit your [Delivery Portal](delivery.html).`;
      qrType = 'start';
    } else {
      welcomeMsg =
        `${greet}! 👋 I'm **ShopMind AI**, your personal shopping assistant powered by Gemini.\n\n` +
        `I can help you find products, track orders, get deals, and much more. [Sign in](login.html) for a personalised experience!`;
      qrType = 'start';
    }

    this.appendBot(welcomeMsg);
    this.showQR(qrType);
  },

  // ── SEND MESSAGE ─────────────────────────────────────────────
  async sendMessage(text) {
    const input = document.getElementById('chatInput');
    const msg = (text || input?.value || '').trim();
    if (!msg || this.isStreaming) return;

    if (input) { input.value = ''; input.style.height = 'auto'; }
    this.hideQR();
    this.appendUser(msg);
    this.checkSentiment(msg);
    this.messageCount++;

    this.messages.push({ role: 'user', parts: [{ text: msg }] });

    const typingId = this.showTyping();
    this.isStreaming = true;
    this.setSend(true);

    let botEl = null;

    await callGeminiStream(
      null,
      this.messages,
      this.persona,

      // onChunk — token by token streaming
      (chunk, accumulated) => {
        this.removeTyping(typingId);
        if (!botEl) botEl = this.appendBot('', true);
        this.updateBubble(botEl, accumulated);
      },

      // onDone — finalize
      (finalText) => {
        this.isStreaming = false;
        this.setSend(false);
        this.removeTyping(typingId);

        if (!botEl) botEl = this.appendBot(finalText, false);
        else {
          // Streaming finished: inject action buttons now
          const meta = botEl.querySelector('.msg-meta');
          if (meta && !meta.querySelector('.msg-actions')) {
            const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            meta.innerHTML = `
              <div class="msg-time">${t}</div>
              <div class="msg-actions">
                <button class="msg-action-btn copy-btn" title="Copy message" onclick="SM.copyMessage(this)">📋</button>
                <div class="msg-reactions">
                  <button class="reaction-btn" title="Helpful" onclick="SM.reactMessage(this, '👍')">👍</button>
                  <button class="reaction-btn" title="Not helpful" onclick="SM.reactMessage(this, '👎')">👎</button>
                  <button class="reaction-btn" title="Interesting" onclick="SM.reactMessage(this, '🤔')">🤔</button>
                  <button class="reaction-btn" title="Love it" onclick="SM.reactMessage(this, '❤️')">❤️</button>
                </div>
              </div>`;
          }
        }

        // Clean bubble and inject rich cards
        this.parseTokens(finalText, botEl);

        this.messages.push({ role: 'model', parts: [{ text: finalText }] });

        if (this.messageCount >= 2) this.showQR('post');
        if (this.messageCount >= 6 && !this.ratingShown) {
          this.ratingShown = true;
          setTimeout(() => {
            const r = document.getElementById('ratingWidget');
            if (r) r.style.display = 'flex';
          }, 2000);
        }
        this.userScrolledUp = false;
        this.scrollBottom();
      },

      // onError
      err => {
        this.isStreaming = false;
        this.setSend(false);
        this.removeTyping(typingId);
        this.appendBot(`⚠️ ${err}`);
      }
    );
  },

  // ── DOM HELPERS ──────────────────────────────────────────────
  appendUser(text) {
    const c = document.getElementById('messagesContainer');
    const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const el = document.createElement('div');
    el.className = 'msg-row user';
    el.innerHTML = `
      <div class="msg-avatar">👤</div>
      <div class="msg-content">
        <div class="msg-bubble">${this.escHtml(text)}</div>
        <div class="msg-time">${t}</div>
      </div>`;
    c?.appendChild(el);
    this.scrollBottom();
  },

  appendBot(text, streaming = false) {
    const c = document.getElementById('messagesContainer');
    const t = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const el = document.createElement('div');
    el.className = 'msg-row bot';
    el.innerHTML = `
      <div class="msg-avatar">🤖</div>
      <div class="msg-content">
        <div class="msg-bubble">${streaming ? '<span class="cursor">▍</span>' : this.fmt(text)}</div>
        <div class="msg-meta">
          <div class="msg-time">${t}</div>
          ${!streaming ? `<div class="msg-actions">
            <button class="msg-action-btn copy-btn" title="Copy message" onclick="SM.copyMessage(this)">📋</button>
            <div class="msg-reactions">
              <button class="reaction-btn" title="Helpful" onclick="SM.reactMessage(this, '👍')">👍</button>
              <button class="reaction-btn" title="Not helpful" onclick="SM.reactMessage(this, '👎')">👎</button>
              <button class="reaction-btn" title="Interesting" onclick="SM.reactMessage(this, '🤔')">🤔</button>
              <button class="reaction-btn" title="Love it" onclick="SM.reactMessage(this, '❤️')">❤️</button>
            </div>
          </div>` : ''}
        </div>
      </div>`;
    c?.appendChild(el);
    this.scrollBottom();
    return el;
  },

  appendSystem(text) {
    const c = document.getElementById('messagesContainer');
    const el = document.createElement('div');
    el.style.cssText = 'text-align:center;font-size:0.72rem;color:#64748b;padding:4px 0;background:rgba(99,102,241,.05);border-radius:8px;margin:2px 8px;';
    el.textContent = text;
    c?.appendChild(el);
    this.scrollBottom();
  },

  updateBubble(el, text) {
    const bubble = el.querySelector('.msg-bubble');
    if (!bubble) return;
    const clean = text
      .replace(/\[PRODUCT:[^\]]+\]/g, '')
      .replace(/\[ORDER:[^\]]+\]/g, '')
      .replace(/\[COUPON:[^\]]+\]/g, '')
      .replace(/\[ESCALATE:[^\]]+\]/g, '');
    bubble.innerHTML = this.fmt(clean) + '<span class="cursor">▍</span>';
    this.scrollBottom();
  },

  // ── TOKEN PARSER ─────────────────────────────────────────────
  parseTokens(text, msgEl) {
    const content = msgEl?.querySelector('.msg-content');
    if (!content) return;

    // Product cards — robust regex: last colon-delimited field is price
    const prodMatches = [...text.matchAll(/\[PRODUCT:([^\]]+)\]/g)];
    if (prodMatches.length) {
      const row = document.createElement('div');
      row.className = 'chat-products-row';
      prodMatches.forEach(([, inner]) => {
        const parts = inner.split(':');
        // parts: [name, ...possibleEmojiParts, price]
        // Price is always the last numeric segment
        const priceStr = parts[parts.length - 1].trim();
        const priceNum = parseFloat(priceStr);
        const emojiClean = (parts[parts.length - 2] || '').trim();
        const nameClean = parts.slice(0, parts.length - 2).join(':').trim();

        const card = document.createElement('div');
        card.className = 'chat-product-card';
        const displayPrice = isNaN(priceNum) ? '0.00' : priceNum.toFixed(2);
        card.innerHTML = `
          <div class="chat-product-emoji">${emojiClean || '🛍️'}</div>
          <div class="chat-product-details">
            <div class="chat-product-name">${nameClean}</div>
            <div class="chat-product-price">₹${displayPrice}</div>
            <button class="chat-add-btn" onclick="addToCart({id:Date.now(),name:'${nameClean.replace(/'/g,"\\'")}',emoji:'${emojiClean}',price:${isNaN(priceNum)?0:priceNum}})">Add to Cart 🛒</button>
          </div>`;
        row.appendChild(card);
      });
      content.insertBefore(row, content.querySelector('.msg-meta'));
    }

    // Order tracker
    const ordMatch = text.match(/\[ORDER:([^:]+):(\d+)\]/);
    if (ordMatch) {
      const tracker = this.buildTracker({ id: ordMatch[1].trim(), status: parseInt(ordMatch[2]) });
      content.insertBefore(tracker, content.querySelector('.msg-meta'));
    }

    // Coupon
    const cpnMatch = text.match(/\[COUPON:([^:]+):([^\]]+)\]/);
    if (cpnMatch) {
      const code = cpnMatch[1].trim();
      const card = document.createElement('div');
      card.className = 'coupon-card';
      card.innerHTML = `
        <div class="coupon-label">🎁 Special Offer</div>
        <div class="coupon-code">${code}</div>
        <div class="coupon-desc">${cpnMatch[2].trim()}</div>
        <button class="coupon-apply-btn" onclick="navigator.clipboard.writeText('${code}'); if(window.applyPendingCoupon) applyPendingCoupon('${code}'); this.textContent='✅ Copied & Saved!'">Copy Code</button>`;
      content.insertBefore(card, content.querySelector('.msg-meta'));
    }

    // Escalation
    const escMatch = text.match(/\[ESCALATE:([^\]]*)\]/);
    if (escMatch) {
      const reason = escMatch[1].trim() || 'Customer requested human agent';
      const card = document.createElement('div');
      card.className = 'escalation-card';
      card.innerHTML = `
        <div class="esc-title">👤 Connect with a Human Agent</div>
        <div class="esc-desc">Our support team is standing by. Leave your message and we'll get back to you within minutes.</div>
        <textarea class="esc-textarea" id="escMsg_${Date.now()}" placeholder="Describe your issue in detail…" rows="3"></textarea>
        <button class="esc-connect-btn" onclick="SM.submitTicket(this, '${reason.replace(/'/g,"\\'")}')">🎯 Submit Support Request</button>`;
      content.insertBefore(card, content.querySelector('.msg-meta'));
    }

    // Update bubble — strip tokens
    const bubble = content.querySelector('.msg-bubble');
    if (bubble) {
      const cleaned = text
        .replace(/\[PRODUCT:[^\]]+\]/g, '')
        .replace(/\[ORDER:[^\]]+\]/g, '')
        .replace(/\[COUPON:[^\]]+\]/g, '')
        .replace(/\[ESCALATE:[^\]]*\]/g, '')
        .trim();
      bubble.innerHTML = this.fmt(cleaned);
    }
  },

  buildTracker(order) {
    const steps = [
      { label: 'Order Placed',     icon: '📋' },
      { label: 'Processing',       icon: '⚙️' },
      { label: 'Shipped',          icon: '📦' },
      { label: 'Out for Delivery', icon: '🚚' },
      { label: 'Delivered',        icon: '✅' }
    ];
    const el = document.createElement('div');
    el.className = 'chat-order-tracker';
    el.innerHTML = `
      <div class="tracker-title">Order Status</div>
      <div class="tracker-order-id">${order.id}</div>
      <div class="tracker-steps">
        ${steps.map((s, i) => {
          const n = i + 1;
          const cls = n < order.status ? 'done' : n === order.status ? 'active' : '';
          return `<div class="tracker-step ${cls}">
            <div class="step-dot">${cls === 'done' ? '✓' : s.icon}</div>
            <div class="step-info">
              <div class="step-label">${s.label}</div>
              ${cls ? `<div class="step-date">${cls === 'active' ? 'In Progress' : 'Completed'}</div>` : ''}
            </div>
          </div>`;
        }).join('')}
      </div>`;
    return el;
  },

  // ── TYPING ───────────────────────────────────────────────────
  showTyping() {
    const c = document.getElementById('messagesContainer');
    const id = 'typing-' + Date.now();
    const el = document.createElement('div');
    el.className = 'msg-row bot'; el.id = id;
    el.innerHTML = `
      <div class="msg-avatar">🤖</div>
      <div class="msg-content">
        <div class="msg-bubble typing-bubble">
          <div class="typing-dot"></div><div class="typing-dot"></div><div class="typing-dot"></div>
        </div>
      </div>`;
    c?.appendChild(el);
    this.scrollBottom();
    return id;
  },
  removeTyping(id) { document.getElementById(id)?.remove(); },

  // ── QUICK REPLIES ────────────────────────────────────────────
  showQR(type) {
    const c = document.getElementById('quickReplies');
    if (!c) return;
    c.innerHTML = (this.QUICK_REPLIES[type] || [])
      .map(r => `<button class="qr-chip" onclick="SM.sendMessage('${r.replace(/'/g, "\\'")}')">${r}</button>`)
      .join('');
  },
  hideQR() {
    const c = document.getElementById('quickReplies');
    if (c) c.innerHTML = '';
  },

  // ── SENTIMENT ────────────────────────────────────────────────
  checkSentiment(text) {
    const lower = text.toLowerCase();
    const hits = this.FRUSTRATION_WORDS.filter(w => lower.includes(w)).length;
    if (hits > 0) this.frustrationScore += hits;
    else if (/thank|great|awesome|love|perfect/.test(lower))
      this.frustrationScore = Math.max(0, this.frustrationScore - 1);
    this.updateMood();
  },
  updateMood() {
    const panel = document.getElementById('chatPanel');
    const ind   = document.getElementById('moodText');
    let mood, emoji, label;
    if (this.frustrationScore >= 4)      { mood = 'frustrated'; emoji = '😤'; label = 'Escalating...'; }
    else if (this.frustrationScore >= 2) { mood = 'concerned';  emoji = '😟'; label = 'I can help!'; }
    else                                  { mood = 'happy';      emoji = '😊'; label = 'Feeling good'; }
    panel?.classList.remove('mood-happy', 'mood-frustrated', 'mood-concerned');
    panel?.classList.add(`mood-${mood}`);
    if (ind) ind.textContent = `${emoji} ${label}`;
  },

  // ── PROACTIVE ────────────────────────────────────────────────
  handleProactiveIntent(type) {
    const map = {
      checkout_idle: "I need help completing my order.",
      cart_abandon:  "Can you find me a discount code for my cart?",
      repeat_visit:  "Can you compare this product with similar ones?",
      long_scroll:   "I'm looking for something specific. Can you help me?"
    };
    const msg = map[type];
    if (msg) {
      if (!document.getElementById('chatPanel')?.classList.contains('open'))
        this.togglePanel(true);
      this.sendMessage(msg);
    }
  },

  // ── UTILS ────────────────────────────────────────────────────
  setSend(disabled) {
    const btn = document.getElementById('sendBtn');
    if (btn) btn.disabled = disabled;
  },
  scrollBottom() {
    if (this.userScrolledUp) return; // smart scroll: don't force scroll while user reads
    const c = document.getElementById('messagesContainer');
    if (c) c.scrollTop = c.scrollHeight;
  },
  escHtml(t) {
    return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  },
  fmt(text) {
    if (!text) return '';
    return text
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g,     '<em>$1</em>')
      .replace(/`(.+?)`/g,       '<code>$1</code>')
      .replace(/^### (.+)$/gm,   '<h4>$1</h4>')
      .replace(/^## (.+)$/gm,    '<h3>$1</h3>')
      .replace(/^- (.+)$/gm,     '<li>$1</li>')
      .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
      .replace(/\n/g,            '<br>');
  },

  // ── SUBMIT SUPPORT TICKET ────────────────────────────────────────
  async submitTicket(btn, reason) {
    const card = btn.closest('.escalation-card');
    const textarea = card?.querySelector('textarea');
    const message = textarea?.value.trim();
    if (!message) { textarea?.classList.add('shake'); setTimeout(()=>textarea?.classList.remove('shake'),400); return; }

    btn.disabled = true;
    btn.textContent = '⏳ Submitting…';

    const user = JSON.parse(localStorage.getItem('sm_user') || 'null');
    const sessionId = sessionStorage.getItem('sm_session_id') || 'anon';

    try {
      const res = await fetch('/api/support-ticket', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, reason, sessionId, userId: user?.id || null })
      });
      const data = await res.json();
      if (data.success) {
        card.innerHTML = `
          <div class="esc-title">✅ Ticket Submitted!</div>
          <div class="esc-desc">Your ticket <strong>${data.ticketRef}</strong> has been created. A human agent will contact you at <strong>${user?.email || 'your email'}</strong> shortly.</div>
          <div class="esc-hint">💬 Average response time: under 5 minutes</div>`;
        this.appendSystem('🎟️ Ticket ' + data.ticketRef + ' submitted — a human will reply soon.');
      } else {
        btn.textContent = '❌ Failed — Try Again';
        btn.disabled = false;
      }
    } catch(e) {
      btn.textContent = '❌ Network Error — Try Again';
      btn.disabled = false;
    }
  },

  // ── COPY BOT MESSAGE ─────────────────────────────────────────
  copyMessage(btn) {
    const bubble = btn.closest('.msg-content')?.querySelector('.msg-bubble');
    if (!bubble) return;
    const text = bubble.innerText || bubble.textContent;
    navigator.clipboard.writeText(text).then(() => {
      btn.textContent = '✅';
      btn.title = 'Copied!';
      setTimeout(() => { btn.textContent = '📋'; btn.title = 'Copy message'; }, 1800);
    }).catch(() => {
      btn.textContent = '❌';
      setTimeout(() => { btn.textContent = '📋'; btn.title = 'Copy message'; }, 1500);
    });
  },

  // ── EMOJI REACTION ────────────────────────────────────────────
  reactMessage(btn, emoji) {
    const row = btn.closest('.msg-reactions');
    if (!row) return;
    // Toggle: remove active from siblings, set this one
    const wasActive = btn.classList.contains('reaction-active');
    row.querySelectorAll('.reaction-btn').forEach(b => b.classList.remove('reaction-active'));
    if (!wasActive) {
      btn.classList.add('reaction-active');
      // Show a brief thank-you system message
      this.appendSystem(`You reacted ${emoji} to the last message.`);
    }
  },

  // ── CLEAR CHAT ────────────────────────────────────────────────
  clearChat() {
    if (this.isStreaming) return;
    if (!confirm('Start a fresh conversation? This will clear the current chat.')) return;
    this.messages = [];
    this.messageCount = 0;
    this.ratingShown = false;
    this.frustrationScore = 0;
    this.userScrolledUp = false;
    const container = document.getElementById('messagesContainer');
    if (container) container.innerHTML = '';
    const ratingWidget = document.getElementById('ratingWidget');
    if (ratingWidget) ratingWidget.style.display = 'none';
    this.updateMood();
    this.showWelcome();
    this.appendSystem('🗑️ Chat cleared. Starting fresh!');
  },

  // ── DOWNLOAD CHAT ─────────────────────────────────────────────
  downloadChat() {
    if (this.messages.length === 0) {
      this.appendSystem('⚠️ Nothing to download yet — start a conversation first!');
      return;
    }
    const lines = ['ShopMind AI — Conversation Export', '=' .repeat(50), ''];
    this.messages.forEach(m => {
      const role = m.role === 'user' ? 'You' : 'ShopMind AI';
      const text = m.parts[0]?.text || '';
      lines.push(`[${role}]`);
      lines.push(text);
      lines.push('');
    });
    lines.push('=' .repeat(50));
    lines.push(`Exported on ${new Date().toLocaleString()}`);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `shopmind-chat-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.appendSystem('⬇️ Conversation downloaded as .txt file.');
  }
};

document.addEventListener('DOMContentLoaded', () => SM.init());
