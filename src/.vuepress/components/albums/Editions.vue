<template>
  <EditionList :key="selected" :edition-id="selected" />
</template>

<script>
import EditionList from '../../theme/components/albums/EditionList.vue';
import { albumNavItems, editionNavItems } from '../../data/editions';

export default {
  components: { EditionList },
  data: () => ({ ready: false }),
  mounted() { this.ready = true; },
  computed: {
    selected() {
      // The statically rendered landing page always starts on the current edition.
      const id = this.ready && this.$route.query.edition;
      return albumNavItems.find(item => item.id === id)?.id || editionNavItems[0].id;
    },
  },
};
</script>
