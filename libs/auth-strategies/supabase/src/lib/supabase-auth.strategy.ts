import { randomUUID } from 'node:crypto';
import { RpcException } from '@nestjs/microservices';
import type { SupabaseClient } from '@supabase/supabase-js';
import { EmailConfirmationRequiredError } from '@icore/shared';
import type {
  AuthSession,
  AuthStrategy,
  MagicLinkRequest,
  OAuthProvider,
  OAuthStartResult,
  SignUpOptions,
  UserProfile,
  VerifiedToken,
} from '@icore/shared';

export interface SupabaseAuthStrategyOptions {
  client: SupabaseClient;
}

/**
 * supabase-js reports a genuinely rejected refresh token and a transient
 * infrastructure failure through the SAME `error` channel, so `refresh()` has
 * to tell them apart before it can normalize anything to
 * `invalid_refresh_token` — that message makes `AuthGuard` DELETE the session
 * and force a re-login, which must never happen because GoTrue was briefly
 * unreachable.
 *
 * Genuine rejection = a 4xx `AuthApiError` from GoTrue itself (an expired /
 * unknown / already-rotated refresh token is a 400). Everything else —
 * `AuthRetryableFetchError` (network, DNS, 5xx), 408/429 back-pressure, or an
 * error shape we don't recognise — is treated as transient so it propagates
 * as a plain Error and lands on the guard's 503 path with the session intact.
 * Unknown shapes deliberately default to "transient": the cost is a stale
 * record living out its Redis TTL, versus logging a valid user out.
 */
function isGenuineTokenRejection(
  error: {
    name?: string;
    status?: number | null;
  } | null,
): boolean {
  if (!error) return false;
  if (error.name === 'AuthRetryableFetchError') return false;
  const status = error.status;
  if (typeof status !== 'number') return false;
  if (status === 408 || status === 429) return false;
  return status >= 400 && status < 500;
}

/**
 * Maps a supabase-js sign-in error onto a code that survives the MS transport (only an
 * RpcException does; a plain Error reaches the gateway as "Internal server error" -> 500).
 * Returns undefined for anything unrecognised, which stays a genuine 500.
 */
function classifySignInError(
  error: { code?: string; status?: number; message?: string } | null,
): 'email_not_confirmed' | 'invalid_credentials' | 'auth_provider_unavailable' | undefined {
  if (!error) return undefined;
  if (error.code === 'email_not_confirmed') return 'email_not_confirmed';
  if (
    error.code === 'invalid_credentials' ||
    (error.status === 400 && /invalid login credentials/i.test(error.message ?? ''))
  ) {
    return 'invalid_credentials';
  }
  // No HTTP answer (status 0: network/DNS, e.g. placeholder SUPABASE_URL), a rejected API
  // key (401/403: placeholder anon key) or a provider 5xx: the provider is not usable, which
  // is not the user's fault.
  const status = error.status;
  if (status === 0 || status === 401 || status === 403 || (status !== undefined && status >= 500)) {
    return 'auth_provider_unavailable';
  }
  return undefined;
}

export class SupabaseAuthStrategy implements AuthStrategy {
  private readonly client: SupabaseClient;

  constructor(opts: SupabaseAuthStrategyOptions) {
    this.client = opts.client;
  }

  async signUp(email: string, password: string, opts?: SignUpOptions): Promise<AuthSession> {
    const { data, error } = await this.client.auth.signUp({
      email,
      password,
      options: opts?.callbackUrl ? { emailRedirectTo: opts.callbackUrl } : undefined,
    });
    if (error) throw new Error(error.message);
    if (!data.session) {
      // "Confirm email" is on: GoTrue created the user (or, for an already
      // registered address, returns an obfuscated user — deliberately NOT an
      // error, so signup can't be used to enumerate accounts) and mailed a
      // link. That's a normal outcome, not a failure.
      if (data.user) {
        // Empty `identities` is how GoTrue marks the obfuscated duplicate-signup
        // user: its id is random, not a real account.
        throw new EmailConfirmationRequiredError(
          { id: data.user.id, email: data.user.email ?? email },
          data.user.identities?.length === 0,
        );
      }
      throw new Error('signup_failed');
    }
    return this.toSession(data.session);
  }

