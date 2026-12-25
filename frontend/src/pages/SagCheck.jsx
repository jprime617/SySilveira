import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Plus, Printer, Truck } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, EmptyState, Modal, PageHeader, Spinner } from '../components/ui';
import DateRange from '../components/DateRange';
import SagDeliveryForm from '../components/SagDeliveryForm';
import SagNav from '../components/SagNav';
import { useFeedback } from '../components/feedbackContext';
import { dayRange, formatDateTime, localDayKey, todayLocal } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { deliveryTotal, describeItems, summarize } from '../utils/sag';

const isDay = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value));
const shortDate = (day) => day.split('-').reverse().join('/');
const formatTime = (value) => new Date(value).toLocaleTimeString('pt-BR', { timeStyle: 'short' });

// Conferir: lista e relatório. No computador aparecem juntos; no celular, um de cada vez pela barra de baixo.
const SagCheck = () => {
  const { toast, toastError, confirm } = useFeedback();
  const [deliveries, setDeliveries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const lastLoad = useRef(0);
  const [params] = useSearchParams();
  const view = params.get('tela') === 'relatorio' ? 'relatorio' : 'entregas'; // só muda algo no celular
  const [range, setRange] = useState(() => {
    const [start, end] = [params.get('inicio'), params.get('fim')];
    return isDay(start) && isDay(end) ? { start, end } : { start: todayLocal(), end: todayLocal() };
  });

  const load = useCallback(async () => {
    const current = ++lastLoad.current; // ignora resposta atrasada de um período anterior
    try {
      const { data } = await api.get('/sag/deliveries', { params: dayRange(range.start, range.end) });
      if (current !== lastLoad.current) return;
      setDeliveries(data);
      setError('');
    } catch (err) {
      if (current === lastLoad.current) setError(errorMessage(err, 'Não foi possível carregar as entregas.'));
    } finally {
      if (current === lastLoad.current) setLoading(false);
    }
  }, [range]);

  useEffect(() => { load(); }, [load]);

  const report = useMemo(() => summarize(deliveries), [deliveries]);
  const oneDay = range.start === range.end;
  const period = oneDay ? shortDate(range.start) : `${shortDate(range.start)} até ${shortDate(range.end)}`;

  const saved = (delivery) => {
    setEditing(null);
    const day = localDayKey(delivery.delivered_at);
    if (day < range.start || day > range.end) setRange({ start: day, end: day }); // mostra o dia para onde a entrega foi
    else load();
  };

  const setCanceled = async (delivery, canceled) => {
    setEditing(null);
    if (canceled && !(await confirm({
      title: `Cancelar a entrega de ${delivery.client_name}?`,
      message: 'Ela sai do total, mas continua na lista e pode ser reativada.',
      confirmLabel: 'Cancelar entrega',
      danger: true,
    }))) return;
    try {
      await api.put(`/sag/deliveries/${delivery.id}/canceled`, { canceled });
      toast(canceled ? 'Entrega cancelada.' : 'Entrega reativada.');
      load();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível alterar a entrega.'));
    }
  };

  const reactivate = async (delivery) => {
    if (await confirm({
      title: `Reativar a entrega de ${delivery.client_name}?`,
      message: 'Ela volta a contar no total.',
      confirmLabel: 'Reativar entrega',
    })) setCanceled(delivery, false);
  };

  return (
    <div>
      <div className="sag-view no-print" data-view={view}>
        <PageHeader title="Conferir entregas" description="Toque em uma entrega para corrigir ou cancelar." actions={<Link className="btn btn-primary" to="/agua-e-gas/lancar"><Plus size={16} /> Lançar entrega</Link>} />
        {error && <div className="notice notice-danger">{error}</div>}

        <Card className="filters-card">
          <DateRange start={range.start} end={range.end} onChange={(start, end) => setRange({ start, end })} />
        </Card>

        <section className="sag-report" aria-label="Relatório">
          <div className="sag-total">
            <p>{period}<strong>{formatBRL(report.total)}</strong>{report.quantity} un. entregues</p>
            <Button variant="outline" onClick={() => window.print()} disabled={loading || !report.quantity}><Printer size={16} /> Imprimir relatório</Button>
          </div>
          <div className="delivery-grid">
            {report.people.map((person) => (
              <Card key={person.name}>
                <div className="cart-header">
                  <h2 className="card-title"><Truck size={18} aria-hidden="true" /> {person.name}</h2>
                  <Badge tone="neutral">{person.quantity} un.</Badge>
                </div>
                <p className="delivery-total">{formatBRL(person.total)}</p>
                <ul className="delivery-list">
                  {person.products.map((p) => <li key={p.name}><div><strong>{p.name}</strong><small>{p.quantity} un.</small></div><span>{formatBRL(p.total)}</span></li>)}
                </ul>
              </Card>
            ))}
          </div>
          {!loading && !report.quantity && <p className="form-hint">As entregas lançadas neste período aparecem somadas aqui, por entregador.</p>}
        </section>

        <Card className="sag-deliveries">
          <h2 className="card-title">Entregas lançadas</h2>
          {loading ? <Spinner label="Carregando entregas..." /> : deliveries.length === 0 ? (
            <EmptyState title="Nenhuma entrega neste período">Escolha outro período ou lance uma entrega.</EmptyState>
          ) : (
            <ul className="sag-list">
              {deliveries.map((d) => (
                <li key={d.id}>
                  <button type="button" className={`sag-row ${d.canceled_at ? 'canceled' : ''}`} onClick={() => (d.canceled_at ? reactivate(d) : setEditing(d))}>
                    <time dateTime={d.delivered_at}>{oneDay ? formatTime(d.delivered_at) : formatDateTime(d.delivered_at)}</time>
                    <strong className="client">{d.client_name}</strong>
                    <span className="product">{describeItems(d)}</span>
                    <span className="person">{d.delivery_person}{d.canceled_at && <> <Badge tone="danger">Cancelada</Badge></>}</span>
                    <b>{formatBRL(deliveryTotal(d))}</b>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <SagNav />
      </div>

      {editing && (
        <Modal title="Editar entrega" onClose={() => setEditing(null)}>
          <SagDeliveryForm delivery={editing} onSaved={saved} onCancelDelivery={() => setCanceled(editing, true)} />
        </Modal>
      )}

      <div className="print-block statement">
        <h1>Entregas de água e gás</h1>
        <p><strong>Período:</strong> {period}</p>
        <p><strong>Total:</strong> {report.quantity} un., {formatBRL(report.total)}</p>
        {report.people.map((person) => (
          <section key={person.name}>
            <h2>{person.name}: {person.quantity} un., {formatBRL(person.total)}</h2>
            <p>{person.products.map((p) => `${p.name}: ${p.quantity} un. (${formatBRL(p.total)})`).join(' | ')}</p>
            <table>
              <thead><tr><th>Data e hora</th><th>Cliente</th><th>Produto</th><th className="align-right">Valor</th></tr></thead>
              <tbody>
                {person.deliveries.map((d) => (
                  <tr key={d.id}>
                    <td>{formatDateTime(d.delivered_at)}</td>
                    <td>{d.client_name}</td>
                    <td>{describeItems(d)}</td>
                    <td className="align-right">{formatBRL(deliveryTotal(d))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
      </div>
    </div>
  );
};

export default SagCheck;
