/* ═══════════════════════════════════════════════════════════
   ECOTRACK — steps.js
   Step Counter · Pedometer · Notifications · Auto-Tasks · Widget
   Loads after app.js (shares state, helpers)
═══════════════════════════════════════════════════════════ */

'use strict';

/* ─── CONSTANTS ─────────────────────────────────────────── */
const STEP_GOAL_DEFAULT = 10000;
const STEPS_PER_KM      = 1300;
const CALORIES_PER_STEP = 0.04;
const STEP_MILESTONES   = [1000, 2000, 3000, 5000, 7500, 10000];

// Tasks that auto-complete based on step milestones
const STEP_AUTO_TASKS = {
  5000:  'walk5k',   // 5000 steps → completes "Walk 5,000 Steps" daily task
  10000: 'walk10k',  // 10000 steps → would complete a 10k task if defined
};

/* ─── PEDOMETER STATE ───────────────────────────────────── */
let pedometerActive = false;
let lastAccelMag    = 0;
let lastStepTime    = 0;
const STEP_ACCEL_THRESHOLD = 10;
const STEP_MIN_DELAY_MS    = 280;

/* ─── WIDGET DRAG STATE ─────────────────────────────────── */
let widgetDragging  = false;
let widgetDragOffX  = 0;
let widgetDragOffY  = 0;

/* ─── DAILY RESET TIMER ─────────────────────────────────── */
let midnightTimer = null;

/* ═══════════════════════════════════════════════════════════
   STEP DATA HELPERS
═══════════════════════════════════════════════════════════ */
function getTodayStepData() {
  if (!state.stepData) state.stepData = {};
  const today = todayKey();
  if (!state.stepData[today]) {
    state.stepData[today] = {
      count: 0,
      goal: STEP_GOAL_DEFAULT,
      milestones: [],
      notifiedReset: false,
    };
  }
  return state.stepData[today];
}

function getStepKm(count)  { return (count / STEPS_PER_KM).toFixed(2); }
function getStepCal(count) { return Math.round(count * CALORIES_PER_STEP); }

/* ═══════════════════════════════════════════════════════════
   INIT — Called from showApp() in app.js
═══════════════════════════════════════════════════════════ */
function initStepSystem() {
  checkYesterdaySummary();
  updateStepUI();
  updateStepWidget();
  updateStepNavBadge();
  buildMilestones();
  buildWeeklyStepsChart();
  scheduleNotifications();
  scheduleMidnightReset();
  initWidgetDrag();
  updateNotifPermissionCard();

  // Show widget once app is loaded
  const widget = document.getElementById('stepWidget');
  if (widget) widget.classList.add('visible');

  // Set today badge in step view
  const badge = document.getElementById('stepDateBadge');
  if (badge) badge.textContent = new Date().toLocaleDateString('en-IN', { weekday:'short', day:'numeric', month:'short' });
}

/* ═══════════════════════════════════════════════════════════
   ADD STEPS
═══════════════════════════════════════════════════════════ */
function addSteps(n) {
  const data = getTodayStepData();
  data.count += n;
  checkMilestones(data);
  state.stepData[todayKey()] = data;
  saveState();
  updateStepUI();
  updateStepWidget();
  updateStepNavBadge();
}

function addCustomSteps() {
  const inp = document.getElementById('stepCustomInput');
  const v = parseInt(inp?.value || '0');
  if (v > 0) { addSteps(v); inp.value = ''; }
  else showToast('Enter a valid step count', 'warning');
}

function updateStepGoal(val) {
  const data = getTodayStepData();
  data.goal = Math.max(1, parseInt(val) || STEP_GOAL_DEFAULT);
  state.stepData[todayKey()] = data;
  saveState();
  updateStepUI();
  updateStepWidget();
}

function resetTodaySteps() {
  if (!confirm('Reset today\'s steps to 0?')) return;
  const today = todayKey();
  state.stepData[today] = { count: 0, goal: getTodayStepData().goal, milestones: [], notifiedReset: false };
  saveState();
  updateStepUI();
  updateStepWidget();
  buildMilestones();
  showToast('Steps reset to 0 for today', 'info');
}

