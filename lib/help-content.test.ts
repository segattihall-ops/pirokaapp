import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { CONTACT_EMAIL } from '@/lib/contact';
import { HELP_CONTENT } from '@/lib/help-content';
import { HELP_SECTIONS, HELP_SLUGS } from '@/lib/help';

const terms = HELP_CONTENT.terms;
const termsText = [terms.meta, ...terms.sections.flatMap((section) => [section.heading, section.body])].join(
  '\n',
);
const custodian = HELP_CONTENT['2257'].sections.find((section) => section.heading === 'Custodian of records');

describe('Terms of Service', () => {
  test('shows a last-updated date and a DMCA section, and does not name piroka.app', () => {
    assert.equal(terms.meta, 'Last updated December 20, 2026');
    assert.ok(terms.sections.some((section) => section.heading === 'Copyright and DMCA'));
    assert.match(termsText, /DMCA/);
    assert.equal(termsText.toLowerCase().includes('piroka.app'), false);
    assert.ok(termsText.includes(CONTACT_EMAIL.legal));
    assert.ok(termsText.includes('X RankFlow Media Group LLC'));
    assert.ok(termsText.includes('3839 McKinney Ave Ste 155, Dallas TX 75204'));
    assert.ok(termsText.includes('State of Texas'));
  });

  test('covers the launch clauses and leaves no counsel placeholders', () => {
    assert.equal(termsText.includes('COUNSEL TO CONFIRM'), false);
    assert.equal(termsText.includes('pending counsel review'), false);
    for (const phrase of [
      'at least 18',
      'Minors are prohibited',
      'informal resolution',
      'individual arbitration',
      'class-action waiver',
      'small-claims carve-out',
      'opt-out window',
      'Disclaimer of warranties',
      'Limitation of liability',
      'Indemnification',
      'Termination',
      'Changes to these terms',
      'harass',
      'stalk',
      'coerc',
      'sextortion',
      'NCII',
      'CSAM',
      'fraud',
      'prostitution',
      'counter-notice',
      'repeat infringers',
    ]) {
      assert.match(termsText, new RegExp(phrase));
    }
  });
});

describe('2257 custodian', () => {
  test('names the operator as custodian and keeps the compliance mailbox', () => {
    assert.ok(custodian);
    assert.ok(custodian.body.includes('X RankFlow Media Group LLC'));
    assert.ok(custodian.body.includes('3839 McKinney Ave Ste 155, Dallas TX 75204'));
    assert.equal(custodian.body.includes('πroka, Inc.'), false);
    assert.equal(custodian.body.includes('COUNSEL TO CONFIRM'), false);
    assert.ok(custodian.body.includes(CONTACT_EMAIL.compliance));
    assert.equal(custodian.body.toLowerCase().includes('piroka.app'), false);
  });
});

describe('Age Verification Policy', () => {
  const doc = HELP_CONTENT['age-verification'];
  const text = [doc.meta, ...doc.sections.flatMap((section) => [section.heading, section.body])].join('\n');

  test('is registered in Policies and describes the real gate and the Didit overlay', () => {
    assert.equal(HELP_SECTIONS['age-verification'].group, 'Policies');
    assert.equal(HELP_SECTIONS['age-verification'].title, 'Age Verification Policy');
    assert.ok(HELP_SLUGS.includes('age-verification'));
    assert.equal(doc.title, 'Age Verification Policy');
    assert.equal(doc.draft, false);
    assert.match(text, /entry gate/);
    assert.match(text, /date of birth/);
    assert.match(text, /human check/);
    assert.match(text, /Didit/);
    assert.match(text, /explicit photos/);
    assert.match(text, /health card/);
    assert.equal(text.includes('COUNSEL TO CONFIRM'), false);
  });
});

describe('legal surface placeholders', () => {
  test('no help document carries a counsel placeholder or the draft dispute note', () => {
    for (const [slug, doc] of Object.entries(HELP_CONTENT)) {
      const text = [doc.meta, ...doc.sections.flatMap((section) => [section.heading, section.body])].join('\n');
      assert.equal(text.includes('COUNSEL TO CONFIRM'), false, slug);
      assert.equal(text.includes('pending counsel review'), false, slug);
    }
  });
});

