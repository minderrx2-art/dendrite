// Drawings for the cover of One goroutine owns the world.
'use strict';
(function () {
const { tx, svg, box, chip, arrow, C } = Book.kit;

// What `dendrite test` does with a saved project, with the lesson that
// introduces each part.
Book.draw('run', () => {
  let g = '';
  // Sub-lines can render monospaced, about 7.2 units a character at 12 px.
  g += box(12, 80, 150, 64, 'Saved project\nnodes · links · test', { size: 14 });
  g += box(186, 80, 150, 64, 'Validate\nagainst the registry', { size: 14 }) + chip(336 - 44, 67, '02', C.orange);
  g += box(360, 62, 150, 100, '', { fill: C.hot, stroke: C.orange });
  g += tx(376, 90, 'Run loop', C.white, 17, 'start', '700') + chip(510 - 44, 49, '01', C.orange);
  g += tx(376, 112, 'one goroutine', C.gray, 13) + tx(376, 129, 'owns the world', C.gray, 13);
  g += box(534, 80, 150, 64, 'Report\nassertions · values', { size: 14 }) + chip(684 - 44, 67, '02', C.orange);
  g += box(702, 80, 110, 64, 'Exit code\nfor the shell', { size: 14 });
  g += arrow(162, 112, 184, 112, { color: C.ice });
  g += arrow(336, 112, 358, 112, { color: C.ice });
  g += arrow(510, 112, 532, 112, { color: C.mint });
  g += arrow(684, 112, 700, 112, { color: C.mint });
  // Invalid input never reaches the run loop.
  g += arrow(261, 144, 261, 206, { color: C.gray, dash: '5 4' });
  g += tx(186, 226, 'invalid: exit 2,', C.gray, 13) + tx(186, 243, 'nothing runs', C.gray, 13);
  // Ctrl-C arrives on a goroutine of its own and may only ask.
  g += box(360, 218, 150, 60, 'Ctrl-C\non its own goroutine', { size: 14 }) + chip(510 - 44, 205, '03', C.orange);
  g += arrow(435, 216, 435, 164, { color: C.gray, dash: '5 4' });
  g += tx(445, 196, 'asks the loop to stop', C.gray, 13);
  g += tx(534, 172, 'interrupted: a partial report,', C.gray, 13) + tx(534, 189, 'exit 130, never “passed”', C.gray, 13);
  g += tx(12, 306, 'Exit codes: 0 passed, 1 an assertion failed, 2 invalid input, 3 the host failed, 130 interrupted.', C.gray, 13);
  return svg(g, 320);
});
})();