/* ═══════════════════════════════════════════════════════════
   MILESTONE CHECKING & AUTO TASKS
═══════════════════════════════════════════════════════════ */
function checkMilestones(data) {
  STEP_MILESTONES.forEach(m => {
    if (data.count >= m && !data.milestones.includes(m)) {
      data.milestones.push(m);

      // Send browser notification
      sendNotification(
        `🚶 ${m.toLocaleString()} Steps Milestone!`,
        `Amazing! You've walked ${m.toLocaleString()} steps today! Keep it up 🌿`
      );
      showToast(`🏅 ${m.toLocaleString()} steps milestone reached!`, 'success');

      // Auto-complete matching daily task
      const taskId = STEP_AUTO_TASKS[m];
      if (taskId) autoCompleteStepTask(taskId, m);

      buildMilestones();
    }
  });
}

function autoCompleteStepTask(taskId, stepCount) {
  const today = todayKey();
  if (!state.tasks[today]) state.tasks[today] = {};
  if (state.tasks[today][taskId]) return; // already done

  const task = typeof TASKS_DEF !== 'undefined'
    ? TASKS_DEF.find(t => t.id === taskId)
    : null;

  if (task) {
    state.tasks[today][taskId] = true;
    state.ecoPoints += task.pts;
    state.ecoCoins  += Math.floor(task.pts / 5);
    saveState();

    // Sync to Supabase
    if (typeof sbSaveTask === 'function') sbSaveTask(today, taskId, true);
    if (typeof sbUpdateStats === 'function') sbUpdateStats();
    if (typeof refreshTasks === 'function') refreshTasks();
    if (typeof updateDashStats === 'function') updateDashStats();

    showToast(`✅ Task auto-completed: "${task.title}"! +${task.pts} pts 🌿`, 'success');

    // Notification for task auto-completion
    sendNotification(
      `✅ Task Auto-Completed!`,
      `"${task.title}" was completed automatically when you reached ${stepCount.toLocaleString()} steps! +${task.pts} Eco Points 🌿`
    );
  }
}

function buildMilestones() {
  const track = document.getElementById('milestonesTrack');
  if (!track) return;
  const data = getTodayStepData();
  track.innerHTML = '';
  STEP_MILESTONES.forEach(m => {
    const reached = data.count >= m;
    const pill = document.createElement('div');
    pill.className = 'milestone-pill' + (reached ? ' reached' : '');
    pill.innerHTML = `<span class="milestone-check">${reached ? '✅' : '⬜'}</span>${m.toLocaleString()} steps`;
    track.appendChild(pill);
  });
}

/* ═══════════════════════════════════════════════════════════
   UI UPDATES
═══════════════════════════════════════════════════════════ */
function updateStepUI() {
  const data = getTodayStepData();
  const count = data.count;
  const goal  = data.goal;
  const pct   = Math.min(100, (count / goal) * 100);
  const km    = getStepKm(count);
  const cal   = getStepCal(count);
  const remaining = Math.max(0, goal - count);

  // Big ring SVG
  const ring = document.getElementById('stepRingMain');
  if (ring) {
    const circumference = 2 * Math.PI * 90; // r=90
    ring.style.strokeDashoffset = circumference - (pct / 100) * circumference;
  }

  setEl('stepCountBig', count.toLocaleString());
  setEl('stepPctBig', Math.round(pct) + '%');
  setEl('stepKmBig', km);
  setEl('stepCalBig', cal);
  setEl('stepGoalDisplay', goal.toLocaleString());
  setEl('stepRemaining', remaining.toLocaleString());

  buildMilestones();
  buildWeeklyStepsChart();
}

function updateStepWidget() {
  const data  = getTodayStepData();
  const count = data.count;
  const goal  = data.goal;
  const pct   = Math.min(100, (count / goal) * 100);
  const circumference = 2 * Math.PI * 32; // r=32

  const ring = document.getElementById('widgetRing');
  if (ring) ring.style.strokeDashoffset = circumference - (pct / 100) * circumference;

  setEl('widgetStepCount', count.toLocaleString());
  setEl('widgetPct', Math.round(pct) + '%');
  setEl('widgetGoal', goal.toLocaleString());
  setEl('widgetKm', getStepKm(count) + ' km');
  setEl('widgetCal', getStepCal(count) + ' cal');
}

