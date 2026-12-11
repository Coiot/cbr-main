export function regionalAdminStatus({ region, outcome, release, preview, historical = false }) {
  const count = outcome?.status || (outcome ? 'Decided' : 'Counting…');
  let replay = 'Checking release…';
  let action = false;

  if (historical) {
    replay = 'Archived';
  } else if (preview?.stale) {
    replay = 'Refresh preview';
    action = true;
  } else if (release?.releasedAt || release?.published) {
    replay = 'Published';
    if (release.sourceRevision == null) {
      replay = 'Published · freshness unknown';
    } else if (String(release.sourceRevision) !== String(release.revision)) {
      replay = 'Votes changed since release';
      action = true;
    }
  } else if (release && outcome) {
    if (outcome.samples) {
      replay = 'Contains trial votes';
    } else if (outcome.winners.length === region.seats && outcome.votes > 0 && !outcome.error) {
      replay = 'Ready to publish';
      action = true;
    } else {
      replay = 'Unpublished';
    }
  }

  return { count, replay, attention:action || !!(outcome?.tie || outcome?.error), releasedAt:release?.releasedAt };
}
