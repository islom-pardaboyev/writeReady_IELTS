/**
 * Who has to confirm their email before using the site. No imports, so the
 * site (through @shared) and the API use the very same rule.
 *
 * Sign-up with a password only makes the account once the emailed code checks
 * out (api/_lib/emailCode.ts). But accounts made before that, or made straight
 * through Firebase's public sign-up address, have a password and an email
 * nobody proved. They stay out until the owner types a code we email them.
 *
 * There is no exception for made-up addresses. Learning-centre students have
 * ones (`<login>@writeready.student`), but the server makes their accounts
 * with the email already marked confirmed (api/center-student.ts), so they
 * pass like everyone else. An exception based on the address itself would let
 * anyone register `anything@writeready.student` through the public sign-up
 * address and skip this check.
 */

/**
 * True for someone signed in with a password whose email is not confirmed.
 * Google proves the address itself, and a code sign-in marks it confirmed.
 * `provider` is the token's sign_in_provider. `_email` is kept so callers do
 * not change, but the address plays no part.
 */
export function mustConfirmEmail(
  provider: string | null | undefined,
  _email: string | null | undefined,
  emailVerified: boolean | undefined,
): boolean {
  return provider === 'password' && emailVerified !== true;
}

/**
 * The ways into WriteReady: a password (with its email confirmed, above),
 * Google, and the server's own custom tokens (email codes, Telegram, staff).
 * Anything else Firebase can do, such as anonymous or phone sign-in, is
 * refused, so turning one on in the Firebase console by mistake does not open
 * a free account (and a free report) to anyone who asks for one.
 * firestore.rules (signedIn) keeps the same list.
 */
export const SIGN_IN_PROVIDERS = ['password', 'google.com', 'custom'] as const;

export function signInMethodAllowed(provider: string | null | undefined): boolean {
  return (SIGN_IN_PROVIDERS as readonly string[]).includes(provider ?? '');
}
