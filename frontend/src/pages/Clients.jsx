import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Pencil, Plus, Power, Upload } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, DataTable, EmptyState, FormField, Modal, PageHeader, Segmented, Spinner } from '../components/ui';
import { useFeedback } from '../components/feedbackContext';
import CsvImportDialog from '../components/CsvImportDialog';
import { useUrlFilters } from '../components/useUrlFilters';
import MoneyInput from '../components/MoneyInput';
import ProductPicker from '../components/ProductPicker';
import { parseCsv, previewClients } from '../utils/csv';
import { formatDateTime } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { matchesQuery } from '../utils/search';

const PriceRow = ({ rule, clientId, onChanged }) => {
  const { toast, toastError, confirm } = useFeedback();
  const [price, setPrice] = useState(Number(rule.agreed_price));
  const normal = Number(rule.product?.base_price) || 0;
  const diff = (price ?? 0) - normal;

  const send = async (body, message) => {
    try {
      await api.put(`/clients/${clientId}/prices/${rule.product_id}`, body);
      toast(message);
      onChanged();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível alterar o preço.'));
    }
  };

  const save = () => {
    if (price === null) { toastError('Preço inválido.'); return; }
    send({ agreed_price: price }, 'Preço combinado atualizado.');
  };

  const end = async () => {
    const ok = await confirm({
      title: `Encerrar preço de ${rule.product?.name}?`,
      message: 'O cliente volta ao preço normal. A regra fica guardada e pode ser reativada.',
      confirmLabel: 'Encerrar preço',
      danger: true,
    });
    if (ok) send({ active: false }, 'Preço combinado encerrado.');
  };

  return (
    <li className={rule.active ? '' : 'row-inactive'}>
      <div className="cell-stack">
        <strong>{rule.product?.name}</strong>
        <small>
          Normal {formatBRL(normal)}, diferença {formatBRL(diff)}
          {!rule.active && `, encerrado em ${formatDateTime(rule.updated_at || rule.updatedAt)}`}
        </small>
      </div>
      {rule.active ? (
        <div className="price-rule-actions">
          <MoneyInput aria-label={`Preço combinado de ${rule.product?.name}`} value={price} onChange={setPrice} />
          <Button variant="outline" onClick={save} disabled={price === Number(rule.agreed_price)}>Salvar</Button>
          <Button variant="danger-outline" onClick={end}>Encerrar</Button>
        </div>
      ) : (
        <div className="price-rule-actions">
          <span>{formatBRL(rule.agreed_price)}</span>
          <Button variant="outline" onClick={() => send({ active: true }, 'Preço combinado reativado.')}>Reativar</Button>
        </div>
      )}
    </li>
  );
};

