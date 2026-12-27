// Words that mean the same thing at home. Used only when nothing is saved under the word itself. No page code here (test/search.test.mjs).
const SAME = `couch, sofa, loveseat
trash, garbage, rubbish
soda, pop, soft drink
sneakers, tennis shoes, gym shoes, running shoes
flashlight, torch
vacuum, vac, hoover
tv, television, telly
fridge, refrigerator
band aid, bandage
medicine, medication, meds
tylenol, acetaminophen, paracetamol
advil, motrin, ibuprofen
tissue, kleenex
saran wrap, plastic wrap, cling wrap, cling film
tin foil, aluminum foil, tinfoil
ziploc, zip lock, ziplock, sandwich bag, zipper bag
scotch tape, clear tape
sharpie, permanent marker
allen wrench, allen key, hex key
wrench, spanner
pliers, plyers
cord, cable
charger, charging cable, power adapter
laptop, notebook computer
headphones, earphones, earbuds, headset
suitcase, luggage
backpack, book bag, knapsack, rucksack
purse, handbag
wallet, billfold
jacket, coat
sweater, pullover, jumper
sweatshirt, hoodie
pants, trousers, slacks
bathing suit, swimsuit, swim trunks
pajamas, pyjamas, pjs
hat, cap
mitten, glove
eyeglasses, spectacles
frying pan, skillet
baking sheet, cookie sheet, sheet pan
pot, saucepan
silverware, flatware, cutlery, utensils
mug, coffee cup
glass, drinking glass, tumbler
strainer, colander, sieve
dish soap, dishwashing liquid
detergent, laundry soap
parchment paper, baking paper
pasta, noodles
chips, crisps
cookie, biscuit
candy, sweets
sugar substitute, sweetener
barbecue, bbq, grill
blanket, throw, comforter
dresser, chest of drawers, bureau
closet, wardrobe, armoire
rug, carpet
drapes, curtains
light bulb, lightbulb
stroller, buggy, pram
pacifier, binky
crib, pack and play, playpen
diaper, nappy
bike, bicycle
ladder, step stool, stepladder
broom, sweeper
jigsaw, puzzle
play doh, playdough, play dough
lego, building bricks
legos, lego
magna tiles, magnet tiles, magnetic tiles
crayon, wax crayon
picture, photo, photograph
paperwork, papers, documents
scissors, shears
hanukkah, chanukah, chanukkah, hanukah
menorah, chanukiah, hanukkiah
sukkot, sukkos, succos, succot
sukkah, succah
shabbat, shabbos, sabbath
pesach, passover, pesah
rosh hashanah, rosh hashana
simchat torah, simchas torah
siddur, prayer book, prayerbook
machzor, mahzor
tehillim, psalms
haggadah, hagadah, haggada
yarmulke, kippah, kipa, kippa
tallit, tallis, talis
challah, chalah, hallah
dairy, milchig, milchigs
meat, fleishig, fleishigs`.split('\n').map((l) => l.split(', '));
// Other ways to say it: [["trash", "bag"]] → every version with one or more of its words changed. stem makes "couches" and "couch" the same.
export function otherWays(words, stem) {
  const key = (t) => t.split(' ').map(stem).join(' '), out = []; let ways = [{ done: [], left: words }];
  while (ways.length && out.length < 60) {
    const { done, left, new: n } = ways.shift(); if (!left.length) { if (n) out.push(done); continue; }
    for (const len of [3, 2, 1]) { if (left.length < len) continue; const said = key(left.slice(0, len).join(' ')); for (const g of SAME) if (g.some((x) => key(x) === said)) for (const x of g) if (key(x) !== said) ways.push({ done: [...done, ...x.split(' ')], left: left.slice(len), new: true }); }
    ways.push({ done: [...done, left[0]], left: left.slice(1), new: n });
  }
  return out;
}
