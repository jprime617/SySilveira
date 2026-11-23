import { useEffect, useMemo, useState } from 'react';
import { MapPin, Printer, Truck } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, EmptyState, PageHeader, Spinner } from '../components/ui';
import DateRange from '../components/DateRange';
import Receipt from '../components/Receipt';
import { dayRange, formatDateTime, todayLocal } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { saleToReceipt } from '../utils/receipt';

const shortDate = (day) => day.split('-').reverse().join('/');

const Deliveries = () => {
  const today = todayLocal();
  const [range, setRange] = useState({ start: today, end: today });
  const [selected, setSelected] = useState('ALL');
  const [report, setReport] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printing, setPrinting] = useState(null); // { type: 'statement' } ou { type: 'receipt', receipt }

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.get('/delivery/reports', { params: dayRange(range.start, range.end) })
      .then((res) => { if (alive) { setReport(res.data); setError(''); } })
      .catch((err) => { if (alive) setError(errorMessage(err, 'Não foi possível carregar as entregas.')); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [range]);

  const visible = useMemo(() => report.filter((person) => {
    if (selected !== 'ALL') return String(person.id) === selected;
    return person.active || person.total_deliveries > 0;
  }), [report, selected]);

  const totalAmount = visible.reduce((sum, p) => sum + Number(p.total_amount), 0);
  const totalDeliveries = visible.reduce((sum, p) => sum + p.total_deliveries, 0);
  const selectedName = selected === 'ALL' ? 'Todos os entregadores e retiradas' : report.find((p) => String(p.id) === selected)?.name;

  const printNow = (job) => {
    setPrinting(job);
    setTimeout(() => window.print(), 100);
  };

  const printSale = (sale, person) => printNow({
    type: 'receipt',
    receipt: saleToReceipt({
      ...sale,
      delivery_type: person.id === 'pickup' ? 'PICKUP' : 'DELIVERY',
      deliveryPersonName: person.id === 'pickup' ? '' : person.name,
    }),
  });

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title="Entregas e fretes"
          description={`${totalDeliveries} pedidos, ${formatBRL(totalAmount)}`}
          actions={<Button onClick={() => printNow({ type: 'statement' })} disabled={!totalDeliveries}><Printer size={16} /> Imprimir extrato</Button>}
        />
        <Card className="filters-card">
          <DateRange start={range.start} end={range.end} onChange={(start, end) => setRange({ start, end })} />
          <div className="filters-row">
            <select className="form-select" aria-label="Entregador ou retirada" value={selected} onChange={(e) => setSelected(e.target.value)}>
              <option value="ALL">Todos os entregadores e retiradas</option>
              {report.filter((p) => p.id !== 'pickup').map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? '' : ' (inativo)'}</option>)}
              <option value="pickup">Só retirada no local</option>
            </select>
          </div>
        </Card>
        {error && <div className="notice notice-danger">{error}</div>}
        {loading ? <Spinner label="Carregando entregas..." /> : (
          <div className="delivery-grid">
            {visible.map((person) => (
              <Card key={person.id}>
                <div className="cart-header">
                  <h2 className="card-title"><Truck size={18} aria-hidden="true" /> {person.name}</h2>
                  <Badge tone="neutral">{person.total_deliveries} pedidos</Badge>
                </div>
                <p className="delivery-total">{formatBRL(person.total_amount)}</p>
                {person.sales.length === 0 ? (
                  <p className="form-hint">Sem pedidos neste período.</p>
                ) : (
                  <ul className="delivery-list">
                    {person.sales.map((sale) => (
                      <li key={sale.id}>
                        <div>
                          <strong>#{sale.id} {sale.client_name}</strong>
                          <small><MapPin size={12} aria-hidden="true" /> {sale.client_address || 'Endereço não informado'}</small>
                        </div>
                        <span>{formatBRL(sale.total)}</span>
                        <button type="button" className="icon-btn" aria-label={`Imprimir pedido ${sale.id}`} onClick={() => printSale(sale, person)}><Printer size={16} /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
            {visible.length === 0 && <EmptyState title="Nenhum entregador neste filtro" />}
          </div>
        )}
      </div>

      {printing?.type === 'receipt' && <Receipt receipt={printing.receipt} />}
      {printing?.type === 'statement' && (
        <div className="print-block statement">
          <h1>Extrato de entregas</h1>
          <p><strong>Período:</strong> {shortDate(range.start)} até {shortDate(range.end)}</p>
          <p><strong>Filtro:</strong> {selectedName}</p>
          <p><strong>Volume transportado:</strong> {formatBRL(totalAmount)} em {totalDeliveries} pedidos</p>
          {visible.filter((p) => p.total_deliveries > 0).map((person) => (
            <section key={person.id}>
              <h2>{person.name}: {formatBRL(person.total_amount)}</h2>
              <table>
                <thead><tr><th>Data</th><th>Pedido</th><th>Cliente</th><th className="align-right">Subtotal</th></tr></thead>
                <tbody>
                  {person.sales.map((sale) => (
                    <tr key={sale.id}>
                      <td>{formatDateTime(sale.date)}</td>
                      <td>#{sale.id}</td>
                      <td>{sale.client_name}</td>
                      <td className="align-right">{formatBRL(sale.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};

export default Deliveries;
