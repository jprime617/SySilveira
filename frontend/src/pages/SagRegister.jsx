import { useCallback, useEffect, useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import { ChevronRight, Plus } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, EmptyState, FormField, Modal, PageHeader, Segmented, Spinner } from '../components/ui';
import MoneyInput from '../components/MoneyInput';
import SagClientPrices from '../components/SagClientPrices';
import SagNav from '../components/SagNav';
import { useFeedback } from '../components/feedbackContext';
import { formatBRL } from '../utils/money';
import { matchesQuery } from '../utils/search';

const REGISTERS = {
  clientes: { api: '/sag/clients', title: 'Clientes', one: 'cliente', example: 'Ex.: Dona Ana', detail: (row) => row.address },
  produtos: { api: '/sag/products', title: 'Produtos', one: 'produto', example: 'Ex.: Gás Liquigás', detail: (row) => formatBRL(row.unit_price) },
  entregadores: { api: '/sag/delivery-people', title: 'Entregadores', one: 'entregador', example: 'Ex.: Beto', detail: () => null },
};

const RegisterDialog = ({ kind, row, products, prices, onClose, onSaved, onPricesChanged }) => {
  const { toast, toastError, confirm } = useFeedback();
  const register = REGISTERS[kind];
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState('data');
  const [form, setForm] = useState({
    name: row?.name || '',
    ...(kind === 'clientes' && { address: row?.address || '' }),
    ...(kind === 'produtos' && { unit_price: row ? Number(row.unit_price) : null }),
  });
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const send = async (data, message) => {
    setSaving(true);
    try {
      const { data: saved } = row ? await api.put(`${register.api}/${row.id}`, data) : await api.post(register.api, data);
      toast(`${saved.name}: ${message}.`);
      onSaved();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar o cadastro.'));
      setSaving(false);
    }
  };

  const save = (e) => {
    e.preventDefault();
    if (form.unit_price === null) toastError('Informe o valor.');
    else send(form, row ? 'cadastro atualizado' : 'cadastro criado');
  };

  const toggleActive = async () => {
    if (row.active && !(await confirm({
      title: `Inativar ${row.name}?`,
      message: 'Não aparece mais para lançar, mas continua nas entregas antigas e nos relatórios.',
      confirmLabel: `Inativar ${register.one}`,
      danger: true,
    }))) return;
    send({ active: !row.active }, row.active ? 'cadastro inativado' : 'cadastro reativado');
  };

  return (
    <Modal title={row ? `Editar ${register.one}` : `Novo ${register.one}`} onClose={onClose}>
      {row && kind === 'clientes' && (
        <div className="panel-tabs">
          <Segmented label="Seção" value={tab} onChange={setTab} options={[{ value: 'data', label: 'Dados' }, { value: 'prices', label: 'Preços combinados' }]} />
        </div>
      )}
      {tab === 'prices' ? <SagClientPrices client={row} products={products} prices={prices} onChanged={onPricesChanged} /> : (
      <form onSubmit={save}>
        <FormField label="Nome" hint={row && 'Mudar o nome também atualiza as entregas já lançadas.'}>
          <input className="form-input" placeholder={register.example} value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={255} required autoFocus={!row} autoComplete="off" autoCapitalize="words" />
        </FormField>
        {kind === 'clientes' && (
          <FormField label="Endereço (opcional)">
            <input className="form-input" value={form.address} onChange={(e) => set({ address: e.target.value })} maxLength={255} autoComplete="off" />
          </FormField>
        )}
        {kind === 'produtos' && (
          <FormField label="Valor de cada (R$)" hint="Já vem preenchido ao lançar. Mudar aqui não altera entregas antigas.">
            <MoneyInput value={form.unit_price} onChange={(unit_price) => set({ unit_price })} required />
          </FormField>
        )}
        <div className="dialog-actions">
          {row && <Button variant={row.active ? 'danger-outline' : 'outline'} onClick={toggleActive} disabled={saving}>{row.active ? 'Inativar' : 'Reativar'}</Button>}
          <Button type="submit" disabled={saving}>{saving ? 'Salvando...' : row ? 'Salvar alterações' : `Cadastrar ${register.one}`}</Button>
        </div>
      </form>
      )}
    </Modal>
  );
};

const SagRegister = ({ kind }) => {
  const register = REGISTERS[kind];
  const [rows, setRows] = useState([]);
  const [pricing, setPricing] = useState({ products: [], prices: [] }); // só na aba Clientes
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [dialog, setDialog] = useState(null);

  const load = useCallback(async () => {
    try {
      const [list, products, prices] = await Promise.all([
        api.get(register.api),
        ...(kind === 'clientes' ? [api.get('/sag/products'), api.get('/sag/client-prices')] : []),
      ]);
      setRows(list.data);
      if (prices) setPricing({ products: products.data, prices: prices.data });
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível carregar os cadastros.'));
    } finally {
      setLoading(false);
    }
  }, [kind, register]);

  useEffect(() => { load(); }, [load]);

  const withPrice = useMemo(() => new Set(kind === 'clientes' ? pricing.prices.filter((p) => p.active).map((p) => p.client_id) : []), [kind, pricing]);

  const visible = useMemo(
    () => rows.filter((row) => (showInactive || row.active) && matchesQuery(`${row.name} ${row.address || ''}`, query)),
    [rows, showInactive, query],
  );

  return (
    <div className="sag-view">
      <PageHeader title={register.title} description="Cadastro só de água e gás, separado do sistema de bebidas." />
      <nav className="sag-tabs" aria-label="Cadastros de água e gás">
        {Object.entries(REGISTERS).map(([key, { title }]) => <NavLink key={key} to={`/agua-e-gas/${key}`} replace>{title}</NavLink>)}
      </nav>
      <div className="sag-tools">
        <input className="form-input" type="search" aria-label={`Buscar ${register.one}`} placeholder={`Buscar ${register.one}`} value={query} onChange={(e) => setQuery(e.target.value)} />
        <Button onClick={() => setDialog({})}><Plus size={18} aria-hidden="true" /> Novo {register.one}</Button>
        <label className="check-field"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Mostrar inativos</label>
      </div>
      {error && <div className="notice notice-danger">{error}</div>}
      <Card>
        {loading ? <Spinner label="Carregando cadastros..." /> : visible.length === 0 ? (
          <EmptyState title={rows.length ? `Nenhum ${register.one} neste filtro` : `Nenhum ${register.one} cadastrado`}>
            {rows.length ? 'Mude a busca ou marque "Mostrar inativos".' : 'Cadastre aqui ou digite o nome ao lançar uma entrega: ele entra no cadastro sozinho.'}
          </EmptyState>
        ) : (
          <ul className="sag-list">
            {visible.map((row) => (
              <li key={row.id}>
                <button type="button" className={`sag-row register ${row.active ? '' : 'canceled'}`} onClick={() => setDialog({ row })}>
                  <span><strong>{row.name}</strong>{!row.active && <> <Badge>Inativo</Badge></>}{withPrice.has(row.id) && <> <Badge tone="info">Preço combinado</Badge></>}</span>
                  <span className="detail">{register.detail(row)}</span>
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <SagNav />
      {dialog && <RegisterDialog kind={kind} row={dialog.row} {...pricing} onPricesChanged={load} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}
    </div>
  );
};

export const SagClients = () => <SagRegister kind="clientes" />;
export const SagProducts = () => <SagRegister kind="produtos" />;
export const SagDeliveryPeople = () => <SagRegister kind="entregadores" />;
