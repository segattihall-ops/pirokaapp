'use client';

/**
 * The branded Ambassador picture (Dec 22, 2026): the ambassador's own photo
 * composited in the browser into the official πroka frame, 1080x1080, ready for
 * social media or for the profile photo slot through the normal upload path.
 *
 * Colors are never hardcoded here. They are probed from the app's design tokens
 * at runtime (elements carrying the token classes: bg-green, bg-ink-950,
 * text-fg), so the picture always matches whichever token values are live.
 */

export type BrandColors = {
  green: string;
  ink: string;
  fg: string;
};

type RGBA = { r: number; g: number; b: number; a: number };

function parseColor(value: string): RGBA {
  const m = value.match(/rgba?\(([^)]+)\)/);
  if (!m) return { r: 0, g: 0, b: 0, a: 1 };
  const parts = m[1].split(',').map((p) => parseFloat(p));
  return { r: parts[0] || 0, g: parts[1] || 0, b: parts[2] || 0, a: parts[3] ?? 1 };
}

const rgba = (c: RGBA, a: number) => `rgba(${c.r}, ${c.g}, ${c.b}, ${a})`;

/** Read the live token values off probe elements styled by the token classes themselves. */
export function probeBrandColors(): BrandColors {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden';
  probe.innerHTML =
    '<span class="bg-green"></span><span class="bg-ink-950"></span><span class="text-fg"></span>';
  document.body.appendChild(probe);
  try {
    const [greenEl, inkEl, fgEl] = Array.from(probe.children) as HTMLElement[];
    const cs = (el: HTMLElement, prop: 'backgroundColor' | 'color') => getComputedStyle(el)[prop];
    return {
      green: cs(greenEl, 'backgroundColor'),
      ink: cs(inkEl, 'backgroundColor'),
      fg: cs(fgEl, 'color'),
    };
  } finally {
    probe.remove();
  }
}

export type BrandedOptions = {
  founding: boolean;
  handle: string | null;
  badgeLabel: string; // localized: AMBASSADOR / FOUNDING AMBASSADOR
};

/** Composite the photo into the frame and resolve with the finished canvas. */
export function composeBrandedPhoto(img: HTMLImageElement, opts: BrandedOptions): HTMLCanvasElement {
  const S = 1080;
  const canvas = document.createElement('canvas');
  canvas.width = S;
  canvas.height = S;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const colors = probeBrandColors();
  const green = parseColor(colors.green);
  const ink = parseColor(colors.ink);
  const fg = parseColor(colors.fg);
  const fontStack = getComputedStyle(document.body).fontFamily || 'sans-serif';

  // Photo, cover-cropped into the square.
  const scale = Math.max(S / img.naturalWidth, S / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.fillStyle = rgba(ink, 1);
  ctx.fillRect(0, 0, S, S);
  ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);

  // Glass band at the bottom: dark token fill at glass alpha, a lit green top
  // edge, and a soft green wash rising into the photo, the app's glass recipe.
  const bandH = 268;
  const bandY = S - bandH;
  const wash = ctx.createLinearGradient(0, bandY - 190, 0, S);
  wash.addColorStop(0, rgba(green, 0));
  wash.addColorStop(1, rgba(green, 0.16));
  ctx.fillStyle = wash;
  ctx.fillRect(0, bandY - 190, S, bandH + 190);
  ctx.fillStyle = rgba(ink, 0.88);
  ctx.fillRect(0, bandY, S, bandH);
  ctx.fillStyle = rgba(green, 0.9);
  ctx.fillRect(0, bandY, S, 4);

  // π mark in the brand green.
  ctx.fillStyle = rgba(green, 1);
  ctx.font = `700 168px ${fontStack}`;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('π', 56, bandY + 188);

  // Wordmark and handle.
  ctx.fillStyle = rgba(fg, 1);
  ctx.font = `700 76px ${fontStack}`;
  ctx.fillText('πroka', 238, bandY + 118);
  if (opts.handle) {
    ctx.fillStyle = rgba(fg, 0.72);
    ctx.font = `500 44px ${fontStack}`;
    ctx.fillText(`@${opts.handle}`, 240, bandY + 182);
  }

  // Badge pill: green fill, ink text, the app's button recipe.
  const label = opts.badgeLabel.toUpperCase();
  ctx.font = `700 40px ${fontStack}`;
  const tw = ctx.measureText(label).width;
  const padX = 30;
  const pillW = Math.ceil(tw + padX * 2);
  const pillH = 64;
  const pillX = S - pillW - 48;
  const pillY = bandY + 96;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
  ctx.fillStyle = rgba(green, 1);
  ctx.shadowColor = rgba(green, 0.55);
  ctx.shadowBlur = 26;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = rgba(ink, 1);
  ctx.fillText(label, pillX + padX, pillY + 45);

  // Hairline brand frame inside the edge.
  ctx.strokeStyle = rgba(green, 0.5);
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 10, S - 20, S - 20);

  return canvas;
}

/** The composed canvas as a JPEG blob, the format the photo pipeline stores. */
export function brandedBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
}