const ClientPrices = ({ client, products, onChanged }) => {
  const { toast, toastError } = useFeedback();
  const [rules, setRules] = useState(null);
  const [product, setProduct] = useState(null);
  const [price, setPrice] = useState(null);

  const load = async () => {
    try {
      const { data } = await api.get(`/clients/${client.id}/prices`, { params: { include_ended: true } });
      setRules(data);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível carregar os preços.'));
      setRules([]);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [client.id]);

  const refresh = () => { load(); onChanged(); };

  const add = async (e) => {
    e.preventDefault();
    if (!product || price === null) { toastError('Escolha o produto e informe o preço.'); return; }
    try {
      await api.post(`/clients/${client.id}/prices`, { product_id: product.id, agreed_price: price });
      toast('Preço combinado salvo.');
      setProduct(null);
      setPrice(null);
      refresh();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar o preço.'));
    }
  };

  if (!rules) return <Spinner />;

  return (
    <div>
      <form onSubmit={add} className="price-add">
        <div className="form-group">
          <span className="form-label">Produto</span>
          <ProductPicker products={products.filter((p) => p.active)} selected={product} onSelect={(p) => { setProduct(p); setPrice(Number(p.base_price)); }} />
        </div>
        <FormField label="Preço do fardo (R$)"><MoneyInput value={price} onChange={setPrice} /></FormField>
        <Button type="submit"><Plus size={16} /> Adicionar</Button>
      </form>
      {rules.length === 0
        ? <EmptyState title="Nenhum preço combinado">Este cliente paga o preço normal.</EmptyState>
        : <ul className="price-rules">{rules.map((rule) => <PriceRow key={`${rule.id}-${rule.updated_at || rule.updatedAt}`} rule={rule} clientId={client.id} onChanged={refresh} />)}</ul>}
    </div>
  );
};

const ClientPanel = ({ client, products, onClose, onSaved, onPricesChanged }) => {
  const { toast, toastError } = useFeedback();
  const [tab, setTab] = useState('data');
  const [form, setForm] = useState({ name: client?.name || '', address: client?.address || '', is_internal: Boolean(client?.is_internal) });
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (client) await api.put(`/clients/${client.id}`, form);
      else await api.post('/clients', form);
      toast(client ? 'Cliente atualizado.' : 'Cliente cadastrado.');
      onSaved();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar o cliente.'));
      setSaving(false);
    }
  };

  return (
    <Modal title={client ? client.name : 'Novo cliente'} onClose={onClose} side>
      {client && (
        <div className="panel-tabs">
          <Segmented label="Seção" value={tab} onChange={setTab} options={[{ value: 'data', label: 'Dados' }, { value: 'prices', label: 'Preços combinados' }]} />
        </div>
      )}
      {tab === 'prices' ? <ClientPrices client={client} products={products} onChanged={onPricesChanged} /> : (
        <form onSubmit={save}>
          <FormField label="Nome ou razão social">
            <input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required autoFocus={!client} />
          </FormField>
          <FormField label="Endereço">
            <input className="form-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </FormField>
          <label className="check-field">
            <input type="checkbox" checked={form.is_internal} onChange={(e) => setForm({ ...form, is_internal: e.target.checked })} />
            Cliente interno (transferência, valor R$ 0,00)
          </label>
          <div className="dialog-actions">
            <Button variant="outline" onClick={onClose}>Voltar</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Salvando...' : client ? 'Salvar alterações' : 'Cadastrar cliente'}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
};

const Clients = () => {
  const [filters, setFilter] = useUrlFilters();
  const query = filters.busca || '';
  const filter = filters.filtro || 'todos';
  const sort = filters.ordem || 'nome';

  const { toast, toastError, confirm } = useFeedback();
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [prices, setPrices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState(null);
  const [csvPreview, setCsvPreview] = useState(null);
  const fileRef = useRef(null);

  const load = async () => {
    try {
      const [c, p, r] = await Promise.all([api.get('/clients'), api.get('/products'), api.get('/client_prices')]);
      setClients(c.data);
      setProducts(p.data);
      setPrices(r.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível carregar os clientes.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const withPrice = useMemo(() => new Set(prices.map((p) => p.client_id)), [prices]);

  const visible = useMemo(() => {
    const list = clients.filter((c) => {
      if (filter === 'inativos') { if (c.active) return false; } else if (!c.active) return false;
      if (filter === 'preco' && !withPrice.has(c.id)) return false;
      if (filter === 'interno' && !c.is_internal) return false;
      return matchesQuery(`${c.name} ${c.address || ''}`, query);
    });
    const byName = (a, b) => a.name.localeCompare(b.name, 'pt-BR');
    const byLastSale = (a, b) => new Date(b.last_sale_at || 0) - new Date(a.last_sale_at || 0);
    return [...list].sort(sort === 'compra' ? byLastSale : byName);
  }, [clients, filter, query, sort, withPrice]);

  const toggleActive = async (client) => {
    const next = !client.active;
    if (!next) {
      const ok = await confirm({
        title: `Inativar ${client.name}?`,
        message: 'Ele some do PDV, mas as notas antigas continuam iguais.',
        confirmLabel: 'Inativar cliente',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await api.put(`/clients/${client.id}`, { active: next });
      toast(next ? `${client.name} reativado.` : `${client.name} inativado.`);
      load();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível alterar o cliente.'));
    }
  };

  const readCsv = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const preview = previewClients(parseCsv(await file.text()), clients);
    if (preview.length === 0) toastError('O arquivo não tem linhas de cliente.');
    else setCsvPreview(preview);
  };

  return (
    <div>
      <PageHeader
        title="Clientes"
        description={`${visible.length} de ${clients.filter((c) => c.active).length} ativos`}
        actions={(
          <>
            <a href="/modelo_clientes.csv" download className="btn btn-outline"><Download size={16} /> Modelo CSV</a>
            <input type="file" accept=".csv" hidden ref={fileRef} onChange={readCsv} />
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importar CSV</Button>
            <Button onClick={() => setPanel({})}><Plus size={16} /> Novo cliente</Button>
          </>
        )}
      />
      <Card className="filters-card">
        <div className="filters-row">
          <input className="form-input" type="search" aria-label="Buscar cliente" placeholder="Nome ou endereço" value={query} onChange={(e) => setFilter({ busca: e.target.value })} />
          <select className="form-select" aria-label="Filtro" value={filter} onChange={(e) => setFilter({ filtro: e.target.value === 'todos' ? '' : e.target.value })}>
            <option value="todos">Todos os ativos</option>
            <option value="preco">Com preço combinado</option>
            <option value="interno">Internos</option>
            <option value="inativos">Mostrar inativos</option>
          </select>
          <select className="form-select" aria-label="Ordenar" value={sort} onChange={(e) => setFilter({ ordem: e.target.value === 'nome' ? '' : e.target.value })}>
            <option value="nome">Ordem alfabética</option>
            <option value="compra">Última compra</option>
          </select>
        </div>
      </Card>
      {error && <div className="notice notice-danger">{error}</div>}
      <Card>
        {loading ? <Spinner label="Carregando clientes..." /> : (
          <DataTable
            rows={visible}
            rowClass={(c) => (c.active ? '' : 'row-inactive')}
            empty={<EmptyState title="Nenhum cliente neste filtro">Mude a busca ou cadastre um cliente novo.</EmptyState>}
            columns={[
              {
                header: 'Cliente',
                render: (c) => (
                  <span className="cell-badges">
                    <strong>{c.name}</strong>
                    {c.is_internal && <Badge tone="warning">Interno</Badge>}
                    {withPrice.has(c.id) && <Badge tone="info">Preço combinado</Badge>}
                  </span>
                ),
              },
              { header: 'Endereço', render: (c) => c.address || 'Não informado' },
              { header: 'Última compra', render: (c) => (c.last_sale_at ? formatDateTime(c.last_sale_at) : 'Nunca comprou') },
              {
                header: 'Ações',
                align: 'right',
                render: (c) => (
                  <span className="row-actions">
                    <Button variant="outline" onClick={() => setPanel({ client: c })}><Pencil size={15} /> Abrir</Button>
                    <Button variant="outline" title={c.active ? 'Inativar' : 'Reativar'} aria-label={`${c.active ? 'Inativar' : 'Reativar'} ${c.name}`} onClick={() => toggleActive(c)}><Power size={15} /></Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Card>

      {panel && (
        <ClientPanel
          key={panel.client?.id || 'new'}
          client={panel.client}
          products={products}
          onClose={() => setPanel(null)}
          onSaved={() => { setPanel(null); load(); }}
          onPricesChanged={load}
        />
      )}
      {csvPreview && (
        <CsvImportDialog
          preview={csvPreview}
          nameOf={(row) => row.name}
          onClose={() => setCsvPreview(null)}
          onConfirm={async (rows) => {
            const { data } = await api.post('/clients/bulk', { clients: rows });
            await load();
            return data.results;
          }}
        />
      )}
    </div>
  );
};

export default Clients;
