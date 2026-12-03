/**
 * One-off, for shipping "teachers and centers choose their own password"
 * (docs/superpowers/specs/2026-12-03-staff-own-passwords-design.md).
 *
 * 1. Deletes the old plain `password` field from every learning center
 *    (`learningCenters`) and every teacher login (`teacherAuth`, and any
 *    teacher profile that still has one). Sign-in stopped reading these
 *    fields; this makes sure no readable password is left anywhere.
 * 2. Signs out every learning center and teacher portal session, so nobody
 *    who signed in with an old password keeps access. (A session already open
 *    can keep working for up to an hour, until its current token runs out.)
 *
 *   npx tsx --env-file=.env scripts/clean-staff-passwords.ts           # shows what it would do
 *   npx tsx --env-file=.env scripts/clean-staff-passwords.ts --write   # writes to the LIVE Firestore
 */
import { fileURLToPath } from 'node:url';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { initFirebase } from '../api/_lib/shared.js';
import { db } from '../api/_lib/db.js';

export async function cleanStaffPasswords(
  store: Firestore,
  auth: Pick<Auth, 'getUserByEmail' | 'revokeRefreshTokens'>,
  write: boolean,
): Promise<{ passwords: number; signedOut: number }> {
  let passwords = 0;
  for (const name of ['learningCenters', 'teacherAuth', 'teachers']) {
    const snap = await store.collection(name).get();
    const withPassword = snap.docs.filter((d) => 'password' in d.data());
    passwords += withPassword.length;
    console.log(`${name}: ${withPassword.length} of ${snap.size} still have a password field`);
    if (!write) continue;
    for (let i = 0; i < withPassword.length; i += 400) {
      const batch = store.batch();
      for (const d of withPassword.slice(i, i + 400)) batch.update(d.ref, { password: FieldValue.delete() });
      await batch.commit();
    }
  }

  const [centers, teachers] = await Promise.all([store.collection('learningCenters').get(), store.collection('teachers').get()]);
  const emails = [
    ...centers.docs.map((d) => `center_${d.id}@writeready.internal`),
    ...teachers.docs.map((d) => `teacher_${d.id}@writeready.internal`),
  ];
  let signedOut = 0;
  if (write) {
    for (const email of emails) {
      try {
        await auth.revokeRefreshTokens((await auth.getUserByEmail(email)).uid);
        signedOut++;
      } catch (e) {
        // Never signed in, so there is no session to end.
        if ((e as { code?: string })?.code !== 'auth/user-not-found') throw e;
      }
    }
  }
  console.log(write
    ? `Deleted ${passwords} password fields. Signed out ${signedOut} portal accounts.`
    : `Dry run: ${passwords} password fields would be deleted and up to ${emails.length} portal accounts signed out. Add --write to do it.`);
  return { passwords, signedOut };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  initFirebase();
  cleanStaffPasswords(db(), getAuth(), process.argv.includes('--write')).catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
