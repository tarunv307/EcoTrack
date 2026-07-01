/* ═══════════════════════════════════════════════════════════
   ECOTRACK — supabase-client.js
   All Supabase Auth + Database operations
   Loaded AFTER supabase-config.js in index.html
═══════════════════════════════════════════════════════════ */

let sb = null;
if (typeof supabase !== 'undefined') {
  const { createClient } = supabase;
  sb = createClient(SUPABASE_URL, SUPABASE_ANON);
} else {
  console.warn("[EcoTrack] Supabase library failed to load. Running in local/offline mode.");
  setTimeout(() => showSync('offline'), 500);
}

/* ─── SYNC STATUS INDICATOR ─────────────────────────────── */
let syncTimeout = null;
function showSync(status) {
  // status: 'syncing' | 'synced' | 'offline'
  const el = document.getElementById('syncStatus');
  if (!el) return;
  const map = {
    syncing: { text:'↻ Syncing…',  color:'#f97316' },
    synced:  { text:'✓ Synced',    color:'#22c55e' },
    offline: { text:'⚠ Offline',  color:'#ef4444' },
  };
  el.textContent = map[status].text;
  el.style.color  = map[status].color;
}

/* ═══════════════════════════════════════════════════════════
   AUTH
═══════════════════════════════════════════════════════════ */

async function sbSignUp(name, email, password, profileData) {
  if (!sb) throw new Error("Supabase client is not loaded. Please check your internet connection.");
  showSync('syncing');
  const { data, error } = await sb.auth.signUp({
    email, password,
    options: { data: { name } }
  });
  if (error) { showSync('offline'); throw error; }

  // Update profile with extra fields
  const uid = data.user.id;
  const { error: pErr } = await sb.from('profiles').upsert({
    id: uid,
    name,
    age: profileData.age ? parseInt(profileData.age) : null,
    weight_kg: profileData.weight ? parseFloat(profileData.weight) : null,
    height_cm: profileData.height ? parseFloat(profileData.height) : null,
    city: profileData.city || null,
    goals: profileData.goals || [],
    eco_points: 0,
    eco_coins: 10,
    streak: 1,
    last_login: new Date().toISOString().split('T')[0],
  });
  if (pErr) console.warn('Profile upsert warning:', pErr.message);
  showSync('synced');
  return data;
}

async function sbLogin(email, password) {
  if (!sb) throw new Error("Supabase client is not loaded. Please check your internet connection.");
  showSync('syncing');
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) { showSync('offline'); throw error; }
  showSync('synced');
  return data;
}

async function sbLogout() {
  if (!sb) return;
  await sb.auth.signOut();
}

async function sbResetPasswordForEmail(email) {
  if (!sb) throw new Error("Supabase client is not loaded.");
  showSync('syncing');
  const { data, error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.href.split('#')[0]
  });
  if (error) { showSync('offline'); throw error; }
  showSync('synced');
  return data;
}

async function sbUpdatePassword(newPassword) {
  if (!sb) throw new Error("Supabase client is not loaded.");
  showSync('syncing');
  const { data, error } = await sb.auth.updateUser({ password: newPassword });
  if (error) { showSync('offline'); throw error; }
  showSync('synced');
  return data;
}

async function sbGetSession() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}

/* Fetch profile from DB */
async function sbGetProfile(uid) {
  if (!sb) return null;
  const { data, error } = await sb.from('profiles').select('*').eq('id', uid).single();
  if (error) return null;
  return data;
}

/* Update profile stats (eco_points, eco_coins, streak) */
async function sbUpdateStats() {
  if (!sb) return;
  const session = await sbGetSession();
  if (!session) return;
  showSync('syncing');
  const { error } = await sb.from('profiles').update({
    eco_points:  state.ecoPoints,
    eco_coins:   state.ecoCoins,
    streak:      state.streak,
    last_login:  new Date().toISOString().split('T')[0],
  }).eq('id', session.user.id);
  if (error) { showSync('offline'); return; }
  showSync('synced');
}

