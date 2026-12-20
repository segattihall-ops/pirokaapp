import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth/server';
import { OpenChatRoom } from '@/components/chat/open-chat-room';

export const metadata: Metadata = { title: 'Open chat' };
export const dynamic = 'force-dynamic';

export default async function OpenChatPage() {
  const session = await getSession();
  if (!session) redirect('/');
  return <OpenChatRoom />;
}
