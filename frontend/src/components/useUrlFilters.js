import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

// Filtros na URL para o Voltar não perdê-los. O estado local evita o campo travar enquanto a URL atualiza.
export const useUrlFilters = () => {
  const [params, setParams] = useSearchParams();
  const [filters, setFilters] = useState(() => Object.fromEntries(params));

  const setFilter = (changes) => {
    const next = { ...filters, ...changes };
    Object.keys(next).forEach((key) => { if (!next[key]) delete next[key]; });
    setFilters(next);
    setParams(next, { replace: true });
  };

  return [filters, setFilter];
};
