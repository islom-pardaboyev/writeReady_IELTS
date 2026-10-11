/**
 * Runs a learning center's invite link through the real route
 * (api/_lib/routes/centerInvite.ts) on an in-memory database, offline.
 *
 *   npx tsx scripts/test-center-invite-flow.ts
 *
 * Nothing here reaches Firebase or the network. The database is
 * scripts/lib/fakeFirestore.ts, wrapped so a transaction that reads after it
 * has written fails, as Firestore's does. Tokens are plain strings in place of
 * Firebase ID tokens (`staff:center:c1`, `staff:admin`, `student:<uid>:<email>`).
 *
 * What it cannot check: firestore.rules (the link's collection has no rule,
 * so no browser can read it; that needs the emulator, see
 * scripts/test-staff-rules.ts) and real transaction conflicts under load.
 * The rules of the link itself are in scripts/test-center-invite.ts.
 */
process.env.FIREBASE_PRIVATE_KEY = 'test-private-key'; // claims are signed with a key derived from this

import { Timestamp } from 'firebase-admin/firestore';
import { FakeFirestore } from './lib/fakeFirestore.js';
import { createHandler } from '../api/_lib/routes/centerInvite.js';
import type { StaffToken, StudentToken } from '../api/_lib/shared.js';

let failures = 0;
function check(name: string, ok: boolean, detail = ''): void {
  if (ok) console.log(`  ok   ${name}`);
  else { failures++; console.log(`  FAIL ${name}${detail ? `: ${detail}` : ''}`); }
}

// ── the database, with Firestore's rule that reads come before writes ────
const fake = new FakeFirestore();
const runTransaction = fake.runTransaction.bind(fake);
fake.runTransaction = ((fn: (tx: Record<string, (...a: unknown[]) => unknown>) => Promise<unknown>) =>
  runTransaction(async (tx: unknown) => {
    const real = tx as Record<string, (...a: unknown[]) => unknown>;
    let wrote = false;
    return fn({
      get: (...a) => {
        if (wrote) throw new Error('Firestore transactions require all reads to be executed before all writes.');
        return real.get(...a);
      },
      set: (...a) => { wrote = true; return real.set(...a); },
      create: (...a) => { wrote = true; return real.create(...a); },
      update: (...a) => { wrote = true; return real.update(...a); },
      delete: (...a) => { wrote = true; return real.delete(...a); },
    });
  })) as typeof fake.runTransaction;

// ── who is calling ───────────────────────────────────────────────
const bearer = (req: { headers: Record<string, string | undefined> }) => (req.headers.authorization ?? '').replace(/^Bearer /, '');
const handler = createHandler({
  init: () => undefined,
  db: () => fake as never,
  staff: async (req) => {
    const [kind, role, centerId] = bearer(req as never).split(':');
    if (kind !== 'staff') return null;
    if (role === 'admin') return { uid: 'admin', email: '', provider: 'custom', role: 'admin', centerId: '', teacherId: '' } satisfies StaffToken;
    return { uid: `staff-${centerId}`, email: '', provider: 'custom', role: 'center', centerId, teacherId: '' } satisfies StaffToken;
  },
  student: async (req) => {
    const [kind, uid, email] = bearer(req as never).split(':');
    if (kind === 'staff') return { uid: 'staff', email: '', name: '', isStaff: true } satisfies StudentToken;
    if (kind !== 'student' || !uid) throw new Error('MISSING_TOKEN');
    return { uid, email, name: '', isStaff: false } satisfies StudentToken;
  },
});

