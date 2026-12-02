import type { CreateIcoreOptions } from './options.js';

/**
 * Provider-side setup the generated project cannot do for you. Without it,
 * confirmation / magic-link emails link to the provider's default URL
 * (Supabase: http://localhost:3000) instead of your client.
 */
export function authEmailNotice(
  authProvider: CreateIcoreOptions['authProvider'],
  gatewayEnvFile = 'apps/api/.env',
): string[] {
  if (authProvider === 'supabase') {
    return [
      'Supabase email links: open your project → Authentication → URL Configuration and set',
      `  • Site URL = your client URL (CLIENT_ORIGIN in ${gatewayEnvFile}). Supabase's own default Site URL is`,
      '    http://localhost:3000, so confirmation emails would otherwise point there.',
      '  • Redirect URLs = <CLIENT_ORIGIN>/auth/callback and <CLIENT_ORIGIN>/reset-password',
      'Forgot password: Authentication → Email Templates → Reset Password — link to',
      '  {{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery',
      'Details: docs/runbooks/auth-email-setup.md',
    ];
  }
  if (authProvider === 'firebase') {
    return [
      'Firebase email links: Authentication → Settings → Authorized domains — add your client domain.',
      'Forgot password: Authentication → Templates → Password reset → Customize action URL →',
      '  <CLIENT_ORIGIN>/reset-password (project-wide: /reset-password also forwards magic-link emails to /auth/callback;',
      '  without it Firebase resets on its own hosted page and returns the user to /login).',
      'Details: docs/runbooks/auth-email-setup.md',
    ];
  }
  return [];
}
