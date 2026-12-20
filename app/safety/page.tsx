import { redirect } from 'next/navigation';

/**
 * /safety lived on Framer until the Dec 20, 2026 rebuild. Framer keeps only the homepage now;
 * this route sends people to /help/safety, its destination inside the app.
 */
export default function Page() {
  redirect('/help/safety');
}
