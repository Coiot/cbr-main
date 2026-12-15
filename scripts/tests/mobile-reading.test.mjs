import { test } from 'node:test';
import assert from 'node:assert/strict';
import { activeEditionId } from '../../src/shared/seasons.mjs';
import { mobileReadingLinks } from '../../src/.vuepress/theme/components/nav/mobileReading.mjs';
import { previewIndex, availablePreviews, spoilerDestination } from '../../src/.vuepress/theme/components/spoilers/previewModel.mjs';

const episode = (n, extra = {}) => ({
  path: `/albums/${activeEditionId}/Episode${n}/`,
  frontmatter: {
    title: `Episode ${n}: Story ${n}`, edition: activeEditionId, date: `2026-01-0${n}`, scene_count: 20,
    image: 'cover.jpg', scene_data_url: 'private.json', ...extra,
  },
});
const rankings = {
  path: `/albums/pr/${activeEditionId}pr3/`,
  frontmatter: { title: 'Power Rankings: Episode 3', pr: activeEditionId, date: '2026-01-05', scene_count: 30, image: 'rank.jpg' },
};
const pages = [episode(2), episode(3), episode(1), rankings];
const show = () => false;
const now = Date.parse('2026-01-06');

test('drawer orders guest positions by their separate timestamps, then shows the released episode and rankings', () => {
  const first = episode(1).path, second = episode(2).path;
  const links = mobileReadingLinks([...pages, episode(4, { exclude: true }), episode(7)], {
    [first]: { resume_scene: 3, resumeTime: 100, bookmark_scene: 1, bookmarkTime: 40 },
    [second]: { resume_scene: 5, resumeTime: 90, bookmark_scene: 7, bookmarkTime: 50 },
  }, show, now);
  assert.deepEqual(links.map(link => link.id), ['resume', 'bookmark', 'episode', 'rankings']);
  assert.deepEqual(links[0].to, { path: first, hash: '#scene-3' });
  assert.deepEqual(links[1].to, { path: second, hash: '#scene-7' });
  assert.equal(links[0].scene / links[0].total, 3 / 20);
  assert.equal(links[2].to.path, episode(3).path);
  assert.equal(links[3].to.path, rankings.path);
});

test('drawer respects account progress, keeps distinct scenes, and removes duplicate shortcuts', () => {
  const records = {
    [episode(1).path]: { resume_scene: 7, updated_at: '2026-01-01' },
    [episode(2).path]: { resume_scene: 8, reading_status: 'finished', updated_at: '2026-01-05' },
    [episode(3).path]: { resume_scene: 4, bookmark_scene: 13, updated_at: '2026-01-04' },
  };
  assert.deepEqual(mobileReadingLinks(pages, records, show, now).map(link => link.scene), [4, 13, undefined]);
  records[episode(3).path].bookmark_scene = 4;
  assert.deepEqual(mobileReadingLinks(pages, records, show, now).map(link => link.id), ['resume', 'rankings']);
});

test('drawer hides titles and image sources until the reader reaches the episode or its rankings', () => {
  const links = records => {
    const allowed = availablePreviews(previewIndex(pages), records);
    return mobileReadingLinks(pages, records, path => spoilerDestination(path, allowed), now);
  };
  const hidden = links({ [episode(3).path]: { bookmark_scene: 5 } });
  assert.ok(hidden.every(link => link.hidden && !link.image && !link.dataUrl));
  assert.ok(!JSON.stringify(hidden).includes('Story 3'));
  const next = links({ [episode(2).path]: { resume_scene: 20 } });
  assert.equal(next[0].title, 'Story 3');
  assert.equal(next[1].hidden, true);
  assert.equal(links({ [episode(3).path]: { reading_status: 'finished' } })[1].hidden, false);
});

test('drawer skips unavailable positions and does not resume a finished album', () => {
  const records = {
    [episode(1).path]: { resume_scene: 20, bookmark_scene: 21 },
    [episode(2).path]: { resume_scene: -3, bookmark_scene: 0 },
    [episode(4).path]: { resume_scene: 9, bookmark_scene: 8 },
  };
  assert.deepEqual(mobileReadingLinks(pages, records, show, now).map(link => link.id), ['episode', 'rankings']);
  assert.deepEqual(mobileReadingLinks([], records, show, now), []);
});
