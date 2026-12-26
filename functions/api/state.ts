import { getAuthenticatedUser, isSameOriginRequest, jsonResponse, type Env } from '../_lib/auth';

const MAX_STATE_BYTES = 1_000_000; // 1 MB safety limit

export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(env, request);
  if (!user) {
    return jsonResponse({ error: 'Not signed in.' }, 401);
  }

  const row = await env.DB.prepare(
    'SELECT state_json, updated_at FROM user_states WHERE user_id = ?'
  )
    .bind(user.id)
    .first<{ state_json: string; updated_at: string }>();

  if (!row) {
    return jsonResponse({ state: null, updatedAt: null });
  }
  try {
    return jsonResponse({ state: JSON.parse(row.state_json), updatedAt: row.updated_at });
  } catch {
    return jsonResponse({ state: null, updatedAt: null });
  }
};

export const onRequestPut = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
  }
  const user = await getAuthenticatedUser(env, request);
  if (!user) {
    return jsonResponse({ error: 'Not signed in.' }, 401);
  }

  let body: { state?: unknown };
  try {
    body = (await request.json()) as { state?: unknown };
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const state = body?.state;
  if (!state || typeof state !== 'object' || !Array.isArray((state as { trips?: unknown }).trips)) {
    return jsonResponse({ error: 'Invalid state payload.' }, 400);
  }

  const serialized = JSON.stringify(state);
  if (serialized.length > MAX_STATE_BYTES) {
    return jsonResponse({ error: 'Backup payload exceeds 1 MB limit.' }, 413);
  }

  const nowIso = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO user_states (user_id, state_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET state_json = excluded.state_json, updated_at = excluded.updated_at`
  )
    .bind(user.id, serialized, nowIso)
    .run();

  return jsonResponse({ ok: true, updatedAt: nowIso });
};
