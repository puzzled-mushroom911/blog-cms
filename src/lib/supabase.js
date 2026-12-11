import { createClient } from '@supabase/supabase-js';

// One Supabase project, set in .env. There are no other connection modes.
const url = import.meta.env.VITE_SUPABASE_URL || '';
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isConfigured = Boolean(url && anonKey);
export const SUPABASE_URL = url;

const client = isConfigured ? createClient(url, anonKey) : null;

export function getClient() {
  return client;
}
