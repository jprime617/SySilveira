import { normalizeText } from './search.js';
import { parseDecimal, parseMoney } from './money.js';

export const parseCsv = (text) => {
  const source = String(text).replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/, 1)[0] || '';
  const separator = firstLine.includes(';') ? ';' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === separator) { row.push(cell.trim()); cell = ''; }
    else if (char === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (char !== '\r') cell += char;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some(Boolean));
};

const columnIndex = (header, names, fallback) => {
  const index = header.findIndex((title) => names.includes(normalizeText(title)));
  return index >= 0 ? index : fallback;
};

export const previewProducts = (rows, existing) => {
  const [header = [], ...lines] = rows;
  const col = {
    sku: columnIndex(header, ['sku', 'codigo'], 0),
    name: columnIndex(header, ['nome', 'produto'], 1),
    stock: columnIndex(header, ['estoque', 'quantidade'], 2),
    price: columnIndex(header, ['preco', 'preco base', 'preco do fardo'], 3),
    upb: columnIndex(header, ['unidades', 'unidades por fardo', 'unid fardo'], 4),
  };
  const bySku = new Map(existing.map((p) => [normalizeText(p.sku), p]));

  return lines.map((cols, i) => {
    const line = i + 2;
    const sku = cols[col.sku] || '';
    const name = cols[col.name] || '';
    const stock_quantity = parseDecimal(cols[col.stock]);
    const base_price = parseMoney(cols[col.price]);
    const units_per_bale = cols[col.upb] ? Number(cols[col.upb]) : undefined;
    const data = { sku, name, stock_quantity, base_price, ...(units_per_bale ? { units_per_bale } : {}) };

    let reason = '';
    if (!sku) reason = 'Falta o SKU';
    else if (!name) reason = 'Falta o nome';
    else if (stock_quantity === null || stock_quantity < 0) reason = 'Estoque inválido';
    else if (base_price === null) reason = 'Preço inválido';
    else if (cols[col.upb] && !(Number.isInteger(units_per_bale) && units_per_bale > 0)) reason = 'Unidades por fardo inválido';
    if (reason) return { line, data, action: 'error', reason };

    const match = bySku.get(normalizeText(sku));
    return match
      ? { line, data: { ...data, sku: match.sku }, action: 'update', reason: `Atualiza "${match.name}" e soma ${stock_quantity} ao estoque` }
      : { line, data, action: 'create', reason: 'Novo produto' };
  });
};

export const previewClients = (rows, existing) => {
  const [header = [], ...lines] = rows;
  const nameCol = columnIndex(header, ['nome', 'cliente', 'razao social'], 0);
  const addressCol = columnIndex(header, ['endereco'], 1);
  const byName = new Map(existing.map((c) => [normalizeText(c.name), c]));

  return lines.map((cols, i) => {
    const line = i + 2;
    const name = cols[nameCol] || '';
    const address = cols[addressCol] || '';
    if (!name) return { line, data: { name, address }, action: 'error', reason: 'Falta o nome' };

    const match = byName.get(normalizeText(name));
    return match
      ? { line, data: { name: match.name, address }, action: 'update', reason: `Atualiza "${match.name}"` }
      : { line, data: { name, address }, action: 'create', reason: 'Novo cliente' };
  });
};
