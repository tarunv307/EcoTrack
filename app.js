/* ═══════════════════════════════════════════════════════════
   ECOTRACK — app.js
   Full SPA Logic: Auth · Dashboard · Logger · Tasks · AI · Reports
═══════════════════════════════════════════════════════════ */

'use strict';

/* ─── STATE ─────────────────────────────────────────────── */
let state = {
  user: null,
  theme: 'dark',
  currentView: 'dashboard',
  logs: {},           // keyed by date "YYYY-MM-DD"
  tasks: {},          // keyed by date "YYYY-MM-DD" → array of booleans
  ecoPoints: 0,
  ecoCoins: 0,
  streak: 0,
  lastLoginDate: null,
};

/* ─── CONSTANTS ─────────────────────────────────────────── */
const LEVELS = [
  { name: '🌱 Beginner',          min: 0,    max: 500,  next: '🌿 Green Explorer' },
  { name: '🌿 Green Explorer',    min: 500,  max: 1200, next: '🍃 Eco Hero' },
  { name: '🍃 Eco Hero',          min: 1200, max: 2500, next: '🌎 Climate Warrior' },
  { name: '🌎 Climate Warrior',   min: 2500, max: 4500, next: '🌍 Earth Guardian' },
  { name: '🌍 Earth Guardian',    min: 4500, max: 7000, next: '♻️ Planet Protector' },
  { name: '♻️ Planet Protector',  min: 7000, max: 7000, next: '—' },
];

const TASKS_DEF = [
  { id: 'walk5k',     emoji: '🚶', title: 'Walk 5,000 Steps',         desc: 'Get moving for the planet!',           pts: 30 },
  { id: 'pubtrans',   emoji: '🚌', title: 'Use Public Transport',      desc: 'Skip the car, save CO₂',               pts: 25 },
  { id: 'lights',     emoji: '💡', title: 'Turn Off Lights When Away', desc: 'Save energy every moment',             pts: 15 },
  { id: 'water3l',    emoji: '💧', title: 'Drink 3L of Water',         desc: 'Stay hydrated naturally',              pts: 20 },
  { id: 'noplastic',  emoji: '♻️', title: 'Avoid Single-Use Plastic',  desc: 'Go plastic-free today',               pts: 20 },
  { id: 'veganmeal',  emoji: '🥗', title: 'Eat a Vegan Meal',          desc: 'Lower your food carbon footprint',     pts: 25 },
  { id: 'coldshower', emoji: '🚿', title: 'Take a Cold Shower',        desc: 'Save water & energy',                  pts: 15 },
  { id: 'bicycle',    emoji: '🚲', title: 'Ride a Bicycle',            desc: 'Zero-emissions commute!',              pts: 30 },
  { id: 'recycle',    emoji: '🗑️', title: 'Recycle Waste',            desc: 'Sort and recycle your waste',          pts: 20 },
  { id: 'screentime', emoji: '📵', title: 'Reduce Screen Time',        desc: 'Less device usage, less energy',       pts: 15 },
];

const AI_RESPONSES = {
  default: [
    "Great question! Reducing your carbon footprint starts with small, consistent steps — tracking daily choices like food, transport, and energy is exactly the right approach. Keep going! 🌿",
    "Based on your logs, switching to public transport could reduce your travel emissions by up to 70%. Try the metro for your next commute! 🚇",
    "Your food choices have a huge impact! A vegan meal produces ~0.3 kg CO₂ compared to a beef-based meal at ~6 kg. That's a 20x difference! 🥗",
    "Solar energy is a game changer — each solar panel hour you log actually *reduces* your carbon score. Amazing work using renewable energy! ☀️",
    "Your streak is building momentum. Research shows that eco habits stick after 21 days. You're on your way to a greener lifestyle! 🏆",
    "The average Indian person emits about 2 tonnes of CO₂ per year. By tracking carefully with EcoTrack, you can work toward cutting that significantly!",
    "Flying is one of the highest-emission activities — a single short-haul flight can produce 0.25 kg CO₂ per km. Try video calls instead of in-person trips when possible! ✈️",
    "Air conditioning is a major energy consumer. Raising your AC temperature by just 2°C can save up to 10% of electricity. Try fans when possible! ❄️",
  ],
  tips: [
    "💡 **Tip:** Unplug chargers when not in use — phantom loads account for ~10% of home electricity use.",
    "💡 **Tip:** Meal prepping reduces food waste significantly. Plan your meals for the week to avoid throwing food away.",
    "💡 **Tip:** Installing LED bulbs uses 75% less energy than incandescent ones. A simple, high-impact switch!",
    "💡 **Tip:** Carry a reusable water bottle and shopping bag everywhere. Eliminating daily plastic waste adds up quickly.",
    "💡 **Tip:** Short cold showers use 60% less water and energy than long hot baths.",
  ],
  greet: "Hello! I'm your EcoTrack AI Assistant 🌿 I can help you understand your carbon footprint, suggest eco-friendly habits, predict your emissions, and give personalised tips. What would you like to know?",
};

const SUGGESTIONS = [
  "How can I reduce my carbon footprint?",
  "What food has the lowest emissions?",
  "How does AC affect my carbon score?",
  "Give me an eco tip for today",
  "What's the impact of flying vs train?",
  "How do I earn more Eco Points?",
];

/* ─── CHART INSTANCES ───────────────────────────────────── */
let charts = {};

/* ─── TRAVEL STATE ──────────────────────────────────────── */
let selectedTravelType = null;

/* ═══════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════ */
window.addEventListener('DOMContentLoaded', () => {
  startLoader();
});

function startLoader() {
  const bar = document.getElementById('loaderBar');
  let pct = 0;
  const iv = setInterval(() => {
    pct += Math.random() * 15;
    if (pct >= 100) {
      pct = 100;
      clearInterval(iv);
      setTimeout(finishLoading, 400);
    }
    bar.style.width = pct + '%';
  }, 120);
}

async function finishLoading() {
  const ls = document.getElementById('loadingScreen');
  if (ls) {
    ls.style.opacity = '0';
    ls.style.transition = 'opacity 0.5s';
  }
  setTimeout(async () => {
    if (ls) ls.classList.add('hidden');
    loadState();

    const isRecovery = window.location.hash && window.location.hash.includes('type=recovery');

    try {
      if (typeof sbGetSession === 'function') {
        const session = await sbGetSession();
        if (session && !isRecovery) {
          if (!state.user) {
            await hydrateFromSupabase();
          }
          if (state.user) {
            showApp();
            return;
          }
        }
      }
    } catch (e) {
      console.warn("[EcoTrack] Auto-login session check failed:", e);
    }

    if (isRecovery) {
      document.getElementById('authScreen').classList.remove('hidden');
      showResetPasswordFlow();
    } else if (state.user) {
      showApp();
    } else {
      document.getElementById('authScreen').classList.remove('hidden');
      showAuthTab('login');
    }
  }, 500);
}