function updateStepNavBadge() {
  const data = getTodayStepData();
  const badge = document.getElementById('stepNavBadge');
  if (!badge) return;
  // Show pulsing dot if goal not yet reached
  if (data.count < data.goal) {
    badge.classList.add('active');
  } else {
    badge.classList.remove('active');
  }
}

/* ═══════════════════════════════════════════════════════════
   WEEKLY STEPS CHART
═══════════════════════════════════════════════════════════ */
function buildWeeklyStepsChart() {
  const key = 'weeklyStepsChart';
  if (typeof charts !== 'undefined' && charts[key]) {
    charts[key].destroy(); delete charts[key];
  }
  const canvas = document.getElementById(key);
  if (!canvas) return;

  const labels = [], data = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const dk = typeof dateToKey === 'function' ? dateToKey(d) : d.toISOString().split('T')[0];
    const daySteps = (state.stepData && state.stepData[dk]) ? state.stepData[dk].count : 0;
    labels.push(d.toLocaleDateString('en-IN', { weekday:'short' }));
    data.push(daySteps);
  }

  const goal = getTodayStepData().goal;
  const chart = new Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Steps',
        data,
        backgroundColor: data.map(v => v >= goal ? 'rgba(34,197,94,0.8)' : 'rgba(34,197,94,0.35)'),
        borderRadius: 8, borderSkipped: false,
      }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { callbacks: { label: ctx => ` ${ctx.parsed.y.toLocaleString()} steps` } }
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#888', font: { family: 'Outfit' } } },
        y: {
          grid: { color: 'rgba(255,255,255,0.04)' },
          ticks: { color: '#888', font: { family: 'Outfit' }, callback: v => v.toLocaleString() }
        }
      },
      animation: { duration: 600 }
    }
  });

  if (typeof charts !== 'undefined') charts[key] = chart;
}

/* ═══════════════════════════════════════════════════════════
   PEDOMETER (Accelerometer)
═══════════════════════════════════════════════════════════ */
function togglePedometer() {
  if (pedometerActive) {
    stopPedometer();
  } else {
    startPedometer();
  }
}

function startPedometer() {
  if (!window.DeviceMotionEvent) {
    showToast('Accelerometer not available on this device. Use manual +Steps buttons.', 'warning');
    return;
  }
  // iOS 13+ requires explicit permission
  if (typeof DeviceMotionEvent.requestPermission === 'function') {
    DeviceMotionEvent.requestPermission()
      .then(perm => {
        if (perm === 'granted') activatePedometer();
        else showToast('Motion permission denied — use manual step input instead', 'warning');
      })
      .catch(() => showToast('Could not request motion permission', 'error'));
  } else {
    activatePedometer();
  }
}

function activatePedometer() {
  window.addEventListener('devicemotion', handleDeviceMotion, { passive: true });
  pedometerActive = true;
  updatePedometerButtons(true);
  showToast('Pedometer active! Start walking 🚶', 'success');
  sendNotification('🚶 Pedometer Started!', 'EcoTrack is now counting your steps. Keep walking!');
}

function stopPedometer() {
  window.removeEventListener('devicemotion', handleDeviceMotion);
  pedometerActive = false;
  updatePedometerButtons(false);
  showToast('Pedometer paused', 'info');
}

function handleDeviceMotion(event) {
  const acc = event.accelerationIncludingGravity;
  if (!acc || (acc.x == null && acc.y == null && acc.z == null)) return;
  const mag  = Math.sqrt((acc.x||0)**2 + (acc.y||0)**2 + (acc.z||0)**2);
  const diff = Math.abs(mag - lastAccelMag);
  const now  = Date.now();
  if (diff > STEP_ACCEL_THRESHOLD && now - lastStepTime > STEP_MIN_DELAY_MS) {
    addSteps(1);
    lastStepTime = now;
  }
  lastAccelMag = mag;
}

function updatePedometerButtons(active) {
  // Main view button
  const btn   = document.getElementById('stepPedoBtn');
  const icon  = document.getElementById('stepPedoIcon');
  const label = document.getElementById('stepPedoLabel');
  if (btn)   btn.classList.toggle('active', active);
  if (icon)  { icon.className = active ? 'fas fa-pause' : 'fas fa-play'; }
  if (label) label.textContent = active ? 'Stop Pedometer' : 'Start Pedometer';

  // Widget button
  const wBtn  = document.getElementById('widgetPedoBtn');
  const wIcon = document.getElementById('widgetPedoIcon');
  if (wBtn)  wBtn.classList.toggle('active', active);
  if (wIcon) { wIcon.className = active ? 'fas fa-pause' : 'fas fa-play'; }
}

