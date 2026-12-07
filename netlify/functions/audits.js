'use strict';

const crypto     = require('crypto');
const { createClient } = require('@supabase/supabase-js');
const AUDIT_ITEMS = require('../../audit-items.json').items;

const DECAY              = 0.60;
const CVR_PRACTICAL_MAX  = 0.05;

function computeRoi(failedIds, monthlyRevenue, aov, cvrRaw) {
  const revenue = parseFloat(monthlyRevenue) || 0;
  if (!revenue) return null;

  const aovN  = parseFloat(aov)    || 85;
  const cvr   = (parseFloat(cvrRaw) || 1.8) / 100;
  const sessions = revenue / (aovN * cvr);

  const items = failedIds
    .map(id => AUDIT_ITEMS.find(i => i.id === id))
    .filter(Boolean)
    .sort((a, b) => b.lift_max - a.lift_max);

  const room    = Math.max(0, (CVR_PRACTICAL_MAX - cvr) / CVR_PRACTICAL_MAX);
  const capMult = 1.25 + room * 1.75;
  const ceiling = Math.min(cvr * capMult, CVR_PRACTICAL_MAX);

  let compMid = cvr;
  items.forEach((item, i) => {
    const d = Math.pow(DECAY, i);
    compMid *= (1 + ((item.lift_min + item.lift_max) / 2) * d);
  });
  compMid = Math.min(compMid, ceiling);

  const newRevenue      = sessions * aovN * compMid;
  const monthlyRecovery = newRevenue - revenue;
  const annualRecovery  = monthlyRecovery * 12;

  const highCount   = items.filter(i => i.impact === 'High').length;
  const highRatio   = items.length ? highCount / items.length : 0;
  const suggestedPct = highRatio >= 0.5 ? 20 : highRatio >= 0.25 ? 15 : 10;
  const suggestedFee = annualRecovery > 0 ? Math.round(annualRecovery * suggestedPct / 100) : 0;

  return {
    cvrRaw:          parseFloat(cvrRaw) || 1.8,
    projCVRRaw:      compMid * 100,
    monthlyRecovery,
    annualRecovery,
    suggestedFee,
    suggestedPct,
    failCount:       items.length,
  };
}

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
      store_url:       payload.store                           ?? '',
      audit_date:      auditDate,
      audit_title:     payload.clientInfo?.auditTitle          ?? '',
      client_name:     payload.clientInfo?.clientName          ?? '',
      auditor_name:    '',
      shopify_theme:   '',
      monthly_revenue: parseFloat(payload.clientInfo?.monthlyRevenue) || 0,
      aov:             parseFloat(payload.clientInfo?.aov)             || 0,
      cvr:             parseFloat(payload.clientInfo?.cvr)             || 0,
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

  const failedIds = (payload.results ?? [])
    .filter(r => r.status?.toLowerCase() === 'fail')
    .map(r => nameToId(r.name));

  const ci = payload.clientInfo ?? {};
  const roi = computeRoi(failedIds, ci.monthlyRevenue, ci.aov, ci.cvr);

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
    body: JSON.stringify({ id, createdAt, ...(roi ? { roi } : {}) }),
  };
};
