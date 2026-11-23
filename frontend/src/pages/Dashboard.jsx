import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, CircleDollarSign, PackageX, ReceiptText } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api, { errorMessage } from '../services/api';
import { Card, EmptyState, PageHeader, Spinner } from '../components/ui';
import DateRange from '../components/DateRange';
import { dayRange, localDayKey, toDateInput, todayLocal } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { formatStock, isLowStock } from '../utils/stockFormatter';

const lastSevenDays = () => Array.from({ length: 7 }, (_, i) => {
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
  return { key: toDateInput(day), label: day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), Faturamento: 0, Vendas: 0, Transferencias: 0 };
});

const Metric = ({ to, icon: Icon, label, value, tone }) => (
  <Link to={to} className={`metric-card metric-${tone}`}>
    <Icon size={20} aria-hidden="true" />
    <span>{label}</span>
    <strong>{value}</strong>
  </Link>
);

const Dashboard = () => {
  const today = todayLocal();
  const [range, setRange] = useState({ start: today, end: today });
  const [periodSales, setPeriodSales] = useState([]);
  const [weekSales, setWeekSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setLoading(true);
    const days = lastSevenDays();
    Promise.all([
      api.get('/sales', { params: dayRange(range.start, range.end) }),
      api.get('/sales', { params: dayRange(days[0].key, days[6].key) }),
      api.get('/products'),
    ]).then(([period, week, productList]) => {
      if (!alive) return;
      setPeriodSales(period.data);
      setWeekSales(week.data);
      setProducts(productList.data.filter((p) => p.active));
      setError('');
    }).catch((err) => {
      if (alive) setError(errorMessage(err, 'Não foi possível carregar o início.'));
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, [range]);

  const commercial = periodSales.filter((s) => !s.client?.is_internal);
  const transfers = periodSales.length - commercial.length;
  const revenue = commercial.reduce((sum, s) => sum + Number(s.total_price), 0);
  const lowStock = useMemo(() => products.filter(isLowStock).sort((a, b) => a.stock_quantity - b.stock_quantity), [products]);

  const chartData = useMemo(() => {
    const days = lastSevenDays();
    for (const sale of weekSales) {
      const day = days.find((d) => d.key === localDayKey(sale.date));
      if (!day) continue;
      if (sale.client?.is_internal) day.Transferencias += 1;
      else { day.Faturamento += Number(sale.total_price); day.Vendas += 1; }
    }
    return days;
  }, [weekSales]);

  const salesLink = `/sales?inicio=${range.start}&fim=${range.end}`;

  return (
    <div>
      <PageHeader title="Início" actions={<DateRange start={range.start} end={range.end} onChange={(start, end) => setRange({ start, end })} />} />
      {error && <div className="notice notice-danger">{error}</div>}
      {loading ? <Spinner /> : (
        <>
          <div className="metric-grid">
            <Metric to={`${salesLink}&tipo=venda`} icon={CircleDollarSign} tone="primary" label="Vendas no período" value={formatBRL(revenue)} />
            <Metric to={`${salesLink}&tipo=venda`} icon={ReceiptText} tone="neutral" label="Notas no período" value={commercial.length} />
            <Metric to="/products?filtro=baixo" icon={PackageX} tone="danger" label="Estoque baixo" value={`${lowStock.length} produtos`} />
            <Metric to={`${salesLink}&tipo=transferencia`} icon={ArrowRightLeft} tone="warning" label="Transferências" value={transfers} />
          </div>

          <div className="chart-grid">
            <Card>
              <h2 className="card-title">Vendas dos últimos 7 dias</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} width={84} tickFormatter={(v) => `R$ ${v.toLocaleString('pt-BR')}`} />
                    <Tooltip formatter={(value) => [formatBRL(value), 'Vendas']} />
                    <Area type="monotone" dataKey="Faturamento" stroke="var(--primary)" strokeWidth={2} fill="var(--primary-soft)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card>
              <h2 className="card-title">Notas e transferências por dia</h2>
              <div className="chart-box">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" stroke="var(--text-muted)" fontSize={12} tickLine={false} />
                    <YAxis stroke="var(--text-muted)" fontSize={12} tickLine={false} axisLine={false} allowDecimals={false} width={32} />
                    <Tooltip />
                    <Legend iconType="circle" />
                    <Bar dataKey="Vendas" fill="var(--primary)" radius={[3, 3, 0, 0]} name="Vendas" />
                    <Bar dataKey="Transferencias" fill="var(--warning)" radius={[3, 3, 0, 0]} name="Transferências" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <Card>
            <div className="cart-header">
              <h2 className="card-title">Produtos com menos de 1 fardo</h2>
              {lowStock.length > 6 && <Link to="/products?filtro=baixo" className="link-btn">Ver todos os {lowStock.length}</Link>}
            </div>
            {lowStock.length === 0 ? (
              <EmptyState title="Nenhum produto com estoque baixo" />
            ) : (
              <ul className="low-stock-list">
                {lowStock.slice(0, 6).map((p) => (
                  <li key={p.id}>
                    <span>{p.name}</span>
                    <strong className={Number(p.stock_quantity) <= 0 ? 'out-of-stock' : ''}>{formatStock(p.stock_quantity, p.units_per_bale)}</strong>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
};

export default Dashboard;
