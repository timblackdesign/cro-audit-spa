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

function nameToId(name) {
  return name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '');
}

function buildSpaAudit(id, payload, createdAt) {
  const items = {};
  for (const r of payload.results ?? []) {
    const itemId = nameToId(r.name);
    items[itemId] = {
      status:         (r.status ?? 'tbd').toLowerCase(),
      finding:        r.finding        ?? '',
      recommendation: r.recommendation ?? '',
      notes:          '',
    };
  }

  const auditDate = (payload.date ?? createdAt).slice(0, 10);

  return {
    id,
    source: 'cli',
    items,
    pricing: { impl_fee: 0, audit_fee: 0, est_hours: 0, hourly_rate: 0, retainer_rate: 0, retainer_months: 3 },
    pitch_text: '',
    created_at: createdAt,
    updated_at: createdAt,
    client_info: {
      aov: 0, cvr: 0,
      store_url:       payload.store                  ?? '',
      audit_date:      auditDate,
      audit_title:     payload.clientInfo?.auditTitle ?? '',
      client_name:     payload.clientInfo?.clientName ?? '',
      auditor_name:    '',
      shopify_theme:   '',
      monthly_revenue: 0,
    },
    calculator_selections: null,
  };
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

  const id = generateId();
  const createdAt = new Date().toISOString();
  const data = buildSpaAudit(id, payload, createdAt);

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
