// ============================================================
//  ShopMind AI — Admin Dashboard (Charts + Live Data)
// ============================================================

// Simulated data
const ADMIN_DATA = {
  stats: {
    totalChats: 1847,
    resolved: 1623,
    escalated: 112,
    satisfaction: 94.2
  },

  hourlyMessages: [12, 8, 5, 3, 2, 4, 18, 45, 92, 134, 128, 110, 98, 87, 76, 95, 112, 143, 138, 120, 88, 62, 38, 24],

  issueCategories: [
    { label: 'Order Tracking', pct: 34, color: '#6c63ff' },
    { label: 'Product Inquiry', pct: 26, color: '#a78bfa' },
    { label: 'Returns & Refunds', pct: 18, color: '#10b981' },
    { label: 'Shipping Info', pct: 12, color: '#f59e0b' },
    { label: 'Discount/Coupons', pct: 7, color: '#ef4444' },
    { label: 'Other', pct: 3, color: '#475569' },
  ],

  weeklyResolution: [88, 91, 87, 94, 90, 96, 94],

  conversations: [
    { id: 1, name: 'Sarah M.', preview: 'Where is my order #ORD-7823?', time: '2m ago', sentiment: 'happy', color: '#6c63ff', initials: 'SM' },
    { id: 2, name: 'James T.', preview: 'I need to return this product, it broke immediately', time: '8m ago', sentiment: 'frustrated', color: '#ef4444', initials: 'JT' },
    { id: 3, name: 'Priya K.', preview: 'Can you recommend a gift under $50?', time: '15m ago', sentiment: 'happy', color: '#10b981', initials: 'PK' },
    { id: 4, name: 'Ahmed R.', preview: 'What is the shipping time to Dubai?', time: '23m ago', sentiment: 'neutral', color: '#f59e0b', initials: 'AR' },
    { id: 5, name: 'Clara B.', preview: 'Do you have any discount codes available?', time: '31m ago', sentiment: 'happy', color: '#a78bfa', initials: 'CB' },
    { id: 6, name: 'Mike D.', preview: 'This is the worst service I\'ve ever experienced', time: '45m ago', sentiment: 'frustrated', color: '#ef4444', initials: 'MD' },
    { id: 7, name: 'Yuki H.', preview: 'I love the wireless headphones, do they come in white?', time: '1h ago', sentiment: 'happy', color: '#34d399', initials: 'YH' },
    { id: 8, name: 'Tom W.', preview: 'My order was delivered but item is missing', time: '1h ago', sentiment: 'neutral', color: '#6c63ff', initials: 'TW' },
  ]
};

// Chart instances
let hourlyChart, donutChart, weeklyChart;

function initCharts() {
  // 1. Hourly messages bar chart
  const ctx1 = document.getElementById('hourlyChart')?.getContext('2d');
  if (ctx1) {
    const labels = Array.from({ length: 24 }, (_, i) => `${i}:00`);
    hourlyChart = new Chart(ctx1, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Messages',
          data: ADMIN_DATA.hourlyMessages,
          backgroundColor: ADMIN_DATA.hourlyMessages.map((v, i) => {
            const peak = Math.max(...ADMIN_DATA.hourlyMessages);
            const alpha = 0.3 + (v / peak) * 0.7;
            return `rgba(108, 99, 255, ${alpha})`;
          }),
          borderColor: 'rgba(108, 99, 255, 0.8)',
          borderWidth: 1,
          borderRadius: 4,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1a2235', titleColor: '#f1f5f9', bodyColor: '#94a3b8', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1 } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', maxTicksLimit: 8, font: { size: 11 } } },
          y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', font: { size: 11 } } }
        }
      }
    });
  }

  // 2. Issue categories donut chart
  const ctx2 = document.getElementById('donutChart')?.getContext('2d');
  if (ctx2) {
    donutChart = new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: ADMIN_DATA.issueCategories.map(c => c.label),
        datasets: [{
          data: ADMIN_DATA.issueCategories.map(c => c.pct),
          backgroundColor: ADMIN_DATA.issueCategories.map(c => c.color + 'cc'),
          borderColor: ADMIN_DATA.issueCategories.map(c => c.color),
          borderWidth: 2,
          hoverOffset: 8,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: { display: false },
          tooltip: { backgroundColor: '#1a2235', titleColor: '#f1f5f9', bodyColor: '#94a3b8', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1,
            callbacks: { label: (ctx) => ` ${ctx.label}: ${ctx.raw}%` }
          }
        }
      }
    });
  }

  // 3. Weekly resolution line chart
  const ctx3 = document.getElementById('weeklyChart')?.getContext('2d');
  if (ctx3) {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    weeklyChart = new Chart(ctx3, {
      type: 'line',
      data: {
        labels: days,
        datasets: [{
          label: 'Resolution Rate %',
          data: ADMIN_DATA.weeklyResolution,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.08)',
          borderWidth: 2,
          tension: 0.4,
          fill: true,
          pointBackgroundColor: '#10b981',
          pointBorderColor: '#080b16',
          pointBorderWidth: 2,
          pointRadius: 5,
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { backgroundColor: '#1a2235', titleColor: '#f1f5f9', bodyColor: '#94a3b8', borderColor: 'rgba(255,255,255,0.1)', borderWidth: 1, callbacks: { label: (ctx) => ` ${ctx.raw}% resolved` } } },
        scales: {
          x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', font: { size: 11 } } },
          y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', font: { size: 11 }, callback: v => v + '%' }, min: 80, max: 100 }
        }
      }
    });
  }
}

