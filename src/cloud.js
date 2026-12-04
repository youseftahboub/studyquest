// Cloud saves through Supabase: sign in with email + password and your three slots follow you
// to any browser or device. The URL and publishable key are meant to be public; the database's
// row-level security rules only ever let a signed-in player read and change their own rows.
import { onSaveChange, loadSlot, writeSlotRaw, deleteSlot, SLOT_COUNT } from './state.js';
import { sanitizeSave } from './sanitize.js';

const SUPABASE_URL = 'https://raxlocdktulfrptbzbgn.supabase.co';
const SUPABASE_KEY = 'sb_publishable_DKMlRhEn3PKhKmhApPVp3g_EVxJiOvd';
const LINK_KEY = 'studyquest.cloudLinked'; // which account this browser's slots were last synced with

/**
 * Inside the Claude app the game runs in a sandbox that can't reach outside services, so cloud saves
 * are offered only on the real website (and in tests).
 */
export function cloudAvailable() {
  try { if (localStorage.getItem('studyquest.cloudTest')) return true; } catch {}
  if (typeof window === 'undefined' || window.claude?.use) return false;
  return location.protocol === 'https:' || location.hostname === 'localhost';
}

let clientP = null;
async function client() {
  if (!clientP) clientP = import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'studyquest.auth' } }));
  return clientP;
}

const state = { user: null, status: 'off', lastSync: 0, listeners: new Set() };
export const cloud = state;
const emit = () => state.listeners.forEach((fn) => { try { fn(state); } catch {} });
export function onCloudChange(fn) { state.listeners.add(fn); return () => state.listeners.delete(fn); }
const setStatus = (s) => { state.status = s; emit(); };

/** Call once at startup: restores a session (also finishes an email-confirmation link). */
export async function initCloud(hooks = {}) {
  if (!cloudAvailable()) return;
  state.hooks = hooks;
  const sb = await client();
  const { data } = await sb.auth.getSession();
  state.user = data.session?.user || null;
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') setTimeout(() => state.hooks?.onRecovery?.(), 0);
    const was = state.user?.id;
    state.user = session?.user || null;
    if (state.user && state.user.id !== was) syncAll().catch(() => {});
    if (!state.user) setStatus('off');
    emit();
  });
  // every local save/delete goes up too
  onSaveChange((kind, slot, save) => {
    if (!state.user) return;
    if (kind === 'delete') return queueDelete(slot);
    queuePush(slot, save);
  });
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  addEventListener('pagehide', () => flush());
  if (state.user) await syncAll().catch(() => {});
  emit();
}

export async function signUp(email, password) {
  const sb = await client();
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw new Error(friendly(error));
  return { needsConfirm: !data.session };
}
export async function signIn(email, password) {
  const sb = await client();
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(friendly(error));
}
export async function signOut() {
  await flush();
  const sb = await client();
  await sb.auth.signOut();
  state.user = null;
  setStatus('off');
}
export async function resetPassword(email) {
  const sb = await client();
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) throw new Error(friendly(error));
}
export async function updatePassword(password) {
  const sb = await client();
  const { error } = await sb.auth.updateUser({ password });
  if (error) throw new Error(friendly(error));
}

function friendly(err) {
  const m = err.message || String(err);
  if (/invalid login credentials/i.test(m)) return 'Wrong email or password.';
  if (/email not confirmed/i.test(m)) return 'Confirm your email first: check your inbox (and spam) for the link.';
  if (/already registered|already been registered/i.test(m)) return 'That email already has an account. Sign in instead.';
  if (/password.*(at least|short|weak)/i.test(m)) return 'Pick a longer password (at least 8 characters).';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  if (/fetch|network/i.test(m)) return 'Can’t reach the save server. Check your connection.';
  return m;
}

// ------------------------------------------------------------------ syncing

const pending = new Map(); // slot -> save | null (null = delete)
let timer = null;
function queuePush(slot, save) { pending.set(slot, save); schedule(); }
function queueDelete(slot) { pending.set(slot, null); schedule(); }
function schedule() { clearTimeout(timer); setStatus('pending'); timer = setTimeout(() => flush(), 2500); }