type Out = { status: number; body: Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
function api(body: Record<string, unknown>, token?: string): Promise<Out> {
  return new Promise((resolve) => {
    let status = 200;
    const res = {
      setHeader: () => res,
      status: (code: number) => { status = code; return res; },
      json: (b: Record<string, unknown>) => { resolve({ status, body: b }); return res; },
      end: () => { resolve({ status, body: {} }); return res; },
    };
    const req = { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body, query: {} };
    Promise.resolve(handler(req as never, res as never)).catch((e) => resolve({ status: 599, body: { thrown: String(e) } }));
  });
}

// ── helpers over the data ────────────────────────────────────────
const future = '2099-12-31';
const user = (uid: string) => fake.table('users').get(uid);
const roster = (centerId: string) => fake.all(`learningCenters/${centerId}/students`);
const invites = () => fake.all('centerInvites');
const asStudent = (uid: string, email = `${uid}@example.com`) => `student:${uid}:${email}`;
const asCenter = (id: string) => `staff:center:${id}`;
function seedStudent(uid: string, profile: Record<string, unknown> = { plan: 'free' }) {
  fake.put('users', uid, { email: `${uid}@example.com`, ...profile });
  return asStudent(uid);
}
/** The center removes a student (api/center-student.ts 'remove'): the record goes, the place is free. */
async function removeFromRoster(centerId: string, uid: string) {
  await fake.doc(`learningCenters/${centerId}/students`, uid).delete();
}

fake.put('learningCenters', 'c1', { name: 'Camelot LC', plan: 'standard', expiresAt: future, studentLimit: 3 });
fake.put('learningCenters', 'c2', { name: 'Silk Road Academy', plan: 'premium', expiresAt: future, studentLimit: 5 });
fake.put('learningCenters', 'c3', { name: 'Old Contract', plan: 'basic', expiresAt: '2020-01-31', studentLimit: 5 });

// ── the center makes a link ──────────────────────────────────────
console.log('making a link');
let token = '';
{
  const none = await api({ action: 'status', centerId: 'c1' }, asCenter('c1'));
  check('a center with no link has none', none.status === 200 && none.body.invite === null && none.body.placesLimit === 3 && none.body.placesUsed === 0);

  const made = await api({ action: 'create', centerId: 'c1' }, asCenter('c1'));
  token = made.body.invite?.token ?? '';
  check('it makes one', made.status === 200 && token.length === 12 && made.body.invite.state === 'active');
  check('that lasts ten minutes', made.body.invite.expiresAt - made.body.invite.createdAt === 10 * 60_000);
  check('and is stored under its token, pointing at its center', fake.table('centerInvites').get(token)?.centerId === 'c1' && fake.table('learningCenters').get('c1')?.currentInvite === token);

  const again = await api({ action: 'create', centerId: 'c1' }, asCenter('c1'));
  const second = again.body.invite?.token as string;
  check('a second link replaces the first', again.status === 200 && second !== token && fake.table('centerInvites').get(token)?.terminatedAt != null);
  check('and the first now reads as stopped', (await api({ action: 'peek', token })).body.state === 'stopped');
  token = second;

  check('another center cannot read this one', (await api({ action: 'status', centerId: 'c1' }, asCenter('c2'))).status === 403);
  check('nor make a link for it', (await api({ action: 'create', centerId: 'c1' }, asCenter('c2'))).status === 403);
  check('the admin can', (await api({ action: 'status', centerId: 'c1' }, 'staff:admin')).status === 200);
  check('a student cannot', (await api({ action: 'create', centerId: 'c1' }, asStudent('nobody'))).status === 401);
  check('and neither can someone signed out', (await api({ action: 'create', centerId: 'c1' })).status === 401);
  check('an action it does not know is refused', (await api({ action: 'delete-everything', centerId: 'c1' }, asCenter('c1'))).status === 400);
}

// ── what the link offers ─────────────────────────────────────────
console.log('\nopening it');
let claim = '';
{
  const p = await api({ action: 'peek', token });
  claim = p.body.claim ?? '';
  check('anyone can see which center and what plan', p.status === 200 && p.body.state === 'valid' && p.body.center.name === 'Camelot LC' && p.body.plan.id === 'standard' && p.body.plan.monthlyAnalyses === 12);
  check('with the contract end', p.body.accessUntil === future);
  check('and a signed proof they opened it in time', typeof claim === 'string' && claim.length > 30);
  check('a signed-out visitor is told nothing about an account', p.body.me === null);
  check('the link also reads in groups, in lower case', (await api({ action: 'peek', token: `${token.slice(0, 4)}-${token.slice(4, 8)}-${token.slice(8)}`.toLowerCase() })).body.state === 'valid');
  check('a made-up one is not known', (await api({ action: 'peek', token: 'AAAAAAAAAAAA' })).body.state === 'unknown');
  check('nor is garbage', (await api({ action: 'peek', token: 'hello' })).body.state === 'unknown');
  check('a not-known link says nothing about any center', !('center' in (await api({ action: 'peek', token: 'AAAAAAAAAAAA' })).body));
}

// ── a student joins ──────────────────────────────────────────────
console.log('\njoining');
const madina = seedStudent('madina');
{
  const p = await api({ action: 'peek', token }, madina);
  check('a signed-in student sees what they already have: nothing', p.body.me?.email === 'madina@example.com' && p.body.me.own === null && !p.body.me.alreadyHere);
  check('a name is required', (await api({ action: 'join', token, fullName: 'M' }, madina)).body.code === 'name');
  check('so is signing in', (await api({ action: 'join', token, fullName: 'Madina Karimova' })).status === 401);
  check('and staff cannot join as students', (await api({ action: 'join', token, fullName: 'Staff Member' }, asCenter('c1'))).status === 403);

  const j = await api({ action: 'join', token, fullName: '  Madina   Karimova ', claim }, madina);
  check('she joins', j.status === 200 && j.body.alreadyHere === false && j.body.centerName === 'Camelot LC' && j.body.plan.id === 'standard');

  const u = user('madina')!;
  check('her profile carries the center and its plan', u.centerId === 'c1' && u.centerName === 'Camelot LC' && u.plan === 'standard');
  check('with the contract end as the plan end', u.expiresAt === `${future}T23:59:59` && u.subscriptionExpiresAt === future);
  check('and the name, tidied', u.fullName === 'Madina Karimova');
  check('her email is untouched', u.email === 'madina@example.com');
  const r = roster('c1')[0];
  check('the center has its record of her, with no login or password',
    roster('c1').length === 1 && r.id === 'madina' && r.fullName === 'Madina Karimova' && r.uid === 'madina' && r.email === 'madina@example.com'
    && r.inviteId === token && r.joinedVia === 'link' && r.login === undefined && r.password === undefined);
  check('stamped with when she joined', r.addedAt instanceof Timestamp);
  check('and the link counts the join', fake.table('centerInvites').get(token)?.joinedCount === 1);

  const again = await api({ action: 'join', token, fullName: 'Madina Karimova' }, madina);
  check('joining twice changes nothing', again.status === 200 && again.body.alreadyHere === true);
  check('and takes no second place', roster('c1').length === 1);
  check('opening the link again says she is a member', (await api({ action: 'peek', token }, madina)).body.state === 'member');

  const st = await api({ action: 'status', centerId: 'c1' }, asCenter('c1'));
  check('the center sees who joined', st.body.invite.joined.length === 1 && st.body.invite.joined[0].fullName === 'Madina Karimova' && st.body.placesUsed === 1);
}

// ── an account that has a plan, or a center, already ─────────────
console.log('\nwhat they already have');
{
  const paid = seedStudent('paid', { plan: 'premium', expiresAt: future });
  const peek = await api({ action: 'peek', token }, paid);
  check('a paid plan is shown, with its end date', peek.body.me.own?.id === 'premium' && peek.body.me.own.replaces === true && peek.body.me.own.until === future);
  const refused = await api({ action: 'join', token, fullName: 'Paid Student' }, paid);
  check('joining would replace it, so it must be agreed', refused.status === 409 && refused.body.code === 'needs_confirm' && refused.body.own.id === 'premium');
  check('and nothing was written', user('paid')?.plan === 'premium' && user('paid')?.centerId === undefined && roster('c1').length === 1);
  const ok = await api({ action: 'join', token, fullName: 'Paid Student', replacePlan: true }, paid);
  check('agreed, they join on the center\'s plan', ok.status === 200 && user('paid')?.plan === 'standard' && user('paid')?.centerId === 'c1');

  const life = seedStudent('life', { plan: 'forever' });
  check('a lifetime plan needs no agreement', (await api({ action: 'peek', token }, life)).body.me.own?.lifetime === true);
  const lj = await api({ action: 'join', token, fullName: 'Lifetime Student' }, life);
  check('it is kept, and the center is added', lj.status === 200 && lj.body.keptOwnPlan === true && user('life')?.plan === 'forever' && user('life')?.centerId === 'c1' && user('life')?.expiresAt === undefined);
}

// ── places ───────────────────────────────────────────────────────
console.log('\nplaces');
{
  // Camelot LC has 3 places and now 3 students.
  const late = seedStudent('late');
  const full = await api({ action: 'join', token, fullName: 'Late Student' }, late);
  check('a full center turns the next student away', full.status === 409 && full.body.code === 'full');
  check('and says so when the link is opened', (await api({ action: 'peek', token }, late)).body.state === 'full');
  check('the center cannot make a link while full', (await api({ action: 'create', centerId: 'c1' }, asCenter('c1'))).body.code === 'full');
  check('nothing was written for the student turned away', user('late')?.centerId === undefined && roster('c1').length === 3);

  await removeFromRoster('c1', 'life');
  const retry = await api({ action: 'join', token, fullName: 'Late Student' }, late);
  check('a freed place is taken by the same link', retry.status === 200 && retry.body.alreadyHere === false);

  // Two at once for the last place.
  await removeFromRoster('c1', 'paid');
  const a = seedStudent('race1');
  const b = seedStudent('race2');
  const c = seedStudent('race3');
  const [ra, rb, rc] = await Promise.all([
    api({ action: 'join', token, fullName: 'Race One' }, a),
    api({ action: 'join', token, fullName: 'Race Two' }, b),
    api({ action: 'join', token, fullName: 'Race Three' }, c),
  ]);
  const wins = [ra, rb, rc].filter((r) => r.status === 200).length;
  check('three joining at once for one place: exactly one gets it', wins === 1, `${ra.status} ${rb.status} ${rc.status}`);
  check('and the center is at its limit, not over', roster('c1').length === 3);
}

// ── ending the link ──────────────────────────────────────────────
console.log('\nending the link');
{
  await removeFromRoster('c1', 'late');
  const walker = seedStudent('walker');
  const p = await api({ action: 'peek', token }, walker);
  const walkerClaim = p.body.claim;
  check('a student has opened it in time', p.body.state === 'valid' && !!walkerClaim);

  const term = await api({ action: 'terminate', centerId: 'c1' }, asCenter('c1'));
  check('the center terminates it', term.status === 200 && term.body.invite.state === 'terminated' && term.body.invite.terminatedAt > 0);
  check('it cannot be terminated twice', (await api({ action: 'terminate', centerId: 'c1' }, asCenter('c1'))).status === 409);
  check('another center cannot terminate it', (await api({ action: 'terminate', centerId: 'c1' }, asCenter('c2'))).status === 403);
  const stopped = await api({ action: 'peek', token }, walker);
  check('opening it now says it was stopped', stopped.body.state === 'stopped' && stopped.body.center.name === 'Camelot LC');
  const j = await api({ action: 'join', token, fullName: 'Walker', claim: walkerClaim }, walker);
  check('and a claim does not get past a terminated link', j.status === 409 && j.body.code === 'stopped');
  check('nothing was written', user('walker')?.centerId === undefined);
  check('the center sees it as terminated', (await api({ action: 'status', centerId: 'c1' }, asCenter('c1'))).body.invite.state === 'terminated');

  // A new link, then its ten minutes run out one second after a student opened it.
  const fresh = await api({ action: 'create', centerId: 'c1' }, asCenter('c1'));
  const ft = fresh.body.invite.token as string;
  const early = await api({ action: 'peek', token: ft }, walker);
  const earlyClaim = early.body.claim as string;
  const issuedAt = Number(earlyClaim.split('.')[0]);
  await fake.doc('centerInvites', ft).update({ expiresAt: Timestamp.fromMillis(issuedAt + 500) });
  await new Promise((r) => setTimeout(r, 700));

  check('the center sees it as ended', (await api({ action: 'status', centerId: 'c1' }, asCenter('c1'))).body.invite.state === 'ended');
  const noClaim = await api({ action: 'peek', token: ft }, walker);
  check('past ten minutes, with no claim, it has ended', noClaim.body.state === 'ended' && noClaim.body.center.name === 'Camelot LC');
  const withClaim = await api({ action: 'peek', token: ft, claim: earlyClaim }, walker);
  check('with the claim from before, they may still finish', withClaim.body.state === 'valid' && withClaim.body.grace === true && withClaim.body.secondsLeft > 14 * 60);
  const joined = await api({ action: 'join', token: ft, fullName: 'Walker Late', claim: earlyClaim }, walker);
  check('and join', joined.status === 200 && joined.body.alreadyHere === false && user('walker')?.centerId === 'c1');

  const stranger = seedStudent('stranger');
  const refused = await api({ action: 'join', token: ft, fullName: 'Stranger Danger' }, stranger);
  check('while someone without it is refused', refused.status === 409 && refused.body.code === 'ended');
  const forged = await api({ action: 'join', token: ft, fullName: 'Forger', claim: `${issuedAt}.${'0'.repeat(64)}` }, stranger);
  check('a forged claim is refused', forged.status === 409 && forged.body.code === 'ended');
  const wrongLink = await api({ action: 'join', token: token, fullName: 'Forger', claim: earlyClaim }, stranger);
  check('a claim for another link is refused', wrongLink.status === 409);
  check('nothing was written for either', user('stranger')?.centerId === undefined);
}

// ── other centers, contracts, leaving ────────────────────────────
console.log('\nother centers, contracts, leaving');
{
  fake.put('learningCenters', 'c1', { ...fake.table('learningCenters').get('c1')!, studentLimit: 10 });
  const c2link = (await api({ action: 'create', centerId: 'c2' }, asCenter('c2'))).body.invite.token as string;
  const joiner = seedStudent('twocenters');
  check('she joins the second center', (await api({ action: 'join', token: c2link, fullName: 'Two Centers' }, joiner)).status === 200);

  const c1link = (await api({ action: 'create', centerId: 'c1' }, asCenter('c1'))).body.invite.token as string;
  const peek = await api({ action: 'peek', token: c1link }, joiner);
  check('opening the first center\'s link shows she belongs elsewhere', peek.body.state === 'valid' && peek.body.me.otherCenterName === 'Silk Road Academy');
  const refused = await api({ action: 'join', token: c1link, fullName: 'Two Centers' }, joiner);
  check('and joining is refused', refused.status === 409 && refused.body.code === 'other_center' && refused.body.otherCenterName === 'Silk Road Academy');
  check('her own center is untouched', user('twocenters')?.centerId === 'c2' && roster('c2').length === 1 && roster('c1').every((r) => r.uid !== 'twocenters'));

  check('a center with an ended contract cannot make a link', (await api({ action: 'create', centerId: 'c3' }, asCenter('c3'))).body.code === 'contract');
  const now = Date.now();
  fake.put('centerInvites', 'ABCDEFGHJKMN', { centerId: 'c3', createdAt: Timestamp.fromMillis(now), expiresAt: Timestamp.fromMillis(now + 600_000), terminatedAt: null, endedReason: null, joinedCount: 0 });
  const k = seedStudent('contract');
  check('a link it already had says the contract ended', (await api({ action: 'peek', token: 'ABCDEFGHJKMN' }, k)).body.state === 'contract');
  const kj = await api({ action: 'join', token: 'ABCDEFGHJKMN', fullName: 'Contract Student' }, k);
  check('and joining is refused', kj.status === 409 && kj.body.code === 'contract' && user('contract')?.centerId === undefined);

  // Leaving.
  const left = await api({ action: 'leave' }, joiner);
  const after = user('twocenters')!;
  check('she leaves, and is on the free plan', left.status === 200 && left.body.left === true && after.plan === 'free' && after.centerId === undefined && after.centerName === undefined);
  check('with her sign-in and history untouched', after.email === 'twocenters@example.com' && after.fullName === 'Two Centers');
  check('the center\'s record of her is gone', roster('c2').length === 0);
  check('leaving again does nothing', (await api({ action: 'leave' }, joiner)).body.left === false);
  check('leaving needs a sign-in', (await api({ action: 'leave' })).status === 401);
  check('and she can join the other center now', (await api({ action: 'join', token: c1link, fullName: 'Two Centers' }, joiner)).status === 200 && user('twocenters')?.centerId === 'c1');

  const lifer = seedStudent('lifer', { plan: 'forever' });
  await api({ action: 'join', token: c1link, fullName: 'Lifer' }, lifer);
  await api({ action: 'leave' }, lifer);
  check('a lifetime plan survives leaving', user('lifer')?.plan === 'forever' && user('lifer')?.centerId === undefined);

  // A student an older version of the portal made by hand: their record has a login, and its id is not their uid.
  fake.put('users', 'legacy', { email: 'old@writeready.student', plan: 'standard', centerId: 'c1', centerName: 'Camelot LC', expiresAt: `${future}T23:59:59` });
  fake.put('learningCenters/c1/students', 'old-record', { fullName: 'Old Student', login: 'old', uid: 'legacy' });
  const legacyLeft = await api({ action: 'leave' }, asStudent('legacy', 'old@writeready.student'));
  check('an older student, found by the uid in their record, leaves too', legacyLeft.body.left === true && user('legacy')?.plan === 'free' && !roster('c1').some((r) => r.uid === 'legacy'));
}

// ── the link's own collection ────────────────────────────────────
console.log('\nbookkeeping');
{
  check('every link belongs to a center that exists', invites().every((i) => fake.table('learningCenters').has(String(i.centerId))));
  check('a center has one live link at a time', ['c1', 'c2'].every((c) => invites().filter((i) => i.centerId === c && i.terminatedAt == null).length <= 1));
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
