import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { safeLocalStorage } from '../../src/.vuepress/theme/browserStorage.mjs';
import { applyThemeMode, normalizeThemeMode, themeHeadScript } from '../../src/.vuepress/theme/themeMode.mjs';

function themePage(t) {
  const previous = { window: globalThis.window, document: globalThis.document };
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  });
  const root = { style: {}, setAttribute(key, value) { this[key] = value; } };
  globalThis.document = { documentElement: root };
  globalThis.window = {
    localStorage: { getItem(key) { return this[key]; } },
  };
  return root;
}

test('the first paint and client agree on saved themes and dark fallback', t => {
  const root = themePage(t);
  function verify(expected) {
    runInNewContext(themeHeadScript, { window, document });
    assert.equal(root['data-theme'], expected);
    assert.equal(root.style.colorScheme, expected);
    delete root['data-theme'];
    delete root.style.colorScheme;
    applyThemeMode(safeLocalStorage.getItem('themeMode'));
    assert.equal(root['data-theme'], expected);
    assert.equal(root.style.colorScheme, expected);
  }
  for (const [choice, expected] of [[null, 'dark'], ['unknown', 'dark'], ['dark', 'dark'], ['light', 'light'], ['system', 'dark']]) {
    window.localStorage.themeMode = choice;
    assert.equal(normalizeThemeMode(choice), expected);
    verify(expected);
  }
  window.localStorage.getItem = () => { throw new Error('blocked'); };
  verify('dark');
});
