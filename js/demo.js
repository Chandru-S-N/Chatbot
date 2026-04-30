// ============================================================
//  ShopMind AI — Live Demo Auto-Play Controller
//  Scenarios: Guest · Customer · Admin  (21 questions total)
// ============================================================

const ShopMindDemo = {
  isRunning:       false,
  stopRequested:   false,
  currentScenario: null,

  // ── SCENARIO DEFINITIONS ─────────────────────────────────────
  SCENARIOS: {
    guest: {
      label:    'Guest Visitor',
      icon:     '🚶',
      color:    '#64748b',
      gradient: 'linear-gradient(135deg,#475569,#64748b)',
      tagline:  'Browsing without signing in',
      user:     null,
      questions: [
        'What kinds of products do you sell on ShopMind?',
        'Are there any ongoing sales or discounts right now? 🏷️',
        'Show me your best wireless headphones 🎧',
        'What is the return and refund policy?',
        'How many days does delivery usually take?',
        'Can you give me a discount coupon code I can use today?',
        'What is the most affordable electronics product you have?'
      ]
    },

    customer: {
      label:    'Customer',
      icon:     '👤',
      color:    '#3b82f6',
      gradient: 'linear-gradient(135deg,#3b82f6,#6366f1)',
      tagline:  'Personalised shopping experience',
      user:     { id: 'demo-cust-1', name: 'Priya Sharma', email: 'priya@demo.in', role: 'customer' },
      questions: [
        'Hi Priya here! Can you check the status of my recent orders?',
        'I need a birthday gift for my sister under ₹5,000 — any suggestions?',
        'Do you sell waterproof Bluetooth speakers? Compare the options.',
        'Is the Ergonomic Office Chair currently in stock?',
        'How do I apply the SAVE15 coupon to my next purchase?',
        'Compare the Smart Fitness Tracker Pro vs the Wireless Headphones for daily use.',
        'I am quite frustrated — my last delivery arrived 4 days late. I want to speak to someone!'
      ]
    },

    admin: {
      label:    'Admin / Manager',
      icon:     '🛡️',
      color:    '#6366f1',
      gradient: 'linear-gradient(135deg,#6366f1,#8b5cf6)',
      tagline:  'Full store analytics & management view',
      user:     { id: 'admin-1', name: 'Admin', email: 'admin@shopmind.ai', role: 'admin' },
      questions: [
        'Give me a quick summary of total store revenue so far.',
        'Which products are critically low on stock and need restocking urgently?',
        'How many open customer support tickets do we currently have?',
        'Show me the status breakdown of our most recent 5 orders.',
        'How many customers have signed up on the platform in total?',
        'Give me a prioritised restock list for this week based on inventory.',
        'Are there any escalated or unresolved customer complaints I should address today?'
      ]
    }
  },

  // ── OPEN SELECTION MODAL ─────────────────────────────────────
  openModal() {
    const overlay = document.getElementById('demoModalOverlay');
    if (!overlay) return;
    overlay.classList.add('open');
    this._renderCards();
  },

  closeModal() {
    document.getElementById('demoModalOverlay')?.classList.remove('open');
  },

  _renderCards() {
    const container = document.getElementById('demoModalCards');
    if (!container) return;
    container.innerHTML = Object.entries(this.SCENARIOS).map(([key, s]) => `
      <div class="demo-card" onclick="ShopMindDemo.startDemo('${key}')">
        <div class="demo-card-icon" style="background:${s.gradient}">${s.icon}</div>
        <div class="demo-card-body">
          <div class="demo-card-title">${s.label}</div>
          <div class="demo-card-tagline">${s.tagline}</div>
          <ul class="demo-card-qs">
            ${s.questions.slice(0, 3).map(q =>
              `<li>${q.length > 52 ? q.substring(0, 52) + '…' : q}</li>`
            ).join('')}
            <li class="demo-more">+ ${s.questions.length - 3} more questions</li>
          </ul>
        </div>
        <button class="demo-card-start" style="background:${s.gradient}">▶ Start Demo</button>
      </div>
    `).join('');
  },

  // ── START AUTO-PLAY ──────────────────────────────────────────
  async startDemo(scenarioKey) {
    if (this.isRunning) this.stopDemo();
    const scenario = this.SCENARIOS[scenarioKey];
    if (!scenario) return;

    this.closeModal();
    this.isRunning     = true;
    this.stopRequested = false;
    this.currentScenario = scenarioKey;

    // 1) Set / clear user in localStorage
    if (scenario.user) {
      localStorage.setItem('sm_user', JSON.stringify(scenario.user));
      localStorage.removeItem('sm_token'); // demo uses guest token level
    } else {
      localStorage.removeItem('sm_user');
      localStorage.removeItem('sm_token');
    }

    // 2) Re-sync SM state
    if (window.SM) {
      SM.currentUser      = scenario.user;
      SM.messages         = [];
      SM.messageCount     = 0;
      SM.ratingShown      = false;
      SM.frustrationScore = 0;
      SM.userScrolledUp   = false;
      const container = document.getElementById('messagesContainer');
      if (container) container.innerHTML = '';
      const ratingEl = document.getElementById('ratingWidget');
      if (ratingEl) ratingEl.style.display = 'none';
      SM.renderUserBadge();
      SM.updateMood();
    }

    // 3) Open chat panel
    if (window.SM) SM.togglePanel(true);

    // 4) Show demo UI chrome
    this._showBanner(scenario);
    this._showProgressBar();

    // 5) Short pause, then welcome message
    await this._sleep(700);
    if (window.SM) SM.showWelcome();

    // 6) Loop questions
    const qs = scenario.questions;
    for (let i = 0; i < qs.length; i++) {
      if (this.stopRequested) break;

      // Wait a beat between questions
      const gap = i === 0 ? 2400 : 3200;
      await this._sleep(gap);
      if (this.stopRequested) break;

      // Update progress before asking
      this._updateProgress(i + 1, qs.length, scenario, qs[i]);

      // Send the question
      if (window.SM) SM.sendMessage(qs[i]);

      // Wait for streaming start then end
      await this._sleep(600);
      await this._waitForStreamingDone();
      await this._sleep(900); // short pause after each answer so it reads naturally
    }

    // 7) Finish
    if (!this.stopRequested) {
      this._updateProgress(qs.length, qs.length, scenario, '✅ Demo complete!');
      await this._sleep(3500);
    }
    this._endDemo();
  },

  // ── BANNER INSIDE CHAT PANEL ─────────────────────────────────
  _showBanner(scenario) {
    let bar = document.getElementById('demoBanner');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'demoBanner';
      const chatPanel = document.getElementById('chatPanel');
      if (chatPanel) chatPanel.prepend(bar);
    }
    bar.className = 'demo-panel-banner';
    bar.style.background = scenario.gradient;
    bar.innerHTML = `
      <span class="demo-banner-label">🎬 DEMO MODE &nbsp;·&nbsp; ${scenario.icon} ${scenario.label}</span>
      <button class="demo-banner-stop" onclick="ShopMindDemo.stopDemo()">⏹ Stop</button>`;
    bar.style.display = 'flex';
  },

  // ── TOP PROGRESS BAR ─────────────────────────────────────────
  _showProgressBar() {
    document.getElementById('demoProgressBar')?.classList.add('show');
    this._updateProgress(0, 1, { label: '' }, 'Preparing demo…');
  },

  _updateProgress(current, total, scenario, question) {
    const fill  = document.getElementById('demoProgressFill');
    const label = document.getElementById('demoProgressLabel');
    const pct   = total > 0 ? Math.round((current / total) * 100) : 0;
    if (fill)  fill.style.width = pct + '%';
    if (label) label.textContent =
      current < total
        ? `${scenario.icon || ''} Q${current}/${total} — ${question.length > 65 ? question.substring(0, 65) + '…' : question}`
        : `✅ Demo complete (${total} questions)`;
  },

  // ── STOP / CLEANUP ───────────────────────────────────────────
  stopDemo() {
    this.stopRequested = true;
    this._endDemo();
  },

  _endDemo() {
    this.isRunning = false;
    document.getElementById('demoProgressBar')?.classList.remove('show');
    const bar = document.getElementById('demoBanner');
    if (bar) bar.style.display = 'none';
  },

  // ── HELPERS ──────────────────────────────────────────────────
  _waitForStreamingDone() {
    return new Promise(resolve => {
      const poll = () => {
        if (!window.SM || !SM.isStreaming) resolve();
        else setTimeout(poll, 250);
      };
      poll();
    });
  },

  _sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
};
