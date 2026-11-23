import { availableUnits } from './stockFormatter.js';

const upbOf = (product) => Number(product.units_per_bale) || 1;
const round2 = (value) => Math.round(Number(value) * 100) / 100;
const agreedFor = (product, clientPrices = []) => clientPrices.find((p) => p.product_id === product.id);

let nextKey = 1;

export const priceFor = (product, sellingUnit, clientPrices = []) => {
  if (sellingUnit === 'UNIT') {
    const price = Number(product.unit_price) || 0;
    return { price, originalPrice: price, isSmartPrice: false };
  }
  const originalPrice = Number(product.base_price) || 0;
  const agreed = agreedFor(product, clientPrices);
  return agreed
    ? { price: Number(agreed.agreed_price), originalPrice, isSmartPrice: true }
    : { price: originalPrice, originalPrice, isSmartPrice: false };
};

export const unitsOfLine = (line) => Number(line.enteredQty) * (line.sellingUnit === 'BALE' ? upbOf(line.product) : 1);
export const lineTotal = (line) => Number(line.price) * Number(line.enteredQty);
export const cartUnits = (cart) => cart.reduce((sum, line) => sum + unitsOfLine(line), 0);
export const cartTotal = (cart, isTransfer = false) => (isTransfer ? 0 : cart.reduce((sum, line) => sum + lineTotal(line), 0));

export const addToCart = (cart, product, qty, sellingUnit, isCold, clientPrices = []) => {
  const index = cart.findIndex((l) => l.product.id === product.id && l.sellingUnit === sellingUnit && l.isCold === isCold);
  if (index >= 0) {
    return cart.map((line, i) => (i === index ? { ...line, enteredQty: line.enteredQty + Number(qty) } : line));
  }
  return [...cart, { key: nextKey++, product, sellingUnit, enteredQty: Number(qty), isCold, ...priceFor(product, sellingUnit, clientPrices) }];
};

export const updateLine = (cart, index, patch, clientPrices = []) =>
  cart.map((line, i) => {
    if (i !== index) return line;
    const next = { ...line, ...patch };
    return patch.sellingUnit && patch.sellingUnit !== line.sellingUnit
      ? { ...next, ...priceFor(line.product, patch.sellingUnit, clientPrices) }
      : next;
  });

export const repriceCart = (cart, clientPrices = []) => {
  const changed = [];
  const next = cart.map((line) => {
    const priced = priceFor(line.product, line.sellingUnit, clientPrices);
    if (round2(priced.price) !== round2(line.price)) changed.push(line.product.name);
    return { ...line, ...priced };
  });
  return { cart: next, changed };
};

export const toSaleItems = (cart) =>
  cart.map((line) => ({
    product_id: line.product.id,
    quantity: unitsOfLine(line),
    override_price: line.sellingUnit === 'BALE' ? Number(line.price) / upbOf(line.product) : Number(line.price),
    is_cold: line.isCold,
    selling_unit: line.sellingUnit,
    entered_price: Number(line.price),
  }));

// Unidades que ainda cabem nesta linha: estoque + o que a nota já tinha - as outras linhas.
export const maxUnitsFor = (product, cart, ignoreIndex = -1, creditUnits = {}) => {
  const used = cart.reduce((sum, line, i) => (i !== ignoreIndex && line.product.id === product.id ? sum + unitsOfLine(line) : sum), 0);
  return availableUnits(product) + (creditUnits[product.id] || 0) - used;
};

const lineShape = (item, product) => {
  const quantity = Number(item.quantity);
  const upb = upbOf(product);
  const isBale = item.selling_unit ? item.selling_unit === 'BALE' : upb <= 1 || quantity % upb === 0;
  return { quantity, upb, isBale, enteredQty: isBale ? quantity / upb : quantity };
};

// Notas antigas guardam só o preço por unidade com 2 casas: volta ao preço do fardo que gerou esse valor.
const legacyBalePrice = (priceSold, upb, candidates) => {
  const match = candidates.find((price) => price > 0 && round2(price / upb) === round2(priceSold));
  return match ?? round2(priceSold * upb);
};

export const lineFromSaleItem = (item, product, clientPrices = []) => {
  const { upb, isBale, enteredQty } = lineShape(item, product);
  const agreed = agreedFor(product, clientPrices);
  const priceSold = Number(item.price_sold) || 0;
  const price = item.entered_price !== null && item.entered_price !== undefined
    ? Number(item.entered_price)
    : isBale
      ? legacyBalePrice(priceSold, upb, [Number(agreed?.agreed_price), Number(product.base_price)])
      : priceSold;

  return {
    key: nextKey++,
    product,
    sellingUnit: isBale ? 'BALE' : 'UNIT',
    enteredQty,
    isCold: Boolean(item.is_cold),
    price,
    originalPrice: isBale ? Number(product.base_price) || 0 : Number(product.unit_price) || 0,
    isSmartPrice: isBale && Boolean(agreed) && round2(agreed.agreed_price) === round2(price),
  };
};

export const restoreCart = (saved, products) =>
  (Array.isArray(saved) ? saved : []).flatMap((line) => {
    const product = products.find((p) => p.id === line.product?.id);
    return product ? [{ ...line, key: nextKey++, product }] : [];
  });

export const receiptLines = (items) =>
  items.map((item) => {
    const product = item.product || {};
    const priceSold = Number(item.price_sold ?? item.price) || 0;
    const { quantity, upb, isBale, enteredQty } = lineShape(item, product);
    const unitPrice = item.entered_price !== null && item.entered_price !== undefined
      ? Number(item.entered_price)
      : isBale ? legacyBalePrice(priceSold, upb, [Number(product.base_price)]) : priceSold;
    return {
      qty: isBale ? `${enteredQty} fd` : `${quantity} un`,
      name: product.name || 'Produto',
      isCold: Boolean(item.is_cold),
      unitPrice,
      total: round2(unitPrice * enteredQty),
    };
  });
