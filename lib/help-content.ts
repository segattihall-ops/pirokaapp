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
        body: 'Everyone on πroka enters through the age gate, where they give their date of birth, confirm they are 18 or older, and pass a human check. Some features ask for ID verification on top of that before they open. Anything involving a minor is removed immediately and reported to the authorities.',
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
    meta: 'Last updated December 20, 2026',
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
        body: 'Subscriptions are not open yet, and there is no checkout in πroka today. The terms in this section describe the paid plan and apply when subscriptions open. When subscriptions open, πroka has one paid plan at a single price for everyone: 1 week free, then US$7.99 per week, US$12.99 per month, US$29.99 for 3 months, or US$49.99 for 6 months. Founding members receive 2 months free, then the same single price applies. The plan renews at the period you chose until you cancel. You can cancel any time; the plan runs to the end of the paid period. Core features never require payment. Fees are charged by the payment provider shown at checkout, under that provider’s terms.',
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
        body: 'To the extent the law allows, you will defend and indemnify the operator of πroka, X RankFlow Media Group LLC, 3839 McKinney Ave Ste 155, Dallas TX 75204, and the people who work on the service, against claims by someone else that arise from your content, your use of πroka, or your breaking these terms or the law. You will cooperate with that defense. This does not require you to pay for a claim that exists only because we broke the law.',
      },
      {
        heading: 'Copyright and DMCA',
        body: `We respect copyright. The designated agent for notices is ${CONTACT_EMAIL.legal}. The agent’s postal address is X RankFlow Media Group LLC, 3839 McKinney Ave Ste 155, Dallas TX 75204. To ask us to take something down, email a notice that includes: your physical or electronic signature; the copyrighted work you believe was used; the πroka URL or other location of the material, enough for us to find it; your name, address, telephone number, and email; a statement that you believe in good faith that the use is not authorized; and a statement, under penalty of perjury, that the notice is accurate and that you are the owner or are authorized to act for the owner. If the notice is complete enough, we remove or disable access to the material. If we remove your content, we may tell you and you may send a counter-notice to the same address. A counter-notice must include your signature, identification of what was removed and where it appeared, a statement under penalty of perjury that you believe the removal was a mistake or misidentification, your name and contact information, and a statement that you consent to the jurisdiction of the federal court for the judicial district where you live (or, if you live outside the United States, for any judicial district where the operator may be found) and that you will accept service of process from the person who sent the notice. We may restore the material after the time the law allows, unless the person who sent the notice tells us they have filed a court action. We close accounts of repeat infringers in appropriate circumstances.`,
      },
      {
        heading: 'Disputes',
        body: `Try informal resolution first. Email ${CONTACT_EMAIL.legal} with a short description of the dispute and your account email, and give us 30 days after we receive it before you start a formal claim. If we do not resolve it in that time, you and πroka agree to individual arbitration before a neutral arbitrator, except for the small-claims carve-out in this section. The class-action waiver means there is no class action, class arbitration, or other representative action. Either of us may still bring an individual claim in small-claims court instead of arbitration, if the claim qualifies. You may opt out of arbitration during a 30-day opt-out window after you first accept these terms, by emailing ${CONTACT_EMAIL.legal} with the subject “Arbitration opt-out”, your name, and the email on your account. Opting out does not change any other part of these terms. Nothing here takes away a right the law does not let you waive.`,
      },
      {
        heading: 'Governing law',
        body: 'These terms are governed by the laws of the State of Texas, without regard to conflict of law rules, except where the law where you live does not allow that choice. Venue for a dispute that is not in arbitration and is not in small claims court is the state or federal courts located in Dallas, Texas, except where the law gives you the right to sue somewhere else.',
      },
      {
        heading: 'Changes to these terms',
        body: 'We may change these terms. The date under the title is the Last updated date. When we make a material change, we update that date and, when the law or the change requires it, we ask you to accept the new terms before you continue. If you keep using πroka after the new terms apply, you accept them. If you do not agree, stop using πroka and delete your account. A change to the dispute section applies only as the law allows, and not to a dispute we were already on notice of, except where the law says otherwise.',
      },
      {
        heading: 'Contact',
        body: `The operator of πroka is X RankFlow Media Group LLC, 3839 McKinney Ave Ste 155, Dallas TX 75204. Terms questions: ${CONTACT_EMAIL.legal}. Copyright notices: ${CONTACT_EMAIL.legal}. Safety: ${CONTACT_EMAIL.safety}. Privacy: ${CONTACT_EMAIL.privacy}. Support: ${CONTACT_EMAIL.support}.`,
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    meta: 'Effective September 2026',
    draft: false,
    sections: [
      {
        heading: 'Who operates πroka',
        body: 'πroka is operated by X RankFlow Media Group LLC, 3839 McKinney Ave Ste 155, Dallas TX 75204, United States. In this policy, "we" means X RankFlow Media Group LLC. We are the operator responsible for the personal data described here.',
      },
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
        body: 'We keep one current location for your account, not a history of where you have been. Your position is stored on our servers, and the point other members see is displaced by a safety margin, so others see an approximate area. A location point stops appearing on the map 24 hours after it was captured. Your stored location is deleted automatically 24 hours after you publish it. You can also remove it anytime, and publishing a new one replaces it. Others only see an approximate area unless you both turn on Meet Mode.',
      },
      {
        heading: 'Age verification',
        body: 'ID verification is run by Didit, our verification provider, on Didit’s own pages. Didit receives your selfie and, when the check needs it, your ID document and face data, and performs the check. We receive and keep only the result and the method used. We never receive or store your document or selfie images.',
      },
      {
        heading: 'Abuse reports',
        body: 'When you report someone or submit the public removal form, we store what you send us together with the IP address the report came from. We use it only to keep people safe — to spot repeat or abusive reports — it is visible only to our moderators, and it is deleted when the report is closed.',
      },
      {
        heading: 'Your rights',
        body: 'Download everything we hold, correct it, or delete it from ME → Privacy. We follow GDPR, LGPD and US state privacy laws.',
      },
      {
        heading: 'Contact',
        body: `Privacy questions and requests: ${CONTACT_EMAIL.privacy}. The operator is X RankFlow Media Group LLC, 3839 McKinney Ave Ste 155, Dallas TX 75204.`,
      },
    ],
  },
  'age-verification': {
    title: 'Age Verification Policy',
    meta: 'Last updated December 22, 2026',
    draft: false,
    sections: [
      {
        heading: 'Adults only',
        body: 'πroka is a service for adults, operated by X RankFlow Media Group LLC. You must be 18 or older to enter πroka, to create an account, and to use any part of the service. If we believe an account belongs to a minor, or that content involves a minor, we remove the content, close the account, and report child sexual abuse material to the authorities as the law requires.',
      },
      {
        heading: 'The entry gate',
        body: 'Before you can see the map or use the service, you pass the entry gate. At the gate you give your date of birth, you confirm that you are 18 or older, and you complete a human check that confirms a real person is entering. If the date of birth you give makes you under 18, the gate does not let you in.',
      },
      {
        heading: 'ID verification',
        body: 'Some features require ID verification on top of the entry gate. ID verification is required before you can post explicit photos, before you can use the health card, and before you can use the filter that shows only members who have completed ID verification. Ambassador activation also requires ID verification. Until your ID verification passes, the features that require it stay locked.',
      },
      {
        heading: 'How ID verification works',
        body: 'ID verification is run by Didit, our verification provider. When a feature asks for it, we send you to a check hosted by Didit. The standard check starts with a selfie age estimation. When the result is close to the threshold or unclear, the same session asks for an ID document and a face match. We receive and keep only the result and the method used. We never receive or store your document or selfie images.',
      },
      {
        heading: 'Pending and failed checks',
        body: 'A check can come back pending or not approved. While a check is pending, and when a check is not approved, the features that require ID verification stay locked. You can start a new check from the same place in the app. If a report suggests that a member may be under 18, we can require that member to complete the ID document check before they continue using the service.',
      },
      {
        heading: 'Contact',
        body: `πroka is operated by X RankFlow Media Group LLC, 3839 McKinney Ave Ste 155, Dallas TX 75204. Questions about age verification: ${CONTACT_EMAIL.support}. Legal questions: ${CONTACT_EMAIL.legal}.`,
      },
    ],
  },
  'ambassador-terms': {
    title: 'Ambassador Terms & Rules',
    meta: 'Version 1.3 — December 23, 2026',
    draft: false,
    sections: [
      {
        heading: 'Introduction',
        body: `Operated by X RankFlow Media Group LLC. Questions: ambassadors@pirokaapp.com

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
- **Version.** This is Version 1.3, dated December 23, 2026. Version 1.3 points all ambassador contact to ambassadors@pirokaapp.com. Version 1.2 updates the founding offer and the paid plan wording to the single price for everyone. Version 1.1 corrected this section: acceptance is the waitlist signup itself.
- **Changes.** If we change these terms in a way that matters, we will email the new version to active ambassadors before it takes effect. Continuing in the program after a change takes effect means you accept the new terms. If you do not accept, you may leave under Section 9, with no penalty.
- **Contact.** Anything about these terms or the program: ambassadors@pirokaapp.com.`,
      },
      {
        heading: '11. Contact and the ambassador kit',
        body: `**One address for everything ambassador related.** From December 22, 2026, anything about the Ambassador Program (questions, changes, problems, requests) goes to ambassadors@pirokaapp.com. That inbox is where the team tracks the program.

**The ambassador tee.** While your ambassador application or role is live, you can request the official Piroka tee, free, from the ambassador form in the app (Me, then the Ambassador card). The form asks for your full name, your t-shirt size, and your mailing address, with an optional phone for the carrier. Your request stays editable in the app until it ships, and every request is also notified to ambassadors@pirokaapp.com for tracking. Nothing is ordered or shipped automatically: the team prepares each shipment by hand.

**Your Ambassador picture.** The same form carries an optional photo. If you add one, the app turns it into your branded Piroka Ambassador picture, which you can download for your socials or set as your profile photo in the app through the normal photo certification. Adding the photo is always optional, and nothing is published anywhere automatically.`,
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
        body: 'Check the trust signals on a profile: the human check, photo verification and the email verification badge. Video chat first if you’re unsure. Meet somewhere public the first time.',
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
        body: 'πroka does not produce sexually explicit content. All content is created by users. Every user enters through the age gate and confirms they are 18 or older before they can post, and the features that require ID verification stay locked until that verification passes.',
      },
      {
        heading: 'User-generated content',
        body: 'Users confirm they are the person shown, or have consent from everyone shown and that everyone shown was 18 or older at the time the image was created.',
      },
      {
        heading: 'Custodian of records',
        body: `X RankFlow Media Group LLC · Compliance Officer · 3839 McKinney Ave Ste 155, Dallas TX 75204 · ${CONTACT_EMAIL.compliance}`,
      },
    ],
  },
  'california-privacy': {
    title: "California Privacy Notice",
    meta: "Last updated December 15, 2026",
    draft: false,
    sections: [
      {
        heading: "About this document",
        body: `This notice supplements the πroka Privacy Policy. It applies only to people who live in California. It explains the personal information πroka collects, why πroka collects it, how long πroka keeps it, and the rights California law gives you. πroka is operated by X RankFlow Media Group LLC. When this notice says we, us, or our, it means X RankFlow Media Group LLC. When it says you, it means a California resident who uses the πroka website or waitlist.`,
      },
      {
        heading: "1. Information we collect",
        body: `We collect the categories below. We collect them directly from you, from your device, and from the services that help us run the site. Identifiers. Your name, email address, and account and device identifiers. Commercial information. Your paid plan status and payment status. We do not collect or store full card numbers. Internet activity. Pages you visit, how you use the site, and the city and map features you view. Geolocation. Your approximate location, such as your city. We do not collect your exact location unless you choose to share it. Inferences. Readiness and waitlist information we derive from the information above, such as your city and your place in line. Sensitive information. Where verification applies, a verification photo and identity information you choose to provide. We use this only to verify age and identity, and we do not use it for any other purpose.`,
      },
      {
        heading: "2. Why we collect it",
        body: `We collect this information to run the waitlist, to show city readiness, to verify age and identity, to prevent fraud and abuse, to answer your requests, to improve the site, and to meet our legal duties. We do not sell personal information, and we do not share personal information for cross context behavioral advertising.`,
      },
      {
        heading: "3. How long we keep it",
        body: `We keep personal information only as long as we need it for the purposes above. Waitlist information is kept while the waitlist is active and for a limited period after launch so we can open your city and answer questions about your place in line. Verification information is kept only as long as needed to complete verification and to meet our legal duties. Reports and enforcement records are kept for up to three years. After that, we delete personal information or make it anonymous, except where the law requires us to keep it longer.`,
      },
      {
        heading: "4. Your California rights",
        body: `If you live in California, you have the following rights. Right to know. You may ask what personal information we collect, the categories and sources of that information, why we collect it, and who we share it with. Right to delete. You may ask us to delete personal information we collected from you, subject to exceptions the law allows. Right to correct. You may ask us to correct personal information that is not accurate. Right to opt out of sale or sharing. We do not sell personal information and we do not share it for cross context behavioral advertising, so there is nothing to opt out of. If that changes, we will add a clear way to opt out. Right to limit use of sensitive information. We use sensitive information only to verify age and identity and to provide the service you asked for. You may ask us to limit any other use. Right to be free from discrimination. We will not treat you differently because you exercised a right under California law.`,
      },
      {
        heading: "5. How to make a request",
        body: `Send your request to support@pirokaapp.com and tell us that you are making a California privacy request. Include your name, the email address you used on the waitlist, and what you would like us to do. We will need to verify that the request comes from you, or from a person you have authorized in writing to act for you. If you use an authorized agent, we may ask for proof that you gave that person permission. We will respond promptly and within the time California law allows. If we need more time, we will tell you why.`,
      },
      {
        heading: "6. Questions",
        body: `If you have a question about this notice, write to support@pirokaapp.com. This notice is part of the πroka Privacy Policy. The Privacy Policy explains in more detail what we collect, how we use it, and how we protect it. If this notice and the Privacy Policy disagree about a California right, this notice controls for California residents.`,
      },
    ],
  },
  'cookies': {
    title: "Cookie Use Policy",
    meta: "Last updated December 20, 2026",
    draft: false,
    sections: [
      {
        heading: "About this document",
        body: `This policy explains the cookies and similar technologies πroka uses on its website and in its app, what they do, and how you can control them. It sits beside the Privacy Policy. πroka is operated by X RankFlow Media Group LLC.`,
      },
      {
        heading: "1. What cookies are",
        body: `Cookies are small files that a website places on your device. They help a website remember you, remember your choices, and understand how people use the site. πroka also uses similar technologies, such as local storage and pixels, which work in a similar way.`,
      },
      {
        heading: "2. Cookies \u03c0roka uses",
        body: `πroka uses the following types of cookies. Strictly necessary cookies. These cookies are needed for the site to work. They remember your waitlist choices, keep the site secure, and help pages load correctly. You cannot turn these cookies off in your browser without breaking parts of the site. Preferences cookies. These cookies remember your choices, such as your city and your language, so you do not have to choose them again. Analytics and performance cookies. πroka measures how people use the app with its own first party analytics. Events are recorded on our own servers in our own database, and this measurement does not place third party analytics cookies on your device. When we turn it on, our servers may mirror the same events to PostHog so we can read them there. That mirroring happens between servers and sets no cookie on your device. Advertising and marketing cookies. πroka does not use advertising cookies, and no advertiser or ad network places cookies through πroka.`,
      },
      {
        heading: "3. How long cookies last",
        body: `Some cookies last only while you are on the site, and are deleted when you close your browser. Others stay on your device for a set period, so the site can remember you next time. You can see how long a cookie lasts in your browser settings.`,
      },
      {
        heading: "4. How to control cookies",
        body: `You can control cookies in your browser settings. Most browsers let you block cookies, delete cookies, or ask you before a cookie is placed. If you block cookies, some parts of πroka may not work as well.`,
      },
      {
        heading: "5. Changes to this policy",
        body: `We may update this policy as πroka grows and as the cookies we use change. The current version will always be the version on this page. If you have a question about cookies, write to support@pirokaapp.com.

This policy is working text. We may update it as πroka grows, and the current version will always be the version on this page.`,
      },
    ],
  },
  'copyright': {
    title: "Copyright Policy",
    meta: "Last updated December 15, 2026",
    draft: false,
    sections: [
      {
        heading: "About this document",
        body: `πroka respects copyright. This policy explains how to report copyright infringement on πroka, how πroka handles a report, and what happens if you post content that infringes someone else’s copyright. It sits beside the Terms of Use. πroka is operated by X RankFlow Media Group LLC.`,
      },
      {
        heading: "1. Do not post content you do not have the right to post",
        body: `Post only content you created, content you have permission to post, or content the law allows you to post. Do not post photos, videos, text, music, or other work that belongs to someone else unless you have their permission. If you post content that infringes copyright, you are responsible for it, and we may remove it.`,
      },
      {
        heading: "2. How to report infringement",
        body: `If you believe content on πroka infringes your copyright, send a notice to legal@pirokaapp.com. Your notice must include the following. Your name, address, email address, and phone number, so we can contact you. A description of the copyrighted work you believe has been infringed, or a list of the works if more than one is involved. A link to the content on πroka that you believe infringes your work, or enough detail for us to find it. A statement that you believe in good faith that the use of the work is not authorized by the copyright owner, its agent, or the law. A statement, under penalty of perjury, that the information in your notice is accurate and that you are the copyright owner or are authorized to act for the owner. Your physical or electronic signature. We may ask for more information if your notice is not complete. A notice that does not include the information above may not be acted on.`,
      },
      {
        heading: "3. What we do with a notice",
        body: `We review notices promptly. If a notice is complete and appears valid, we will remove or disable access to the content named in the notice. We may also tell the member who posted the content that it was removed because of a copyright report. We keep a record of the notice and of what we removed.`,
      },
      {
        heading: "4. Counter notice",
        body: `If your content was removed because of a copyright notice and you believe it was removed by mistake, or that you had the right to post it, you may send a counter notice to legal@pirokaapp.com. Your counter notice must include the following. Your name, address, email address, and phone number. A link to the content that was removed, or enough detail for us to find it. A statement, under penalty of perjury, that you believe in good faith that the content was removed by mistake or because of a misidentification. A statement that you consent to the jurisdiction of the federal court in the district where you live, or, if you live outside the United States, in the district where πroka is based, and that you will accept service of process from the person who sent the original notice. Your physical or electronic signature. If we receive a valid counter notice, we may restore the content after 10 business days, unless the person who sent the original notice tells us that they have filed a court action to stop the infringement.`,
      },
      {
        heading: "5. Repeat infringers",
        body: `Members who repeatedly post content that infringes copyright may have their accounts suspended or removed. We decide what counts as repeat infringement based on the number of valid notices, the seriousness of the infringement, and the member’s history.`,
      },
      {
        heading: "6. Questions",
        body: `If you have a question about this policy, write to legal@pirokaapp.com. For other legal notices, write to the same address and tell us what the notice concerns.

This policy is working text. We may update it as πroka grows, and the current version will always be the version on this page.`,
      },
    ],
  },
  'acceptable-use': {
    title: "Acceptable Use Policy",
    meta: "Last updated December 15, 2026",
    draft: false,
    sections: [
      {
        heading: "About this document",
        body: `This policy explains what you may and may not do on πroka. It applies to the website, the waitlist, and the app. It sits beside the Terms of Use and the Community Guidelines. If this policy and the Terms disagree, the Terms control. πroka is operated by X RankFlow Media Group LLC.`,
      },
      {
        heading: "1. Use \u03c0roka only as intended",
        body: `Use πroka to join the waitlist, to learn about launch cities, and, when the app opens, to meet and talk with other adult members. Do not use πroka for any unlawful purpose. Do not use πroka to harass, threaten, or deceive anyone, or to post or send content that breaks the Community Guidelines.`,
      },
      {
        heading: "2. One account per person",
        body: `Create only one account for yourself. Do not create accounts for other people, and do not create extra accounts to get around a suspension, a ban, or a waitlist limit. Do not share your account, your password, or any verification code. Tell us at once if you think someone else has used your account.`,
      },
      {
        heading: "3. No scraping, automation, or bulk collection",
        body: `Do not collect information from πroka in bulk. Do not scrape, crawl, or harvest profiles, photos, messages, or waitlist data. Do not use bots, scripts, or automated tools to access, search, or interact with πroka. Do not use automated tools to create accounts, to send messages, or to join the waitlist. Do not test, probe, or scan πroka for security weaknesses without our written permission.`,
      },
      {
        heading: "4. Do not interfere with the service",
        body: `Do not try to break, overload, or disrupt πroka. Do not send viruses or other harmful code. Do not try to access parts of πroka that are not open to you, and do not try to get around any technical limit, filter, or security measure. Do not reverse engineer, copy, or resell πroka, and do not use πroka content for any commercial purpose without our written permission.`,
      },
      {
        heading: "5. Keep content lawful and honest",
        body: `Do not post or send content that is unlawful, false, or misleading. Do not post content that belongs to someone else without permission. Do not post spam, advertising, or commercial solicitations unless we have agreed to them in writing. Do not use πroka to promote another service in a way that misleads members or interferes with πroka.`,
      },
      {
        heading: "6. Respect other members and the law",
        body: `Do not use πroka to buy, sell, or promote illegal goods or services. Do not use πroka to arrange any unlawful act. Follow the law in your state and country, and follow the rules in the Terms of Use and the Community Guidelines.`,
      },
      {
        heading: "7. What happens if you break this policy",
        body: `If you break this policy, we may warn you, remove content, limit what you can do on πroka, suspend your account, or remove your account. We may also report unlawful activity to the police where the law requires it. Repeated or serious breaches may lead to permanent removal.`,
      },
      {
        heading: "8. Report misuse",
        body: `If you see misuse of πroka, report it in the app or write to support@pirokaapp.com. Include a link or a clear description of what happened. We review reports promptly and we do not share your identity with the person you reported.

This policy is working text. We may update it as πroka grows, and the current version will always be the version on this page.`,
      },
    ],
  },
  'take-it-down': {
    title: "Take It Down Policy",
    meta: "Last updated December 15, 2026",
    draft: false,
    sections: [
      {
        heading: "About this document",
        body: `If an intimate image or video of you has been shared on πroka without your consent, you can ask us to take it down. This policy explains how to make a request, what we do with it, and how we protect your privacy. πroka is operated by X RankFlow Media Group LLC.`,
      },
      {
        heading: "1. What this policy covers",
        body: `This policy covers intimate images and videos that show you, or that you appear in, and that were shared on πroka without your consent. It also covers other content that shows you without your consent, where the content is private or intimate in nature. You do not need to be a member of πroka to make a request. You can make a request for yourself, or for a person you are authorized to act for, such as a parent or guardian acting for a person under 18.`,
      },
      {
        heading: "2. How to ask for removal",
        body: `Use the report form at /help/report, or write to support@pirokaapp.com. Tell us your name, an email address where we can reach you, a link to the content or a clear description of it, your relationship to the content, and, where it applies, a statement that the content was shared without your consent. If you are asking for someone else, tell us who you are asking for and why you are authorized to act for them. Do not send us a copy of the intimate content unless we ask you to. A link or a description is enough to start a review.`,
      },
      {
        heading: "3. What we do",
        body: `We review every request promptly and act as quickly as we can. If the content shows an intimate image or video shared without consent, we will remove it. We will also remove copies of the same content that we can identify, and we will take action on the account that posted it, which may include a warning, a suspension, or a permanent removal. We will tell you when the content has been removed, or why we have not removed it. If we need more information, we will ask you for it, and we will keep your request open while we wait.`,
      },
      {
        heading: "4. Your privacy",
        body: `We keep your request confidential. We do not share your name or your contact details with the person who posted the content. We do not share your request with anyone else except where the law requires it, or where we need to share it with the police to protect a person at risk. We keep a record of the request and of what we removed, so we can act on copies and on repeat reports.`,
      },
      {
        heading: "5. If you are in danger",
        body: `If you are in immediate danger, call 911. If you are in crisis, call or text 988 in the US, or contact your local crisis service. If you are under 18, tell a trusted adult. You can also report the content to the police, and we will cooperate with a lawful request from the police.`,
      },
      {
        heading: "6. False requests",
        body: `Do not use this form to ask for the removal of content that you know was shared with consent, or to harm another person. A false request may lead to action on your account, and we may report it where the law requires it.`,
      },
      {
        heading: "7. Other ways to report",
        body: `If the content infringes your copyright, you can also use the process in our Copyright Policy. If the content breaks our Community Guidelines or our Safety Policy, you can report it in the app. For any removal request, this page and support@pirokaapp.com are the fastest routes.`,
      },
      {
        heading: "Make a request",
        body: `Use the report form at /help/report to make a removal request. If the form does not work for you, write to support@pirokaapp.com with the same information.`,
      },
    ],
  },
};
