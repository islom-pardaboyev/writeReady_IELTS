/**
 * Checks the rules of a learning center's invite link, offline.
 *
 *   npx tsx scripts/test-center-invite.ts
 *
 * Nothing here reaches Firebase. It covers the plain functions in
 * api/_lib/centerInvite.ts and api/_lib/centerPlan.ts: the token, the signed
 * claim that lets a student who opened the link in time finish joining, when
 * a link works and why it does not, what an account already has, and what
 * joining writes. The route around them (api/_lib/routes/centerInvite.ts)
 * needs Firestore, so it is checked by hand on a test center.
 */
import {
  CLAIM_GRACE_MS, INVITE_MS, TOKEN_LENGTH, centerPlanFacts, claimIssuedAt, cleanName, groupToken, inviteState,
  joinProfileFields, linkVerdict, makeToken, memberContext, normalizeToken, signClaim, type InviteRecord,
} from '../api/_lib/centerInvite.js';
import {
  centerEndsAt, centerPlan, centerSeatPlans, contractEnded, freeSeats, moveVerdict, pickJoinTier, studentExpiry, studentLimit, studentTier, tierUsage,
} from '../api/_lib/centerPlan.js';

let failures = 0;
function check(name: string, ok: boolean): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}`);
  if (!ok) failures++;
}

const T0 = Date.UTC(2026, 9, 12, 10, 32, 0);
const MIN = 60_000;
const invite = (over: Partial<InviteRecord> = {}): InviteRecord => ({
  centerId: 'c1', createdAt: T0, expiresAt: T0 + INVITE_MS, terminatedAt: null, ...over,
});
const center = (over: Record<string, unknown> = {}) => ({ name: 'Camelot LC', plan: 'standard', studentLimit: 30, expiresAt: '2026-11-30', ...over });
const secret = 'test-secret';

// ── tokens ───────────────────────────────────────────────────────
console.log('tokens');
{
  const t = makeToken();
  check('a token is 12 characters', t.length === TOKEN_LENGTH);
  check('with none of I, L, O, 0 or 1', !/[ILO01]/.test(makeToken()) && !/[ILO01]/.test(t));
  check('two tokens differ', makeToken() !== makeToken());
  let n = 0;
  const fixed = makeToken(() => n++ % 31);
  check('picks from the whole alphabet, front to back', fixed === 'ABCDEFGHJKMN');
  check('shown in groups of four', groupToken('4KQ7MX2D9RVT') === '4KQ7-MX2D-9RVT');
  check('typed in lower case with dashes still reads', normalizeToken('4kq7-mx2d-9rvt') === '4KQ7MX2D9RVT');
  check('and with spaces', normalizeToken(' 4KQ7 MX2D 9RVT ') === '4KQ7MX2D9RVT');
  check('a token with a letter outside the alphabet is not one', normalizeToken('4KQ7-MX2D-9RVO') === null);
  check('too short is not one', normalizeToken('4KQ7-MX2D') === null);
  check('too long is not one', normalizeToken('4KQ7MX2D9RVTA') === null);
  check('a number is not one', normalizeToken(123456789012) === null);
  check('nor is a huge string', normalizeToken('A'.repeat(5000)) === null);
}

// ── claims ───────────────────────────────────────────────────────
console.log('\nclaims');
{
  const token = '4KQ7MX2D9RVT';
  const claim = signClaim(secret, token, T0 + 9 * MIN);
  check('a claim reads back to when it was issued', claimIssuedAt(secret, token, claim) === T0 + 9 * MIN);
  check('it is no good for another link', claimIssuedAt(secret, 'AAAAAAAAAAAA', claim) === null);
  check('nor with another secret', claimIssuedAt('other', token, claim) === null);
  const [at, mac] = claim.split('.');
  check('moving its time forward breaks it', claimIssuedAt(secret, token, `${Number(at) + 1}.${mac}`) === null);
  check('a made-up one is refused', claimIssuedAt(secret, token, `${T0}.${'0'.repeat(64)}`) === null);
  check('so is garbage', claimIssuedAt(secret, token, 'hello') === null);
  check('and a missing one', claimIssuedAt(secret, token, undefined) === null);
  check('and an object', claimIssuedAt(secret, token, { issuedAt: T0 }) === null);
}

// ── the link's own state ─────────────────────────────────────────
console.log('\nstate');
{
  check('a new link is active', inviteState(invite(), T0 + 1) === 'active');
  check('with one millisecond left it is still active', inviteState(invite(), T0 + INVITE_MS - 1) === 'active');
  check('at ten minutes it has ended', inviteState(invite(), T0 + INVITE_MS) === 'ended');
  check('terminated beats time', inviteState(invite({ terminatedAt: T0 + MIN }), T0 + 2 * MIN) === 'terminated');
  check('a terminated link stays terminated after its time too', inviteState(invite({ terminatedAt: T0 + MIN }), T0 + 20 * MIN) === 'terminated');
}

// ── can the link be used? ────────────────────────────────────────
console.log('\nverdict');
{
  const verdictFor = (over: Partial<Parameters<typeof linkVerdict>[0]> = {}) =>
    linkVerdict({ invite: invite(), center: center(), used: 10, now: T0 + 2 * MIN, claimIssuedAt: null, ...over });

  const ok = verdictFor();
  check('an active link with places works', ok.ok === true);
  check('and says how long it has left', ok.ok && ok.secondsLeft === 8 * 60 && !ok.grace);
  check('rounding up a part of a second', (() => { const v = verdictFor({ now: T0 + INVITE_MS - 500 }); return v.ok && v.secondsLeft === 1; })());
  check('terminated is "stopped"', (() => { const v = verdictFor({ invite: invite({ terminatedAt: T0 + MIN }) }); return !v.ok && v.block === 'stopped'; })());
  check('a stopped link cannot be saved by a claim', (() => {
    const v = verdictFor({ invite: invite({ terminatedAt: T0 + 3 * MIN }), now: T0 + 4 * MIN, claimIssuedAt: T0 + MIN });
    return !v.ok && v.block === 'stopped';
  })());
  check('past ten minutes with no claim it has ended', (() => { const v = verdictFor({ now: T0 + 11 * MIN }); return !v.ok && v.block === 'ended'; })());
  check('a claim from minute 9 still works at minute 15', (() => {
    const v = verdictFor({ now: T0 + 15 * MIN, claimIssuedAt: T0 + 9 * MIN });
    return v.ok && v.grace && v.secondsLeft === (9 * MIN + CLAIM_GRACE_MS - 15 * MIN) / 1000;
  })());
  check('but not past its 15 minutes', (() => { const v = verdictFor({ now: T0 + 9 * MIN + CLAIM_GRACE_MS + 1, claimIssuedAt: T0 + 9 * MIN }); return !v.ok && v.block === 'ended'; })());
  check('a claim cannot predate nothing: one issued after the link ended is refused', (() => {
    const v = verdictFor({ now: T0 + 12 * MIN, claimIssuedAt: T0 + 11 * MIN });
    return !v.ok && v.block === 'ended';
  })());
  check('a contract that ended says so', (() => { const v = verdictFor({ center: center({ expiresAt: '2026-10-11' }) }); return !v.ok && v.block === 'contract'; })());
  check('the last day of the contract still counts', verdictFor({ now: Date.parse('2026-10-12T10:33:00'), center: center({ expiresAt: '2026-10-12' }), invite: invite({ createdAt: Date.parse('2026-10-12T10:32:00'), expiresAt: Date.parse('2026-10-12T10:42:00') }) }).ok === true);
  check('a center with no end date has no contract to end', verdictFor({ center: center({ expiresAt: '' }) }).ok === true);
  check('29 of 30 places used still works', verdictFor({ used: 29 }).ok === true);
  check('30 of 30 is full', (() => { const v = verdictFor({ used: 30 }); return !v.ok && v.block === 'full'; })());
  check('the center\'s own limit is read', (() => { const v = verdictFor({ used: 5, center: center({ studentLimit: 5 }) }); return !v.ok && v.block === 'full'; })());
  check('no limit written means 30', (() => { const c = center(); delete (c as Record<string, unknown>).studentLimit; return verdictFor({ used: 29, center: c }).ok === true && !verdictFor({ used: 30, center: c }).ok; })());
  check('an ended link is reported before a full center', (() => { const v = verdictFor({ now: T0 + 11 * MIN, used: 30 }); return !v.ok && v.block === 'ended'; })());
}

// ── what an account already has ──────────────────────────────────
console.log('\nmember');
{
  const future = '2026-12-03';
  const ctx = (user: Record<string, unknown> | null) => memberContext(user, 'c1');

  check('a profile not written yet has nothing', (() => { const m = ctx(null); return !m.alreadyHere && !m.otherCenterName && m.own === null; })());
  check('a free account has nothing to lose', ctx({ plan: 'free' }).own === null);
  check('already in this center', ctx({ centerId: 'c1', centerName: 'Camelot LC', plan: 'standard', expiresAt: future }).alreadyHere === true);
  check('already in another center', (() => { const m = ctx({ centerId: 'c2', centerName: 'Silk Road Academy' }); return !m.alreadyHere && m.otherCenterName === 'Silk Road Academy'; })());
  check('another center with no name is still named', ctx({ centerId: 'c2' }).otherCenterName === 'another learning center');
  check('another center students own plan is not asked about', ctx({ centerId: 'c2', plan: 'premium', expiresAt: future }).own === null);
  check('a paid plan would be replaced', (() => {
    const m = ctx({ plan: 'premium', expiresAt: '2099-12-03' });
    return m.own !== null && m.own.replaces && !m.own.lifetime && m.own.label === 'Premium' && m.own.monthlyAnalyses === 20 && m.own.until === '2099-12-03';
  })());
  check('a lapsed paid plan is nothing', ctx({ plan: 'premium', expiresAt: '2020-01-01' }).own === null);
  check('a lifetime plan is kept, not replaced', (() => {
    const m = ctx({ plan: 'forever' });
    return m.own !== null && m.own.lifetime && !m.own.replaces;
  })());
  check('a lifetime subscription on an old account is read the same way', (() => {
    const m = ctx({ plan: 'free', subscription: 'forever' });
    return m.own !== null && m.own.lifetime;
  })());
  check('the old "pro" plan counts as premium', (() => { const m = ctx({ plan: 'pro', expiresAt: '2099-01-01' }); return m.own?.id === 'premium' && m.own.replaces; })());
}

// ── what joining writes ──────────────────────────────────────────
console.log('\nwrites');
{
  const f = joinProfileFields(center({ name: 'Camelot LC', plan: 'standard', expiresAt: '2026-11-30' }), 'c1', 'Madina Karimova', false);
  check('the center and its plan go on the profile', f.centerId === 'c1' && f.centerName === 'Camelot LC' && f.plan === 'standard');
  check('with the contract end as the plan end', f.expiresAt === '2026-11-30T23:59:59' && f.subscriptionExpiresAt === '2026-11-30');
  check('and the name the student gave', f.fullName === 'Madina Karimova');
  const kept = joinProfileFields(center(), 'c1', 'Madina Karimova', true);
  check('a kept lifetime plan gets no plan fields', !('plan' in kept) && !('expiresAt' in kept) && kept.centerId === 'c1');
  const none = joinProfileFields(center({ expiresAt: '' }), 'c1', 'A B', false);
  check('a center with no end date writes no end date', none.expiresAt === '' && none.subscriptionExpiresAt === null);
  check('an unknown plan is the premium allowance', centerPlan({ plan: 'pro' }) === 'premium' && centerPlanFacts({ plan: 'pro' }).monthlyAnalyses === 20);
  check('standard is twelve reports a month', centerPlanFacts({ plan: 'standard' }).monthlyAnalyses === 12);
  check('basic is five', centerPlanFacts({ plan: 'basic' }).monthlyAnalyses === 5);
  check('a center with no name is called Center on the profile', joinProfileFields({ plan: 'basic' }, 'c1', 'A B', false).centerName === 'Center');
}

// ── names ────────────────────────────────────────────────────────
console.log('\nnames');
{
  check('a normal name is kept', cleanName('Madina Karimova') === 'Madina Karimova');
  check('extra spaces are squeezed', cleanName('  Madina   Karimova ') === 'Madina Karimova');
  check('a line break becomes a space', cleanName('Madina\nKarimova') === 'Madina Karimova');
  check('control characters go', cleanName('Mad\u0000ina') === 'Mad ina');
  check('one letter is too short', cleanName('M') === null);
  check('empty is refused', cleanName('   ') === null);
  check('101 characters is too long', cleanName('a'.repeat(101)) === null);
  check('100 is fine', cleanName('a'.repeat(100)) !== null);
  check('Uzbek letters are kept', cleanName("Go'zal Oʻrazova") === "Go'zal Oʻrazova");
  check('a number is refused', cleanName(42) === null);
}

// ── the center's own reading ─────────────────────────────────────
console.log('\ncenter');
{
  check('the end day is the whole day', studentExpiry({ expiresAt: '2026-11-30' }) === '2026-11-30T23:59:59');
  check('no end day is no expiry', studentExpiry({}) === '' && centerEndsAt({}) === '');
  check('a limit that is not a number is 30', studentLimit({ studentLimit: 'many' }) === 30);
  check('a limit written as text is read', studentLimit({ studentLimit: '12' }) === 12);
  check('a contract is not over on its last day', !contractEnded({ expiresAt: '2026-10-12' }, new Date('2026-10-12T20:00:00')));
  check('and is over the day after', contractEnded({ expiresAt: '2026-10-12' }, new Date('2026-10-13T00:00:01')));
}

// ── tiers ────────────────────────────────────────────────────────
console.log('tiers');
{
  const mixed = center({ seatPlans: { basic: 2, standard: 1, premium: 0 } });
  check('places are the sum of the blocks', studentLimit(mixed) === 3);
  check('a center from before tiers holds all places on its plan', centerSeatPlans(center({ plan: 'basic', studentLimit: 4 })).basic === 4);
  check('an old record sits on the center plan', studentTier({ fullName: 'A' }, center({ plan: 'standard' })) === 'standard');
  check('a record with its own tier keeps it', studentTier({ plan: 'premium' }, center({ plan: 'standard' })) === 'premium');
  const used = tierUsage([{ plan: 'basic' }, { plan: 'basic' }, {}], center({ plan: 'standard', seatPlans: { basic: 2, standard: 2, premium: 0 } }));
  check('usage counts old records on the center plan', used.basic === 2 && used.standard === 1);
  check('free places are what is left per tier', freeSeats(mixed, { basic: 2, standard: 0, premium: 0 }).basic === 0 && freeSeats(mixed, { basic: 2, standard: 0, premium: 0 }).standard === 1);
  check('a new student goes to the block with most free places', pickJoinTier(mixed, { basic: 0, standard: 0, premium: 0 }) === 'basic');
  check('the center can choose where new students go', pickJoinTier({ ...mixed, joinTier: 'standard' }, { basic: 0, standard: 0, premium: 0 }) === 'standard');
  check('a full chosen block falls back to one with places', pickJoinTier({ ...mixed, joinTier: 'standard' }, { basic: 0, standard: 1, premium: 0 }) === 'basic');
  check('no place anywhere is no tier', pickJoinTier(mixed, { basic: 2, standard: 1, premium: 0 }) === null);

  const open = linkVerdict({ invite: invite(), center: mixed, used: 3, usedByTier: { basic: 2, standard: 1, premium: 0 }, now: T0 + MIN, claimIssuedAt: null });
  check('a link is full when every block is taken, even if the count looks free', open.ok === false && open.block === 'full');
  const full = linkVerdict({ invite: invite(), center: center({ seatPlans: { basic: 5, standard: 0, premium: 0 }, studentLimit: 5 }), used: 2, usedByTier: { basic: 5, standard: 0, premium: 0 }, now: T0 + MIN, claimIssuedAt: null });
  check('a link is full when the blocks are taken but the count is not', full.ok === false && full.block === 'full');
  const ok = linkVerdict({ invite: invite(), center: mixed, used: 1, usedByTier: { basic: 1, standard: 0, premium: 0 }, now: T0 + MIN, claimIssuedAt: null });
  check('a link works while a block has a place', ok.ok === true);
  check('joining writes the tier it was given', joinProfileFields(mixed, 'c1', 'Aziza', false, 'standard').plan === 'standard');
  check('a lifetime plan is still kept', !('plan' in joinProfileFields(mixed, 'c1', 'Aziza', true, 'standard')));
  // moving one student between plans (admin Users panel and the center portal)
  const c2 = center({ seatPlans: { basic: 2, standard: 1, premium: 0 } });
  check('a free place can be taken', moveVerdict(c2, [{ plan: 'basic' }], 'basic', false).ok === true);
  const full2 = moveVerdict(c2, [{ plan: 'standard' }], 'standard', false);
  check('a taken plan refuses, saying how many it has', full2.ok === false && full2.reason === 'full' && full2.bought === 1);
  const none2 = moveVerdict(c2, [], 'premium', false);
  check('a plan the center never bought refuses', none2.ok === false && none2.reason === 'none');
  check('a student already on a full plan keeps it', moveVerdict(c2, [{ plan: 'standard' }], 'standard', true).ok === true);
  check('records with no plan count on the center plan', moveVerdict(center({ plan: 'standard', studentLimit: 1 }), [{}], 'standard', false).ok === false);
  check('the join page shows the tier given', centerPlanFacts(mixed, 'standard').id === 'standard');
}

console.log(failures === 0 ? '\nall checks passed' : `\n${failures} check(s) failed`);
process.exit(failures === 0 ? 0 : 1);