/* ═══════════════════════════════════════════════════════════
   LOCAL STORAGE
═══════════════════════════════════════════════════════════ */
function saveState() {
  localStorage.setItem('ecotrack_state', JSON.stringify(state));
}

function loadState() {
  const raw = localStorage.getItem('ecotrack_state');
  if (raw) {
    try { state = { ...state, ...JSON.parse(raw) }; } catch(e) {}
  }
}

/* ═══════════════════════════════════════════════════════════
   AUTH
═══════════════════════════════════════════════════════════ */
let selectedGoals = [];

function showAuthTab(tab) {
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
  document.getElementById('signupFlow').classList.remove('hidden');
  document.getElementById('loginFlow').classList.add('hidden');
  document.getElementById('forgotFlow').classList.add('hidden');
  document.getElementById('resetPassFlow').classList.add('hidden');

  if (tab === 'login') {
    document.getElementById('tabLogin').classList.add('active');
    document.getElementById('signupFlow').classList.add('hidden');
    document.getElementById('loginFlow').classList.remove('hidden');
  } else {
    document.getElementById('tabSignup').classList.add('active');
  }
}

function goStep(n) {
  document.querySelectorAll('.auth-step').forEach(s => s.classList.remove('active'));
  document.getElementById('step' + n).classList.add('active');
}

function toggleGoal(el) {
  const g = el.dataset.goal;
  el.classList.toggle('selected');
  if (selectedGoals.includes(g)) {
    selectedGoals = selectedGoals.filter(x => x !== g);
  } else {
    selectedGoals.push(g);
  }
}

async function completeSignup() {
  const name  = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const pass  = document.getElementById('signupPass').value;
  const age   = document.getElementById('profileAge').value;
  const weight= document.getElementById('profileWeight').value;
  const height= document.getElementById('profileHeight').value;
  const city  = document.getElementById('profileCity').value.trim();

  if (!name || !email || !pass) { showToast('Please fill in name, email, and password', 'error'); goStep(1); return; }

  try {
    showToast('Creating your account… 🌿', 'info');
    await sbSignUp(name, email, pass, { age, weight, height, city, goals: selectedGoals });
    state.user = { name, email, age, weight, height, city, goals: selectedGoals };
    state.ecoPoints = 0;
    state.ecoCoins  = 10;
    state.streak    = 1;
    state.lastLoginDate = todayKey();
    saveState();
    showApp();
    showToast('Welcome to EcoTrack, ' + name + '! 🌿 You earned 10 welcome EcoCoins!', 'success');
  } catch (err) {
    showToast('Sign up failed: ' + (err.message || 'Unknown error'), 'error');
  }
}

async function doLogin() {
  const email = document.getElementById('loginEmail').value.trim();
  const pass  = document.getElementById('loginPass').value;
  if (!email || !pass) { showToast('Please enter your email and password', 'error'); return; }

  try {
    showToast('Logging in…', 'info');
    await sbLogin(email, pass);
    await hydrateFromSupabase();
    updateStreak();
    await sbUpdateStats();
    showApp();
    await startRealtime();
    showToast('Welcome back, ' + (state.user?.name || 'Eco Warrior') + '! 🌿', 'success');
  } catch (err) {
    showToast('Login failed: ' + (err.message || 'Check credentials'), 'error');
  }
}

function showForgotPasswordFlow(event) {
  if (event) event.preventDefault();
  document.getElementById('signupFlow').classList.add('hidden');
  document.getElementById('loginFlow').classList.add('hidden');
  document.getElementById('resetPassFlow').classList.add('hidden');
  document.getElementById('forgotFlow').classList.remove('hidden');
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
}

function showResetPasswordFlow() {
  document.getElementById('signupFlow').classList.add('hidden');
  document.getElementById('loginFlow').classList.add('hidden');
  document.getElementById('forgotFlow').classList.add('hidden');
  document.getElementById('resetPassFlow').classList.remove('hidden');
  document.querySelectorAll('.auth-tab').forEach(t => t.classList.remove('active'));
}

async function doForgotPassword() {
  const email = document.getElementById('forgotEmail').value.trim();
  if (!email) { showToast('Please enter your email', 'error'); return; }

  try {
    showToast('Sending reset link…', 'info');
    await sbResetPasswordForEmail(email);
    showToast('Password reset link sent to your email! 🌿', 'success');
    showAuthTab('login');
  } catch (err) {
    showToast('Error sending link: ' + (err.message || 'Could not send reset link'), 'error');
  }
}

async function doUpdatePassword() {
  const newPass = document.getElementById('resetPassNew').value;
  const confirmPass = document.getElementById('resetPassConfirm').value;
  if (!newPass || !confirmPass) { showToast('Please fill in both password fields', 'error'); return; }
  if (newPass !== confirmPass) { showToast('Passwords do not match', 'error'); return; }
  if (newPass.length < 6) { showToast('Password must be at least 6 characters', 'error'); return; }

  try {
    showToast('Updating password…', 'info');
    await sbUpdatePassword(newPass);
    showToast('Password updated successfully! Please log in.', 'success');
    
    // Clear recovery hash from URL
    window.location.hash = '';
    
    // Sign out to force the user to login with the new password
    await sbLogout();
    state.user = null;
    showAuthTab('login');
  } catch (err) {
    showToast('Error updating password: ' + (err.message || 'Unknown error'), 'error');
  }
}

async function doLogout() {
  stopRealtime();
  // Stop pedometer if running
  if (typeof stopPedometer === 'function') stopPedometer();
  await sbLogout();
  state.user = null;
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('authScreen').classList.remove('hidden');
  showAuthTab('login');
  // Hide step widget
  const widget = document.getElementById('stepWidget');
  if (widget) widget.classList.remove('visible');
}

/* ═══════════════════════════════════════════════════════════
   APP SHELL
═══════════════════════════════════════════════════════════ */
async function showApp() {
  document.getElementById('authScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');

  // If signed up just now, hydrate too
  const session = await sbGetSession();
  if (session && !state.user) {
    await hydrateFromSupabase();
  }

  updateStreak();
  await sbUpdateStats();
  await startRealtime();

  populateSidebarProfile();
  setLogDate();
  setReportMonthYear();
  buildTasks();
  buildSuggestions();
  navigate('dashboard');

  // Init step counter system (after DOM is ready)
  setTimeout(() => {
    if (typeof initStepSystem === 'function') initStepSystem();
  }, 300);
}

