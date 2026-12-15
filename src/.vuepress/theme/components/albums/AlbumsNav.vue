<template>
  <nav v-if="prev || next || (compact && (archive || related))" class="page-nav" :class="{ 'page-nav--compact': compact }" :aria-label="label">
    <template v-if="compact">
      <router-link v-if="archive" class="archive-link" :to="archive.to" @click.capture="archive.onClick?.($event)">
        <span aria-hidden="true">←</span> {{ archive.label }} <SpoilerBadge v-if="!archive.protectedMap" :to="archive.to" />
      </router-link>
      <div v-if="prev || next || related" class="compact-neighbors">
        <router-link v-if="related" :to="related.to">
          {{ related.label }} <SpoilerBadge :to="related.to" /> <span aria-hidden="true">→</span>
        </router-link>
        <router-link v-if="prev" :to="prev.path" :aria-label="linkLabel(prev, 'Previous')" :title="$spoilers.warns(prev.path) ? null : prev.title || prev.path">
          <span aria-hidden="true">←</span> {{ neighbor(prev, 'Previous') }} <SpoilerBadge :to="prev.path" />
        </router-link>
        <router-link v-if="next" :to="next.path" :aria-label="linkLabel(next, 'Next')" :title="episodeLinks || $spoilers.warns(next.path) ? null : next.title || next.path">
          {{ neighbor(next, 'Next') }} <SpoilerBadge :to="next.path" /> <span aria-hidden="true">→</span>
        </router-link>
      </div>
    </template>
    <div
      v-else
      class="nextprev"
      :class="{
        'nextprev--single': (!!prev && !next) || (!!next && !prev),
        'nextprev--only-prev': !!prev && !next,
        'nextprev--only-next': !!next && !prev,
      }"
    >
      <router-link v-if="prev" class="nav-card prev" :to="prev.path">
        <span class="nav-arrow" aria-hidden="true">←</span>
        <span class="nav-kicker">Previous</span>
        <span class="nav-title spoiler-preview">{{ $spoilers.warns(prev.path) ? 'Album' : prev.title || prev.path }}</span>
        <SpoilerBadge :to="prev.path" />
      </router-link>
      <router-link v-if="next" class="nav-card next" :to="next.path">
        <span class="nav-kicker">Next</span>
        <span class="nav-title spoiler-preview">{{ $spoilers.warns(next.path) ? 'Album' : next.title || next.path }}</span>
        <SpoilerBadge :to="next.path" />
        <span class="nav-arrow" aria-hidden="true">→</span>
      </router-link>
    </div>
  </nav>
</template>

<script>
import { episodeHeading } from './readerModel.mjs';
export default {
  name: "AlbumsNav",
  props: {
    episodeLinks: Boolean,
    label: { type: String, default: "Episode navigation" },
    compact: {
      type: Boolean,
      default: false,
    },
    archive: {
      type: Object,
      default: null,
    },
    related: {
      type: Object,
      default: null,
    },
    prev: {
      type: Object,
      default: null,
    },
    next: {
      type: Object,
      default: null,
    },
  },
  methods: {
    linkLabel(page, direction) {
      if (this.$spoilers.warns(page.path)) return direction + ' album, may contain spoilers';
      return this.episodeLinks ? direction + ' episode' : direction + ': ' + (page.title || page.path);
    },
    neighbor(page, fallback) {
      if (!this.episodeLinks) return fallback;
      return episodeHeading(page).label.replace(/^Episode /, "Ep. ") || fallback;
    },
  },
};
</script>

