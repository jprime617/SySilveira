export const normalizeText = (value = '') =>
  String(value)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export const matchesQuery = (text, query) => {
  const haystack = normalizeText(text);
  return normalizeText(query).split(' ').every((word) => haystack.includes(word));
};

const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');

export const searchProducts = (products, query) => {
  const exactSku = normalizeText(query);
  const rank = (p) => (normalizeText(p.sku) === exactSku ? 0 : Number(p.stock_quantity) > 0 ? 1 : 2);
  return products
    .filter((p) => matchesQuery(`${p.sku} ${p.name}`, query))
    .sort((a, b) => rank(a) - rank(b) || byName(a, b));
};