function populateSidebarProfile() {
  if (!state.user) return;
  const n = state.user.name;
  document.getElementById('sidebarName').textContent = n;
  document.getElementById('sidebarAvatar').textContent = n.charAt(0).toUpperCase();
  document.getElementById('sidebarCoins').textContent = state.ecoCoins;
  document.getElementById('statCoins').textContent = state.ecoCoins;
  const lvl = getLevel();
  document.getElementById('sidebarLevel').textContent = lvl.name;
}

function updateStreak() {
  const today = todayKey();
  if (state.lastLoginDate && state.lastLoginDate !== today) {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yKey = dateToKey(yesterday);
    if (state.lastLoginDate === yKey) {
      state.streak = (state.streak || 0) + 1;
    } else {
      state.streak = 1;
    }
  }
  state.lastLoginDate = today;
  saveState();
}

/* ═══════════════════════════════════════════════════════════
   NAVIGATION
═══════════════════════════════════════════════════════════ */
function navigate(view) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));

  const viewEl = document.getElementById('view-' + view);
  if (!viewEl) return;
  viewEl.classList.add('active');
  const navEl = document.querySelector('.nav-link[data-view="' + view + '"]');
  if (navEl) navEl.classList.add('active');
  state.currentView = view;

  // Close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');
  document.querySelector('.sidebar-overlay')?.remove();

  if (view === 'dashboard') refreshDashboard();
  if (view === 'reports')   refreshReports();
  if (view === 'tasks')     refreshTasks();
  if (view === 'steps' && typeof updateStepUI === 'function') {
    updateStepUI();
    updateStepWidget();
    buildMilestones();
    buildWeeklyStepsChart();
  }
}

function toggleSidebar() {
  const sb = document.getElementById('sidebar');
  if (sb.classList.contains('open')) {
    sb.classList.remove('open');
    document.querySelector('.sidebar-overlay')?.remove();
  } else {
    sb.classList.add('open');
    const overlay = document.createElement('div');
    overlay.className = 'sidebar-overlay active';
    overlay.onclick = () => { sb.classList.remove('open'); overlay.remove(); };
    document.body.appendChild(overlay);
  }
}

/* ═══════════════════════════════════════════════════════════
   THEME
═══════════════════════════════════════════════════════════ */
function toggleTheme() {
  if (document.body.classList.contains('dark-mode')) {
    document.body.classList.replace('dark-mode', 'light-mode');
    state.theme = 'light';
  } else {
    document.body.classList.replace('light-mode', 'dark-mode');
    state.theme = 'dark';
  }
  saveState();
  // Rebuild charts with new theme
  setTimeout(() => { if (state.currentView === 'dashboard') refreshDashboard(); }, 100);
}

/* ═══════════════════════════════════════════════════════════
   DATE HELPERS
═══════════════════════════════════════════════════════════ */
function todayKey() { return dateToKey(new Date()); }
function dateToKey(d) {
  return d.getFullYear() + '-' +
    String(d.getMonth()+1).padStart(2,'0') + '-' +
    String(d.getDate()).padStart(2,'0');
}
function friendlyDate(d) {
  return d.toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
}

function setLogDate() {
  const el = document.getElementById('logDate');
  if (el) el.textContent = friendlyDate(new Date());
}

