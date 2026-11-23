import { useEffect, useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import api, { errorMessage } from '../services/api';
import { Card, DataTable, EmptyState, PageHeader, Spinner } from '../components/ui';
import DateRange from '../components/DateRange';
import { datePresets, formatDateTime, localDayKey } from '../utils/dates';
import { matchesQuery } from '../utils/search';

const AuditLogs = () => {
  const presets = datePresets();
  const [logs, setLogs] = useState(null);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState('');
  const [range, setRange] = useState({ start: presets.last7.start, end: presets.last7.end });
  const [query, setQuery] = useState('');
  const [action, setAction] = useState('');

  useEffect(() => {
    api.get('/audit_logs')
      .then((res) => setLogs(res.data))
      .catch((err) => {
        if (err.response?.status === 403) setDenied(true);
        else { setLogs([]); setError(errorMessage(err, 'Não foi possível carregar a auditoria.')); }
      });
  }, []);

  const actions = useMemo(() => [...new Set((logs || []).map((log) => log.action))], [logs]);
  const visible = useMemo(() => (logs || []).filter((log) => {
    const day = localDayKey(log.createdAt || log.created_at);
    return day >= range.start && day <= range.end
      && (!action || log.action === action)
      && matchesQuery(`${log.user?.name || ''} ${log.resource}`, query);
  }), [logs, range, action, query]);

  if (denied) return <Navigate to="/" replace />;

  return (
    <div>
      <PageHeader title="Auditoria" description="Mostra os 1.000 registros mais recentes." />
      <Card className="filters-card">
        <DateRange start={range.start} end={range.end} onChange={(start, end) => setRange({ start, end })} />
        <div className="filters-row">
          <input className="form-input" type="search" aria-label="Buscar registro" placeholder="Usuário ou recurso" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select className="form-select" aria-label="Ação" value={action} onChange={(e) => setAction(e.target.value)}>
            <option value="">Todas as ações</option>
            {actions.map((a) => <option key={a}>{a}</option>)}
          </select>
        </div>
      </Card>
      {error && <div className="notice notice-danger">{error}</div>}
      <Card>
        {!logs ? <Spinner label="Carregando registros..." /> : (
          <DataTable
            rows={visible}
            empty={<EmptyState title="Nenhum registro neste filtro" />}
            columns={[
              { header: 'Data e hora', render: (log) => formatDateTime(log.createdAt || log.created_at) },
              { header: 'Usuário', render: (log) => log.user?.name || 'Sistema' },
              { header: 'Ação', render: (log) => <strong>{log.action}</strong> },
              { header: 'Recurso', render: (log) => log.resource },
              { header: 'Detalhes', render: (log) => <pre className="audit-details">{JSON.stringify(log.details, null, 2)}</pre> },
            ]}
          />
        )}
      </Card>
    </div>
  );
};

export default AuditLogs;
