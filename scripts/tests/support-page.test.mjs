import assert from 'node:assert/strict';
import { test } from 'node:test';
import { plans, publicThanks, supporterState } from '../../src/.vuepress/theme/components/supporters/supportPage.mjs';

test('each support frequency keeps the correct checkout destination and duration', () => {
  const [once, monthly] = plans;
  assert.equal(once.href, 'https://ko-fi.com/coiot');
  assert.match(once.heading, /32 days/);
  assert.equal(monthly.href, 'https://ko-fi.com/coiot/tiers');
  assert.match(monthly.action, /monthly/);
});

test('supporter tools require verified access and the owner never sees a renewal date', () => {
  const expiry = '2027-01-12T00:00:00Z';
  assert.deepEqual(supporterState(true, 'active', false, expiry), { kind: 'active', expiry });
  assert.deepEqual(supporterState(true, 'active', false, 'invalid date'), { kind: 'active', expiry: null });
  assert.deepEqual(supporterState(true, 'active', true, expiry), { kind: 'owner' });
  assert.deepEqual(supporterState(false, 'expired', false, expiry), { kind: 'expired' });
  assert.deepEqual(supporterState(false, 'none', false), { kind: 'member' });
  assert.deepEqual(supporterState(false, 'active', true), { kind: 'member' });
});

test('public recognition omits anonymous, hidden and email-like rows, and only links public showcase IDs', () => {
  const id = '5f64a2fc-b123-4615-aa75-65029616973d';
  assert.deepEqual(publicThanks([
    { display_name: ' Anonymous ' }, { display_name: 'Anonymous supporter' }, { display_name: '' },
    { display_name: 'Hidden', hidden: true }, { display_name: 'Hidden too', anonymous: true },
    { display_name: 'reader@example.com' }, { display_name: null, email: 'ignored@example.com' },
    { display_name: ' Willow ', favorite_civ: 'Scotland', showcase_id: id, introduction: 'private' },
    { display_name: 'Rowan', showcase_id: 'invalid' },
  ]), [{ name: 'Willow', civ: 'Scotland', showcase: id }, { name: 'Rowan', civ: '', showcase: null }]);
  assert.deepEqual(publicThanks([]), []);
});

test('recognition shows every public supporter across multiple directory pages in directory order', () => {
  const entries = Array.from({ length: 53 }, (_, index) => ({ display_name: 'Reader ' + index }));
  assert.deepEqual(publicThanks(entries).map(row => row.name), entries.map(row => row.display_name));
});
