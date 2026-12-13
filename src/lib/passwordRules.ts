/**
 * What a new password needs, one regular expression per rule, so the form can
 * tick each rule off as the student types (PasswordRequirements). Used when
 * choosing a password: sign-up and the change on My Account. Signing in never
 * checks them, so an older password still works.
 *
 * Only the length, on purpose: asking for capitals, numbers and symbols turned
 * people away at sign-up (owner's call, 2026-12-05). The server keeps its own
 * floor of 6 to 128 characters (api/_lib/emailCode.ts).
 */
/** Keep in step with the pattern below. */
export const PASSWORD_MIN_LENGTH = 8;

export const PASSWORD_RULES = [
  { id: 'length', label: `${PASSWORD_MIN_LENGTH} or more characters`, pattern: /^.{8,}$/s },
] as const;

type PasswordRule = (typeof PASSWORD_RULES)[number];

/** The rules `password` does not meet yet, in the order they are shown. */
export function unmetPasswordRules(password: string): PasswordRule[] {
  return PASSWORD_RULES.filter((rule) => !rule.pattern.test(password));
}
