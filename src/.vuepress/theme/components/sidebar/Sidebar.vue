<template>
  <nav class="sidebar" aria-label="Site navigation">
    <div class="drawer-heading">
      <h2>Menu</h2>
      <button type="button" aria-label="Close menu" @click="$emit('close')">
        <ReaderIcon name="close" :size="20" />
      </button>
    </div>
    <NavLinks drawer />
    <section v-if="quickLinks.length" class="drawer-reading" aria-labelledby="jump-back-in">
      <h3 id="jump-back-in">Jump Back In</h3>
      <ul>
        <li v-for="link in quickLinks" :key="link.id">
          <router-link :to="link.to" class="drawer-card">
            <span v-if="link.hidden" class="drawer-concealed">
              <SpoilerBadge concealed placement="thumbnail" />
            </span>
            <BookmarkPreview v-else :key="link.to.path + link.to.hash" :item="link"
              :fallback-icon="link.id === 'bookmark' ? 'bookmark' : 'book'" />
            <span class="drawer-copy">
              <span class="drawer-kicker">{{ link.kicker }}</span>
              <strong>{{ link.title }}</strong>
              <span class="drawer-meta">{{ link.meta }}</span>
            </span>
            <span v-if="link.id === 'resume'" class="drawer-progress" aria-hidden="true">
              <span :style="{ width: (100 * link.scene / link.total) + '%' }"></span>
            </span>
          </router-link>
        </li>
      </ul>
    </section>
    <slot name="top" />
    <ul class="sidebar-links" v-if="items.length">
      <li v-for="(item, i) in items" :key="i">
        <SidebarLink :item="item" />
      </li>
    </ul>
    <div class="sidebar-social">
      <a href="https://old.reddit.com/r/civbattleroyale/" target="_blank" rel="noopener noreferrer">
        <CommunityIcon name="Reddit" /> Reddit <ReaderIcon name="outside" :size="14" />
      </a>
      <a href="https://discord.gg/565JwaMsuQ" target="_blank" rel="noopener noreferrer">
        <CommunityIcon name="Discord" /> Discord <ReaderIcon name="outside" :size="14" />
      </a>
      <router-link to="/support/"><ReaderIcon name="heart" /> Support CBR</router-link>
    </div>
    <slot name="bottom" />
  </nav>
</template>

<script>
import SidebarLink from "./SidebarLink.vue";
import NavLinks from "../nav/NavLinks.vue";
import { isActive } from "../../util";
import CommunityIcon from "../CommunityIcon.vue";
import ReaderIcon from "../albums/ReaderIcon.vue";
import BookmarkPreview from "../nav/BookmarkPreview.vue";
import { mobileReadingLinks } from "../nav/mobileReading.mjs";

export default {
  components: { SidebarLink, NavLinks, CommunityIcon, ReaderIcon, BookmarkPreview },
  emits: ["close"],
  props: { items: Array, open: Boolean },

  computed: {
    quickLinks() {
      if (!this.open || !this.$spoilers.ready) return [];
      return mobileReadingLinks(this.$site.pages, this.$spoilers.records, this.$spoilers.warns);
    },
  },

  data() {
    return {
      openGroupIndex: 0,
    };
  },

  created() {
    this.refreshIndex();
  },

  watch: {
    $route() {
      this.refreshIndex();
    },
  },

  methods: {
    refreshIndex() {
      const index = resolveOpenGroupIndex(this.$route, this.items);
      if (index > -1) {
        this.openGroupIndex = index;
      }
    },

    toggleGroup(index) {
      this.openGroupIndex = index === this.openGroupIndex ? -1 : index;
    },

    isActive(page) {
      return isActive(this.$route, page.path);
    },
  },
};

function resolveOpenGroupIndex(route, items) {
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (
      item.type === "group" &&
      item.children.some((c) => isActive(route, c.path))
    ) {
      return i;
    }
  }
  return -1;
}
</script>

<style>
.sidebar ul {
  padding: 0;
  margin: 0;
  list-style-type: none;
}
.sidebar a {
  display: inline-block;
}
.sidebar .nav-links, .sidebar .drawer-heading, .sidebar .sidebar-social { display: none; }
.sidebar .sidebar-links { padding: 1.5rem 0; }