/* ═══════════════════════════════════════════════════════════
   DAILY LOG CALCULATOR
═══════════════════════════════════════════════════════════ */
function switchLogTab(tab, btn) {
  document.querySelectorAll('.log-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.log-section').forEach(s => s.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('log' + tab.charAt(0).toUpperCase() + tab.slice(1)).classList.add('active');
}

function changeQty(btn, delta) {
  const valEl = btn.parentElement.querySelector('.qty-val');
  let v = parseInt(valEl.textContent) + delta;
  if (v < 0) v = 0;
  valEl.textContent = v;
  updateLogTotals();
}

function updateLogTotals() {
  // Food
  let foodTotal = 0;
  document.querySelectorAll('#logFood .log-item-card').forEach(card => {
    const qty = parseInt(card.querySelector('.qty-val').textContent);
    const co2 = parseFloat(card.dataset.co2);
    foodTotal += qty * co2;
  });
  document.getElementById('foodLogTotal').textContent = foodTotal.toFixed(2) + ' kg CO₂';

  // Energy
  let energyTotal = 0;
  document.querySelectorAll('#logEnergy .log-item-card').forEach(card => {
    const qty = parseInt(card.querySelector('.qty-val').textContent);
    const co2 = parseFloat(card.dataset.co2);
    energyTotal += qty * co2;
  });
  document.getElementById('energyLogTotal').textContent = energyTotal.toFixed(2) + ' kg CO₂';

  // Travel
  updateTravelCalc();
}

/* TRAVEL */
function selectTravel(btn) {
  document.querySelectorAll('.travel-type').forEach(c => c.classList.remove('selected'));
  document.querySelectorAll('.select-travel-btn').forEach(b => b.textContent = 'Select');
  const card = btn.closest('.travel-type');
  card.classList.add('selected');
  btn.textContent = '✓ Selected';
  selectedTravelType = card;
  updateTravelCalc();
}

function updateTravelCalc() {
  const km = parseFloat(document.getElementById('travelKm').value) || 0;
  if (!selectedTravelType) {
    document.getElementById('travelLogTotal').textContent = '0.0 kg CO₂';
    return;
  }
  const co2per = parseFloat(selectedTravelType.dataset.co2per);
  const total = km * co2per;
  const name = selectedTravelType.querySelector('.log-item-name').textContent;
  const emoji = selectedTravelType.querySelector('.log-item-icon').textContent;
  document.getElementById('travelResult').innerHTML =
    `${emoji} <strong>${name}</strong> × ${km} km = <strong style="color:var(--green-1)">${total.toFixed(3)} kg CO₂</strong>`;
  document.getElementById('travelLogTotal').textContent = total.toFixed(3) + ' kg CO₂';
}

/* SAVE LOG */
async function saveLog() {
  const today = todayKey();

  // Gather food
  let foodBreakdown = {};
  document.querySelectorAll('#logFood .log-item-card').forEach(card => {
    const qty = parseInt(card.querySelector('.qty-val').textContent);
    if (qty > 0) foodBreakdown[card.dataset.type] = { qty, co2: parseFloat(card.dataset.co2), emoji: card.dataset.emoji };
  });

  // Gather energy
  let energyBreakdown = {};
  document.querySelectorAll('#logEnergy .log-item-card').forEach(card => {
    const qty = parseInt(card.querySelector('.qty-val').textContent);
    if (qty > 0) energyBreakdown[card.dataset.type] = { qty, co2: parseFloat(card.dataset.co2), emoji: card.dataset.emoji };
  });

  // Gather travel
  let travelBreakdown = {};
  const km = parseFloat(document.getElementById('travelKm').value) || 0;
  if (selectedTravelType && km > 0) {
    const type = selectedTravelType.dataset.type;
    const co2per = parseFloat(selectedTravelType.dataset.co2per);
    travelBreakdown[type] = { km, co2: km * co2per, emoji: selectedTravelType.dataset.emoji };
  }

  // Calculate totals
  const foodCO2   = Object.values(foodBreakdown).reduce((s,v)=>s+v.qty*v.co2,0);
  const energyCO2 = Math.max(0, Object.values(energyBreakdown).reduce((s,v)=>s+v.qty*v.co2,0));
  const travelCO2 = Object.values(travelBreakdown).reduce((s,v)=>s+v.co2,0);
  const totalCO2  = foodCO2 + energyCO2 + travelCO2;
  const pointsEarned = Math.max(10, Math.round(100 - totalCO2 * 5));

  // Merge with existing
  const existing = state.logs[today] || { foodBreakdown:{}, energyBreakdown:{}, travelBreakdown:{}, foodCO2:0, energyCO2:0, travelCO2:0, totalCO2:0, pointsEarned:0 };
  const merged = {
    foodBreakdown:   { ...existing.foodBreakdown,   ...foodBreakdown },
    energyBreakdown: { ...existing.energyBreakdown, ...energyBreakdown },
    travelBreakdown: { ...existing.travelBreakdown, ...travelBreakdown },
    foodCO2:      (existing.foodCO2   || 0) + foodCO2,
    energyCO2:    (existing.energyCO2 || 0) + energyCO2,
    travelCO2:    (existing.travelCO2 || 0) + travelCO2,
    totalCO2:     (existing.totalCO2  || 0) + totalCO2,
    pointsEarned: (existing.pointsEarned || 0) + pointsEarned,
    date: today,
  };
  state.logs[today] = merged;
  state.ecoPoints += pointsEarned;
  saveState();

  // Persist to Supabase
  await sbSaveLog(today, merged);
  await sbUpdateStats();

  showToast(`Log saved! +${pointsEarned} Eco Points earned 🌿`, 'success');
  if (state.currentView === 'dashboard') refreshDashboard();
}

/* ═══════════════════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════════════════ */
function refreshDashboard() {
  const today = todayKey();
  const log = state.logs[today] || { foodCO2:0, energyCO2:0, travelCO2:0, totalCO2:0 };

  // Greeting
  const h = new Date().getHours();
  const greeting = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const el = document.getElementById('dashGreet');
  if (el) el.textContent = `${greeting}, ${state.user?.name || 'Eco Warrior'}! Here's your eco summary.`;

  // Stats
  setEl('statCarbonToday', log.totalCO2.toFixed(1));
  setEl('statEcoPoints', state.ecoPoints);
  setEl('statStreak', state.streak);
  setEl('statCoins', state.ecoCoins);
  setEl('sidebarCoins', state.ecoCoins);

  // Level
  const lvl = getLevel();
  setEl('levelName', lvl.name);
  setEl('sidebarLevel', lvl.name);
  setEl('levelXP', state.ecoPoints);
  setEl('levelMax', lvl.max);
  setEl('levelNext', lvl.next);
  const pct = lvl.max > 0 ? Math.min(100, ((state.ecoPoints - lvl.min) / (lvl.max - lvl.min)) * 100) : 100;
  const lb = document.getElementById('levelBar');
  if (lb) lb.style.width = pct + '%';

  // Pie charts
  buildPieChart('foodPieChart', 'foodTotal', 'foodLegend', foodPieData(log));
  buildPieChart('energyPieChart', 'energyTotal', 'energyLegend', energyPieData(log));
  buildPieChart('travelPieChart', 'travelTotal', 'travelLegend', travelPieData(log));

  // Weekly carbon breakdown pie chart
  buildWeeklyPie();

  // Quick tasks
  buildQuickTasks();
  updateTaskBadge();
}

function foodPieData(log) {
  const bd = log.foodBreakdown || {};
  const names = { veg:'Vegetarian', nonveg:'Non-Veg', vegan:'Vegan', fastfood:'Fast Food', organic:'Organic', foodwaste:'Food Waste' };
  const colors = ['#22c55e','#ef4444','#86efac','#f97316','#4ade80','#fbbf24'];
  const labels=[], data=[], bColors=[];
  let i=0;
  for (const [k,v] of Object.entries(bd)) {
    if (v.qty > 0) { labels.push(names[k]||k); data.push(+(v.qty*v.co2).toFixed(2)); bColors.push(colors[i%colors.length]); i++; }
  }
  const total = data.reduce((a,b)=>a+b,0);
  return { labels, data, colors: bColors, total };
}

function energyPieData(log) {
  const bd = log.energyBreakdown || {};
  const names = { ac:'AC', laptop:'Laptop', tv:'TV', washing:'Washing Machine', solar:'Solar', mobile:'Mobile' };
  const colors = ['#3b82f6','#a855f7','#f97316','#06b6d4','#22c55e','#ec4899'];
  const labels=[], data=[], bColors=[];
  let i=0;
  for (const [k,v] of Object.entries(bd)) {
    const co2 = Math.max(0, v.qty*v.co2);
    if (co2 > 0) { labels.push(names[k]||k); data.push(+co2.toFixed(3)); bColors.push(colors[i%colors.length]); i++; }
  }
  const total = data.reduce((a,b)=>a+b,0);
  return { labels, data, colors: bColors, total };
}

function travelPieData(log) {
  const bd = log.travelBreakdown || {};
  const names = { car:'Car', electric:'Electric Car', bus:'Bus', metro:'Metro', bike:'Bicycle', flight:'Flight' };
  const colors = ['#ef4444','#22c55e','#f97316','#3b82f6','#4ade80','#a855f7'];
  const labels=[], data=[], bColors=[];
  let i=0;
  for (const [k,v] of Object.entries(bd)) {
    if (v.co2 > 0) { labels.push(names[k]||k); data.push(+v.co2.toFixed(3)); bColors.push(colors[i%colors.length]); i++; }
  }
  const total = data.reduce((a,b)=>a+b,0);
  return { labels, data, colors: bColors, total };
}

function buildPieChart(canvasId, totalId, legendId, { labels, data, colors, total }) {
  if (charts[canvasId]) { charts[canvasId].destroy(); delete charts[canvasId]; }
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  // Total label
  const tEl = document.getElementById(totalId);
  if (tEl) tEl.textContent = total.toFixed(2) + ' kg CO₂';

  // Legend
  const legend = document.getElementById(legendId);
  if (legend) {
    legend.innerHTML = '';
    if (labels.length === 0) {
      legend.innerHTML = '<span style="font-size:0.78rem;color:var(--text-muted)">No data logged yet</span>';
    } else {
      labels.forEach((l,i) => {
        const item = document.createElement('div');
        item.className = 'legend-item';
        item.innerHTML = `<span class="legend-dot" style="background:${colors[i]}"></span>${l}: ${data[i]} kg`;
        legend.appendChild(item);
      });
    }
  }

  if (labels.length === 0) {
    // Empty placeholder
    charts[canvasId] = new Chart(canvas, {
      type: 'doughnut',
      data: { labels: ['No data'], datasets: [{ data: [1], backgroundColor: ['rgba(255,255,255,0.05)'], borderColor: ['rgba(255,255,255,0.1)'], borderWidth: 1 }] },
      options: { responsive:true, maintainAspectRatio:false, plugins:{ legend:{display:false}, tooltip:{enabled:false} }, cutout:'65%' }
    });
    return;
  }

  charts[canvasId] = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data, backgroundColor: colors, borderColor: 'transparent', borderWidth: 0, hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '65%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(3)} kg CO₂`
          }
        }
      },
      animation: { animateRotate: true, duration: 800 }
    }
  });
}

