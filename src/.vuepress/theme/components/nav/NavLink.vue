<template>
  <router-link
    class="nav-link"
    :to="link"
    v-if="!isExternal(link) && !isXml(link)"
    :class="{ 'spotlight-link': link === '/spotlight/' }"
    v-bind="sectionAttributes"
  >
    <ReaderIcon v-if="drawer" :name="icon" :size="20" />
    {{ item.text }}
    <SpoilerBadge v-if="link !== '/community-tile-map/'" :to="link" />
  </router-link>
  <a v-else-if="isXml(link)" :href="link" class="nav-link">{{ item.text }}</a>
  <a
    v-else
    :href="link"
    class="nav-link external"
    :target="isMailto(link) || isTel(link) ? null : '_blank'"
    :rel="isMailto(link) || isTel(link) ? null : 'noopener noreferrer'"
    >{{ item.text }}</a
  >
</template>

<script>
import ReaderIcon from "../albums/ReaderIcon.vue";
import { isExternal, isMailto, isTel, isXml, ensureExt } from "../../util";

export default {
  components: { ReaderIcon },
  props: {
    drawer: Boolean,
    item: {
      required: true,
    },
  },

  computed: {
    icon() {
      return {
        "/start-here/": "compass",
        "/archive/what-is-the-civ-battle-royale/": "info",
        "/albums/": "book",
        "/community-tile-map/": "map",
        "/spotlight/": "star",
      }[this.link] || "next";
    },
    sectionAttributes() {
      // Vue Router already marks the exact page. Group nested routes in the drawer.
      const path = this.$route.path;
      if (!this.drawer || path === this.link) return {};
      const active = path.startsWith(this.link) ||
        (this.link === "/spotlight/" && path.startsWith("/collections/"));
      return active ? { "aria-current": "location" } : {};
    },
    link() {
      return ensureExt(this.item.link);
    },
  },

  methods: {
    isExternal,
    isMailto,
    isTel,
    isXml,
  },
};
</script>