  async signIn(email: string, password: string): Promise<AuthSession> {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password });
    if (error || !data.session) {
      // RpcException (not a plain Error) so the code survives the MS transport
      // and the gateway can answer 403 instead of a scrubbed 500.
      const code = classifySignInError(error);
      if (code) throw new RpcException(code);
      throw new Error(error?.message ?? 'invalid_credentials');
    }
    return this.toSession(data.session);
  }

  async refresh(refreshToken: string): Promise<AuthSession> {
    const { data, error } = await this.client.auth.refreshSession({ refresh_token: refreshToken });
    if (error) {
      if (isGenuineTokenRejection(error)) throw new RpcException('invalid_refresh_token');
      // Transient: rethrow as a plain Error so NestJS's RPC filter scrubs it
      // to a generic failure, which AuthGuard maps to 503 WITHOUT deleting
      // the session (see isGenuineTokenRejection above).
      throw new Error(error.message ?? 'supabase_refresh_failed');
    }
    if (!data.session) throw new RpcException('invalid_refresh_token');
    return this.toSession(data.session);
  }

  /**
   * Exchanges the refresh token for its session (rotating it — the token was
   * going to die anyway), then signs the resulting access token out with
   * scope 'local' so ONLY that one session ends, not every session the user
   * has open elsewhere.
   */
  async revoke(refreshToken: string): Promise<void> {
    try {
      const { data, error } = await this.client.auth.refreshSession({
        refresh_token: refreshToken,
      });
      if (error || !data.session) return; // already invalid/expired — idempotent
      await this.client.auth.admin.signOut(data.session.access_token, 'local');
    } catch {
      // idempotent: revoking an unknown/already-dead token is not an error
    }
  }

  async verifyToken(token: string): Promise<VerifiedToken> {
    const { data, error } = await this.client.auth.getUser(token);
    if (error || !data.user) {
      throw new Error(error?.message ?? 'invalid_token');
    }
    const meta = (data.user as { app_metadata?: { role?: string } }).app_metadata;
    return {
      uid: data.user.id,
      email: data.user.email,
      role: meta?.role,
    };
  }

  async setRole(uid: string, role: string): Promise<void> {
    const { error } = await this.client.auth.admin.updateUserById(uid, {
      app_metadata: { role },
    });
    if (error) throw new Error(error.message);
  }

  async sendMagicLink(req: MagicLinkRequest): Promise<void> {
    const { error } = await this.client.auth.signInWithOtp({
      email: req.email,
      options: { emailRedirectTo: req.callbackUrl },
    });
    if (error) throw new Error(error.message);
  }

  async startOAuth(provider: OAuthProvider, callbackUrl: string): Promise<OAuthStartResult> {
    const { data, error } = await this.client.auth.signInWithOAuth({
      provider,
      options: { redirectTo: callbackUrl, skipBrowserRedirect: true },
    });
    if (error || !data?.url) throw new Error(error?.message ?? 'oauth_start_failed');
    const url = new URL(data.url);
    const state = url.searchParams.get('state') ?? randomUUID();
    return { redirectUrl: data.url, state };
  }

  async completeOAuth(
    _provider: OAuthProvider,
    code: string,
    _state: string,
  ): Promise<AuthSession> {
    const { data, error } = await this.client.auth.exchangeCodeForSession(code);
    if (error || !data?.session) throw new Error(error?.message ?? 'oauth_complete_failed');
    return this.toSession(data.session);
  }

  async verifyMagicLink(token: string): Promise<AuthSession> {
    const { data, error } = await this.client.auth.verifyOtp({
      type: 'magiclink',
      token_hash: token,
    });
    if (error || !data.session) {
      throw new Error(error?.message ?? 'invalid_magic_link');
    }
    return this.toSession(data.session);
  }

  async requestPasswordReset(email: string, callbackUrl: string): Promise<void> {
    const { error } = await this.client.auth.resetPasswordForEmail(email, {
      redirectTo: callbackUrl,
    });
    if (error) throw new Error(error.message);
  }

  async confirmPasswordReset(token: string, newPassword: string): Promise<AuthSession> {
    const { data, error } = await this.client.auth.verifyOtp({
      type: 'recovery',
      token_hash: token,
    });
    const email = data?.user?.email;
    if (error || !data?.session || !data.user || !email) {
      throw new RpcException('invalid_reset_token');
    }
    // GoTrue's admin password update deletes EVERY session of the user (incl.
    // the recovery session) in the same transaction (User.UpdatePassword with
    // a nil session → Logout), so "end all other sessions" is guaranteed by the
    // password change itself — an explicit signOut afterwards would only get
    // 403 session_not_found. The gateway never revokes at the provider (plan
    // ruling 1); signIn below mints the one fresh session.
    const { error: updateError } = await this.client.auth.admin.updateUserById(data.user.id, {
      password: newPassword,
    });
    if (updateError) {
      if ((updateError as { code?: string }).code === 'weak_password') {
        throw new RpcException('weak_password');
      }
      throw new Error(updateError.message);
    }
    return this.signIn(email, newPassword);
  }

  async getRole(uid: string): Promise<string | null> {
    const { data, error } = await this.client.auth.admin.getUserById(uid);
    if (error || !data.user) throw new Error(error?.message ?? 'user_missing');
    const meta = data.user.app_metadata as { role?: string } | undefined;
    return meta?.role ?? null;
  }

  async getProfile(uid: string): Promise<UserProfile> {
    const { data, error } = await this.client.auth.admin.getUserById(uid);
    if (error || !data.user) throw new Error(error?.message ?? 'user_missing');
    return { name: readName(data.user.user_metadata) };
  }

  async updateProfile(uid: string, patch: { name: string }): Promise<UserProfile> {
    // admin.updateUserById REPLACES user_metadata as a whole, so merge into what is there: other
    // keys (avatar_url, OAuth identity data, app-specific flags) must survive a rename.
    const { data, error } = await this.client.auth.admin.getUserById(uid);
    if (error || !data.user) throw new Error(error?.message ?? 'user_missing');
    const merged = { ...(data.user.user_metadata ?? {}), name: patch.name };
    const updated = await this.client.auth.admin.updateUserById(uid, { user_metadata: merged });
    if (updated.error) throw new Error(updated.error.message);
    return { name: patch.name };
  }

  private toSession(s: {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    user: { id: string; email?: string | null } | null;
  }): AuthSession {
    return {
      accessToken: s.access_token,
      refreshToken: s.refresh_token,
      expiresIn: s.expires_in,
      user: { id: s.user?.id ?? '', email: s.user?.email ?? '' },
    };
  }
}

function readName(meta: unknown): string | null {
  const name = (meta as { name?: unknown } | null | undefined)?.name;
  return typeof name === 'string' && name.length > 0 ? name : null;
}
