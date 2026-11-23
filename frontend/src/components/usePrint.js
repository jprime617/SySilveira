import { useCallback, useState } from 'react';

// Monta o comprovante na tela e só então abre a impressão.
export const usePrint = () => {
  const [printable, setPrintable] = useState(null);
  const print = useCallback((content) => {
    setPrintable(content);
    setTimeout(() => window.print(), 100);
  }, []);
  return [printable, print];
};