function renderStats() {
  const s = ADMIN_DATA.stats;
  const resRate = Math.round((s.resolved / s.totalChats) * 100);
  document.getElementById('statTotal').textContent = s.totalChats.toLocaleString();
  document.getElementById('statResolved').textContent = s.resolved.toLocaleString();
  document.getElementById('statEscalated').textContent = s.escalated;
  document.getElementById('statSatisfaction').textContent = s.satisfaction + '%';
  document.getElementById('statResRate').textContent = resRate + '% resolved';
}

function renderConversations() {
  const list = document.getElementById('convList');
  if (!list) return;
  list.innerHTML = ADMIN_DATA.conversations.map(c => `
    <div class="conv-item" onclick="openConversation(${c.id})">
      <div class="conv-avatar" style="background:${c.color}">${c.initials}</div>
      <div class="conv-info">
        <div class="conv-name">${c.name}</div>
        <div class="conv-preview">${c.preview}</div>
      </div>
      <div class="conv-meta">
        <div class="conv-time">${c.time}</div>
        <div class="conv-sentiment ${c.sentiment}">${c.sentiment}</div>
      </div>
    </div>`).join('');
}

function renderIssueBreakdown() {
  const container = document.getElementById('issueBreakdown');
  if (!container) return;
  container.innerHTML = ADMIN_DATA.issueCategories.map(c => `
    <div class="issue-bar">
      <div class="issue-bar-top">
        <span class="issue-bar-label">${c.label}</span>
        <span class="issue-bar-pct">${c.pct}%</span>
      </div>
      <div class="issue-bar-track">
        <div class="issue-bar-fill" style="width:0;background:${c.color}" data-width="${c.pct}%"></div>
      </div>
    </div>`).join('');

  // Animate bars
  setTimeout(() => {
    document.querySelectorAll('.issue-bar-fill').forEach(el => {
      el.style.width = el.dataset.width;
    });
  }, 300);
}

function openConversation(id) {
  const conv = ADMIN_DATA.conversations.find(c => c.id === id);
  if (conv) alert(`[Demo] Opening conversation with ${conv.name}.\n\nIn production, this would open the full chat transcript.`);
}

// Simulate live counter updates
function startLiveUpdates() {
  setInterval(() => {
    ADMIN_DATA.stats.totalChats += Math.floor(Math.random() * 3);
    ADMIN_DATA.stats.resolved += Math.floor(Math.random() * 2);
    renderStats();
  }, 5000);
}

function filterConversations(sentiment) {
  if (sentiment === 'all') {
    renderConversations();
    return;
  }
  const list = document.getElementById('convList');
  const filtered = ADMIN_DATA.conversations.filter(c => c.sentiment === sentiment);
  list.innerHTML = filtered.map(c => `
    <div class="conv-item">
      <div class="conv-avatar" style="background:${c.color}">${c.initials}</div>
      <div class="conv-info">
        <div class="conv-name">${c.name}</div>
        <div class="conv-preview">${c.preview}</div>
      </div>
      <div class="conv-meta">
        <div class="conv-time">${c.time}</div>
        <div class="conv-sentiment ${c.sentiment}">${c.sentiment}</div>
      </div>
    </div>`).join('');
}

document.addEventListener('DOMContentLoaded', () => {
  renderStats();
  renderConversations();
  renderIssueBreakdown();
  initCharts();
  startLiveUpdates();
});
