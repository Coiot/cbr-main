<template>
  <section class="modset" aria-labelledby="modset-title">
    <h2 id="modset-title">Season Six Modset</h2>
    <nav class="references" aria-label="Season Six Charts">
      <a href="https://civmoddingcentral.dev/tech-tree-viewer?dataset=cbrx-s6">
        Tech Tree <ReaderIcon name="outside" :size="14" />
      </a>
      <a href="https://civmoddingcentral.dev/tech-tree-viewer?view=upgrades&amp;dataset=cbrx-s6">
        Unit Upgrade Paths <ReaderIcon name="outside" :size="14" />
      </a>
      <small>View on Civ Modding Central</small>
    </nav>

    <section
      v-for="group in modGroups"
      :id="'s6-mods-' + group.id"
      :key="group.id"
      :aria-labelledby="'s6-mods-title-' + group.id"
      class="mod-group"
    >
      <h3 :id="'s6-mods-title-' + group.id">{{ group.title }}</h3>
      <ul class="mod-list">
        <li v-for="mod in group.mods" :key="mod.name">
          <h4>{{ mod.name }}</h4>
          <div>
            <p>{{ mod.brief }}</p>
            <dl v-if="mod.rules" class="mod-rules">
              <div v-for="[title, description] in mod.rules" :key="title">
                <dt>{{ title }}</dt>
                <dd>{{ description }}</dd>
              </div>
            </dl>
          </div>
        </li>
      </ul>
      <h4 class="changes-title">CBRX Gameplay Rules</h4>
      <dl class="mod-rules changes">
        <div v-for="[title, description] in group.changes" :key="title">
          <dt>{{ title }}</dt>
          <dd>{{ description }}</dd>
        </div>
      </dl>
    </section>
  </section>
</template>

<script setup>
import ReaderIcon from './ReaderIcon.vue';
import { modGroups } from './seasonSixModset.mjs';
</script>

<style scoped>
.modset {
  padding: 1rem 1.2rem .85rem;
  border-top: 1px solid var(--panel-border-color);
  color: var(--panel-text-color);
}
.modset h2 { margin: 0 0 .45rem; font-size: 1.3rem; line-height: 1.2; color: inherit; }
.references {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: .35rem .65rem;
  margin-bottom: .55rem;
}
.references small { color: var(--archive-muted); font-size: .86rem; }
.references a {
  display: inline-flex;
  align-items: center;
  gap: .35rem;
  min-height: 44px;
  padding: 0 .65rem;
  border: 1px solid var(--panel-border-color);
  border-radius: .4rem;
  color: var(--archive-accent);
  font-size: .88rem;
  font-weight: 700;
  text-decoration: none;
}
.modset a:hover { text-decoration: underline; }
.modset a:focus-visible { outline: 2px solid var(--archive-accent); outline-offset: 2px; }

.mod-group {
  margin: .65rem 0 1rem;
  padding: .65rem .75rem .35rem;
  border: 1px solid var(--panel-border-color);
  border-radius: .55rem;
  scroll-margin-top: 6rem;
}
.mod-group h3 { margin: 0 0 .55rem; font-size: 1.08rem; line-height: 1.35; color: var(--archive-accent); }
.mod-list { margin: 0; padding: 0; list-style: none; }
.mod-list li {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 2.6fr);
  align-items: baseline;
  gap: .25rem .85rem;
  padding: .55rem 0;
  border-top: 1px solid var(--panel-border-color);
}
.mod-list h4, .changes-title { margin: 0; font-size: .92rem; line-height: 1.38; color: inherit; }
.mod-list p, .mod-rules dd { margin: 0; font-size: .89rem; line-height: 1.48; color: var(--archive-muted); }
.mod-rules {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: .6rem 1rem;
  margin: .55rem 0 .15rem;
}
.mod-rules dt { margin-bottom: .1rem; font-size: .87rem; font-weight: 700; }
.changes-title { border-top: 1px solid var(--panel-border-color); padding-top: .65rem; }
.changes { padding-bottom: .4rem; }

@media (max-width: 680px) {
  .modset { padding-inline: .8rem; }
  .mod-list li, .mod-rules { grid-template-columns: minmax(0, 1fr); }
  .mod-list .mod-rules { padding-left: .6rem; border-left: 1px solid var(--panel-border-color); }
  .references small { flex-basis: 100%; }
}
</style>