function buildWeeklyPie() {
  const canvasId = 'weeklyPieChart';
  if (charts[canvasId]) { charts[canvasId].destroy(); delete charts[canvasId]; }
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  let foodTotal = 0, energyTotal = 0, travelTotal = 0;
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = dateToKey(d);
    const log = state.logs[key] || { foodCO2:0, energyCO2:0, travelCO2:0, totalCO2:0 };
    foodTotal += log.foodCO2 || 0;
    energyTotal += log.energyCO2 || 0;
    travelTotal += log.travelCO2 || 0;
  }

  const total = foodTotal + energyTotal + travelTotal;
  console.log(`[EcoTrack Debug] Weekly Carbon totals — Food: ${foodTotal.toFixed(2)}, Energy: ${energyTotal.toFixed(2)}, Travel: ${travelTotal.toFixed(2)}, Total: ${total.toFixed(2)}`);

  const labels = ['Food', 'Energy', 'Travel'];
  const data = [+foodTotal.toFixed(2), +energyTotal.toFixed(2), +travelTotal.toFixed(2)];
  const colors = ['#22c55e', '#3b82f6', '#f97316'];

  // Update Legend
  const legend = document.getElementById('weeklyPieLegend');
  if (legend) {
    legend.innerHTML = '';
    if (total === 0) {
      legend.innerHTML = '<span style="font-size:0.85rem;color:var(--text-muted)">No data logged in last 7 days</span>';
    } else {
      labels.forEach((l, i) => {
        const item = document.createElement('div');
        item.className = 'legend-item';
        const pct = total > 0 ? ((data[i] / total) * 100).toFixed(1) : '0.0';
        item.innerHTML = `<span class="legend-dot" style="background:${colors[i]}"></span><strong>${l}</strong>: ${data[i].toFixed(2)} kg (${pct}%)`;
        legend.appendChild(item);
      });
    }
  }

  if (total === 0) {
    charts[canvasId] = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: ['No data'],
        datasets: [{ data: [1], backgroundColor: ['rgba(34,197,94,0.12)'], borderColor: ['rgba(34,197,94,0.25)'], borderWidth: 1.5 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } }, cutout: '65%' }
    });
    return;
  }

  charts[canvasId] = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data, backgroundColor: colors, borderColor: 'transparent', borderWidth: 0, hoverOffset: 8 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false, cutout: '65%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: ctx => ` ${ctx.label}: ${ctx.parsed.toFixed(2)} kg CO₂`
          }
        }
      },
      animation: { animateRotate: true, duration: 800 }
    }
  });
}

/* ═══════════════════════════════════════════════════════════
   TASKS
═══════════════════════════════════════════════════════════ */
function buildTasks() {
  const grid = document.getElementById('tasksGrid');
  if (!grid) return;
  grid.innerHTML = '';

  TASKS_DEF.forEach(task => {
    const div = document.createElement('div');
    div.className = 'task-card';
    div.id = 'task-' + task.id;
    div.onclick = () => toggleTask(task.id, task.pts);
    div.innerHTML = `
      <div class="task-check" id="check-${task.id}"></div>
      <div class="task-body">
        <div class="task-title">${task.emoji} ${task.title}</div>
        <div class="task-desc">${task.desc}</div>
      </div>
      <div class="task-pts-tag">+${task.pts} pts</div>
    `;
    grid.appendChild(div);
  });

  refreshTasks();
}

async function toggleTask(id, pts) {
  const today = todayKey();
  if (!state.tasks[today]) state.tasks[today] = {};

  const wasComplete = state.tasks[today][id];
  state.tasks[today][id] = !wasComplete;

  if (!wasComplete) {
    state.ecoPoints += pts;
    state.ecoCoins  += Math.floor(pts / 5);
    showToast(`Task complete! +${pts} Eco Points 🌿`, 'success');
  } else {
    state.ecoPoints = Math.max(0, state.ecoPoints - pts);
    state.ecoCoins  = Math.max(0, state.ecoCoins  - Math.floor(pts / 5));
  }

  saveState();

  // Persist to Supabase
  await sbSaveTask(today, id, !wasComplete);
  await sbUpdateStats();

  refreshTasks();
  updateDashStats();
}

function refreshTasks() {
  const today = todayKey();
  const todayTasks = state.tasks[today] || {};
  let completed = 0;
  let totalPts = 0;

  TASKS_DEF.forEach(task => {
    const card = document.getElementById('task-' + task.id);
    const check = document.getElementById('check-' + task.id);
    if (!card) return;
    if (todayTasks[task.id]) {
      card.classList.add('completed');
      if (check) { check.textContent = '✓'; }
      completed++;
      totalPts += task.pts;
    } else {
      card.classList.remove('completed');
      if (check) { check.textContent = ''; }
    }
  });

  const total = TASKS_DEF.length;
  const pct = total > 0 ? (completed / total) * 100 : 0;
  const bar = document.getElementById('tasksProgressBar');
  if (bar) bar.style.width = pct + '%';
  setEl('tasksProgressLabel', `${completed} / ${total} tasks completed`);
  setEl('tasksPointsDisplay', `${totalPts} Points Today`);

  updateTaskBadge();

  // All tasks complete banner
  const banner = document.getElementById('tasksCompleteBanner');
  if (banner) {
    if (completed === total && total > 0) {
      banner.classList.remove('hidden');
      // Bonus coins (once per day)
      if (!state.tasks[today]['__bonus__']) {
        state.tasks[today]['__bonus__'] = true;
        state.ecoCoins  += 50;
        state.ecoPoints += 100;
        saveState();
        sbUpdateStats();
        showToast('🎉 All tasks complete! +100 Eco Points & +50 EcoCoins!', 'success');
      }
    } else {
      banner.classList.add('hidden');
    }
  }
}

