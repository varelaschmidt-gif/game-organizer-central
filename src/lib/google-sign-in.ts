import { lovable } from '@/integrations/lovable';

// Lovable Cloud manages Google sign-in for the active backend.
export async function signInWithGoogle(redirectTo: string) {
  return lovable.auth.signInWithOAuth('google', { redirect_uri: redirectTo });
}