<style scoped>
.page-nav {
  padding-block-start: 1.5rem;
  margin-block: 0.5rem 0.25rem;
}
.page-nav--compact {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.6rem 1rem;
  padding: 0;
  margin-block: 0 1.75rem;
  font-size: 0.9rem;
}
.page-nav--compact a {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  min-block-size: 2.75rem;
  box-sizing: border-box;
  padding: 0.45rem 0.85rem;
  border: 1px solid var(--panel-border-color);
  border-block-start: 3px solid var(--accent-color);
  border-radius: 0 0 10px 10px;
  background: linear-gradient(145deg, var(--panel-bg-color), var(--panel-bg-soft-color));
  box-shadow: 0 5px 14px rgba(0, 0, 0, 0.2);
  color: var(--panel-text-color);
  font-weight: 800;
  white-space: nowrap;
  text-decoration: none;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.page-nav--compact a > span[aria-hidden] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 1.4rem;
  block-size: 1.4rem;
  border-radius: 50%;
  background: var(--accent-color);
  color: #151515;
  text-shadow: none;
}
.page-nav--compact a:hover {
  border-color: var(--accent-color);
  box-shadow: 0 7px 18px rgba(0, 0, 0, 0.28);
  transform: translateY(-1px);
}
.compact-neighbors {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
  margin-inline-start: auto;
}
@media (prefers-reduced-motion: reduce) {
  .page-nav--compact a { transition: none; }
}
.page-nav a:focus-visible {
  outline: 3px solid var(--accent-color);
  outline-offset: 3px;
  border-radius: 4px;
}
.nextprev {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1rem;
  inline-size: 100%;
}
.nextprev--single {
  grid-template-columns: minmax(240px, calc((100% - 1rem) / 2));
  justify-content: start;
}
.nextprev--only-next {
  justify-content: end;
}
.nav-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  padding-block: 0.95rem 1.05rem;
  padding-inline: 1.3rem;
  border: 1px solid var(--panel-border-color);
  border-radius: 0 0 14px 14px;
  background: linear-gradient(
    145deg,
    var(--panel-bg-color) 0%,
    var(--panel-bg-soft-color) 100%
  );
  color: var(--panel-text-color);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.2);
  text-decoration: none;
  transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}
.nav-card::after {
  content: "";
  position: absolute;
  inset-block-start: 0;
  inset-inline: 0;
  block-size: 4px;
  background: var(--accent-color);
}
.nav-card:hover {
  border-color: var(--accent-color);
  box-shadow: 0 14px 32px rgba(0, 0, 0, 0.28);
  transform: translateY(-2px);
}
.nav-card.prev {
  padding-inline-start: 2.8rem;
}
.nav-card.next {
  padding-inline-end: 2.8rem;
  text-align: right;
}
.nav-kicker {
  color: var(--panel-muted-color);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.nav-title {
  color: var(--panel-text-color);
  font-size: 1.1rem;
  font-weight: 800;
  line-height: 1.2;
}
.nav-arrow {
  position: absolute;
  inset-block-start: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  inline-size: 2.1rem;
  block-size: 2.1rem;
  border-radius: 999px;
  background: oklch(from var(--accent-color) l c h / 0.9);
  color: #151515;
  font-size: 1.1rem;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
  text-shadow: none;
  transform: translateY(-50%);
}
.nav-card.prev .nav-arrow {
  inset-inline-start: -0.9rem;
}
.nav-card.next .nav-arrow {
  inset-inline-end: -0.9rem;
}
@media (max-width: 799px) {
  .nextprev--single {
    grid-template-columns: minmax(240px, 1fr);
    justify-content: stretch;
  }
  .nav-card {
    text-align: left;
    gap: 0.2rem;
    padding-block: 0.6rem 0.7rem;
    padding-inline: 0.9rem;
    border-radius: 0 0 12px 12px;
  }
  .nav-card.next {
    padding-inline-end: 0.9rem;
  }
  .nav-card.next .nav-arrow {
    inset-inline-end: 0.5rem;
  }
  .nav-card.prev {
    padding-inline-start: 0.9rem;
  }
  .nav-card.prev .nav-arrow {
    inset-inline-start: 0.5rem;
  }
  .nav-arrow {
    inline-size: 1.8rem;
    block-size: 1.8rem;
    display: none;
  }
  .nav-kicker {
    font-size: 0.62rem;
    letter-spacing: 0.08em;
  }
  .nav-title {
    font-size: 0.95rem;
  }
}
</style>