function buildQuickTasks() {
  const container = document.getElementById('quickTasksPreview');
  if (!container) return;
  const today = todayKey();
  const todayTasks = state.tasks[today] || {};
  container.innerHTML = '';
  TASKS_DEF.slice(0,4).forEach(task => {
    const div = document.createElement('div');
    const done = todayTasks[task.id];
    div.className = 'quick-task-row' + (done ? ' done' : '');
    div.innerHTML = `<span>${task.emoji}</span><span>${task.title}</span><span class="quick-task-pts">+${task.pts}pts</span>`;
    container.appendChild(div);
  });
}

function updateTaskBadge() {
  const today = todayKey();
  const todayTasks = state.tasks[today] || {};
  const pending = TASKS_DEF.filter(t => !todayTasks[t.id]).length;
  const badge = document.getElementById('taskBadge');
  if (badge) {
    badge.textContent = pending;
    badge.classList.toggle('show', pending > 0);
  }
}

function updateDashStats() {
  setEl('statEcoPoints', state.ecoPoints);
  setEl('statCoins', state.ecoCoins);
  setEl('sidebarCoins', state.ecoCoins);
  const lvl = getLevel();
  setEl('levelName', lvl.name);
  setEl('sidebarLevel', lvl.name);
  setEl('levelXP', state.ecoPoints);
  const pct = lvl.max > lvl.min ? Math.min(100, ((state.ecoPoints - lvl.min) / (lvl.max - lvl.min)) * 100) : 100;
  const lb = document.getElementById('levelBar');
  if (lb) lb.style.width = pct + '%';
  buildQuickTasks();
}

/* ═══════════════════════════════════════════════════════════
   ECO LEVELS
═══════════════════════════════════════════════════════════ */
function getLevel() {
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (state.ecoPoints >= LEVELS[i].min) return LEVELS[i];
  }
  return LEVELS[0];
}

/* ═══════════════════════════════════════════════════════════
   AI ASSISTANT
═══════════════════════════════════════════════════════════ */
function buildSuggestions() {
  const chips = document.getElementById('suggestionChips');
  if (!chips) return;
  chips.innerHTML = '';
  SUGGESTIONS.forEach(q => {
    const chip = document.createElement('button');
    chip.className = 'suggestion-chip';
    chip.textContent = q;
    chip.onclick = () => { document.getElementById('chatInput').value = q; sendChat(); };
    chips.appendChild(chip);
  });
}

function sendChat() {
  const input = document.getElementById('chatInput');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';

  appendChatMsg(text, 'user');
  const typing = appendTyping();

  setTimeout(() => {
    typing.remove();
    const response = generateAIResponse(text);
    appendChatMsg(response, 'bot');
  }, 1200 + Math.random() * 800);
}

function appendChatMsg(text, role) {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-msg ' + role;
  const avatar = role === 'bot' ? '🤖' : (state.user?.name?.charAt(0).toUpperCase() || 'U');
  div.innerHTML = `
    <div class="msg-avatar">${avatar}</div>
    <div class="msg-bubble"><p>${markdownToHtml(text)}</p></div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function appendTyping() {
  const container = document.getElementById('chatMessages');
  const div = document.createElement('div');
  div.className = 'chat-msg bot';
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div class="msg-bubble">
      <div class="msg-typing">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>
  `;
  container.appendChild(div);
  container.scrollTop = container.scrollHeight;
  return div;
}

function generateAIResponse(text) {
  const t = text.toLowerCase();

  if (t.includes('carbon') && (t.includes('reduce') || t.includes('lower'))) {
    return "**Top ways to reduce your carbon footprint:**\n\n1. 🚇 Switch to public transport or cycling\n2. 🥗 Eat more plant-based meals\n3. ☀️ Switch to renewable energy or solar panels\n4. ❄️ Set AC at 26°C or higher\n5. ♻️ Recycle and reduce waste\n\nEach small change adds up! Your EcoTrack logs show exactly where your biggest impact areas are.";
  }
  if (t.includes('food') || t.includes('eat') || t.includes('meal')) {
    return "**Food Carbon Impact:**\n\n🥗 Vegan meal → **0.3 kg CO₂**\n🌾 Vegetarian → **0.5 kg CO₂**\n🍗 Non-veg (chicken) → **2.5 kg CO₂**\n🍔 Fast food → **3.5 kg CO₂**\n🥩 Beef → up to **6 kg CO₂**!\n\nSwitching from beef to vegan just 3x a week saves **~15 kg CO₂/week**. That's massive! 🌍";
  }
  if (t.includes('ac') || t.includes('air condition') || t.includes('electricity') || t.includes('energy')) {
    return "**Energy Saving Tips:**\n\n❄️ Every 1°C you raise your AC saves ~6% electricity\n💡 LED bulbs use 75% less energy\n🔌 Unplug standby devices — they drain up to 10% power\n☀️ Solar panels logged in EcoTrack actually reduce your score!\n\nYour energy logs help identify your biggest consumers.";
  }
  if (t.includes('flight') || t.includes('plane') || t.includes('train') || t.includes('transport')) {
    return "**Transport Carbon Comparison (per km):**\n\n✈️ Flight → **0.255 kg CO₂/km**\n🚗 Car → **0.21 kg CO₂/km**\n🚌 Bus → **0.08 kg CO₂/km**\n🚇 Metro → **0.04 kg CO₂/km**\n🔋 Electric Car → **0.05 kg CO₂/km**\n🚲 Bicycle → **0.00 kg CO₂/km**!\n\nFor 100 km: flying emits 10x more than taking the metro. 🌿";
  }
  if (t.includes('points') || t.includes('eco coin') || t.includes('reward') || t.includes('level')) {
    const lvl = getLevel();
    return `**Your Current Status:**\n\n🏆 Level: **${lvl.name}**\n⭐ Eco Points: **${state.ecoPoints}**\n🪙 EcoCoins: **${state.ecoCoins}**\n\n**Earn more points by:**\n• ✅ Completing daily tasks (+15 to +30 pts each)\n• 📋 Saving your daily logs (+10 to +100 pts)\n• 🔥 Maintaining your streak\n• 🎯 All tasks in a day → +100 bonus points!`;
  }
  if (t.includes('tip') || t.includes('suggest') || t.includes('advice')) {
    return AI_RESPONSES.tips[Math.floor(Math.random() * AI_RESPONSES.tips.length)];
  }
  if (t.includes('hello') || t.includes('hi') || t.includes('hey')) {
    return AI_RESPONSES.greet;
  }
  if (t.includes('predict') || t.includes('forecast') || t.includes('next week')) {
    const today = todayKey();
    const todayLog = state.logs[today] || { totalCO2: 3.5 };
    const pred = (todayLog.totalCO2 * 7).toFixed(1);
    return `**Carbon Forecast — Next 7 Days:**\n\nBased on your current daily average of **${todayLog.totalCO2.toFixed(1)} kg CO₂**, your projected weekly total is approximately **${pred} kg CO₂**.\n\n${parseFloat(pred) > 20 ? '⚠️ This is above the eco-friendly target of 14 kg/week. Consider reducing travel or switching to plant-based meals.' : '✅ Great job! You\'re on track to stay within a sustainable carbon budget this week.'}`;
  }

  // Default random response
  return AI_RESPONSES.default[Math.floor(Math.random() * AI_RESPONSES.default.length)];
}

