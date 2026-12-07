// Your own sound files, kept on this device only (IndexedDB). Never uploaded or synced.
const DB = 'studyquest-media', STORE = 'clips';
let memory = {}; // fallback when IndexedDB isn't available (some sandboxes): lasts for this session

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function run(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode), req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
  });
}

export async function getClip(name) {
  try { return (await run('readonly', (s) => s.get(name))) || null; } catch { return memory[name] || null; }
}
/** Stores { name, type, data: ArrayBuffer }. */
export async function setClip(name, clip) {
  memory[name] = clip;
  try { await run('readwrite', (s) => s.put(clip, name)); return true; } catch { return false; }
}
export async function clearClip(name) {
  delete memory[name];
  try { await run('readwrite', (s) => s.delete(name)); } catch { /* nothing stored */ }
}
