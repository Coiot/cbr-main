import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installUpdateCheck } from '../../src/.vuepress/updateCheck.mjs';

function openTab(t) {
  const previous = { window: globalThis.window, document: globalThis.document, fetch: globalThis.fetch };
  t.after(() => Object.assign(globalThis, previous));
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  const events = {};
  const addEventListener = (name, handler) => { events[name] = handler; };
  const tab = { calls: [], reloads: [], version: 'first', advance: () => { now += 60000; }, events };
  globalThis.window = {
    addEventListener,
    location: {
      href: '/albums/s5/episode42/?view=reader#scene-3',
      reload() { tab.reloads.push(this.href); },
    },
  };
  globalThis.document = {
    addEventListener,
    body: { appendChild(node) { tab.notice = node; } },
    querySelector: () => tab.notice,
    createElement: () => ({
      setAttribute() {},
      append(...buttons) { this.buttons = buttons; },
      addEventListener(name, fn) { this[name] = fn; },
      remove() { tab.notice = null; },
    }),
  };
  globalThis.fetch = async (url, options) => {
    tab.calls.push([url, options.cache]);
    if (tab.offline) throw new Error('offline');
    return { ok: true, json: async () => ({ version: tab.version }) };
  };
  installUpdateCheck({ afterEach: fn => { events.navigate = fn; } }, 'first');
  return tab;
}

test('a new deployment offers a voluntary reload of the current URL once per version', async t => {
  const tab = openTab(t);
  await tab.events.pageshow();
  tab.version = 'second';
  await tab.events.navigate();
  assert.deepEqual(tab.calls, [['/version.json', 'no-store']]);
  assert.ok(!tab.notice);
  tab.advance();
  await tab.events.visibilitychange();
  assert.deepEqual(tab.reloads, []);
  tab.notice.buttons.find(button => button.textContent === 'Dismiss').click();
  tab.advance();
  await tab.events.focus();
  assert.ok(!tab.notice);
  tab.version = 'third';
  tab.advance();
  await tab.events.navigate();
  tab.notice.buttons.find(button => button.textContent === 'Reload').click();
  assert.deepEqual(tab.reloads, ['/albums/s5/episode42/?view=reader#scene-3']);
});

test('hidden, offline, and invalid checks do not prompt or prevent later recovery', async t => {
  const tab = openTab(t);
  document.hidden = true;
  await tab.events.visibilitychange();
  assert.equal(tab.calls.length, 0);
  document.hidden = false;
  tab.offline = true;
  await tab.events.visibilitychange();
  tab.advance();
  tab.offline = false;
  tab.version = '';
  await tab.events.navigate();
  assert.ok(!tab.notice);
  tab.advance();
  tab.version = 'second';
  await tab.events.navigate();
  assert.ok(tab.notice);
  tab.advance();
  tab.version = 'first';
  await tab.events.navigate();
  assert.ok(!tab.notice);
  assert.deepEqual(tab.reloads, []);
});
