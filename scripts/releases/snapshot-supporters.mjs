// Run only when importing a new episode. Use the same public projection as /support/.
import { createClient } from '@supabase/supabase-js';
import config from '../../src/shared/publicConfig.json' with { type: 'json' };
import { listFullDirectory } from '../../src/.vuepress/theme/components/supporters/showcaseApi.mjs';
import { publicThanks } from '../../src/.vuepress/theme/components/supporters/supportPage.mjs';

try {
  const client = createClient(config.SUPABASE_URL, config.SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { entries, total } = await listFullDirectory(client);
  const credits = publicThanks(entries);
  if (entries.length !== total || !credits.length) throw new Error();
  process.stdout.write(JSON.stringify(credits));
} catch {
  console.error('Could not capture a complete public supporter list.');
  process.exitCode = 1;
}
