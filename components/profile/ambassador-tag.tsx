/**
 * The AMBASSADOR tag (owner order, Dec 20, 2026): a small honour pill shown next to an
 * active ambassador's name on public surfaces. Emerald Signal #00D68F with the π mark and a soft
 * glow, glass-tinted like the trust chips beside it, so it reads as an honour the member
 * earned, never as a warning. The label comes from the message catalogs (common.ambassador)
 * at each call site, so the word follows the viewer's language.
 */
export function AmbassadorTag({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-chip border border-[rgba(0,214,143,0.45)] bg-[rgba(0,214,143,0.10)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-green shadow-[0_0_10px_rgba(0,229,160,0.25)]">
      <span aria-hidden="true" className="text-[11px] font-bold normal-case leading-none tracking-normal">
        π
      </span>
      {label}
    </span>
  );
}
