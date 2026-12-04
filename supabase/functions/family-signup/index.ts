import {createClient} from 'npm:@supabase/supabase-js@2.120.0';

const siteOrigin = 'https://hazemalamayreh.github.io';
const cors = {
  'Access-Control-Allow-Origin': siteOrigin,
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, apikey, Authorization',
  'Cache-Control': 'no-store'
};

function response(status: number, message: string) {
  return Response.json({message}, { status, headers: cors });
}

Deno.serve(async request => {
  if (request.headers.get('origin') !== siteOrigin) return response(403, 'Forbidden.');
  if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
  if (request.method !== 'POST') return response(405, 'Method not allowed.');
  const raw = await request.text();
  if (raw.length > 2048) return response(400, 'Invalid account details.');
  let details;
  try { details = JSON.parse(raw); } catch { return response(400, 'Invalid account details.'); }
  const {email, password, token} = details ?? {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)
    || typeof email !== 'string' || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || typeof password !== 'string' || password.length < 12 || new TextEncoder().encode(password).length > 72) {
    return response(400, 'Enter a valid email and a password of at least 12 characters.');
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  const hash = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return response(503, 'Account setup is temporarily unavailable.');
  const client = createClient(url, key, {auth: {persistSession: false, autoRefreshToken: false}});
  const invite = await client.rpc('family_invite_available', {hash_value: hash, email_value: email});
  if (invite.error) return response(503, 'Account setup is temporarily unavailable.');
  if (invite.data !== true) return response(403, 'This invitation has expired or already been used.');
  const {error} = await client.auth.admin.createUser({
    email: email.toLowerCase(), password,
    email_confirm: true,
    app_metadata: {family_invite_hash: hash}
  });
  if (error) return response(400, 'Account could not be created. Check your email and password, or ask Parent for a fresh invitation.');
  return response(201, 'Account created.');
});
