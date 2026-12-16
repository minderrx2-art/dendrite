// Drawings for the cover of One goroutine owns the world.
'use strict';
(function () {
const { tx, rect, svg, box, chip, arrow, C } = Book.kit;

// The program the reader has built by lesson 09, with the lesson that
// introduces each part.
Book.draw('controller', () => {
  let g = '<rect x="8" y="8" width="804" height="396" rx="14" fill="none" stroke="' + C.violet + '" stroke-width="1.5" stroke-dasharray="6 6"/>';
  g += tx(26, 34, 'Lesson 09 tests the whole program inside a synctest bubble, where time is fake', C.violet, 13);
  const part = (x, y, title, sub, lesson, o = {}) =>
    box(x, y, 210, 62, title + '\n' + sub, Object.assign({ size: 15 }, o)) + chip(x + 210 - 44, y - 13, lesson, C.orange);
  // Inputs.
  g += part(24, 64, 'Ctrl-C', 'a signal from the terminal', '06');
  g += part(24, 178, 'Commands', 'status · pause · step · stop', '04');
  g += part(24, 292, 'Build workers', 'compile, with a deadline', '05');
  // The mailbox.
  g += rect(262, 168, 50, 84, '#173150', 8);
  for (let i = 0; i < 3; i++) g += rect(271, 178 + i * 23, 32, 17, C.ice, 4);
  g += tx(287, 272, 'mailbox', C.gray, 13, 'middle') + chip(312 - 30, 155, '03', C.orange);
  g += arrow(234, 209, 260, 209, { color: C.ice });
  g += arrow(312, 209, 340, 209, { color: C.ice });
  g += arrow(234, 95, 338, 118, { color: C.gray, dash: '5 4', label: 'context cancelled', labelColor: C.gray, size: 12, dy: -6 });
  g += arrow(234, 323, 338, 300, { color: C.mint, label: 'results', labelColor: C.gray, size: 12, dy: 22 });
  // The owner.
  g += box(340, 80, 220, 252, '', { fill: C.hot, stroke: C.orange });
  g += tx(358, 108, 'Run loop', C.white, 17, 'start', '700') + chip(560 - 44, 67, '04', C.orange);
  g += tx(358, 128, 'the only goroutine that', C.gray, 13) + tx(358, 145, 'touches the world', C.gray, 13);
  g += box(356, 160, 188, 66, 'World\nevents · queues · clock', { fill: C.panel, size: 14 });
  g += box(356, 240, 188, 66, 'Pacer\nvirtual ms to wall ms', { fill: C.panel, size: 14 }) + chip(544 - 40, 229, '08', C.orange);
  // Outputs.
  g += arrow(560, 131, 598, 131, { color: C.mint });
  g += part(600, 100, 'Ring of events', 'keeps the newest few', '07', { fill: C.panel });
  g += arrow(705, 162, 705, 198, { color: C.mint });
  g += part(600, 200, 'Stream readers', 'fast, slow or stuck', '07');
  g += arrow(560, 316, 598, 316, { color: C.gray });
  g += part(600, 300, 'Exit code', '0 · 1 · 2 · 3 · 130', '06');
  g += tx(26, 392, 'Lessons 01–03 supply the pieces everything uses: goroutines, shared memory and channels.', C.gray, 13);
  return svg(g, 412);
});
})();
