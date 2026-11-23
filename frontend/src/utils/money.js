export const formatBRL = (value) =>
  (Number(value) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// Aceita "1.234,56", "12,5", "120.00" e "R$ 10,00". Devolve null se não for um valor válido.
export const parseMoney = (input) => {
  const text = String(input ?? '').replace(/R\$/i, '').replace(/\s/g, '');
  if (!/^\d[\d.,]*$/.test(text)) return null;

  let normalized;
  if (text.includes(',')) normalized = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(text)) normalized = text.replace(/\./g, '');
  else normalized = text;

  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) / 100 : null;
};

// Para quantidades: aqui o ponto é sempre decimal (0.125 fardo).
export const parseDecimal = (input) => {
  const value = Number(String(input ?? '').trim().replace(',', '.'));
  return String(input ?? '').trim() !== '' && Number.isFinite(value) ? value : null;
};
