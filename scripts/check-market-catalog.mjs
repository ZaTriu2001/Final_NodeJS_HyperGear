import assert from 'node:assert/strict';
import { marketProducts } from '../packages/core/src/market-products.js';

const base = process.env.SMOKE_BASE_URL ?? 'http://localhost:8080';
const read = async path => {
  const response = await fetch(base + path);
  assert(response.ok, path + ' returned ' + response.status);
  return response.json();
};

const first = await read('/api/catalog/products?page=1');
assert.equal(first.total, marketProducts.length);
const pages = await Promise.all(Array.from({ length: first.totalPages - 1 }, (_, i) =>
  read('/api/catalog/products?page=' + (i + 2))));
const cards = [first, ...pages].flatMap(page => page.items);
assert.equal(cards.length, marketProducts.length);
assert.deepEqual(new Set(cards.map(product => product.slug)), new Set(marketProducts.map(product => product.slug)));

const images = new Set();
let detailed = 0;
for (let offset = 0; offset < cards.length; offset += 12) {
  await Promise.all(cards.slice(offset, offset + 12).map(async card => {
    const product = await read('/api/catalog/products/' + card.slug);
    assert.equal(product.image, card.image);
    assert(product.images.includes(card.image));
    assert.match(product.marketUrl, /^https:\/\//);
    assert(product.description.length >= 5, product.name);
    assert(product.shortDescription && product.variants[0]?.price > 0, product.name);
    for (const image of product.images) {
      assert.match(image, /^\/products\/market\/[\w-]+\.webp$/);
      images.add(image);
    }
    detailed++;
  }));
}

const assets = [...images];
for (let offset = 0; offset < assets.length; offset += 20) {
  await Promise.all(assets.slice(offset, offset + 20).map(async image => {
    const response = await fetch(base + image, { method: 'HEAD' });
    assert(response.ok, image);
    assert.match(response.headers.get('content-type') ?? '', /^image\/webp\b/);
  }));
}
const counts = Object.fromEntries([...new Set(cards.map(card => card.category))].map(category => [
  category, cards.filter(card => card.category === category).length,
]));
assert.equal(counts.Laptop, 42);
assert.equal(counts['Phụ kiện'], 40);
assert.equal(counts['Màn hình'], 18);
console.log({ detailed, photos: assets.length, pages: first.totalPages, counts });
