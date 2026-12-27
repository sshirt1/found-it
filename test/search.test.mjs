import assert from 'node:assert'; import { searchItems } from '../search.js';
const D = { places: [{ id: 'a', room: 'Garage', spot: 'Left shelf' }, { id: 'b', room: 'Attic', spot: 'Blue bin' }], items: ['Ice skates', 'Tent', 'Batteries', 'Winter boxes', 'Kids’ snow boots', 'Skateboard'].map((name, i) => ({ id: i, place: i % 2 ? 'b' : 'a', name, note: i === 1 ? 'orange bag' : '' })) };
const f = (q) => searchItems(D, q).items.map((i) => i.name);
assert.equal(f('ice skates')[0], 'Ice skates'); assert.equal(f('skate')[0], 'Ice skates'); assert.equal(f('ice sakte')[0], 'Ice skates'); assert.deepEqual(f('battery'), ['Batteries']); assert.deepEqual(f('box'), ['Winter boxes']);
assert.deepEqual(f('orange'), ['Tent']); assert.deepEqual(f('tent attic'), ['Tent']); assert.deepEqual(f('tent garage'), []); assert.equal(f('where are my ice skates')[0], 'Ice skates'); assert.deepEqual(f('piano'), []); assert.deepEqual(f('kids boots'), ['Kids’ snow boots']);
assert.equal(searchItems(D, 'garage').places.length, 1); assert.deepEqual(f('garage'), []); console.log('search ok');
