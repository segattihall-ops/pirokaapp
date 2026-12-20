/** Help & Legal sections. Mirrors the hash routes in design_handoff/design/Piroka Help.dc.html. */
export const HELP_SECTIONS = {
  help: { group: 'Help', title: 'Help center', blurb: 'Searchable FAQ.' },
  support: {
    group: 'Help',
    title: 'Talk to a person',
    blurb: 'Human support in PT and EN. SLA under 24h, paid members under 4h.',
  },
  appeals: { group: 'Help', title: 'Account standing', blurb: 'Status, the moderation ladder and appeals.' },
  appeal: { group: 'Help', title: 'Appeal a decision', blurb: 'Contest a moderation decision without signing in.' },
  report: { group: 'Help', title: 'Report content', blurb: 'Works without an account.' },
  guidelines: { group: 'Policies', title: 'Community Guidelines', blurb: 'What we remove and why.' },
  safety: { group: 'Policies', title: 'Safety Center', blurb: 'Meeting safely, SafeMeet, harm reduction.' },
  terms: {
    group: 'Policies',
    title: 'Terms of Service',
    blurb: 'The agreement between you and πroka.',
  },
  privacy: {
    group: 'Policies',
    title: 'Privacy Policy',
    blurb: 'How πroka handles your data.',
  },
  'age-verification': {
    group: 'Policies',
    title: 'Age Verification Policy',
    blurb: 'How the entry gate and ID verification work.',
  },
  'california-privacy': {
    group: 'Policies',
    title: 'California Privacy Notice',
    blurb: 'California rights, and how to use them.',
  },
  cookies: {
    group: 'Policies',
    title: 'Cookie Use Policy',
    blurb: 'The cookies πroka uses, and how to control them.',
  },
  copyright: {
    group: 'Policies',
    title: 'Copyright Policy',
    blurb: 'Reporting infringement, counter notices, repeat infringers.',
  },
  'acceptable-use': {
    group: 'Policies',
    title: 'Acceptable Use Policy',
    blurb: 'What you may and may not do on πroka.',
  },
  'take-it-down': {
    group: 'Policies',
    title: 'Take It Down Policy',
    blurb: 'Removal of intimate content shared without consent.',
  },
  'ambassador-terms': {
    group: 'Policies',
    title: 'Ambassador Terms & Rules',
    blurb: 'How the Ambassador Program works and what it asks of you.',
  },
  '2257': {
    group: 'Policies',
    title: '18 U.S.C. § 2257',
    blurb: 'Record-keeping compliance.',
  },
} as const;

export type HelpSlug = keyof typeof HELP_SECTIONS;
// Explicit order: Object.keys would hoist the numeric '2257' key to the front.
export const HELP_SLUGS: HelpSlug[] = [
  'help',
  'support',
  'appeals',
  'appeal',
  'report',
  'guidelines',
  'safety',
  'terms',
  'privacy',
  'age-verification',
  'california-privacy',
  'cookies',
  'copyright',
  'acceptable-use',
  'take-it-down',
  'ambassador-terms',
  '2257',
];
export const isHelpSlug = (s: string): s is HelpSlug => s in HELP_SECTIONS;
