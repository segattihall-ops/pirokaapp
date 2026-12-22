/**
 * Dallas skyline backdrop, drawn in code as vector art: a neon emerald silhouette with the Reunion Tower
 * and the DALLAS / DOWNTOWN scene typography from the owner mockups, anchored to the bottom of the map
 * behind the controls. Purely decorative and screen-space (it does not move with the basemap); a polished
 * illustrated skyline asset can replace this component without touching the map.
 *
 * Placement notes (round 1b): the band floats above the bottom composition (Ready now pill + summary
 * card, ~158px tall) with its base tucked just behind the pill, because anchored at bottom-0 the whole
 * band sat hidden behind that stack. The scene scales with preserveAspectRatio "meet" so the DALLAS
 * lettering (left) and Reunion Tower (right) are never cropped away at phone widths, where "slice"
 * scaled on height and cut both off. The mask fades the top into the map and the base into the stack.
 *
 * Round 1c: the DALLAS / DOWNTOWN lettering is bright neon with a glow (it was a faint dark green
 * wash at 0.10 / 0.18 alpha); the buildings stay the translucent green fill below it.
 */
/**
 * The skyline vector art on its own, so other hero surfaces can lay the same band behind their
 * content (the Referrals hero carries it without the scene lettering). `labelled` controls the
 * DALLAS / DOWNTOWN typography, which belongs to the map scene only.
 */
export function SkylineArt({ labelled = true }: { labelled?: boolean }) {
  return (
    <svg
      viewBox="0 0 1440 220"
      preserveAspectRatio="xMidYMax meet"
      className="h-full w-full"
      style={{ filter: 'drop-shadow(0 0 16px rgba(0,229,160,0.22))' }}
    >
      <defs>
        <linearGradient id="piroka-sky-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="rgba(0,229,160,0.20)" />
          <stop offset="100%" stopColor="rgba(0,229,160,0.03)" />
        </linearGradient>
      </defs>

      {labelled && (
        <>
          <text
            x="56"
            y="88"
            fontFamily="Geist, ui-sans-serif, sans-serif"
            fontSize="66"
            fontWeight="700"
            letterSpacing="16"
            fill="rgba(0,214,143,0.92)"
            style={{ filter: 'drop-shadow(0 0 12px rgba(0,229,160,0.65))' }}
          >
            DALLAS
          </text>
          <text
            x="60"
            y="116"
            fontFamily="Geist, ui-sans-serif, sans-serif"
            fontSize="17"
            fontWeight="600"
            letterSpacing="11"
            fill="rgba(0,214,143,0.8)"
            style={{ filter: 'drop-shadow(0 0 8px rgba(0,229,160,0.55))' }}
          >
            DOWNTOWN
          </text>
        </>
      )}

      <g fill="url(#piroka-sky-fill)" stroke="rgba(0,214,143,0.5)" strokeWidth="1.2">
          <rect x="0" y="120" width="90" height="100" />
          <rect x="80" y="150" width="60" height="70" />
          <rect x="150" y="95" width="110" height="125" />
          <rect x="168" y="82" width="74" height="14" />
          <rect x="275" y="140" width="55" height="80" />
          <rect x="340" y="110" width="80" height="110" />
          <rect x="430" y="70" width="130" height="150" />
          <rect x="452" y="56" width="86" height="14" />
          <rect x="478" y="42" width="34" height="14" />
          <rect x="575" y="130" width="60" height="90" />
          {/* Fountain Place: the diagonal prism roof. */}
          <polygon points="645,220 645,122 692,88 740,122 740,220" />
          <rect x="755" y="145" width="70" height="75" />
          <rect x="835" y="100" width="100" height="120" />
          <rect x="858" y="86" width="54" height="14" />
          <rect x="945" y="135" width="55" height="85" />
          <rect x="1010" y="115" width="80" height="105" />
          {/* Reunion Tower: tapered shaft and geodesic sphere. */}
          <polygon points="1136,220 1145,118 1155,118 1164,220" />
          <rect x="1210" y="125" width="90" height="95" />
          <rect x="1310" y="150" width="60" height="70" />
          <rect x="1380" y="105" width="60" height="115" />
        </g>

        <g fill="none" stroke="rgba(0,214,143,0.75)" strokeWidth="1.4">
          <circle cx="1150" cy="92" r="37" />
          <circle cx="1150" cy="92" r="24" strokeOpacity="0.55" />
          <circle cx="1150" cy="92" r="11" strokeOpacity="0.4" />
          <line x1="1150" y1="55" x2="1150" y2="129" strokeOpacity="0.5" />
          <line x1="1113" y1="92" x2="1187" y2="92" strokeOpacity="0.5" />
          <line x1="1150" y1="55" x2="1150" y2="38" />
        </g>

        <g fill="rgba(0,214,143,0.4)">
          <rect x="462" y="86" width="5" height="7" />
          <rect x="486" y="104" width="5" height="7" />
          <rect x="512" y="92" width="5" height="7" />
          <rect x="176" y="116" width="5" height="7" />
          <rect x="206" y="132" width="5" height="7" />
          <rect x="862" y="122" width="5" height="7" />
          <rect x="890" y="140" width="5" height="7" />
          <rect x="1032" y="134" width="5" height="7" />
          <rect x="1236" y="144" width="5" height="7" />
        </g>
    </svg>
  );
}

export function SkylineBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 bottom-[150px] h-[150px] transform-gpu overflow-hidden"
      style={{
        maskImage: 'linear-gradient(180deg, transparent, black 34%, black 86%, transparent)',
        WebkitMaskImage: 'linear-gradient(180deg, transparent, black 34%, black 86%, transparent)',
      }}
    >
      <SkylineArt />
    </div>
  );
}
