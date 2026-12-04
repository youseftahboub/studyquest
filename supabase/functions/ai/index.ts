// StudyQuest "ai" Edge Function: the game's shared AI.
// Holds the Gemini key as a secret (GEMINI_API_KEY) so players never see it, only answers signed-in
// players, and gives each one a daily allowance (AI_DAILY_LIMIT, default 30 requests).
//
// Deploy: Supabase dashboard -> Edge Functions -> Deploy a new function -> Via editor -> name "ai",
// paste this file, Deploy. Then Edge Functions -> Secrets -> add GEMINI_API_KEY.

import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const GEMINI = Deno.env.get('GEMINI_BASE') ?? 'https://generativelanguage.googleapis.com/v1beta'; // overridable only for local tests
const DAILY = Number(Deno.env.get('AI_DAILY_LIMIT') ?? 30);
let models: string[] | null = null; // ranked, best first

/** Google renames models often: list the Flash models this key can use, newest first and Lite last. */
async function listModels(key: string, fresh = false): Promise<string[]> {
  if (models && !fresh) return models;
  const res = await fetch(`${GEMINI}/models?pageSize=200`, { headers: { 'x-goog-api-key': key } });
  if (!res.ok) throw new Error(`model list failed (${res.status})`);
  const list = ((await res.json()).models ?? []).filter((m: any) => (m.supportedGenerationMethods ?? []).includes('generateContent'));
  const id = (m: any) => String(m.name).replace(/^models\//, '');
  const flash = list.filter((m: any) => /flash/i.test(id(m)) && !/(image|tts|audio|live|embed|vision|native|computer|robotics)/i.test(id(m)));
  const stable = flash.filter((m: any) => !/(preview|exp|thinking)/i.test(id(m)));
  const pool = stable.length ? stable : flash;
  if (!pool.length) throw new Error('no Gemini Flash model available for this key');
  const ver = (m: any) => parseFloat((/(\d+(?:\.\d+)?)/.exec(id(m)) ?? ['0', '0'])[1]);
  const latest = (m: any) => Number(/flash-latest$/i.test(id(m)));
  pool.sort((a: any, b: any) => (latest(b) - latest(a)) || (Number(/lite/i.test(id(a))) - Number(/lite/i.test(id(b)))) || ver(b) - ver(a));
  models = pool.slice(0, 5).map((m: any) => m.name as string);
  return models!;
}

/** The project's secret key, provided by Supabase (new-style keys first, then the legacy service_role key). */
function serviceKey(): string {
  try {
    const all = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (all.default) return all.default;
  } catch { /* not set */ }
  return Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  try {
    const key = Deno.env.get('GEMINI_API_KEY');
    if (!key) return json({ error: 'setup', message: 'The game owner has not added GEMINI_API_KEY yet.' }, 503);

    // who is asking? (only signed-in players)
    const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });
    const { data: who } = await admin.auth.getUser(jwt);
    const user = who?.user;
    if (!user) return json({ error: 'signin' }, 401);

    // today's allowance
    const today = new Date().toISOString().slice(0, 10);
    const { data: row } = await admin.from('ai_usage').select('count').eq('user_id', user.id).eq('day', today).maybeSingle();
    const used = row?.count ?? 0;
    if (used >= DAILY) return json({ error: 'daily', limit: DAILY }, 429);

    const { system = '', text = '', images = [] } = await req.json();
    if (typeof text !== 'string' || text.length > 120_000 || !Array.isArray(images) || images.length > 8) return json({ error: 'too_big' }, 413);

    const parts: unknown[] = images.map((i: any) => ({ inline_data: { mime_type: String(i.mime || 'image/jpeg'), data: String(i.data) } }));
    parts.push({ text });
    const body = JSON.stringify({
      systemInstruction: { parts: [{ text: String(system) }] },
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.4, maxOutputTokens: 8192, responseMimeType: 'application/json' },
    });
    // best model first; if Google says it's overloaded, fall back to the next one
    for (let pass = 0; pass < 2; pass++) {
      const ranked = await listModels(key, pass > 0);
      for (const m of ranked) {
        const res = await fetch(`${GEMINI}/${m}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, body });
        if (res.status === 404) break; // retired: re-list on the next pass
        if (res.status === 429) {
          const err = await res.json().catch(() => ({}));
          const retry = (err?.error?.details ?? []).find((d: any) => d.retryDelay)?.retryDelay;
          const daily = /per.?day|daily/i.test(err?.error?.message ?? '');
          return json({ error: daily ? 'shared_daily' : 'busy', retryMs: retry ? Math.min(65000, parseFloat(retry) * 1000 + 500) : 20000 }, 503);
        }
        if (res.status === 503 || res.status === 500) continue; // overloaded: try the next model
        if (!res.ok) return json({ error: 'gemini', status: res.status, message: (await res.text()).slice(0, 300) }, 502);
        const data = await res.json();
        const cand = data.candidates?.[0];
        if (!cand) return json({ error: 'blocked', reason: data.promptFeedback?.blockReason ?? 'empty' }, 422);
        const out = (cand.content?.parts ?? []).map((p: any) => p.text ?? '').join('');
        if (m !== ranked[0]) models = [m, ...ranked.filter((x) => x !== m)]; // stick with what works
        await admin.rpc('bump_ai_usage', { uid: user.id }); // count it only once it worked
        return json({ text: out, left: Math.max(0, DAILY - used - 1), limit: DAILY });
      }
      if (pass === 0 && models) return json({ error: 'busy', retryMs: 8000 }, 503); // every model overloaded: the game waits and retries
    }
    return json({ error: 'gemini', message: 'model not found' }, 502);
  } catch (e) {
    return json({ error: 'server', message: String((e as Error)?.message ?? e).slice(0, 300) }, 500);
  }
});
