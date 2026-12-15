// Illustrations show the subject of each question, never a measured trend.
const windows = (x:number,y:number,cols:number,rows:number) => Array.from({length:cols*rows},(_,i) =>
  `<rect x="${x+i%cols*13}" y="${y+Math.floor(i/cols)*16}" width="6" height="9" fill="${i%3?'#fff2ce':'#ffc755'}"/>`).join('');

const block = (x:number,y:number,color:string) => `<g transform="translate(${x} ${y})">
  <path fill="${color}" d="M0 0h57v93H0z"/>${windows(6,9,4,4)}
  <path fill="#143954" d="M-3 0v-5h63v5zM21 93V74h15v19z"/></g>`;

const pictures = {
  'shelter-beds-same-year': `<path fill="#abcce6" d="M0 0h320v172H0z"/>
    <circle cx="257" cy="45" r="30" fill="#ffcb5a"/>
    ${block(239,82,'#5884a7')}${block(178,57,'#38628b')}
    <path fill="#214764" d="M0 136h320v36H0zM0 0h22v150H0zM300 0h20v150h-20z"/>
    <path d="M41 66v82m0-31h230v31m0-48v17" fill="none" stroke="#102f4b" stroke-width="10" stroke-linecap="round"/>
    <rect x="46" y="90" width="220" height="22" rx="6" fill="#fffaf0"/>
    <rect x="49" y="74" width="62" height="16" rx="8" fill="white"/>
    <path fill="#efab42" d="M105 84h138q15 0 15 15v29H105z"/><path fill="#ffdb86" d="M105 84h19v44h-19z"/>`,
  'shelter-beds-one-year-lag': `<path fill="#bce2dc" d="M0 0h320v172H0z"/>
    <circle cx="71" cy="61" r="36" fill="#ffce64"/>
    <path fill="#68ac9a" d="M0 104Q65 53 165 110T320 65V172H0z"/>
    <path fill="#246859" d="M0 123Q69 93 162 131T320 91V172H0z"/>
    <g transform="translate(94 27) rotate(-6 75 60)">
    <rect x="7" y="8" width="149" height="119" rx="9" fill="#134b4e"/>
    <rect width="149" height="119" rx="9" fill="#fffaf0"/>
    <path fill="#167069" d="M0 33V9Q0 0 9 0H140Q149 0 149 9V33Z"/>
    <path d="M30 -6v19m90-19v19" stroke="#102f4b" stroke-width="9" stroke-linecap="round"/>
    <path fill="#e7d9b8" d="M15 49h119v51H15z"/>
    <path d="M15 66h119M15 83h119M32 49v51M49 49v51M66 49v51M83 49v51M100 49v51M117 49v51" stroke="#fffaf0" stroke-width="4"/>
    <circle cx="92" cy="75" r="12" fill="#efaf35" stroke="#174c4a" stroke-width="3"/></g>`,
  'shelter-capacity-after-prior-unsheltered-rise': `<path fill="#f9dfaf" d="M0 0h320v172H0z"/>
    <circle cx="162" cy="69" r="45" fill="#ef9855"/>
    <path fill="#cf8357" d="M0 54L45 28l101 81 87-79 87 66v76H0z"/>
    ${block(14,47,'#38628b')}${block(69,81,'#a54e39')}${block(198,44,'#a54e39')}${block(252,68,'#38628b')}
    <path fill="#214764" d="M0 134h320v38H0z"/>
    <path fill="#559798" d="M129 134h67l47 38H80z"/>
    <path d="M109 134q52-52 106 0" fill="none" stroke="#143954" stroke-width="7"/>`,
};

// Extend the scenery on either side while keeping the original drawings in proportion.
const scenery = {
  'shelter-beds-same-year': `<path fill="#214764" d="M-80 0h480v172H-80z"/>
    <path fill="#abcce6" d="M-80 0H0v136h-80zM320 0h80v136h-80z"/>
    ${block(-68,43,'#38628b')}${block(334,43,'#5884a7')}`,
  'shelter-beds-one-year-lag': `<path fill="#bce2dc" d="M-80 0h480v172H-80z"/>
    <path fill="#68ac9a" d="M-80 43L0 104H320L400 24V172H-80Z"/>
    <path fill="#246859" d="M-80 142L0 123H320L400 58V172H-80Z"/>`,
  'shelter-capacity-after-prior-unsheltered-rise': `<path fill="#f9dfaf" d="M-80 0h480v172H-80z"/>
    <path fill="#cf8357" d="M-80 98L0 54 320 96 400 35V172H-80Z"/>
    ${block(-62,76,'#52809a')}${block(329,77,'#a54e39')}
    <path fill="#214764" d="M-80 134h480v38H-80z"/>`,
};

// Only locally authored shapes reach the inline SVG. Publication text is never markup.
export function studyArt(slug: string, wide = true) {
  if (!Object.hasOwn(pictures, slug)) {
    return `<path fill="#c4dfea" d="M-80 0h480v172H-80z"/>
      <circle cx="239" cy="62" r="38" fill="#ffca65"/>
      <path fill="#6ca9a0" d="M-80 106Q32 20 160 96T400 45V172H-80z"/>
      ${block(-48,72,'#406787')}${block(23,49,'#28645e')}${block(140,89,'#b05d44')}
      ${block(296,66,'#38628b')}${block(356,92,'#214764')}
      <path fill="#214764" d="M-80 133h480v39H-80z"/>`;
  }
  const key = slug as keyof typeof pictures;
  return (wide ? scenery[key] : '') + pictures[key];
}
