import { redirect } from 'next/navigation';

/**
 * /legal lived on Framer until the Dec 20, 2026 rebuild. Framer keeps only the homepage now;
 * this route sends people to /policies, its destination inside the app.
 */
export default function Page() {
  redirect('/policies');
}
