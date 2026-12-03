const key = 'hypergear-recent-products';
export function readRecent() {
  try {
    const stored = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(stored) ? stored.filter(item => item.slug && item.name).slice(0, 6) : [];
  } catch {
    return [];
  }
}

export function rememberProduct(product) {
  const { slug, name, image, category } = product;
  const price = Math.min(...product.variants.map(variant => variant.price));
  const items = [{ slug, name, image, category, price }, ...readRecent().filter(item => item.slug !== slug)].slice(0, 6);
  localStorage.setItem(key, JSON.stringify(items));
}
