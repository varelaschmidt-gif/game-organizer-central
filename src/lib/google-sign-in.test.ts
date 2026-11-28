import { afterEach, describe, expect, it, vi } from 'vitest';
import { signInWithGoogle } from './google-sign-in';
const mocks = vi.hoisted(() => ({ lovable: vi.fn() }));
vi.mock('@/integrations/lovable', () => ({ lovable: { auth: { signInWithOAuth: mocks.lovable } } }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe('Lovable Cloud sign-in', () => {
  it('uses the managed broker even if stale migration settings remain on the host', async () => {
    vi.stubEnv('VITE_AUTH_PROVIDER', 'supabase');
    mocks.lovable.mockResolvedValue({ error: null });
    await signInWithGoogle('https://game-organizer-central.lovable.app/auth');
    expect(mocks.lovable).toHaveBeenCalledWith('google', { redirect_uri: 'https://game-organizer-central.lovable.app/auth' });
  });
});
