import { redirect } from 'next/navigation';

/**
 * /vs-sniffies lived on Framer until the Dec 20, 2026 rebuild. Framer keeps only the homepage now;
 * this route sends people to /how-it-works, its destination inside the app.
 */
export default function Page() {
  redirect('/how-it-works');
}