/* ═══════════════════════════════════════════════════════════
   DAILY LOGS
═══════════════════════════════════════════════════════════ */

async function sbSaveLog(dateKey, logData) {
  if (!sb) return;
  const session = await sbGetSession();
  if (!session) return;
  showSync('syncing');
  const { error } = await sb.from('daily_logs').upsert({
    user_id:           session.user.id,
    log_date:          dateKey,
    food_co2:          logData.foodCO2,
    energy_co2:        logData.energyCO2,
    travel_co2:        logData.travelCO2,
    total_co2:         logData.totalCO2,
    points_earned:     logData.pointsEarned,
    food_breakdown:    logData.foodBreakdown,
    energy_breakdown:  logData.energyBreakdown,
    travel_breakdown:  logData.travelBreakdown,
  }, { onConflict: 'user_id,log_date' });
  if (error) { showSync('offline'); console.error('Log save error:', error.message); return; }
  showSync('synced');
}

async function sbFetchLogs(month, year) {
  if (!sb) return [];
  const session = await sbGetSession();
  if (!session) return [];
  const from = `${year}-${String(month+1).padStart(2,'0')}-01`;
  const to   = new Date(year, month+1, 0).toISOString().split('T')[0];
  const { data, error } = await sb.from('daily_logs')
    .select('*')
    .eq('user_id', session.user.id)
    .gte('log_date', from)
    .lte('log_date', to)
    .order('log_date', { ascending: true });
  if (error) { console.error('Fetch logs error:', error.message); return []; }
  return data;
}

async function sbFetchAllLogs() {
  if (!sb) return [];
  const session = await sbGetSession();
  if (!session) return [];
  const { data, error } = await sb.from('daily_logs')
    .select('*')
    .eq('user_id', session.user.id)
    .order('log_date', { ascending: false });
  if (error) return [];
  return data;
}

/* ═══════════════════════════════════════════════════════════
   DAILY TASKS
═══════════════════════════════════════════════════════════ */

async function sbSaveTask(dateKey, taskId, completed) {
  if (!sb) return;
  const session = await sbGetSession();
  if (!session) return;
  showSync('syncing');
  const { error } = await sb.from('daily_tasks').upsert({
    user_id:      session.user.id,
    task_date:    dateKey,
    task_id:      taskId,
    completed,
    completed_at: completed ? new Date().toISOString() : null,
  }, { onConflict: 'user_id,task_date,task_id' });
  if (error) { showSync('offline'); console.error('Task save error:', error.message); return; }
  showSync('synced');
}

async function sbFetchTasks(dateKey) {
  if (!sb) return {};
  const session = await sbGetSession();
  if (!session) return {};
  const { data, error } = await sb.from('daily_tasks')
    .select('task_id, completed')
    .eq('user_id', session.user.id)
    .eq('task_date', dateKey);
  if (error) return {};
  const result = {};
  (data || []).forEach(t => { result[t.task_id] = t.completed; });
  return result;
}

/* ═══════════════════════════════════════════════════════════
   REAL-TIME SUBSCRIPTION (live multi-device sync)
═══════════════════════════════════════════════════════════ */

let realtimeChannel = null;

