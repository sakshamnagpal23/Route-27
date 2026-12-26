import {
  buildSessionCookie,
  createSession,
  isSameOriginRequest,
  isValidEmail,
  jsonResponse,
  normalizeEmail,
  verifyPassword,
  type Env,
} from '../../_lib/auth';

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
  }
  let body: { email?: unknown; password?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const email = normalizeEmail(body.email);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!isValidEmail(email) || !password) {
    return jsonResponse({ error: 'Enter your email and password.' }, 400);
  }

  const user = await env.DB.prepare(
    'SELECT id, email, name, password_hash, password_salt FROM users WHERE email = ?'
  )
    .bind(email)
    .first<{ id: string; email: string; name: string; password_hash: string; password_salt: string }>();

  if (!user) {
    return jsonResponse({ error: 'Incorrect email or password.' }, 401);
  }

  const ok = await verifyPassword(password, user.password_hash, user.password_salt);
  if (!ok) {
    return jsonResponse({ error: 'Incorrect email or password.' }, 401);
  }

  // Opportunistic cleanup of expired sessions
  await env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND expires_at < ?')
    .bind(user.id, Date.now())
    .run();

  const token = await createSession(env, user.id);
  const stateRow = await env.DB.prepare(
    'SELECT state_json, updated_at FROM user_states WHERE user_id = ?'
  )
    .bind(user.id)
    .first<{ state_json: string; updated_at: string }>();

  let parsedState: unknown = null;
  if (stateRow?.state_json) {
    try {
      parsedState = JSON.parse(stateRow.state_json);
    } catch {
      parsedState = null;
    }
  }

  return jsonResponse(
    {
      user: { id: user.id, email: user.email, name: user.name },
      state: parsedState,
      updatedAt: stateRow?.updated_at || null,
    },
    200,
    { 'Set-Cookie': buildSessionCookie(token, request.url) }
  );
};