@media (max-width: 799px) {
  nav.sidebar {
    --drawer-muted: color-mix(in srgb, var(--panel-text-color) 76%, var(--panel-bg-color));
    --drawer-tint: color-mix(in srgb, var(--accent-color) 13%, var(--panel-bg-color));
    padding-inline: .875rem;
    padding-bottom: max(.75rem, env(safe-area-inset-bottom));
    color: var(--panel-text-color);
    background: var(--panel-bg-color);
    border-color: var(--panel-border-color);
    border-start-end-radius: 1rem;
    scrollbar-width: thin;
    scroll-padding-top: 4rem;
  }
  .sidebar .drawer-heading {
    position: sticky;
    z-index: 2;
    top: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-block: .55rem;
    background: var(--panel-bg-color);
  }
  .drawer-heading h2 { margin: 0; padding: 0 .35rem; border: 0; font-size: 1.35rem; color: inherit; }
  .drawer-heading button {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border-radius: 50%;
    background: var(--panel-bg-soft-color);
    color: inherit;
    border: 1px solid var(--panel-border-color);
    cursor: pointer;
  }
  .sidebar .nav-links { display: grid; gap: .125rem; }
  .sidebar :is(.nav-link, .sidebar-social a) {
    display: flex;
    align-items: center;
    gap: .75rem;
    min-height: 44px;
    box-sizing: border-box;
    padding: .45rem .8rem;
    border-radius: .65rem;
    font-weight: 700;
    font-size: 1rem;
    line-height: 1.25;
    text-decoration: none;
    color: inherit;
  }
  .sidebar .nav-link { position: relative; padding-inline-end: 2.8rem; }
  .sidebar .nav-link > svg { color: var(--drawer-muted); }
  .sidebar .nav-link .spoiler-badge {
    --spoiler-size: 21px;
    top: 50%;
    right: .8rem;
    transform: translateY(-50%);
  }
  .sidebar :is(.nav-link, .sidebar-social a)[aria-current] {
    background: var(--drawer-tint);
  }
  .sidebar .nav-link[aria-current] > svg { color: var(--field-label-color); }
  .sidebar .sidebar-links { padding: 1rem 0; }
  .drawer-reading, .sidebar .sidebar-social {
    border-top: 1px solid var(--panel-border-color);
    margin-top: .85rem;
    padding-top: .85rem;
  }
  .drawer-reading h3 {
    margin: 0 .35rem .6rem;
    color: var(--drawer-muted);
    font-size: .76rem;
    text-transform: uppercase;
    letter-spacing: .09em;
  }
  .drawer-reading ul { display: grid; gap: .5rem; }
  .sidebar .drawer-card {
    display: grid;
    grid-template-columns: 3.8rem minmax(0, 1fr);
    gap: .75rem;
    align-items: center;
    padding: .65rem;
    border-radius: .7rem;
    border: 1px solid var(--panel-border-color);
    background: var(--panel-bg-elevated-color);
    color: inherit;
    text-decoration: none;
  }
  .drawer-concealed, .drawer-card .bookmark-preview {
    display: grid;
    place-items: center;
    aspect-ratio: 1.25;
    border-radius: .45rem;
    background: var(--panel-bg-soft-color);
    color: var(--drawer-muted);
    --preview-eye-size: 28px;
  }
  .drawer-copy { display: grid; grid-template-columns: minmax(0, 1fr); gap: .125rem; min-width: 0; line-height: 1.25; }
  .drawer-kicker { font-weight: 700; font-size: .8rem; color: var(--meta-value-color); }
  .drawer-copy strong {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    font-size: 1rem;
    color: var(--panel-text-color);
    overflow: hidden;
    overflow-wrap: anywhere;
  }
  .drawer-meta { color: var(--drawer-muted); font-size: .8rem; }
  .drawer-progress {
    grid-column: 1 / -1;
    height: .25rem;
    border-radius: 1rem;
    background: var(--panel-border-color);
    overflow: hidden;
  }
  .drawer-progress > span { display: block; height: 100%; min-width: 3px; background: var(--accent-color); }
  .sidebar .sidebar-social {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: .45rem;
  }
  .sidebar .sidebar-social a {
    justify-content: center;
    gap: .45rem;
    padding-inline: .25rem;
    font-size: .92rem;
    border: 1px solid var(--panel-border-color);
  }
  .sidebar-social svg:first-child { width: 1.15rem; height: 1.15rem; }
  .sidebar-social a[target] svg:last-child { color: var(--drawer-muted); }
  .sidebar .sidebar-social a:last-child { grid-column: 1 / -1; border-color: transparent; color: var(--field-label-color); }
  .sidebar :is(.nav-link, .drawer-card, .sidebar-social a, .drawer-heading button):hover { background: var(--drawer-tint); }
  .sidebar :is(a, button):focus-visible { outline: 2px solid var(--field-label-color); outline-offset: 1px; }
}
</style>
