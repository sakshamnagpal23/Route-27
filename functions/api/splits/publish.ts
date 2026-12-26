import {
  generateRandomHex,
  getAuthenticatedUser,
  isSameOriginRequest,
  jsonResponse,
  type Env,
} from '../../_lib/auth';

const MAX_SPLIT_BYTES = 200_000;

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
  }
  const user = await getAuthenticatedUser(env, request);
  if (!user) {
    return jsonResponse({ error: 'Sign in first to create a live shared split link.' }, 401);
  }

  let body: { tripId?: unknown; tripTitle?: unknown; currencyCode?: unknown; split?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const tripId = typeof body.tripId === 'string' ? body.tripId.trim() : '';
  const tripTitle = typeof body.tripTitle === 'string' ? body.tripTitle.trim().slice(0, 80) : 'Trip Split';
  const currencyCode = typeof body.currencyCode === 'string' ? body.currencyCode.trim().toUpperCase().slice(0, 5) : 'INR';

  if (!tripId || !body.split || typeof body.split !== 'object') {
    return jsonResponse({ error: 'Missing tripId or split data.' }, 400);
  }

  const serialized = JSON.stringify(body.split);
  if (serialized.length > MAX_SPLIT_BYTES) {
    return jsonResponse({ error: 'Split payload is too large.' }, 413);
  }

  const nowIso = new Date().toISOString();
  const existing = await env.DB.prepare(
    'SELECT share_code, version FROM shared_splits WHERE owner_user_id = ? AND trip_id = ?'
  )
    .bind(user.id, tripId)
    .first<{ share_code: string; version: number }>();

  let shareCode: string;
  let version: number;

  if (existing) {
    shareCode = existing.share_code;
    version = (existing.version || 1) + 1;
    await env.DB.prepare(
      'UPDATE shared_splits SET trip_title = ?, currency_code = ?, split_json = ?, version = ?, updated_at = ? WHERE share_code = ?'
    )
      .bind(tripTitle, currencyCode, serialized, version, nowIso, shareCode)
      .run();
  } else {
    // Cryptographically random unguessable 18-char code
    shareCode = generateRandomHex(9);
    version = 1;
    await env.DB.prepare(
      'INSERT INTO shared_splits (share_code, owner_user_id, trip_id, trip_title, currency_code, split_json, version, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    )
      .bind(shareCode, user.id, tripId, tripTitle, currencyCode, serialized, version, nowIso)
      .run();
  }

  const origin = new URL(request.url).origin;
  return jsonResponse({
    shareCode,
    shareUrl: `${origin}/?split=${shareCode}`,
    tripTitle,
    currencyCode,
    version,
    updatedAt: nowIso,
  });
};

export const onRequestDelete = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
  }
  const user = await getAuthenticatedUser(env, request);
  if (!user) {
    return jsonResponse({ error: 'Not signed in.' }, 401);
  }

  let body: { tripId?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  const tripId = typeof body.tripId === 'string' ? body.tripId.trim() : '';
  if (!tripId) {
    return jsonResponse({ error: 'Missing tripId.' }, 400);
  }

  await env.DB.prepare('DELETE FROM shared_splits WHERE owner_user_id = ? AND trip_id = ?')
    .bind(user.id, tripId)
    .run();

  return jsonResponse({ ok: true });
};
