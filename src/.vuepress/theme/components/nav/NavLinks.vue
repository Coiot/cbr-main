<template>
  <component :is="drawer ? 'div' : 'nav'" class="nav-links" :aria-label="drawer ? null : 'Main navigation'">
    <div class="nav-item" v-for="item in userLinks" :key="item.link">
      <NavLink :item="item" :drawer="drawer" />
    </div>
  </component>
</template>

<script>
import NavLink from "./NavLink.vue";
import { resolveNavLinkItem } from "../../util";

export default {
  components: { NavLink },
  props: { drawer: Boolean },

  computed: {
    userNav() {
      const items = this.$themeLocaleConfig.nav || this.$site.themeConfig.nav || [];
      return this.drawer ? [{ text: "Start Here", link: "/start-here/" }, ...items] : items;
    },

    nav() {
      const { locales } = this.$site;
      if (locales && Object.keys(locales).length > 1) {
        const currentLink = this.$page.path;
        const routes = this.$site.pages || [];
        const themeLocales = this.$site.themeConfig.locales || {};
        const languageDropdown = {
          text: this.$themeLocaleConfig.selectText || "Languages",
          items: Object.keys(locales).map((path) => {
            const locale = locales[path];
            const text =
              (themeLocales[path] && themeLocales[path].label) || locale.lang;
            let link;
            // Stay on the current page
            if (locale.lang === this.$lang) {
              link = currentLink;
            } else {
              // Try to stay on the same page
              link = currentLink.replace(this.$localeConfig.path, path);
              // fallback to homepage
              if (!routes.some((route) => route.path === link)) {
                link = path;
              }
            }
            return {
              text,
              link,
            };
          }),
        };
        return [...this.userNav, languageDropdown];
      }
      return this.userNav;
    },

    userLinks() {
      return (this.nav || []).map((link) => {
        return Object.assign(resolveNavLinkItem({ ...link }), {
          items: (link.items || []).map(resolveNavLinkItem),
        });
      });
    },
  },
};
</script>

<style>
.navbar .links .nav-links .nav-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  box-sizing: border-box;
  min-height: 44px;
  min-width: 44px;
  padding: 0 .56rem;
  border-radius: .45rem;
  color: var(--back-color);
  font-weight: 900;
  line-height: 1.35;
  text-shadow: var(--nav-link-shadow);
  text-decoration: none;
}
.navbar .nav-link::after {
  content: "";
  position: absolute;
  inset: auto .56rem .35rem;
  height: 3px;
  background: var(--accent-color);
  opacity: 0;
  transition: opacity .15s ease;
}
.navbar .nav-link:hover::after { opacity: 1; }
/* Keep a fixed space for the eye, even when spoilers are visible. */
.navbar .links .nav-link.spotlight-link { padding-inline-end: 1.7rem; }
.navbar .spotlight-link::after { inset-inline-end: 1.7rem; }
.navbar .nav-link .spoiler-badge {
  --spoiler-size: 21px;
  top: 4px;
  right: 1px;
}
@media (max-width: 70rem) {
  .navbar .nav-link .spoiler-badge { --spoiler-size: 19px; right: 2px; }
}
</style>
