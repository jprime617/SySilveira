import { useState } from 'react';
import { parseMoney } from '../utils/money';

const toText = (value) =>
  value === null || value === undefined || value === ''
    ? ''
    : Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Campo de dinheiro: aceita vírgula ao digitar e mostra 1.234,56 ao sair do campo.
const MoneyInput = ({ value, onChange, className = 'form-input', ...props }) => {
  const [draft, setDraft] = useState(null);

  return (
    <input
      {...props}
      type="text"
      inputMode="decimal"
      className={className}
      value={draft ?? toText(value)}
      onFocus={(e) => { setDraft(toText(value)); e.target.select(); }}
      onChange={(e) => { setDraft(e.target.value); onChange(parseMoney(e.target.value)); }}
      onBlur={() => setDraft(null)}
    />
  );
};

export default MoneyInput;
