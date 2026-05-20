export const formatStock = (stockInBales, unitsPerBale = 1) => {
  const stock = Number(stockInBales) || 0;
  const upb = Number(unitsPerBale) || 1;
  if (upb <= 1) {
    const formatted = stock.toFixed(3).replace(/\.?0+$/, '');
    return `${formatted} fd`;
  }
  const fullBales = Math.floor(stock);
  const remainingFraction = stock - fullBales;
  const looseUnits = Math.round(remainingFraction * upb);
  
  const decPart = stock.toFixed(3).replace(/\.?0+$/, '');
  return `${decPart} fd (${fullBales} f. e ${looseUnits} un.)`;
};
