import { supabase } from '@/integrations/supabase/client';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '@/integrations/supabase/project';

// Authentication belongs exclusively to the definitive Supabase backend.
export async function signInWithGoogle(redirectTo: string) {
  try {
    const response = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok || (await response.json()).external?.google !== true) {
      return { data: { provider: 'google' as const, url: null }, error: new Error('O login Google está indisponível no momento. Entre por e-mail.') };
    }
  } catch {
    return { data: { provider: 'google' as const, url: null }, error: new Error('Não foi possível conectar ao login Google. Tente novamente.') };
  }
  return supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  });
}
