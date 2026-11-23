const pad = (n) => String(n).padStart(2, '0');

export const toDateInput = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const todayLocal = (now = new Date()) => toDateInput(now);

export const localDayKey = (iso) => toDateInput(new Date(iso));

// Converte dias do calendário local em instantes ISO para a API.
export const dayRange = (start, end = start) => {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  return {
    startDate: new Date(sy, sm - 1, sd, 0, 0, 0, 0).toISOString(),
    endDate: new Date(ey, em - 1, ed, 23, 59, 59, 999).toISOString(),
  };
};

const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export const datePresets = (now = new Date()) => {
  const today = toDateInput(now);
  const yesterday = toDateInput(addDays(now, -1));
  return {
    today: { label: 'Hoje', start: today, end: today },
    yesterday: { label: 'Ontem', start: yesterday, end: yesterday },
    last7: { label: 'Últimos 7 dias', start: toDateInput(addDays(now, -6)), end: today },
    month: { label: 'Este mês', start: toDateInput(new Date(now.getFullYear(), now.getMonth(), 1)), end: today },
  };
};

export const formatDateTime = (value) => new Date(value).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