function markdownToHtml(text) {
  return text
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    .replace(/\n\n/g, '<br><br>')
    .replace(/\n/g, '<br>');
}

/* VOICE INPUT */
let recognition = null;
let isListening = false;

function toggleVoice() {
  const btn = document.getElementById('voiceBtn');
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) { showToast('Voice input not supported in this browser', 'warning'); return; }

  if (isListening) {
    recognition?.stop();
    isListening = false;
    btn.classList.remove('active');
    return;
  }

  recognition = new SpeechRec();
  recognition.lang = 'en-IN';
  recognition.continuous = false;
  recognition.onresult = (e) => {
    const transcript = e.results[0][0].transcript;
    document.getElementById('chatInput').value = transcript;
    sendChat();
  };
  recognition.onend = () => { isListening = false; btn.classList.remove('active'); };
  recognition.start();
  isListening = true;
  btn.classList.add('active');
  showToast('Listening… speak now 🎙️', 'info');
}

/* ═══════════════════════════════════════════════════════════
   REPORTS
═══════════════════════════════════════════════════════════ */
function setReportMonthYear() {
  const now = new Date();
  const select = document.getElementById('reportMonth');
  const yearSel = document.getElementById('reportYear');
  if (select) select.value = now.getMonth();
  if (yearSel) {
    yearSel.innerHTML = '';
    for (let y = now.getFullYear(); y >= now.getFullYear() - 2; y--) {
      const opt = document.createElement('option');
      opt.value = y; opt.textContent = y;
      yearSel.appendChild(opt);
    }
    yearSel.value = now.getFullYear();
  }
  if (select) select.onchange = refreshReports;
  if (yearSel) yearSel.onchange = refreshReports;
  refreshReports();
}

function refreshReports() {
  const month = parseInt(document.getElementById('reportMonth')?.value ?? new Date().getMonth());
  const year  = parseInt(document.getElementById('reportYear')?.value  ?? new Date().getFullYear());

  const monthName = new Date(year, month, 1).toLocaleDateString('en-IN', { month:'long', year:'numeric' });
  setEl('reportPeriodLabel', monthName);

  // Gather logs for this month
  const rows = [];
  let totalFood = 0, totalEnergy = 0, totalTravel = 0, totalPts = 0, tasksDone = 0;

  for (const [key, log] of Object.entries(state.logs)) {
    const d = new Date(key);
    if (d.getMonth() === month && d.getFullYear() === year) {
      rows.push({ date: key, foodCO2: log.foodCO2||0, energyCO2: log.energyCO2||0, travelCO2: log.travelCO2||0, total: log.totalCO2||0, pts: log.pointsEarned||0 });
      totalFood   += log.foodCO2||0;
      totalEnergy += log.energyCO2||0;
      totalTravel += log.travelCO2||0;
      totalPts    += log.pointsEarned||0;
    }
  }
  // Count tasks done in month
  for (const [key, tasks] of Object.entries(state.tasks)) {
    const d = new Date(key);
    if (d.getMonth() === month && d.getFullYear() === year) {
      tasksDone += Object.values(tasks).filter(Boolean).length;
    }
  }

  rows.sort((a,b) => a.date.localeCompare(b.date));

  setEl('rTotalCarbon', (totalFood+totalEnergy+totalTravel).toFixed(1));
  setEl('rTotalPoints', totalPts);
  setEl('rTasksDone', tasksDone);
  setEl('rStreak', state.streak);

  // Table
  const tbody = document.getElementById('reportTableBody');
  if (tbody) {
    if (rows.length === 0) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:2rem">No activity logged for this period</td></tr>';
    } else {
      tbody.innerHTML = rows.map(r => `
        <tr>
          <td>${new Date(r.date+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'})}</td>
          <td>${r.foodCO2.toFixed(2)} kg</td>
          <td>${r.energyCO2.toFixed(2)} kg</td>
          <td>${r.travelCO2.toFixed(2)} kg</td>
          <td><strong>${r.total.toFixed(2)} kg</strong></td>
          <td style="color:var(--green-1)">+${r.pts}</td>
        </tr>`).join('');
    }
  }

  // Mini pie charts
  buildReportMiniPie('reportPieFood',   'Food',   [totalFood],   ['#22c55e','rgba(255,255,255,0.05)']);
  buildReportMiniPie('reportPieEnergy', 'Energy', [totalEnergy], ['#3b82f6','rgba(255,255,255,0.05)']);
  buildReportMiniPie('reportPieTravel', 'Travel', [totalTravel], ['#f97316','rgba(255,255,255,0.05)']);

  // AI insights
  const insights = generateReportInsights(totalFood, totalEnergy, totalTravel, rows.length);
  setEl('reportInsightText', insights);
}

function buildReportMiniPie(id, label, values, colors) {
  if (charts[id]) { charts[id].destroy(); delete charts[id]; }
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const total = values[0];
  charts[id] = new Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: [label, 'Rest'],
      datasets: [{ data: [total > 0 ? total : 0.001, Math.max(0, 20 - total)], backgroundColor: colors, borderWidth: 0 }]
    },
    options: { responsive:false, plugins:{ legend:{display:false}, tooltip:{enabled:false} }, cutout:'55%', animation:{duration:600} }
  });
}

function generateReportInsights(food, energy, travel, days) {
  if (days === 0) return 'Start logging daily activities to receive personalised AI sustainability insights for this month!';
  const total = food + energy + travel;
  const daily = (total / days).toFixed(1);
  const dominant = food >= energy && food >= travel ? 'food' : energy >= travel ? 'energy' : 'travel';
  const tips = {
    food: 'Your food emissions are your largest contributor. Try incorporating more vegan or vegetarian meals — even 2-3 days per week makes a significant impact.',
    energy: 'Energy consumption is your biggest carbon driver. Consider setting your AC to 26°C+, switching to LED lighting, and unplugging devices on standby.',
    travel: 'Travel is your main emission source. Switching even 2 car commutes per week to bus or metro could cut your travel emissions by over 60%.',
  };
  return `Over ${days} logged day${days>1?'s':''}, your average daily footprint was ${daily} kg CO₂. ${total < 50 ? '✅ Excellent! You\'re well below the monthly average.' : total < 150 ? '🟡 Good progress — a few habit changes can push you into the green zone.' : '⚠️ Your footprint is above the eco-target. Let\'s work on reducing it!'} ${tips[dominant]}`;
}

