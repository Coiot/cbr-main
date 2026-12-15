import { validPublicId } from './showcaseModel.mjs';

export const plans = [
  {
    id: 'once', label: 'One-time', heading: '32 days of supporter perks',
    copy: 'Choose any amount on Ko-fi. Your perks last 32 days from payment.',
    action: 'Support once on Ko-fi', href: 'https://ko-fi.com/coiot',
  },
  {
    id: 'monthly', label: 'Monthly', heading: 'Perks that renew monthly',
    copy: 'Choose a membership on Ko-fi. Each successful monthly payment renews your perks.',
    action: 'Support monthly on Ko-fi', href: 'https://ko-fi.com/coiot/tiers',
  },
];

export function supporterState(allowed, status, owner, expiry) {
  if (allowed !== true) return { kind: status === 'expired' ? 'expired' : 'member' };
  if (owner === true) return { kind: 'owner' };
  return { kind: 'active', expiry: Number.isFinite(Date.parse(expiry)) ? expiry : null };
}

// Only use the public directory projection. Never derive names from private
// account data, payment records, or historical episode artwork.
export function publicThanks(entries) {
  return entries.flatMap(entry => {
    const name = entry.display_name?.trim();
    if (!name || name.includes('@') || entry.hidden || entry.anonymous || /^anonymous( supporter)?$/i.test(name)) return [];
    return [{ name, civ: entry.favorite_civ?.trim() || '',
      showcase: validPublicId(entry.showcase_id) ? entry.showcase_id : null }];
  });
}
