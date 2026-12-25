import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban, CircleDollarSign, ClipboardList, Package, PlusCircle } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errorMessage } from '../services/api';
import { Card, EmptyState, PageHeader, Spinner } from '../components/ui';
import DateRange from '../components/DateRange';
import SagNav from '../components/SagNav';
import { datePresets, dayRange, todayLocal } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { lastSevenDays, summarize } from '../utils/sag';

const axis = { stroke: 'var(--text-muted)', fontSize: 12, tickLine: false };

const Totals = ({ title, rows }) => (
  <Card>
    <h2 className="card-title">{title}</h2>
    {rows.length === 0 ? <EmptyState title="Nenhuma entrega neste período" /> : (
      <ul className="delivery-list">
        {[...rows].sort((a, b) => b.total - a.total).map((row) => (
          <li key={row.name}><div><strong>{row.name}</strong><small>{row.quantity} un.</small></div><span>{formatBRL(row.total)}</span></li>
        ))}
      </ul>
    )}
  </Card>
);

const SagHome = () => {
  const [range, setRange] = useState(() => ({ start: todayLocal(), end: todayLocal() }));
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    const week = datePresets().last7;
    Promise.all([
      api.get('/sag/deliveries', { params: dayRange(range.start, range.end) }),
      api.get('/sag/deliveries', { params: dayRange(week.start, week.end) }),
    ]).then(([period, lastWeek]) => {
      if (!alive) return;
      setData({ report: summarize(period.data), canceled: period.data.filter((d) => d.canceled_at).length, days: lastSevenDays(lastWeek.data) });
      setError('');
    }).catch((err) => {
      if (alive) setError(errorMessage(err, 'Não foi possível carregar o início.'));
    });
    return () => { alive = false; };
  }, [range]);

  const check = `/agua-e-gas/conferir?inicio=${range.start}&fim=${range.end}`;
  const metrics = data && [
    { icon: CircleDollarSign, tone: 'primary', label: 'Valor no período', value: formatBRL(data.report.total) },
    { icon: ClipboardList, tone: 'neutral', label: 'Entregas', value: data.report.count },
    { icon: Package, tone: 'warning', label: 'Produtos entregues', value: `${data.report.quantity} un.` },
    { icon: Ban, tone: 'danger', label: 'Canceladas', value: data.canceled },
  ];

  return (
    <div className="sag-view">
      <PageHeader title="Início" />
      <Link className="btn btn-primary sag-start" to="/agua-e-gas/lancar"><PlusCircle size={20} aria-hidden="true" /> Lançar entrega</Link>
      <Card className="filters-card"><DateRange start={range.start} end={range.end} onChange={(start, end) => setRange({ start, end })} /></Card>
      {error && <div className="notice notice-danger">{error}</div>}
      {!data ? !error && <Spinner /> : (
        <>
          <div className="metric-grid">
            {metrics.map(({ icon: Icon, tone, label, value }) => (
              <Link key={label} to={check} className={`metric-card metric-${tone}`}>
                <Icon size={20} aria-hidden="true" />
                <span>{label}</span>
                <strong>{value}</strong>
              </Link>
            ))}
          </div>
          <div className="chart-grid">
            <Card>
              <h2 className="card-title">Valor dos últimos 7 dias</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.days}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" {...axis} />
                    <YAxis {...axis} axisLine={false} width={72} tickFormatter={(v) => `R$ ${v.toLocaleString('pt-BR')}`} />
                    <Tooltip formatter={(value) => [formatBRL(value), 'Valor']} />
                    <Area type="monotone" dataKey="Valor" stroke="var(--primary)" strokeWidth={2} fill="var(--primary-soft)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <h2 className="card-title">Entregas por dia</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.days}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" {...axis} />
                    <YAxis {...axis} axisLine={false} allowDecimals={false} width={32} />
                    <Tooltip />
                    <Bar dataKey="Entregas" fill="var(--primary)" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
          <div className="chart-grid">
            <Totals title="Por entregador no período" rows={data.report.people} />
            <Totals title="Por produto no período" rows={data.report.products} />
          </div>
        </>
      )}
      <SagNav />
    </div>
  );
};

export default SagHome;
