/**
 * Help, safety & legal copy — the exact text of design_handoff → Piroka_Help.dc.html.
 * The interactive tabs (Help center, Talk to a person, Account standing, Report content) live in
 * components/help/*; this module holds the FAQ and the five policy documents they render.
 * Contact addresses come from lib/contact.ts.
 */

import { CONTACT_EMAIL } from '@/lib/contact';

export type Section = {
  heading: string;
  body: string;
  /** Optional table rendered where the body carries a [[table]] line (Ambassador ladder). */
  table?: { head: string[]; rows: string[][] };
};
export type Content = {
  title: string;
  meta: string;
  /** Draft legal text for design review — rendered with the "have counsel review" banner. */
  draft: boolean;
  sections: Section[];
};

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Who can see my exact location?',
    a: 'No one, by default. Others see a blurred area — a neighborhood (~0.3 mi) or wider area (~1 mi) — and distances are rounded. Your precise location is shared only inside Meet Mode, only after both people agree, and it switches off when Meet Mode ends.',
  },
  {
    q: 'Why is my location blurred more in some places?',
    a: 'In countries and regions where queer people face legal or social danger, πroka widens your blur to Area, hides photos by default and warns you about fast meetups. You can lower the protection, but we don’t recommend it.',
  },
  {
    q: 'How do albums work?',
    a: 'Your album is private. Unlock it for one person inside a chat, or approve when someone asks. You can lock it again at any time. Free and Anonymous accounts hold 2 photos; paid accounts hold 5.',
  },
  {
    q: 'Are my messages encrypted?',
    a: 'Yes. Chats are end-to-end encrypted, so only you and the person you’re talking to can read them. If you report a chat, you choose which recent messages to attach as evidence.',
  },
  {
    q: 'I was warned or banned. What now?',
    a: 'Every action comes with the reason and the rule it relates to. Serious safety violations can lead to an immediate suspension; everything else starts with a warning. You can appeal any decision from Account standing — a different moderator reviews it.',
  },
  {
    q: 'How do I hide πroka on my phone?',
    a: 'In ME → Privacy, switch the app icon to Calculator, Weather or Notes. Quick exit (press Esc twice or tap the shield) instantly shows a decoy screen.',
  },
  {
    q: 'Is πroka free?',
    a: 'Yes. The map, chat, filters, communities and safety tools are free. πroka Paid is one single price for everyone, US$12.99 a month, and new subscribers get 1 week free. It adds advanced filters, travel mode, Pulse, priority support and 5 album photos. There are no ads on any plan.',
  },
  {
    q: 'How do I download or delete my data?',
    a: 'ME → Privacy → Download my data gives you a file with everything we hold. Delete account removes your profile immediately and your data within 30 days, except what the law requires us to keep.',
  },
];

