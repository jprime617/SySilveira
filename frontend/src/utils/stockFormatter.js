const unitsPerBaleOf = (value) => Number(value) || 1;

// O estoque é guardado em fardos com 3 casas: a unidade arredondada é a que vale na tela e na venda.
export const availableUnits = (product) =>
  Math.round((Number(product.stock_quantity) || 0) * unitsPerBaleOf(product.units_per_bale));

export const isLowStock = (product) => Number(product.stock_quantity) < 1;

const baleLabel = (count) => `${String(count).replace('.', ',')} ${count === 1 ? 'fardo' : 'fardos'}`;

export const formatStock = (stockInBales, unitsPerBale = 1) => {
  const stock = Number(stockInBales) || 0;
  const upb = unitsPerBaleOf(unitsPerBale);
  if (stock <= 0) return 'Sem estoque';
  if (upb <= 1) return baleLabel(Number(stock.toFixed(3)));

  const units = Math.round(stock * upb);
  const bales = Math.floor(units / upb);
  const loose = units % upb;
  if (!bales) return `${loose} un.`;
  return loose ? `${baleLabel(bales)} e ${loose} un.` : baleLabel(bales);
};
