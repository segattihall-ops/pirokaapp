import type { Metadata } from 'next';
import { PortaVerde } from '@/components/porta/porta-verde';
import '@/components/porta/porta-verde.css';

export const metadata: Metadata = {
  title: 'A Porta Verde',
  description:
    'What’s on the other side? πroka is a social discovery app for gay men, with ID-verified members, launching in the US.',
};

/**
 * /porta — "A Porta Verde" (the Green Door), the interactive entry screen the owner
 * designed on Dec 22, 2026: the official lockup, a matte black door that half opens
 * with emerald light spilling out on hover or tap, and the ABRIR pill leading into
 * the existing entry flow at /. Built as a standalone full-viewport page (no public
 * shell chrome) from the owner's Porta Verde design file; the door is recreated in
 * CSS, the logo is the official artwork, and nothing in the entry flow itself changes.
 */
export default function PortaPage() {
  return <PortaVerde />;
}
