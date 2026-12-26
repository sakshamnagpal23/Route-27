import { getAuthenticatedUser, jsonResponse, type Env } from '../../_lib/auth';

export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
  const { request, env } = context;
  const user = await getAuthenticatedUser(env, request);
  if (!user) {
    return jsonResponse({ error: 'Not signed in.' }, 401);
  }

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

  return jsonResponse({
    user,
    state: parsedState,
    updatedAt: stateRow?.updated_at || null,
  });
};