async function startRealtime() {
  if (!sb) return;
  const session = await sbGetSession();
  if (!session) return;
  const uid = session.user.id;

  realtimeChannel = sb.channel('ecotrack-' + uid)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_logs', filter: `user_id=eq.${uid}` },
      (payload) => {
        const row = payload.new;
        if (!row || !row.log_date) return;
        // Merge remote log into local state
        state.logs[row.log_date] = {
          foodCO2:         parseFloat(row.food_co2)   || 0,
          energyCO2:       parseFloat(row.energy_co2) || 0,
          travelCO2:       parseFloat(row.travel_co2) || 0,
          totalCO2:        parseFloat(row.total_co2)  || 0,
          pointsEarned:    row.points_earned           || 0,
          foodBreakdown:   row.food_breakdown          || {},
          energyBreakdown: row.energy_breakdown        || {},
          travelBreakdown: row.travel_breakdown        || {},
          date:            row.log_date,
        };
        saveState();
        if (state.currentView === 'dashboard') refreshDashboard();
        showSync('synced');
      }
    )
    .on('postgres_changes', { event: '*', schema: 'public', table: 'daily_tasks', filter: `user_id=eq.${uid}` },
      async (payload) => {
        const today = todayKey();
        state.tasks[today] = await sbFetchTasks(today);
        saveState();
        if (state.currentView === 'tasks') refreshTasks();
        updateTaskBadge();
      }
    )
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles', filter: `id=eq.${uid}` },
      (payload) => {
        const row = payload.new;
        if (!row) return;
        state.ecoPoints = row.eco_points;
        state.ecoCoins  = row.eco_coins;
        state.streak    = row.streak;
        saveState();
        populateSidebarProfile();
        if (state.currentView === 'dashboard') refreshDashboard();
      }
    )
    .subscribe();
}

function stopRealtime() {
  if (realtimeChannel) { sb.removeChannel(realtimeChannel); realtimeChannel = null; }
}

/* ═══════════════════════════════════════════════════════════
   HYDRATE — Load all remote data into local state
═══════════════════════════════════════════════════════════ */

async function hydrateFromSupabase() {
  const session = await sbGetSession();
  if (!session) return;

  // Fetch profile
  const profile = await sbGetProfile(session.user.id);
  if (profile) {
    state.user = {
      name:   profile.name,
      email:  session.user.email,
      age:    profile.age,
      weight: profile.weight_kg,
      height: profile.height_cm,
      city:   profile.city,
      goals:  profile.goals || [],
    };
    state.ecoPoints = profile.eco_points;
    state.ecoCoins  = profile.eco_coins;
    state.streak    = profile.streak;
    state.lastLoginDate = profile.last_login;
  } else {
    // Auto-healing fallback if profile row is missing in public.profiles
    console.warn("Profile not found in database, creating fallback profile...");
    const fallbackName = session.user.user_metadata?.name || session.user.email.split('@')[0] || 'Eco Warrior';
    state.user = {
      name:   fallbackName,
      email:  session.user.email,
      age:    25,
      weight: 70,
      height: 170,
      city:   'Chennai',
      goals:  [],
    };
    state.ecoPoints = 0;
    state.ecoCoins  = 10;
    state.streak    = 1;
    state.lastLoginDate = typeof todayKey === 'function' ? todayKey() : new Date().toISOString().split('T')[0];

    // Attempt to upsert fallback profile to database
    try {
      await sb.from('profiles').upsert({
        id:         session.user.id,
        name:       state.user.name,
        age:        state.user.age,
        weight_kg:  state.user.weight,
        height_cm:  state.user.height,
        city:       state.user.city,
        goals:      state.user.goals,
        eco_points: state.ecoPoints,
        eco_coins:  state.ecoCoins,
        streak:     state.streak,
        last_login: state.lastLoginDate,
      });
    } catch (err) {
      console.error("Failed to upsert fallback profile:", err);
    }
  }

  // Fetch all logs
  const logs = await sbFetchAllLogs();
  logs.forEach(row => {
    state.logs[row.log_date] = {
      foodCO2:         parseFloat(row.food_co2)   || 0,
      energyCO2:       parseFloat(row.energy_co2) || 0,
      travelCO2:       parseFloat(row.travel_co2) || 0,
      totalCO2:        parseFloat(row.total_co2)  || 0,
      pointsEarned:    row.points_earned           || 0,
      foodBreakdown:   row.food_breakdown          || {},
      energyBreakdown: row.energy_breakdown        || {},
      travelBreakdown: row.travel_breakdown        || {},
      date:            row.log_date,
    };
  });

  // Fetch today's tasks
  const today = todayKey();
  state.tasks[today] = await sbFetchTasks(today);

  saveState();
}
