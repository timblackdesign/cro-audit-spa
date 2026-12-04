'use strict';

const crypto = require('crypto');
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

function generateId() {
  return crypto.randomBytes(6).toString('base64url');
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const triageKey = event.headers['x-triage-key'];
  if (!triageKey) {
    return { statusCode: 401, body: 'Missing x-triage-key header' };
  }

  // Look up the profile that owns this key
  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('id')
    .eq('api_key', triageKey)
    .single();

  if (profileError || !profile) {
    return { statusCode: 401, body: 'Invalid API key' };
  }

  let payload;
  try {
    payload = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: 'Invalid JSON' };
  }

  // Strip local screenshot paths — they're meaningless outside the dev's machine
  const results = (payload.results ?? []).map(({ screenshots: _s, ...r }) => r);

  const id = generateId();
  const createdAt = new Date().toISOString();

  const data = {
    id,
    source: 'cli',
    store: payload.store,
    collection: payload.collection ?? null,
    product: payload.product ?? null,
    date: payload.date ?? createdAt,
    version: payload.version ?? null,
    summary: payload.summary ?? {},
    results,
  };

  const { error: insertError } = await supabase.from('audits').insert({
    id,
    user_id: profile.id,
    data,
    created_at: createdAt,
    updated_at: createdAt,
  });

  if (insertError) {
    console.error('audits insert error:', insertError);
    return { statusCode: 500, body: insertError.message };
  }

  return {
    statusCode: 201,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, createdAt }),
  };
};
