import { afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ createClient: vi.fn(() => ({ auth: {} })) }));
vi.mock('@supabase/supabase-js', () => ({ createClient: mocks.createClient }));
afterEach(() => { vi.unstubAllEnvs(); vi.clearAllMocks(); vi.resetModules(); });

describe('definitive backend', () => {
  it('never routes browser or server sessions to legacy hosting settings', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://retired.example.invalid');
    vi.stubEnv('SUPABASE_URL', 'https://retired.example.invalid');
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'retired-key');
    const { supabase } = await import('./client');
    void supabase.auth;
    expect(mocks.createClient).toHaveBeenCalledWith(
      'https://iuwgpfhvauyhxfzlxlbu.supabase.co',
      expect.stringMatching(/^sb_publishable_/),
      expect.objectContaining({ auth: expect.objectContaining({ persistSession: true }) }),
    );
  });
});
