// O navegador pode bloquear o armazenamento; nesse caso o sistema só não restaura o rascunho.
export const readJson = (key, fallback = null) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const writeJson = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch { /* segue sem rascunho */ }
};

export const removeKey = (key) => {
  try {
    localStorage.removeItem(key);
  } catch { /* nada a limpar */ }
};
