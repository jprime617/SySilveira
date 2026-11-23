import { useEffect, useState } from 'react';
import { Lock, Unlock } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, DataTable, EmptyState, FormField, PageHeader, Spinner } from '../components/ui';
import { useFeedback } from '../components/feedbackContext';
import MoneyInput from '../components/MoneyInput';
import { formatDateTime } from '../utils/dates';
import { formatBRL } from '../utils/money';

const Difference = ({ session }) => {
  if (session.status !== 'CLOSED') return 'Em aberto';
  const diff = Number(session.declared_balance) - Number(session.closing_balance);
  if (Math.abs(diff) < 0.005) return <Badge tone="success">Bateu</Badge>;
  return diff < 0
    ? <Badge tone="danger">Falta {formatBRL(Math.abs(diff))}</Badge>
    : <Badge tone="warning">Sobra {formatBRL(diff)}</Badge>;
};

const CashControl = () => {
  const { toast, toastError, confirm } = useFeedback();
  const [sessions, setSessions] = useState([]);
  const [current, setCurrent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [amount, setAmount] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      const [list, open] = await Promise.all([api.get('/cash'), api.get('/cash/current')]);
      setSessions(list.data);
      setCurrent(open.data);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível carregar o caixa.'));
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, []);

  const openCash = async (e) => {
    e.preventDefault();
    if (amount === null) { toastError('Informe o troco inicial.'); return; }
    setSaving(true);
    try {
      await api.post('/cash/open', { opening_balance: amount });
      setAmount(null);
      toast('Caixa aberto.');
      await load();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível abrir o caixa.'));
    } finally {
      setSaving(false);
    }
  };

  const closeCash = async (e) => {
    e.preventDefault();
    if (amount === null) { toastError('Informe o dinheiro contado na gaveta.'); return; }
    const ok = await confirm({
      title: 'Fechar o caixa?',
      message: `Você contou ${formatBRL(amount)}. O sistema esperava ${formatBRL(current.current_balance)}.`,
      confirmLabel: 'Fechar caixa',
    });
    if (!ok) return;
    setSaving(true);
    try {
      await api.post('/cash/close', { declared_balance: amount });
      setAmount(null);
      toast('Caixa fechado.');
      await load();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível fechar o caixa.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Carregando caixa..." />;

  return (
    <div>
      <PageHeader title="Caixa" description="Opcional: as vendas funcionam com o caixa aberto ou fechado." />
      <Card>
        {current ? (
          <>
            <div className="cart-header">
              <h2 className="card-title"><Unlock size={18} aria-hidden="true" /> Caixa aberto</h2>
              <Badge tone="success">Em operação</Badge>
            </div>
            <p className="form-hint">Aberto por {current.user?.name || 'conta removida'} em {formatDateTime(current.opened_at)}</p>
            <div className="cash-grid">
              <div><span>Troco inicial</span><strong>{formatBRL(current.opening_balance)}</strong></div>
              <div><span>Vendas do turno</span><strong>{formatBRL(current.sales_total)}</strong></div>
              <div><span>Esperado no caixa</span><strong>{formatBRL(current.current_balance)}</strong></div>
            </div>
            <form onSubmit={closeCash} className="inline-form">
              <FormField label="Dinheiro contado na gaveta (R$)"><MoneyInput value={amount} onChange={setAmount} required /></FormField>
              <Button type="submit" variant="danger-outline" disabled={saving}><Lock size={16} /> Fechar caixa</Button>
            </form>
          </>
        ) : (
          <>
            <h2 className="card-title"><Lock size={18} aria-hidden="true" /> Nenhum caixa aberto</h2>
            <form onSubmit={openCash} className="inline-form">
              <FormField label="Troco inicial (R$)"><MoneyInput value={amount} onChange={setAmount} required /></FormField>
              <Button type="submit" variant="success" disabled={saving}><Unlock size={16} /> Abrir caixa</Button>
            </form>
          </>
        )}
      </Card>
      <Card>
        <h2 className="card-title">Turnos anteriores</h2>
        <DataTable
          rows={sessions}
          empty={<EmptyState title="Nenhum turno registrado" />}
          columns={[
            { header: 'Operador', render: (s) => s.user?.name || 'Conta removida' },
            { header: 'Abertura', render: (s) => formatDateTime(s.opened_at) },
            { header: 'Fechamento', render: (s) => (s.closed_at ? formatDateTime(s.closed_at) : 'Em aberto') },
            { header: 'Troco', align: 'right', render: (s) => formatBRL(s.opening_balance) },
            { header: 'Esperado', align: 'right', render: (s) => (s.closing_balance === null ? 'Em aberto' : formatBRL(s.closing_balance)) },
            { header: 'Contado', align: 'right', render: (s) => (s.declared_balance === null ? 'Em aberto' : formatBRL(s.declared_balance)) },
            { header: 'Diferença', render: (s) => <Difference session={s} /> },
          ]}
        />
      </Card>
    </div>
  );
};

export default CashControl;
