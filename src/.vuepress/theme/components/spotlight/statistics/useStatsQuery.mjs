import { useRoute, useRouter } from 'vue-router';

export function useStatsQuery() {
  const route = useRoute();
  const router = useRouter();
  function update(changes) {
    return router.replace({ path: route.path, query: { ...route.query, ...changes }, hash: route.hash });
  }
  return { route, update };
}