describe('Ambassador Terms & Rules', () => {
  const doc = HELP_CONTENT['ambassador-terms'];
  const text = [doc.meta, ...doc.sections.flatMap((section) => [section.heading, section.body])].join('\n');

  test('is registered in Policies under the legal pages with the version line', () => {
    assert.equal(HELP_SECTIONS['ambassador-terms'].group, 'Policies');
    assert.equal(HELP_SECTIONS['ambassador-terms'].title, 'Ambassador Terms & Rules');
    assert.ok(HELP_SLUGS.includes('ambassador-terms'));
    assert.equal(doc.title, 'Ambassador Terms & Rules');
    assert.equal(doc.meta, 'Version 1.2 — December 20, 2026');
    assert.equal(doc.draft, false);
    assert.equal(text.toLowerCase().includes('piroka.app'), false);
  });

  test('keeps the Section 2 ID verification rule word for word', () => {
    assert.match(text, /Have completed Piroka's ID verification \(Didit\) successfully on that account\./);
    assert.match(text, /Test access alone does not make you an active ambassador\./);
    assert.match(text, /operated by X RankFlow Media Group LLC/i);
  });

  test('keeps the Section 5 ladder table and the founding offer', () => {
    const s5 = doc.sections.find((section) => section.heading === '5. Referral rules');
    assert.ok(s5);
    assert.deepEqual(s5.table?.head, ['Confirmed referrals', 'Reward']);
    assert.deepEqual(s5.table?.rows, [
      ['1', 'Behind-the-scenes updates'],
      ['3', 'Early beta window'],
      ['5', 'Founder onboarding'],
      ['10', 'Founding member status'],
    ]);
    assert.match(text, /receives 2 months free when the city opens, with no card required/);
    assert.match(text, /After those 2 months, the single price applies, the same price as everyone/);
    assert.equal(text.includes('Plus'), false);
  });

  test('carries the one time US$25 gift card at 10 confirmed referrals, and no other amount', () => {
    assert.match(
      text,
      /an ambassador whose confirmed referrals reach 10 earns a one time US\$25 Amazon gift card, released after the fraud review in this section/,
    );
    assert.match(text, /It is not pay per signup, and each ambassador can earn it once\./);
    assert.match(text, /never money, apart from the one time gift card reward described in Section 5/);
    assert.equal(text.includes('US$50'), false);
    assert.equal(text.includes('reach 20'), false);
  });
});

describe('search_path migration', () => {
  test('pins the production signatures and swallows a failed st_estimatedextent revoke', () => {
    const sql = readFileSync('supabase/migrations/20261024190000_053_pin_function_search_path.sql', 'utf8');
    assert.match(
      sql,
      /alter function public\.nearby_area_messages\(p_lat double precision, p_lon double precision, p_radius_m integer\) set search_path = public, pg_temp/,
    );
    assert.match(
      sql,
      /alter function public\.campaign_segment_sql\(p_segment text\) set search_path = public, pg_temp/,
    );
    assert.match(
      sql,
      /grant execute on function public\.nearby_area_messages\(p_lat double precision, p_lon double precision, p_radius_m integer\) to service_role/,
    );
    assert.match(
      sql,
      /grant execute on function public\.campaign_segment_sql\(p_segment text\) to service_role/,
    );
    assert.match(sql, /public\.st_estimatedextent\(text, text\)/);
    assert.match(sql, /public\.st_estimatedextent\(text, text, text\)/);
    assert.match(sql, /public\.st_estimatedextent\(text, text, text, boolean\)/);
    assert.match(sql, /revoke execute on function %s from public, anon, authenticated/);
    assert.match(sql, /when insufficient_privilege then/);
    assert.match(sql, /raise notice 'skipped revoke on %: insufficient_privilege: %'/);
    assert.equal(sql.toLowerCase().includes('piroka.app'), false);
    assert.doesNotMatch(sql, /create or replace function public\.nearby_area_messages/i);
  });
});
