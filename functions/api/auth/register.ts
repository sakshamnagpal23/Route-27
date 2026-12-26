import {
  buildSessionCookie,
  createSession,
  generateRandomHex,
  hashPassword,
  isSameOriginRequest,
  isValidEmail,
  jsonResponse,
  normalizeEmail,
  type Env,
} from '../../_lib/auth';

const MAX_STATE_BYTES = 1_000_000; // 1 MB safety limit

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
  }
  let body: { email?: unknown; password?: unknown; name?: unknown; initialState?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 60) : '';

  if (!isValidEmail(email)) {
    return jsonResponse({ error: 'Please enter a valid email address.' }, 400);
  }
  if (password.length < 8) {
    return jsonResponse({ error: 'Password must be at least 8 characters.' }, 400);
  }
  if (!name) {
    return jsonResponse({ error: 'Please enter your name.' }, 400);
  }

  const existing = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (existing) {
    return jsonResponse({ error: 'An account with this email already exists.' }, 409);
  }

  const userId = `u_${generateRandomHex(12)}`;
  const { hash, salt } = await hashPassword(password);
  const nowIso = new Date().toISOString();

  await env.DB.prepare(
    'INSERT INTO users (id, email, name, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  )
    .bind(userId, email, name, hash, salt, nowIso)
    .run();

  if (body.initialState && typeof body.initialState === 'object') {
    const serialized = JSON.stringify(body.initialState);
    if (serialized.length <= MAX_STATE_BYTES) {
      await env.DB.prepare(
        'INSERT INTO user_states (user_id, state_json, updated_at) VALUES (?, ?, ?)'
      )
        .bind(userId, serialized, nowIso)
        .run();
    }
  }

  const token = await createSession(env, userId);
  return jsonResponse(
    { user: { id: userId, email, name } },
    201,
    { 'Set-Cookie': buildSessionCookie(token, request.url) }
  );
};
