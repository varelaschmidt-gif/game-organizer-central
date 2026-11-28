import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signInWithGoogle } from './google-sign-in';

const mocks = vi.hoisted(() => ({ lovable: vi.fn(), supabase: vi.fn() }));
vi.mock('@/integrations/lovable', () => ({ lovable: { auth: { signInWithOAuth: mocks.lovable } } }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth: { signInWithOAuth: mocks.supabase } } }));
beforeEach(() => { vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ external: { google: true } }) })); });
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

describe('Google sign-in environment isolation', () => {
  it('keeps the user on the login page when the destination provider is disabled', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: true, json: async () => ({ external: { google: false } }) } as Response);
    const result = await signInWithGoogle('http://localhost:3000/auth');
    expect(result.error?.message).toContain('Entre por e-mail');
    expect(mocks.supabase).not.toHaveBeenCalled();
    expect(mocks.lovable).not.toHaveBeenCalled();
  });
  it('ignores the former Lovable provider even when the host still injects it', async () => {
    vi.stubEnv('VITE_AUTH_PROVIDER', 'lovable');
    await signInWithGoogle('http://localhost:3000/auth');
    expect(mocks.supabase).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'http://localhost:3000/auth' } });
    expect(mocks.lovable).not.toHaveBeenCalled();
  });
  it('uses only the target Supabase OAuth flow during testing', async () => {
    vi.stubEnv('VITE_AUTH_PROVIDER', 'supabase');
    await signInWithGoogle('http://localhost:3000/auth');
    expect(mocks.supabase).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: 'http://localhost:3000/auth' } });
    expect(mocks.lovable).not.toHaveBeenCalled();
  });
});