/* ─── PDF DOWNLOAD ──────────────────────────────────────── */
function downloadPDF() {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const month = parseInt(document.getElementById('reportMonth')?.value ?? new Date().getMonth());
  const year  = parseInt(document.getElementById('reportYear')?.value  ?? new Date().getFullYear());
  const monthName = new Date(year, month, 1).toLocaleDateString('en-IN', { month:'long', year:'numeric' });

  const pageW = doc.internal.pageSize.getWidth();

  // Header background
  doc.setFillColor(10, 20, 14);
  doc.rect(0, 0, pageW, 40, 'F');

  // Logo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(34, 197, 94);
  doc.text('🌿 EcoTrack', 15, 20);
  doc.setFontSize(10);
  doc.setTextColor(180, 210, 190);
  doc.text('Monthly Sustainability Report', 15, 28);
  doc.setTextColor(255, 255, 255);
  doc.text(monthName, pageW - 15, 20, { align: 'right' });
  doc.setFontSize(9);
  doc.setTextColor(150, 180, 160);
  doc.text(`Generated: ${new Date().toLocaleDateString('en-IN', {day:'numeric',month:'short',year:'numeric'})}`, pageW - 15, 28, { align: 'right' });

  // User info
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(30, 30, 30);
  doc.text(`Report for: ${state.user?.name || 'EcoTrack User'}`, 15, 50);

  // Stats boxes
  const rTotalCarbon = document.getElementById('rTotalCarbon')?.textContent || '0';
  const rTotalPoints = document.getElementById('rTotalPoints')?.textContent || '0';
  const rTasksDone   = document.getElementById('rTasksDone')?.textContent   || '0';
  const rStreak      = document.getElementById('rStreak')?.textContent      || '0';

  const statBoxes = [
    { label: 'Total CO₂ (kg)', value: rTotalCarbon },
    { label: 'Eco Points',     value: rTotalPoints },
    { label: 'Tasks Done',     value: rTasksDone   },
    { label: 'Best Streak',    value: rStreak       },
  ];

  statBoxes.forEach((box, i) => {
    const x = 15 + i * 47;
    doc.setFillColor(240, 253, 244);
    doc.roundedRect(x, 58, 43, 24, 3, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(22, 163, 74);
    doc.text(box.value, x + 21.5, 71, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 100, 100);
    doc.text(box.label, x + 21.5, 78, { align: 'center' });
  });

  // AI Insights
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(22, 163, 74);
  doc.text('AI Insights', 15, 94);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(50, 50, 50);
  const insightText = document.getElementById('reportInsightText')?.textContent || '';
  const splitInsight = doc.splitTextToSize(insightText, pageW - 30);
  doc.text(splitInsight, 15, 101);

  // Activity Table
  const startY = 101 + splitInsight.length * 5 + 8;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(22, 163, 74);
  doc.text('Activity Log', 15, startY);

  // Gather rows
  const rows = [];
  for (const [key, log] of Object.entries(state.logs)) {
    const d = new Date(key);
    if (d.getMonth() === month && d.getFullYear() === year) {
      rows.push([
        new Date(key+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'}),
        (log.foodCO2||0).toFixed(2),
        (log.energyCO2||0).toFixed(2),
        (log.travelCO2||0).toFixed(2),
        (log.totalCO2||0).toFixed(2),
        '+' + (log.pointsEarned||0),
      ]);
    }
  }
  rows.sort((a,b) => a[0].localeCompare(b[0]));

  if (rows.length === 0) rows.push(['—','—','—','—','—','—']);

  doc.autoTable({
    startY: startY + 4,
    head: [['Date', 'Food CO₂', 'Energy CO₂', 'Travel CO₂', 'Total', 'Points']],
    body: rows,
    theme: 'striped',
    headStyles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8, textColor: [40, 40, 40] },
    alternateRowStyles: { fillColor: [240, 253, 244] },
    margin: { left: 15, right: 15 },
  });

  // Footer
  const pageH = doc.internal.pageSize.getHeight();
  doc.setFillColor(10, 20, 14);
  doc.rect(0, pageH - 12, pageW, 12, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 180, 120);
  doc.text('Generated by EcoTrack — Your Sustainability Companion', pageW / 2, pageH - 5, { align: 'center' });

  doc.save(`EcoTrack_Report_${monthName.replace(' ','_')}.pdf`);
  showToast('PDF downloaded successfully! 📄', 'success');
}

/* ─── CSV DOWNLOAD ──────────────────────────────────────── */
function downloadCSV() {
  const month = parseInt(document.getElementById('reportMonth')?.value ?? new Date().getMonth());
  const year  = parseInt(document.getElementById('reportYear')?.value  ?? new Date().getFullYear());
  const monthName = new Date(year, month, 1).toLocaleDateString('en-IN', { month:'long', year:'numeric' });

  const rows = [['Date','Food CO2 (kg)','Energy CO2 (kg)','Travel CO2 (kg)','Total CO2 (kg)','Eco Points']];

  for (const [key, log] of Object.entries(state.logs)) {
    const d = new Date(key);
    if (d.getMonth() === month && d.getFullYear() === year) {
      rows.push([key, (log.foodCO2||0).toFixed(2), (log.energyCO2||0).toFixed(2), (log.travelCO2||0).toFixed(2), (log.totalCO2||0).toFixed(2), log.pointsEarned||0]);
    }
  }

  const csv = rows.map(r => r.join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `EcoTrack_${monthName.replace(' ','_')}.csv`;
  a.click(); URL.revokeObjectURL(url);
  showToast('CSV exported successfully! 📊', 'success');
}

/* ═══════════════════════════════════════════════════════════
   TOAST NOTIFICATIONS
═══════════════════════════════════════════════════════════ */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  const icons = { success:'fa-circle-check', error:'fa-circle-xmark', info:'fa-circle-info', warning:'fa-triangle-exclamation' };
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `<i class="fas ${icons[type]} toast-icon"></i><span class="toast-msg">${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => { toast.classList.add('out'); setTimeout(() => toast.remove(), 400); }, 3500);
}

/* ═══════════════════════════════════════════════════════════
   HELPERS
═══════════════════════════════════════════════════════════ */
function setEl(id, val) {
  const el = document.getElementById(id);
  if (el) el.textContent = val;
}

/* ═══════════════════════════════════════════════════════════
   PWA SERVICE WORKER
═══════════════════════════════════════════════════════════ */
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