/** Send everything waiting. */
export async function flush() {
  clearTimeout(timer);
  if (!state.user || !pending.size) return;
  const sb = await client();
  const jobs = [...pending.entries()];
  pending.clear();
  setStatus('saving');
  try {
    const ups = jobs.filter(([, s]) => s).map(([slot, s]) => ({ user_id: state.user.id, slot, data: s, updated_at: new Date(s.updatedAt || Date.now()).toISOString() }));
    if (ups.length) { const { error } = await sb.from('saves').upsert(ups, { onConflict: 'user_id,slot' }); if (error) throw error; }
    for (const [slot] of jobs.filter(([, s]) => !s)) { const { error } = await sb.from('saves').delete().eq('user_id', state.user.id).eq('slot', slot); if (error) throw error; }
    state.lastSync = Date.now();
    setStatus('synced');
  } catch (e) {
    for (const [slot, s] of jobs) if (!pending.has(slot)) pending.set(slot, s); // try again later
    setStatus('error');
    state.error = friendly(e);
    clearTimeout(timer); timer = setTimeout(() => flush(), 15000);
  }
}

/**
 * Bring this browser and the account in line, slot by slot. The newer copy of the same save wins.
 * If this browser has a *different* hero in a slot than the account does (first sign-in on a new
 * device), the player decides which to keep, so nothing is overwritten by surprise.
 */
export async function syncAll() {
  if (!state.user) return;
  setStatus('saving');
  const sb = await client();
  const { data, error } = await sb.from('saves').select('slot,data,updated_at').eq('user_id', state.user.id);
  if (error) { setStatus('error'); state.error = friendly(error); throw error; }
  const remote = new Map((data || []).map((r) => [r.slot, sanitizeSave(r.data, r.slot)]).filter(([, d]) => d)); // cloud rows are untrusted too
  const linked = (() => { try { return localStorage.getItem(LINK_KEY); } catch { return null; } })();
  const sameAccount = linked === state.user.id;
  let pulled = 0;
  for (let slot = 1; slot <= SLOT_COUNT; slot++) {
    const local = loadSlot(slot), cloudSave = remote.get(slot);
    if (!local && !cloudSave) continue;
    if (!local) { writeSlotRaw({ ...cloudSave, slot }); pulled++; continue; }
    if (!cloudSave) { queuePush(slot, local); continue; }
    const same = local.createdAt && local.createdAt === cloudSave.createdAt;
    if (same || sameAccount) {
      if ((cloudSave.updatedAt || 0) > (local.updatedAt || 0)) { writeSlotRaw({ ...cloudSave, slot }); pulled++; }
      else if ((local.updatedAt || 0) > (cloudSave.updatedAt || 0)) queuePush(slot, local);
      continue;
    }
    const pick = await (state.hooks?.chooseConflict?.(slot, local, cloudSave) ?? 'cloud');
    if (pick === 'cloud') { writeSlotRaw({ ...cloudSave, slot }); pulled++; }
    else queuePush(slot, local);
  }
  try { localStorage.setItem(LINK_KEY, state.user.id); } catch {}
  await flush();
  if (!pending.size) { state.lastSync = Date.now(); setStatus('synced'); }
  if (pulled) state.hooks?.onPulled?.(pulled);
}

export { deleteSlot };

// ------------------------------------------------------------------ shared AI (the game's own key, on the server)

/** True when the shared AI can be used right now (on the website, signed in). */
export const sharedAiReady = () => cloudAvailable() && !!state.user;

/**
 * Ask the "ai" server function. Returns the model's text; throws an Error whose .code is
 * 'signin' | 'daily' | 'busy' | 'shared_daily' | 'setup' | ... so the caller can explain it.
 */
export async function invokeSharedAI(payload) {
  const sb = await client();
  const { data, error } = await sb.functions.invoke('ai', { body: payload });
  if (!error) { state.aiLeft = data.left; state.aiLimit = data.limit; emit(); return data.text; }
  let info = {};
  try { info = await error.context?.json?.(); } catch {}
  const e = new Error(info?.message || error.message || 'AI request failed');
  e.code = info?.error || (/fetch|network/i.test(error.message) ? 'network' : 'server');
  e.retryMs = info?.retryMs; e.limit = info?.limit;
  throw e;
}
