// 示範用的衣服剪影（掛在衣架上、透明背景）。正式上線後會換成你上架商品的去背照。
// 每張 560 × 740，衣架掛鉤頂端在 (280, 0)。
const HANGER = `
  <path d="M280 4c-14 0-22 9-22 19 0 9 7 14 14 17l8 4v12" fill="none" stroke="#9a9a9a" stroke-width="5" stroke-linecap="round"/>
  <path d="M120 112 L280 58 L440 112" fill="none" stroke="#1a1a1a" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/>
  <circle cx="280" cy="58" r="7" fill="#1a1a1a"/>`;

const SHAPES = {
  dress: `<path d="M210 104 Q280 132 350 104 L392 128 L372 214 Q360 250 366 286 L470 708 Q280 740 90 708 L194 286 Q200 250 188 214 L168 128 Z"/>
          <path d="M194 286 Q280 304 366 286" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="4"/>`,
  tee: `<path d="M214 104 Q280 140 346 104 L450 152 L424 252 L382 238 L386 560 Q280 576 174 560 L178 238 L136 252 L110 152 Z"/>`,
  coat: `<path d="M220 100 L280 210 L340 100 L428 132 L470 520 L430 530 L414 300 L420 700 Q280 716 140 700 L146 300 L130 530 L90 520 L132 132 Z"/>
         <path d="M280 210 L280 704" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="4"/>
         <path d="M220 100 L252 250 L280 210 M340 100 L308 250 L280 210" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="4"/>
         <circle cx="300" cy="330" r="7" fill="rgba(0,0,0,.35)"/><circle cx="300" cy="430" r="7" fill="rgba(0,0,0,.35)"/><circle cx="300" cy="530" r="7" fill="rgba(0,0,0,.35)"/>`,
  shirt: `<path d="M226 100 L280 140 L334 100 L440 140 L462 440 L420 446 L404 230 L408 600 Q280 614 152 600 L156 230 L140 446 L98 440 L120 140 Z"/>
          <path d="M226 100 L252 170 L280 140 L308 170 L334 100" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="4"/>
          <path d="M280 140 L280 604" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="3"/>`,
  knit: `<path d="M212 102 Q280 136 348 102 L446 146 L470 470 L424 478 L404 250 L404 560 Q280 580 156 560 L156 250 L136 478 L90 470 L114 146 Z"/>
         <path d="M156 520 Q280 540 404 520" fill="none" stroke="rgba(0,0,0,.2)" stroke-width="10" stroke-dasharray="3 7"/>`,
  pants: `<path d="M136 112 L424 112 L428 150 L410 700 L316 700 L290 300 L270 300 L244 700 L150 700 L132 150 Z"/>
          <path d="M136 150 L424 150" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="4"/>`,
  skirt: `<path d="M180 120 L380 120 L384 170 L470 620 Q280 660 90 620 L176 170 Z"/>
          <path d="M176 170 L384 170" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="4"/>`,
  vest: `<path d="M222 100 L280 220 L338 100 L400 126 L392 230 L420 560 Q280 580 140 560 L168 230 L160 126 Z"/>
         <path d="M280 220 L280 566" fill="none" stroke="rgba(0,0,0,.22)" stroke-width="4"/>`,
};

export function garmentSVG(shape, fill, pattern = '') {
  const pat = pattern === 'stripe'
    ? `<pattern id="p" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="${fill}"/><rect width="22" height="7" fill="rgba(255,255,255,.55)"/></pattern>`
    : pattern === 'check'
      ? `<pattern id="p" width="36" height="36" patternUnits="userSpaceOnUse"><rect width="36" height="36" fill="#fff"/><rect width="18" height="36" fill="${fill}" opacity=".55"/><rect width="36" height="18" fill="${fill}" opacity=".55"/></pattern>`
      : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="560" height="740" viewBox="0 0 560 740">
    <defs>${pat}<linearGradient id="s" x1="0" x2="1"><stop offset="0" stop-color="#000" stop-opacity=".16"/><stop offset=".45" stop-color="#fff" stop-opacity=".10"/><stop offset="1" stop-color="#000" stop-opacity=".22"/></linearGradient></defs>
    ${HANGER}
    <g fill="${pat ? 'url(#p)' : fill}" stroke="rgba(0,0,0,.28)" stroke-width="2">${SHAPES[shape]}</g>
    <g fill="url(#s)" stroke="none">${SHAPES[shape].replace(/fill="[^"]*"/g, '').split('<path')[1] ? '<path' + SHAPES[shape].split('<path')[1].split('/>')[0] + '/>' : ''}</g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// 示範用的鞋（側面）和包包
const SHOES = {
  sneaker: `<path d="M30 172 Q32 124 92 112 L168 96 Q198 62 240 62 L264 64 Q272 100 302 120 Q360 134 372 158 L374 180 L30 180 Z"/>
            <path d="M176 100 L200 128 M196 90 L222 120 M216 80 L242 112" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="5" stroke-linecap="round"/>`,
  boot: `<path d="M40 176 Q44 142 100 130 L150 118 L156 28 L252 24 L258 108 Q330 120 364 148 L368 180 L40 180 Z"/>
         <path d="M162 40 L246 38 M164 70 L248 68" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="4"/>`,
  loafer: `<path d="M30 170 Q40 138 112 128 Q200 116 282 126 Q352 134 370 160 L372 180 L30 180 Z"/>
           <path d="M150 128 Q200 146 256 128" fill="none" stroke="rgba(0,0,0,.3)" stroke-width="5"/>`,
};
export function shoeSVG(shape, fill, sole = '#f2f2ef') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="220" viewBox="0 0 400 220">
    <g fill="${fill}" stroke="rgba(0,0,0,.25)" stroke-width="2">${SHOES[shape]}</g>
    <path d="M24 176 L380 176 Q386 198 360 204 L44 204 Q18 202 24 176 Z" fill="${sole}" stroke="rgba(0,0,0,.2)" stroke-width="2"/>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
const BAGS = {
  tote: `<path d="M130 150 Q130 70 200 70 Q270 70 270 150" fill="none" stroke="#2a2a2a" stroke-width="12"/>
         <path d="M84 150 L316 150 L340 372 L60 372 Z"/>`,
  cross: `<path d="M70 210 Q200 -10 330 210" fill="none" stroke="#2a2a2a" stroke-width="8"/>
          <rect x="80" y="200" width="240" height="170" rx="22"/>
          <path d="M80 222 Q80 200 102 200 L298 200 Q320 200 320 222 L320 290 L80 290 Z" fill="rgba(0,0,0,.18)"/>
          <circle cx="200" cy="288" r="9" fill="#c9a25b"/>`,
  bucket: `<path d="M140 150 Q200 40 260 150" fill="none" stroke="#2a2a2a" stroke-width="10"/>
           <path d="M110 150 L290 150 L280 372 Q200 392 120 372 Z"/>
           <path d="M112 176 L288 176" fill="none" stroke="rgba(0,0,0,.25)" stroke-width="6"/>`,
  cap: `<path d="M90 300 Q90 160 200 150 Q310 160 310 300 Z"/>
        <path d="M60 300 L360 300 Q360 330 300 332 L90 330 Q56 326 60 300 Z" fill="rgba(0,0,0,.22)"/>`,
};
export function bagSVG(shape, fill) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">
    <g fill="${fill}" stroke="rgba(0,0,0,.25)" stroke-width="2">${BAGS[shape]}</g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
