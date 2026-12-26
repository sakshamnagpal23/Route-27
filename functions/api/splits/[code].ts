import { isSameOriginRequest, jsonResponse, type Env } from '../../_lib/auth';

const MAX_SPLIT_BYTES = 200_000;

function validCode(code: string | undefined): string | null {
  if (!code) return null;
  const clean = code.trim();
  return /^[a-zA-Z0-9_-]{8,40}$/.test(clean) ? clean : null;
}

export const onRequestGet = async (context: {
  request: Request;
  env: Env;
  params: { code?: string };
}): Promise<Response> => {
  const { env, params } = context;
  const code = validCode(params.code);
  if (!code) {
    return jsonResponse({ error: 'Invalid share link code.' }, 400);
  }

  const row = await env.DB.prepare(
    'SELECT share_code, trip_title, currency_code, split_json, version, updated_at FROM shared_splits WHERE share_code = ?'
  )
    .bind(code)
    .first<{
      share_code: string;
      trip_title: string;
      currency_code: string;
      split_json: string;
      version: number;
      updated_at: string;
    }>();

  if (!row) {
    return jsonResponse({ error: 'Shared split link not found or revoked.' }, 404);
  }

  try {
    return jsonResponse({
      shareCode: row.share_code,
      tripTitle: row.trip_title,
      currencyCode: row.currency_code,
      split: JSON.parse(row.split_json),
      version: row.version,
      updatedAt: row.updated_at,
    });
  } catch {
    return jsonResponse({ error: 'Corrupt split data.' }, 500);
  }
};

export const onRequestPut = async (context: {
  request: Request;
  env: Env;
  params: { code?: string };
}): Promise<Response> => {
  const { request, env, params } = context;
  if (!isSameOriginRequest(request)) {
    return jsonResponse({ error: 'Cross-origin request rejected.' }, 403);
  }
  const code = validCode(params.code);
  if (!code) {
    return jsonResponse({ error: 'Invalid share link code.' }, 400);
  }

  let body: { split?: unknown; version?: unknown };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return jsonResponse({ error: 'Invalid JSON body.' }, 400);
  }

  if (!body.split || typeof body.split !== 'object' || !Array.isArray((body.split as { members?: unknown }).members)) {
    return jsonResponse({ error: 'Invalid split payload.' }, 400);
  }

  const serialized = JSON.stringify(body.split);
  if (serialized.length > MAX_SPLIT_BYTES) {
    return jsonResponse({ error: 'Split payload is too large.' }, 413);
  }

  const current = await env.DB.prepare(
    'SELECT share_code, trip_title, currency_code, split_json, version, updated_at FROM shared_splits WHERE share_code = ?'
  )
    .bind(code)
    .first<{
      share_code: string;
      trip_title: string;
      currency_code: string;
      split_json: string;
      version: number;
      updated_at: string;
    }>();

  if (!current) {
    return jsonResponse({ error: 'Shared split link not found or revoked.' }, 404);
  }

  // Optimistic concurrency check so simultaneous edits never silently overwrite each other
  const clientVersion = typeof body.version === 'number' ? body.version : null;
  if (clientVersion !== null && clientVersion !== current.version) {
    return jsonResponse(
      {
        error: 'Someone else just updated this split. Loaded latest version — please try again.',
        latest: {
          shareCode: current.share_code,
          tripTitle: current.trip_title,
          currencyCode: current.currency_code,
          split: JSON.parse(current.split_json),
          version: current.version,
          updatedAt: current.updated_at,
        },
      },
      409
    );
  }

  const nextVersion = (current.version || 1) + 1;
  const nowIso = new Date().toISOString();

  await env.DB.prepare(
    'UPDATE shared_splits SET split_json = ?, version = ?, updated_at = ? WHERE share_code = ?'
  )
    .bind(serialized, nextVersion, nowIso, code)
    .run();

  return jsonResponse({
    ok: true,
    shareCode: code,
    tripTitle: current.trip_title,
    currencyCode: current.currency_code,
    version: nextVersion,
    updatedAt: nowIso,
  });
};
