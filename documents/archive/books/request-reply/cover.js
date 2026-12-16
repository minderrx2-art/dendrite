// Drawings for the cover of Request, reply and the code in between.
'use strict';
(function () {
const { tx, rect, svg, box, chip, arrow, C } = Book.kit;

// The lookup the book builds towards, with the lesson that introduces each part.
Book.draw('path', () => {
  let g = '';
  const badge = (x, y, n) => chip(x, y, n, C.orange);
  // Services.
  g += box(20, 128, 120, 60, 'Client\nphone', { size: 15 });
  g += box(210, 128, 130, 60, 'Balancer\nround robin', { size: 15 });
  g += box(410, 92, 190, 132, '', { fill: C.panel });
  g += tx(426, 118, 'Compute', C.white, 15, 'start', '700') + tx(426, 138, 'your handler code', C.gray, 13);
  g += rect(426, 152, 158, 58, '#173150', 6) + tx(436, 172, 'pending calls', C.gray, 13);
  g += chip(436, 180, 'm4 → m2', C.violet) + chip(518, 180, 'm7 → m2', C.violet);
  g += box(670, 40, 130, 60, 'Cache\nTTL 100 ms', { size: 15 });
  g += box(670, 216, 130, 60, 'Database\nuser:42 = Alice', { size: 15 });
  // Requests go right in ice blue, replies come back in mint.
  const pair = (x1, y1, x2, y2, dy = 9) => arrow(x1, y1 - dy, x2, y2 - dy, { color: C.ice }) + arrow(x2, y2 + dy, x1, y1 + dy, { color: C.mint, dash: '6 4' });
  g += pair(142, 158, 208, 158) + pair(342, 158, 408, 158);
  g += pair(602, 122, 668, 76, 8) + pair(602, 196, 668, 240, 8);
  // Lesson badges.
  g += badge(150, 112, '01') + tx(150, 220, 'every link has two', C.gray, 13) + tx(150, 238, 'transmitters, one', C.gray, 13) + tx(150, 256, 'each way', C.gray, 13);
  g += badge(560, 79, '02') + tx(426, 250, 'which request owns', C.gray, 13) + tx(426, 268, 'each reply?', C.gray, 13);
  g += badge(672, 122, '03') + tx(672, 170, 'a miss costs two', C.gray, 13) + tx(672, 188, 'more round trips', C.gray, 13);
  g += tx(20, 304, 'Requests travel right (blue) and replies travel back (green, dashed).', C.gray, 13);
  return svg(g, 316);
});
})();
