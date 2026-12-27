import assert from 'node:assert'; globalThis.addEventListener ||= () => {}; const { titles } = await import('../titles.js');
const W = (t, x, y, w, h, up = false, c = 0.95) => ({ t, x, y, w, h, up, c }), main = (l) => titles(l).filter((x) => x.main).map((x) => x.text);
assert.deepEqual(main([W('WITS &', 10, 10, 120, 40), W('WAGERS', 140, 11, 150, 40), W('Party Game of the Year', 20, 55, 160, 14), W('PANDEMIC', 10, 100, 220, 44)]), ['Wits & Wagers', 'Pandemic']);
assert.deepEqual(main([W('A Delicate', 400, 10, 34, 200, true), W('Balance', 401, 225, 33, 150, true), W('Winter Atlas', 450, 20, 30, 260, true), W('|||', 500, 5, 30, 90, true), W('Blurry', 10, 10, 90, 30, false, 0.45)]), ['A Delicate Balance', 'Winter Atlas']);
assert.deepEqual(titles([]), []); console.log('titles ok');