/* ═══════════════════════════════════════════════════════════
   DAILY MIDNIGHT RESET
═══════════════════════════════════════════════════════════ */
function scheduleMidnightReset() {
  if (midnightTimer) clearTimeout(midnightTimer);
  const now  = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5); // 12:00:05 AM
  const delay = next - now;

  midnightTimer = setTimeout(() => {
    // New day — steps auto-reset because they're keyed by date
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
    const yKey = typeof dateToKey === 'function' ? dateToKey(yesterday) : yesterday.toISOString().split('T')[0];
    const yData = state.stepData?.[yKey];

    if (yData) {
      sendNotification(
        '🌅 New Day — Steps Reset!',
        `Yesterday you walked ${yData.count.toLocaleString()} steps (${getStepKm(yData.count)} km). Today starts fresh! 💪`
      );
    }

    showToast('🌅 New day started — steps reset to 0!', 'info');
    updateStepUI();
    updateStepWidget();
    buildMilestones();
    buildWeeklyStepsChart();
    updateStepNavBadge();

    // Re-schedule for tomorrow
    scheduleMidnightReset();
  }, delay);
}

function checkYesterdaySummary() {
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const yKey = typeof dateToKey === 'function' ? dateToKey(yesterday) : yesterday.toISOString().split('T')[0];
  const yData = state.stepData?.[yKey];

  const card = document.getElementById('yesterdayCard');
  const val  = document.getElementById('yesterdaySteps');
  if (!card || !yData || yData.count === 0) return;

  card.style.display = 'flex';
  if (val) val.textContent = `${yData.count.toLocaleString()} steps · ${getStepKm(yData.count)} km · ${getStepCal(yData.count)} cal`;

  // Show a morning summary toast once
  if (!yData.notifiedReset) {
    yData.notifiedReset = true;
    saveState();
    setTimeout(() => showToast(`Yesterday: ${yData.count.toLocaleString()} steps 🚶 Today starts fresh!`, 'info'), 2000);
  }
}

/* ═══════════════════════════════════════════════════════════
   BROWSER NOTIFICATIONS
═══════════════════════════════════════════════════════════ */
async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    showToast('Notifications not supported in this browser', 'warning');
    return;
  }
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    showToast('Notifications enabled! 🔔 You\'ll get step alerts & daily reminders', 'success');
    updateNotifPermissionCard();
    sendNotification('🌿 EcoTrack Notifications ON', 'You\'ll now get step milestones, task reminders, and daily eco summaries!');
  } else {
    showToast('Notification permission denied', 'error');
  }
}

function sendNotification(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🌿</text></svg>',
      badge: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">🌿</text></svg>',
      tag: title,
      requireInteraction: false,
    });
  } catch(e) {}
}

function scheduleNotifications() {
  // Morning reminder (8 AM)
  scheduleDailyAt(8, 0, () => {
    const data = getTodayStepData();
    sendNotification(
      '🌿 Good Morning, Eco Warrior!',
      `Today's step goal: ${data.goal.toLocaleString()} steps. Complete your daily eco tasks to earn points! 🏆`
    );
  });

  // Midday step nudge (12 PM) if less than 30% of goal done
  scheduleDailyAt(12, 0, () => {
    const data = getTodayStepData();
    if (data.count < data.goal * 0.3) {
      sendNotification(
        '🚶 Time to Walk!',
        `You've only done ${data.count.toLocaleString()} of ${data.goal.toLocaleString()} steps. Take a lunch walk! 💪`
      );
    }
  });

  // Evening reminder (6 PM) if goal not met
  scheduleDailyAt(18, 0, () => {
    const data  = getTodayStepData();
    const remaining = data.goal - data.count;
    if (remaining > 0) {
      sendNotification(
        '⚡ Almost There!',
        `${remaining.toLocaleString()} steps left for today's goal! A quick evening walk will do it 🌿`
      );
    } else {
      sendNotification('🎉 Daily Goal Achieved!', `You crushed your ${data.goal.toLocaleString()} step goal today! Amazing work! 🌟`);
    }
  });

  // Task reminder (10 AM)
  scheduleDailyAt(10, 0, () => {
    const today = typeof todayKey === 'function' ? todayKey() : new Date().toISOString().split('T')[0];
    const todayTasks = state.tasks?.[today] || {};
    const pending = (typeof TASKS_DEF !== 'undefined' ? TASKS_DEF : []).filter(t => !todayTasks[t.id]).length;
    if (pending > 0) {
      sendNotification(
        '✅ Daily Tasks Pending',
        `You have ${pending} eco task${pending > 1 ? 's' : ''} left. Complete them to earn Eco Points! 🌿`
      );
    }
  });
}