export const HELP_CONTENT: Record<string, Content> = {
  guidelines: {
    title: 'Community Guidelines',
    meta: 'Updated September 2026',
    draft: false,
    sections: [
      {
        heading: 'Consent first',
        body: 'Ask before sending explicit photos. Stop when someone says no or stops answering. Never share someone’s photos, album or location outside πroka.',
      },
      {
        heading: 'Adults only',
        body: 'Everyone on πroka is 18 or older and has passed an age check. Anything involving a minor is removed immediately and reported to the authorities.',
      },
      {
        heading: 'No hate',
        body: 'No racism, transmisogyny, fatphobia, femmephobia or ableism — including “no fats, no femmes” style filters in your bio. Preferences are fine; putting people down is not.',
      },
      {
        heading: 'Be real',
        body: 'One person, one account. No impersonation, scams, catfishing, selling or spam. Discreet is welcome; fake is not.',
      },
      {
        heading: 'No drugs for sale or arrangement',
        body: 'Don’t buy, sell, offer or arrange drugs on πroka — including coded words, emojis or “party” requests. Profiles and messages that do are removed. Harm-reduction questions are always welcome: see Safety Center → Chemsex & party safety.',
      },
      {
        heading: 'Meet safely',
        body: 'Meet in public first if you’re unsure, use SafeMeet and tell a friend. Pressuring someone to meet, or to share their location, is harassment.',
      },
      {
        heading: 'What happens if you break these rules',
        body: 'First a warning with the reason. Repeated or serious violations lead to temporary or permanent suspension. You can appeal every decision.',
      },
    ],
  },
  terms: {
    title: 'Terms of Service',
    meta: 'Last updated October 24, 2026',
    draft: false,
    sections: [
      {
        heading: 'Eligibility',
        body: 'πroka is an adults-only service. You must be at least 18 years old and legally able to agree to these terms where you live. Minors are prohibited. Do not create an account, use the map, post, or message if you are under 18, and do not post or request anyone under 18. You must pass our age check before using πroka. If we believe an account belongs to a minor, or that content involves a minor, we remove it, close the account, and report child sexual abuse material to the authorities as the law requires. The Community Guidelines, the Privacy Policy, and the Safety Center are part of these terms.',
      },
      {
        heading: 'Your account',
        body: 'You are responsible for your account and for what you post. Keep your login private. You can delete your account at any time from ME → Privacy. One person, one account. Do not share your account or let someone else use it.',
      },
      {
        heading: 'Your content',
        body: 'You keep ownership of the photos, text, and other content you submit. You give πroka a limited, non-exclusive license to host, store, transmit, and display that content only as needed to run the service, and only to the people you choose to show it to. The license ends when you delete the content or your account, except for copies we must keep for a limited time for safety, legal process, or backups. You promise that you have the rights to what you post, that you are the person shown or have consent from everyone shown, and that every person in a sexual image was 18 or older when it was made.',
      },
      {
        heading: 'Prohibited conduct',
        body: 'Do not use πroka to harass, stalk, threaten, or coerce anyone. Do not extort sexual images, money, or anything else (sextortion). Do not share or threaten to share intimate images of someone without their consent (non-consensual intimate imagery, NCII). Do not post, request, or trade child sexual abuse material (CSAM). Do not commit fraud, run a scam, or impersonate someone. Do not use πroka for commercial solicitation or prostitution. We remove this content, close accounts, and report crimes when the law requires it. The Community Guidelines name more rules, including no drugs for sale or arrangement and no hate.',
      },
      {
        heading: 'Paid plans',
        body: 'πroka has one paid plan, the same single price for everyone. It renews at the period you chose until you cancel. You can cancel any time; the plan runs to the end of the paid period. Core features never require payment. Fees are charged by the payment provider shown at checkout, under that provider’s terms.',
      },
      {
        heading: 'Moderation',
        body: 'We may remove content or restrict accounts that break these terms, the Community Guidelines, or the law. We tell you why, and you can appeal from Account standing. A different reviewer looks at an appeal.',
      },
      {
        heading: 'Termination',
        body: 'You may stop using πroka and delete your account at any time. We may suspend or close your account, or remove content, if you break these terms or the law, or to protect someone. Where we can, we tell you the reason. After your account ends, these parts still apply: the license for copies we must keep, the rules on prohibited conduct for what already happened, the disclaimers, the limit on liability, indemnification, and the dispute terms.',
      },
      {
        heading: 'Disclaimer of warranties',
        body: 'πroka is provided as is and as available. To the extent the law allows, we disclaim warranties of merchantability, fitness for a particular purpose, and non-infringement. We do not guarantee that you will meet anyone, that another person is who they say they are, or that the service will be uninterrupted, secure, or error-free. Some places do not allow these disclaimers. There, they apply only as far as the law allows.',
      },
      {
        heading: 'Limitation of liability',
        body: 'πroka connects adults. To the extent the law allows, πroka and its operators are not liable for indirect, incidental, special, consequential, or punitive damages, or for lost profits, data, or goodwill, including for what happens when you meet someone. Our total liability for a claim about the service is limited to the amount you paid us for πroka in the three months before the claim. If you paid nothing, our total liability is limited to the smallest amount the law allows us to set. Some places do not allow these limits. There, they apply only as far as the law allows. We give you tools to block, report, and get help, and we act on reports.',
      },
      {
        heading: 'Indemnification',
        body: 'To the extent the law allows, you will defend and indemnify the operator of πroka, [COMPANY LEGAL NAME AND ADDRESS - COUNSEL TO CONFIRM], and the people who work on the service, against claims by someone else that arise from your content, your use of πroka, or your breaking these terms or the law. You will cooperate with that defense. This does not require you to pay for a claim that exists only because we broke the law.',
      },
      {
        heading: 'Copyright and DMCA',
        body: `We respect copyright. The designated agent for notices is ${CONTACT_EMAIL.dmca}. The agent’s postal address is [COMPANY LEGAL NAME AND ADDRESS - COUNSEL TO CONFIRM]. To ask us to take something down, email a notice that includes: your physical or electronic signature; the copyrighted work you believe was used; the πroka URL or other location of the material, enough for us to find it; your name, address, telephone number, and email; a statement that you believe in good faith that the use is not authorized; and a statement, under penalty of perjury, that the notice is accurate and that you are the owner or are authorized to act for the owner. If the notice is complete enough, we remove or disable access to the material. If we remove your content, we may tell you and you may send a counter-notice to the same address. A counter-notice must include your signature, identification of what was removed and where it appeared, a statement under penalty of perjury that you believe the removal was a mistake or misidentification, your name and contact information, and a statement that you consent to the jurisdiction of the federal court for the judicial district where you live (or, if you live outside the United States, for any judicial district where the operator may be found) and that you will accept service of process from the person who sent the notice. We may restore the material after the time the law allows, unless the person who sent the notice tells us they have filed a court action. We close accounts of repeat infringers in appropriate circumstances.`,
      },
      {
        heading: 'Disputes',
        body: `Try informal resolution first. Email ${CONTACT_EMAIL.legal} with a short description of the dispute and your account email, and give us 30 days after we receive it before you start a formal claim. If we do not resolve it in that time, you and πroka agree to individual arbitration before a neutral arbitrator, except for the small-claims carve-out in this section. The class-action waiver means there is no class action, class arbitration, or other representative action. Either of us may still bring an individual claim in small-claims court instead of arbitration, if the claim qualifies. You may opt out of arbitration during a 30-day opt-out window after you first accept these terms, by emailing ${CONTACT_EMAIL.legal} with the subject “Arbitration opt-out”, your name, and the email on your account. Opting out does not change any other part of these terms. Nothing here takes away a right the law does not let you waive. This dispute section is draft text pending counsel review. Counsel must confirm the arbitration administrator, the rules, and the opt-out window before it is treated as final.`,
      },
      {
        heading: 'Governing law',
        body: 'These terms are governed by the laws of [GOVERNING STATE - COUNSEL TO CONFIRM], without regard to conflict-of-law rules, except where the law where you live does not allow that choice. Venue for a dispute that is not in arbitration and is not in small-claims court is the state or federal courts located in [GOVERNING STATE - COUNSEL TO CONFIRM], except where the law gives you the right to sue somewhere else. The placeholder is not a chosen state. Counsel must confirm the governing state and the venue before this section is treated as final.',
      },
      {
        heading: 'Changes to these terms',
        body: 'We may change these terms. The date under the title is the Last updated date. When we make a material change, we update that date and, when the law or the change requires it, we ask you to accept the new terms before you continue. If you keep using πroka after the new terms apply, you accept them. If you do not agree, stop using πroka and delete your account. A change to the dispute section applies only as the law allows, and not to a dispute we were already on notice of, except where the law says otherwise.',
      },
      {
        heading: 'Contact',
        body: `The operator of πroka is [COMPANY LEGAL NAME AND ADDRESS - COUNSEL TO CONFIRM]. That name and address are not filled in yet; counsel must confirm them. Terms questions: ${CONTACT_EMAIL.legal}. Copyright notices: ${CONTACT_EMAIL.dmca}. Safety: ${CONTACT_EMAIL.safety}. Privacy: ${CONTACT_EMAIL.privacy}. Support: ${CONTACT_EMAIL.support}.`,
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    meta: 'Effective September 2026',
    draft: false,
    sections: [
      {
        heading: 'What we collect',
        body: 'Your profile details, photos, approximate location while you use the app, messages (end-to-end encrypted — we can’t read them), and basic device and payment data.',
      },
      {
        heading: 'What we never do',
        body: 'We don’t sell your data. We don’t share your HIV status, sexuality or location with advertisers — there are no ads. We don’t share data with data brokers.',
      },
      {
        heading: 'Location',
        body: 'We store your location at reduced precision and delete location history after 24 hours. Others only see an approximate area unless you both turn on Meet Mode.',
      },
      {
        heading: 'Age verification',
        body: 'Your face check runs on your device. We keep only the result (18+ yes/no), never the image.',
      },
      {
        heading: 'Abuse reports',
        body: 'When you report someone or submit the public removal form, we store what you send us together with the IP address the report came from. We use it only to keep people safe — to spot repeat or abusive reports — it is visible only to our moderators, and it is deleted when the report is closed.',
      },
      {
        heading: 'Your rights',
        body: 'Download everything we hold, correct it, or delete it from ME → Privacy. We follow GDPR, LGPD and US state privacy laws.',
      },
      { heading: 'Contact', body: CONTACT_EMAIL.privacy },
    ],
  },
  'ambassador-terms': {
    title: 'Ambassador Terms & Rules',
    meta: 'Version 1.1 — December 19, 2026',
    draft: false,
    sections: [
      {
        heading: 'Introduction',
        body: `Operated by X RankFlow Media Group LLC. Questions: support@pirokaapp.com

These terms govern the Piroka Ambassador Program. They sit under Piroka's Terms of Use and Privacy Policy. If anything here conflicts with those documents, the Terms of Use and Privacy Policy win.`,
      },
      {
        heading: '1. What the program is',
        body: `Piroka is an adults-only (18+) social discovery app, launching city by city. The Ambassador Program is how the first members of each city help test the app and keep it honest before and during that city's opening.

Founding ambassadors come from the waitlist itself. The people who signed up early for a city are its first ambassadors. There is no separate public application round for founding ambassadors.

This is a closed beta testing program. It is not a public launch, and being an ambassador does not mean your city has opened. A city opens when its founding list reaches 300 verified profiles.

The heart of the program is safety. Piroka is built around verified profiles, active moderation, and a community that watches together. Ambassadors are the community part of that. The program promises a process (verification, fast reporting, answered reports), never absolute safety, and ambassadors must never promise absolute safety either.`,
      },
      {
        heading: '2. Eligibility',
        body: `To be an **active** ambassador, you must meet all four of these:

1. Be 18 years of age or older.
2. Be on the Piroka founding waitlist for your city.
3. Have a registered Piroka account. Anonymous use does not count.
4. Have completed Piroka's ID verification (Didit) successfully on that account.

**Test access alone does not make you an active ambassador.** You may receive test access as a waitlist signup before your verification is complete. Your ambassador status, your badge, and your access to the priority report channel activate only after your ID verification is completed and your activation is confirmed by the Piroka team.

Ambassador status is personal. It belongs to the verified person on the account, and it cannot be lent, transferred, or sold.`,
      },
      {
        heading: '3. What an ambassador does',
        body: `As an active ambassador, you agree to:

- **Test your city.** Use the beta like a real user: the map, your profile, chat, and the safety features. Follow the test scripts and checklists we send (for example: enter anonymously first, run the age check, build your profile, test what anonymous visitors can and cannot do).
- **Report bugs.** Tell us what breaks, what is slow, and what is confusing, with enough detail for us to reproduce it.
- **Flag fake and scam profiles.** When you see a profile that looks fake, uses stolen photos, asks for money, or follows a scam pattern you recognize, report it through the priority channel and add the context only a local would know.
- **Give direct feedback** on verification and moderation: what works, what gets in the way, and what scams in your city actually look like right now.
- **Share your personal referral link and the referral copy we provide**, following the referral rules in Section 5.`,
      },
      {
        heading: '4. What an ambassador is not',
        body: `- **You are not a moderator.** You never decide anything about another user, and you never ban, suspend, warn, or discipline anyone. You report and give context. Piroka's moderation team reviews and acts.
- **Reports are always private.** You must never publicly expose a user you reported: no posts, no stories, no group chats, no screenshots naming them, no warnings to other users identifying them.
- **You have no access to other users' private data** beyond what the app normally shows you, and no access to moderation tools, queues, or internal systems.
- You do not speak for Piroka. Section 7 covers this in full.`,
      },
      {
        heading: '5. Referral rules',
        body: `Your personal referral link is the only referral tool you may use.

- **Personal link only.** Share your own link and the referral copy provided in the app. Do not use anyone else's link, and do not alter the link or the copy to change what it promises.
- **No spam.** No mass unsolicited messages, no posting your link where the venue or community does not allow promotion, and no automated sending of any kind.
- **No fake signups.** Referrals must be real people who sign up themselves, with their own information and their own consent.
- **No self-referral.** You cannot refer yourself, a second account of yours, or accounts you control.
- **No bots, no bought lists.** No automated traffic, no purchased contact lists, no paid signup services, and no paying people to sign up.
- **No misleading claims.** Do not promise anything Piroka has not published: no invented user counts, no launch dates we have not announced, no features that are not live, and no claim that Piroka is completely safe.

**The ladder.** Confirmed referrals (real signups through your link, from people not already on the list) count toward the founding ladder:

[[table]]

**The founding offer.** Everyone who joins the founding list before their city opens receives 2 months free when the city opens, with no card required. After those 2 months, the single price applies, the same price as everyone. This includes the people you refer.

The ladder rewards above are access benefits only. They have no cash value and cannot be transferred or sold. Separately, an ambassador whose confirmed referrals reach 10 earns a one time US$25 Amazon gift card, released after the fraud review in this section. The gift card is a promotional thank you for reaching the milestone. It is not pay per signup, and each ambassador can earn it once.

**Fraud.** Fake, duplicate, or self-referrals do not count. Piroka may, after review, remove fraudulent referrals, correct your counts, and remove you from the Ambassador Program. A count corrected for fraud is final once the moderation team has reviewed it.`,
        table: {
          head: ['Confirmed referrals', 'Reward'],
          rows: [
            ['1', 'Behind-the-scenes updates'],
            ['3', 'Early beta window'],
            ['5', 'Founder onboarding'],
            ['10', 'Founding member status'],
          ],
        },
      },
      {
        heading: '6. Benefits',
        body: `Active ambassadors receive access, never money, apart from the one time gift card reward described in Section 5:

- The **ambassador/founding badge** on your profile.
- The **priority report channel**: your reports go into a separate queue, ahead of ordinary reports, and every ambassador report gets an answer from the moderation team.
- **Early access** to new cities and to safety features in testing.
- **The paid plan extended while you stay active** in the program, on top of the founding offer of 2 months free, no card.

This program creates no employment, no contractor relationship, no salary, no wages, no commission, and no equity. You are a volunteer beta tester and community member, and nothing in these terms makes you an employee, agent, or representative of X RankFlow Media Group LLC.`,
      },
      {
        heading: '7. Conduct',
        body: `- **Honest reports only.** Report what you genuinely saw. Do not fabricate reports, exaggerate evidence, or edit screenshots to mislead.
- **No harassment.** Do not use the program, the priority channel, or your badge to target, follow, threaten, or pressure any user.
- **No false reports or persecution.** Filing reports to settle a personal score, or reporting a person repeatedly without new evidence, is abuse of the channel.
- **No sharing other users' private data.** Anything you learn about another user through the app stays in the app and in your private reports to us. Nowhere else.
- **No public representation.** You may not present yourself as speaking for Piroka, give interviews or talk to press on Piroka's behalf, or make public announcements about Piroka, unless the Piroka team asks you to in writing first. Saying you are a founding ambassador and sharing your referral link is fine.
- **No public claims.** Do not publish user counts, signup numbers, launch dates, or verification statistics for Piroka. If it is not in an official Piroka post, it is not yours to announce.
- Follow Piroka's Terms of Use and Community Guidelines at all times. Breaking them breaks these terms too.`,
      },
      {
        heading: '8. Privacy and safety',
        body: `- The app's location privacy rules apply to you in full. Piroka displaces every public location point by a safety margin, and you must not try to defeat that: no working out or publishing another user's real location, home, or workplace.
- **Never screenshot-and-share other profiles.** Do not capture another user's photos or profile and post or send them outside the app. The one exception is a screenshot attached to a private report to the moderation team, which stays inside that report.
- **Confidentiality runs both ways.** We keep your reports private and never identify you as the reporter to the user you reported. You keep our beta communications, test scripts, and unreleased feature details private until they are public.
- If someone threatens you, pressures you, or offers you money or favors connected to the program or to a report, stop and tell us at support@pirokaapp.com.`,
      },
      {
        heading: '9. Activity and removal',
        body: `- **Monthly review.** The program starts small: 3 to 5 ambassadors per city. We review activity monthly. Ambassadors who stay active keep their place. Ambassadors who have no program activity in a review month (no testing, no reports, no referral activity, no reply to our check-in) are treated as inactive, and inactive ambassadors free the slot for the next person on the city's list.
- **Removal for abuse.** Abuse of the priority channel, false reports, harassment, fraud under Section 5, or breaking Section 7 or 8 means removal from the program, and we may also act on your Piroka account under the Terms of Use.
- **We can change or end the program.** Piroka may change these terms, pause the program, or end it, following the notice rule in Section 10.
- **You can leave anytime.** Write to support@pirokaapp.com and you are out, with no penalty. Leaving the program does not delete your Piroka account or your founding waitlist place unless you ask us to remove those too.
- When your ambassador status ends, for any reason, the badge, the priority channel, and the extended paid plan under Section 6 end with it. Benefits you already earned on the founding ladder (Section 5) are not taken back, except where they were obtained by fraud.`,
      },
      {
        heading: '10. Acceptance and changes',
        body: `- **How you accept.** You accepted these terms when you signed up on the founding waitlist. The signup form carried the agreement text and the ambassador option, and signing up with that option marked is the acceptance. No reply, click, or separate yes is needed or asked for. Your ambassador status activates under Section 2 once your ID verification is complete.
- **Version.** This is Version 1.1, dated December 19, 2026. Version 1.1 corrects this section: acceptance is the waitlist signup itself.
- **Changes.** If we change these terms in a way that matters, we will email the new version to active ambassadors before it takes effect. Continuing in the program after a change takes effect means you accept the new terms. If you do not accept, you may leave under Section 9, with no penalty.
- **Contact.** Anything about these terms or the program: support@pirokaapp.com.`,
      },
    ],
  },
  safety: {
    title: 'Safety Center',
    meta: 'Tools and advice',
    draft: false,
    sections: [
      {
        heading: 'Before you meet',
        body: 'Check trust signals — human, photo and phone verification. Video chat first if you’re unsure. Meet somewhere public the first time.',
      },
      {
        heading: 'SafeMeet',
        body: 'Meet Mode starts a check-in timer and can share your plan and live location with a trusted contact for a set time. If you don’t check in, we remind you, then alert your contact.',
      },
      {
        heading: 'If something goes wrong',
        body: 'Block and report in one tap from the chat or profile. Evidence is kept for moderators. For emergencies, call local emergency services first.',
      },
      {
        heading: 'Chemsex & party safety',
        body: 'Never use alone: set a SafeMeet check-in or call the Never Use Alone hotline (1-800-484-3731). Don’t mix GHB/GBL with alcohol, space doses with a timer, and test for fentanyl. In an overdose call 911, use the recovery position and give naloxone if opioids could be involved. Someone who can’t say no can’t consent. PEP works best within 72 hours. Free, confidential help: SAMHSA 1-800-662-4357 or 988.',
      },
      {
        heading: 'In higher-risk regions',
        body: 'Location widens automatically, photos are hidden by default and meetups arranged very quickly are flagged. Be wary of people who push to meet within minutes.',
      },
    ],
  },
  '2257': {
    title: '18 U.S.C. § 2257 Statement',
    meta: 'Record-keeping compliance',
    draft: false,
    sections: [
      {
        heading: 'Exemption',
        body: 'πroka does not produce sexually explicit content. All content is created by users, who are verified as 18 or older before they can post.',
      },
      {
        heading: 'User-generated content',
        body: 'Users confirm they are the person shown, or have consent from everyone shown and that everyone shown was 18 or older at the time the image was created.',
      },
      {
        heading: 'Custodian of records',
        body: `πroka, Inc. · Compliance Officer · [COMPANY LEGAL NAME AND ADDRESS - COUNSEL TO CONFIRM] · ${CONTACT_EMAIL.compliance}`,
      },
    ],
  },
};
