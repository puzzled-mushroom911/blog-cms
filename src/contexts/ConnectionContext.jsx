import { createContext, useContext } from 'react';
import { getClient, isConfigured } from '../lib/supabase';

// The CMS talks to exactly one Supabase project, configured in .env.
// "connected" just means those env vars are set.
const ConnectionContext = createContext(null);

const value = { connected: isConfigured, supabase: getClient() };

export function ConnectionProvider({ children }) {
  return <ConnectionContext.Provider value={value}>{children}</ConnectionContext.Provider>;
}

export function useConnection() {
  const context = useContext(ConnectionContext);
  if (!context) throw new Error('useConnection must be used within ConnectionProvider');
  return context;
}
