import type { OrnamentId } from '../settings/defaults';

const MOTIFS: Record<Exclude<OrnamentId, 'none'>, string> = {
  // A curly ivy vine with three leaves.
  ivy: `<path d="M30 4 C52 40 8 68 30 104 C52 140 8 168 30 200" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M29 54 C14 48 8 36 10 22 C24 26 32 38 29 54 Z" fill="currentColor" fill-opacity=".55"/>
    <path d="M31 104 C48 98 54 86 52 72 C38 76 30 88 31 104 Z" fill="currentColor" fill-opacity=".55"/>
    <path d="M29 152 C14 146 8 134 10 120 C24 124 32 136 29 152 Z" fill="currentColor" fill-opacity=".55"/>
    <path d="M30 188 C38 178 46 174 54 176 C50 186 42 192 30 188 Z" fill="currentColor" fill-opacity=".4"/>`,
  // A tulip on a stem with two leaves.
  tulip: `<path d="M30 200 C30 160 28 120 30 84" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
    <path d="M29 160 C12 156 6 140 8 124 C22 128 30 142 29 160 Z" fill="currentColor" fill-opacity=".5"/>
    <path d="M31 146 C46 140 52 126 50 112 C38 116 31 128 31 146 Z" fill="currentColor" fill-opacity=".5"/>
    <path d="M30 86 C14 82 10 62 16 46 C22 54 27 62 30 72 C33 60 38 52 44 46 C50 62 46 82 30 86 Z" fill="currentColor" fill-opacity=".62"/>
    <path d="M30 72 C28 60 28 50 30 40 C32 50 32 60 30 72 Z" fill="currentColor" fill-opacity=".8"/>`,
  // A four-pointed sparkle with a smaller companion.
  star: `<path d="M30 22 C33 50 40 57 68 60 C40 63 33 70 30 98 C27 70 20 63 -2 60 C20 57 27 50 30 22 Z" fill="currentColor" fill-opacity=".6" transform="translate(0 32)"/>
    <path d="M30 6 C31.6 17 35 20.4 46 22 C35 23.6 31.6 27 30 38 C28.4 27 25 23.6 14 22 C25 20.4 28.4 17 30 6 Z" fill="currentColor" fill-opacity=".45" transform="translate(0 120)"/>
    <circle cx="30" cy="60" r="2.4" fill="currentColor" fill-opacity=".7"/>
    <circle cx="30" cy="176" r="2.4" fill="currentColor" fill-opacity=".55"/>`,
  // A crescent moon and three small stars.
  moon: `<path d="M44 44 A26 26 0 1 0 44 116 A20 20 0 1 1 44 44 Z" fill="currentColor" fill-opacity=".58" transform="translate(-6 24)"/>
    <path d="M46 18 l2.4 6.2 6.2 2.4 -6.2 2.4 -2.4 6.2 -2.4 -6.2 -6.2 -2.4 6.2 -2.4 Z" fill="currentColor" fill-opacity=".55"/>
    <path d="M16 166 l2 5 5 2 -5 2 -2 5 -2 -5 -5 -2 5 -2 Z" fill="currentColor" fill-opacity=".5"/>
    <circle cx="48" cy="176" r="1.8" fill="currentColor" fill-opacity=".6"/>
    <circle cx="20" cy="40" r="1.6" fill="currentColor" fill-opacity=".5"/>`,
  // An irregular trail of ink specks.
  dot: `<circle cx="22" cy="20" r="4.6" fill="currentColor" fill-opacity=".5"/>
    <circle cx="38" cy="44" r="2.8" fill="currentColor" fill-opacity=".45"/>
    <circle cx="18" cy="72" r="3.6" fill="currentColor" fill-opacity=".42"/>
    <circle cx="40" cy="98" r="2.2" fill="currentColor" fill-opacity=".5"/>
    <circle cx="24" cy="124" r="4.2" fill="currentColor" fill-opacity=".45"/>
    <circle cx="14" cy="152" r="2.4" fill="currentColor" fill-opacity=".5"/>
    <circle cx="40" cy="170" r="3.4" fill="currentColor" fill-opacity=".42"/>
    <circle cx="30" cy="190" r="1.8" fill="currentColor" fill-opacity=".5"/>`,
};

/** A full repeating strip: `height` px tall, `width` px wide, drawn in `ink`. */
export function ornamentStripSvg(ornament: Exclude<OrnamentId, 'none'>, ink: string): string {
  const width = 60;
  const height = 216;
  const body = MOTIFS[ornament];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="color:${ink}">${body}</svg>`;
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}

export interface OrnamentProps {
  id: Exclude<OrnamentId, 'none'>;
  ink: string;
}

/** Small inline preview used in the settings sheet. */
export function Ornament({ id, ink }: OrnamentProps) {
  return (
    <svg
      width="22"
      height="46"
      viewBox="0 0 60 216"
      aria-hidden="true"
      focusable="false"
      style={{ color: ink, display: 'block', margin: '0 auto' }}
      dangerouslySetInnerHTML={{ __html: MOTIFS[id] }}
    />
  );
}
