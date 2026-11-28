import { afterEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ createClient: vi.fn(() => ({ auth: {} })) }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); vi.resetModules(); });
describe('active Lovable Cloud backend', () => {
  it('uses the configured Cloud URL and matching public key instead of the retired migration target', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://owneaksnqdgpilnhjzwp.supabase.co');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'cloud-public-test-key');
    const { supabase } = await import('./client');
    void supabase.auth;
    expect(mocks.createClient).toHaveBeenCalledWith(
      'https://owneaksnqdgpilnhjzwp.supabase.co', 'cloud-public-test-key',
      expect.objectContaining({ auth: expect.objectContaining({ persistSession: true }) }),
    );
  });
});