function scheduleDailyAt(hour, minute, callback) {
  const now  = new Date();
  const next = new Date();
  next.setHours(hour, minute, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  const delay = next - now;
  setTimeout(() => {
    callback();
    setInterval(callback, 24 * 60 * 60 * 1000);
  }, delay);
}

function updateNotifPermissionCard() {
  const card = document.getElementById('notifPermCard');
  if (!card) return;
  const granted = 'Notification' in window && Notification.permission === 'granted';
  if (granted) {
    card.classList.add('granted');
    const btn = card.querySelector('.btn-enable-notif');
    if (btn) { btn.textContent = '✓ Enabled'; btn.disabled = true; }
    card.querySelector('strong').textContent = 'Notifications Active';
    const p = card.querySelector('p');
    if (p) p.textContent = 'You\'ll receive step milestones, task alerts, and daily summaries';
  }
}

/* ═══════════════════════════════════════════════════════════
   FLOATING WIDGET TOGGLE & DRAG
═══════════════════════════════════════════════════════════ */
function toggleStepWidget() {
  const widget = document.getElementById('stepWidget');
  const btn    = document.getElementById('widgetMinBtn');
  if (!widget) return;
  const minimized = widget.classList.toggle('minimized');
  if (btn) btn.textContent = minimized ? '+' : '−';
}

function initWidgetDrag() {
  const header = document.getElementById('stepWidgetHeader');
  const widget = document.getElementById('stepWidget');
  if (!header || !widget) return;

  let startX, startY, startLeft, startBottom;

  header.addEventListener('mousedown', (e) => {
    if (e.target.tagName === 'BUTTON' || e.target.tagName === 'I') return;
    widgetDragging = true;
    const rect = widget.getBoundingClientRect();
    startX = e.clientX;
    startY = e.clientY;
    startLeft   = rect.left;
    startBottom = window.innerHeight - rect.bottom;
    widget.style.cursor = 'grabbing';
    e.preventDefault();
  });

  document.addEventListener('mousemove', (e) => {
    if (!widgetDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const newLeft   = Math.max(0, Math.min(window.innerWidth  - widget.offsetWidth,  startLeft + dx));
    const newBottom = Math.max(0, Math.min(window.innerHeight - widget.offsetHeight, startBottom - dy));
    widget.style.left   = newLeft + 'px';
    widget.style.bottom = newBottom + 'px';
    widget.style.right  = 'auto';
  });

  document.addEventListener('mouseup', () => {
    widgetDragging = false;
    if (widget) widget.style.cursor = '';
  });

  // Touch support
  header.addEventListener('touchstart', (e) => {
    if (e.target.tagName === 'BUTTON' || e.target.tagName === 'I') return;
    const t = e.touches[0];
    const rect = widget.getBoundingClientRect();
    widgetDragging = true;
    startX = t.clientX; startY = t.clientY;
    startLeft   = rect.left;
    startBottom = window.innerHeight - rect.bottom;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    if (!widgetDragging) return;
    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    const newLeft   = Math.max(0, Math.min(window.innerWidth  - widget.offsetWidth,  startLeft + dx));
    const newBottom = Math.max(0, Math.min(window.innerHeight - widget.offsetHeight, startBottom - dy));
    widget.style.left   = newLeft + 'px';
    widget.style.bottom = newBottom + 'px';
    widget.style.right  = 'auto';
  }, { passive: true });

  document.addEventListener('touchend', () => { widgetDragging = false; });
}
