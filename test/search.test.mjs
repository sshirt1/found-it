import assert from 'node:assert'; import { searchItems, searchLoose } from '../search.js';
const D = { places: [{ id: 'a', room: 'Garage', spot: 'Left shelf' }, { id: 'b', room: 'Attic', spot: 'Blue bin' }], items: ['Ice skates', 'Tent', 'Batteries', 'Winter boxes', 'Kids’ snow boots', 'Skateboard'].map((name, i) => ({ id: i, place: i % 2 ? 'b' : 'a', name, note: i === 1 ? 'orange bag' : '' })) };
const f = (q) => searchItems(D, q).items.map((i) => i.name);
assert.equal(f('ice skates')[0], 'Ice skates'); assert.equal(f('skate')[0], 'Ice skates'); assert.equal(f('ice sakte')[0], 'Ice skates'); assert.deepEqual(f('battery'), ['Batteries']); assert.deepEqual(f('box'), ['Winter boxes']);
assert.deepEqual(f('orange'), ['Tent']); assert.deepEqual(f('tent attic'), ['Tent']); assert.deepEqual(f('tent garage'), []); assert.equal(f('where are my ice skates')[0], 'Ice skates'); assert.deepEqual(f('piano'), []); assert.deepEqual(f('kids boots'), ['Kids’ snow boots']);
assert.equal(searchItems(D, 'garage').places.length, 1); assert.deepEqual(f('garage'), []); assert.equal(searchLoose(D, 'the ice skates for the kids please').items[0].name, 'Ice skates'); assert.equal(searchLoose(D, 'purple piano').items.length, 0); assert.equal(searchLoose(D, 'big orange tent').items[0].name, 'Tent'); 
// A real match keeps look-alikes out; a typo still finds things
const P = { places: D.places, items: [['Paint cans', ''], ['Paintbrushes', ''], ['Beige pants', ''], ['The Tipping Point', ''], ['Got Milk mug', 'Cow print'], ['Juice boxes', ''], ['Ice melt salt', '']].map(([name, note], id) => ({ id, place: 'a', name, note })) };
const g = (q) => searchItems(P, q).items.map((i) => i.name).sort();
assert.deepEqual(g('paint'), ['Paint cans', 'Paintbrushes']); assert.ok(g('piant').includes('Paint cans')); assert.deepEqual(g('pants'), ['Beige pants']); assert.deepEqual(g('ice'), ['Ice melt salt']);
assert.deepEqual(g('brush'), ['Paintbrushes']); assert.deepEqual(g('cow print'), ['Got Milk mug']); 
// Another word for it, only when the word itself finds nothing
const W = { places: D.places, items: ['Gray sofa', 'Garbage bags', 'Hanukkah decorations', 'Sukkot lights', 'Pop', 'Popcorn', 'Couch cover', 'Winter coat'].map((name, id) => ({ id, place: 'a', name, note: '' })) }, w = (q) => searchItems(W, q).items.map((i) => i.name).sort();
assert.deepEqual(w('couch'), ['Couch cover']); assert.deepEqual(w('trash bags'), ['Garbage bags']); assert.deepEqual(w('chanukah'), ['Hanukkah decorations']); assert.deepEqual(w('sukkos lights'), ['Sukkot lights']); assert.deepEqual(w('jackets'), ['Winter coat']); assert.deepEqual(searchItems(W, 'chanukah').also, ['hanukkah']);
assert.deepEqual(searchItems({ ...W, items: W.items.filter((i) => i.name !== 'Couch cover') }, 'couch').items.map((i) => i.name), ['Gray sofa']); assert.equal(searchItems(W, 'pop').also, undefined); console.log('search ok');
