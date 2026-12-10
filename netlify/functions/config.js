'use strict';

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, body: 'Method Not Allowed' };
  }

  const triageKey = event.headers['x-triage-key'];
  if (!triageKey) {
    return { statusCode: 401, body: 'Missing x-triage-key header' };
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id')
    .eq('api_key', triageKey)
    .single();

  if (error || !profile) {
    return { statusCode: 401, body: 'Invalid API key' };
  }

  return {
    statusCode: 200,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ anthropicKey: process.env.ANTHROPIC_API_KEY }),
  };
};
