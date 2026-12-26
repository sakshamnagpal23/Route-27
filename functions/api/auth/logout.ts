import {
  buildClearSessionCookie,
  isSameOriginRequest,
  jsonResponse,
  parseCookie,
  SESSION_COOKIE,
  sha256Hex,
  type Env,
} from '../../_lib/auth';

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
  }
  const token = parseCookie(request.headers.get('Cookie'), SESSION_COOKIE);
  if (token) {
    const tokenHash = await sha256Hex(token);
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(tokenHash).run();
  }
  return jsonResponse(
    { ok: true },
    200,
    { 'Set-Cookie': buildClearSessionCookie(request.url) }
  );
};
