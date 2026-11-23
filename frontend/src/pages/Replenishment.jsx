import { useEffect, useMemo, useRef, useState } from 'react';
import { FileCode, Plus, Trash2, Upload } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, DataTable, EmptyState, FormField, PageHeader, Segmented, Spinner } from '../components/ui';
import { useFeedback } from '../components/feedbackContext';
import DateRange from '../components/DateRange';
import MoneyInput from '../components/MoneyInput';
import ProductPicker from '../components/ProductPicker';
import { datePresets, formatDateTime, localDayKey } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { matchesQuery, normalizeText } from '../utils/search';
import { formatStock } from '../utils/stockFormatter';
import { readJson, removeKey, writeJson } from '../utils/storage';

const QUEUE_KEY = '@SySilveira:replenishmentQueue';
const UNIT_OPTIONS = [{ value: 'BALE', label: 'Fardos' }, { value: 'UNIT', label: 'Unidades' }];

const costPerBale = (product, quantity, type, cost) => {
  const qty = Number(quantity);
  const upb = Number(product?.units_per_bale) || 1;
  const bales = type === 'BALE' ? qty : qty / upb;
  return bales > 0 && cost !== null ? Number(cost) / bales : null;
};

const validQty = (value) => Number.isInteger(Number(value)) && Number(value) > 0;

const matchProduct = (products, code, name) => {
  const wantedName = normalizeText(name);
  return products.find((p) => normalizeText(p.sku) === normalizeText(code))
    || products.find((p) => normalizeText(p.name) === wantedName)
    || products.find((p) => normalizeText(p.name).includes(wantedName) || wantedName.includes(normalizeText(p.name)))
    || null;
};

const parseInvoice = (xmlText, products) => {
  const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('XML inválido');
  const text = (node, tag) => node.getElementsByTagName(tag)[0]?.textContent || '';
  const key = text(doc, 'chNFe') || doc.getElementsByTagName('infNFe')[0]?.getAttribute('Id')?.replace('NFe', '') || 'XML importado';

  const rows = [...doc.getElementsByTagName('det')].flatMap((det, index) => {
    const prod = det.getElementsByTagName('prod')[0];
    if (!prod) return [];
    const code = text(prod, 'cProd');
    const name = text(prod, 'xProd');
    const quantity = Number(text(prod, 'qCom')) || 0;
    const unitPrice = Number(text(prod, 'vUnCom')) || 0;
    const xmlUnit = text(prod, 'uCom').toUpperCase();
    return [{
      id: index,
      code,
      name,
      xmlUnit,
      product: matchProduct(products, code, name),
      quantity: String(quantity),
      type: xmlUnit.includes('FD') || xmlUnit.includes('CX') ? 'BALE' : 'UNIT',
      cost: Math.round(unitPrice * quantity * 100) / 100,
      include: true,
    }];
  });
  return { key, rows };
};

const InvoiceReview = ({ invoice, products, onChange, onConfirm, onCancel }) => {
  const update = (id, patch) => onChange({ ...invoice, rows: invoice.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) });
  const included = invoice.rows.filter((r) => r.include);
  const pending = included.filter((r) => !r.product || !validQty(r.quantity) || r.cost === null || r.cost <= 0);

  return (
    <Card>
      <h2 className="card-title">Conferir itens da nota</h2>
      <p className="form-hint invoice-key">Chave: {invoice.key}</p>
      <ul className="invoice-rows">
        {invoice.rows.map((row) => {
          const unit = costPerBale(row.product, row.quantity, row.type, row.cost);
          return (
            <li key={row.id} className={!row.include ? 'row-inactive' : !row.product ? 'row-attention' : ''}>
              <div className="invoice-row-head">
                <div className="cell-stack">
                  <strong>{row.name}</strong>
                  <small>Cód. {row.code}, unidade na nota: {row.xmlUnit || 'não informada'}</small>
                </div>
                {row.include && !row.product && <Badge tone="danger">Sem produto</Badge>}
                <label className="check-field">
                  <input type="checkbox" checked={row.include} onChange={(e) => update(row.id, { include: e.target.checked })} /> Incluir
                </label>
              </div>
              {row.include && (
                <div className="invoice-row-fields">
                  <div className="form-group grow">
                    <span className="form-label">Produto no sistema</span>
                    <ProductPicker products={products} selected={row.product} onSelect={(product) => update(row.id, { product })} />
                  </div>
                  <FormField label="Quantidade" error={validQty(row.quantity) ? '' : 'Número inteiro'}>
                    <input className="form-input" inputMode="numeric" value={row.quantity} onChange={(e) => update(row.id, { quantity: e.target.value })} />
                  </FormField>
                  <div className="form-group">
                    <span className="form-label">Entrada em</span>
                    <Segmented label={`Unidade de ${row.name}`} value={row.type} onChange={(type) => update(row.id, { type })} options={UNIT_OPTIONS} />
                  </div>
                  <FormField label="Custo total (R$)" hint={unit !== null ? `${formatBRL(unit)} por fardo` : undefined}>
                    <MoneyInput value={row.cost} onChange={(cost) => update(row.id, { cost })} />
                  </FormField>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {pending.length > 0 && <p className="notice notice-warning">Falta conferir {pending.length} {pending.length === 1 ? 'linha' : 'linhas'}: escolha o produto, corrija os valores ou desmarque Incluir.</p>}
      <div className="dialog-actions">
        <Button variant="outline" onClick={onCancel}>Descartar XML</Button>
        <Button disabled={pending.length > 0 || included.length === 0} onClick={() => onConfirm(included)}>Enviar {included.length} itens para a fila</Button>
      </div>
    </Card>
  );
};

const History = () => {
  const presets = datePresets();
  const [range, setRange] = useState({ start: presets.month.start, end: presets.month.end });
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/replenishments')
      .then((res) => setRows(res.data))
      .catch((err) => { setRows([]); setError(errorMessage(err, 'Não foi possível carregar o histórico.')); });
  }, []);

  const visible = useMemo(() => (rows || []).filter((r) => {
    const day = localDayKey(r.created_at || r.createdAt);
    return day >= range.start && day <= range.end && matchesQuery(`${r.product?.name || ''} ${r.product?.sku || ''} ${r.invoice_key || ''}`, query);
  }), [rows, range, query]);

  return (
    <>
      <Card className="filters-card">
        <DateRange start={range.start} end={range.end} onChange={(start, end) => setRange({ start, end })} />
        <div className="filters-row">
          <input className="form-input" type="search" aria-label="Buscar entrada" placeholder="Produto ou chave da NF" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </Card>
      {error && <div className="notice notice-danger">{error}</div>}
      <Card>
        {!rows ? <Spinner /> : (
          <DataTable
            rows={visible}
            empty={<EmptyState title="Nenhuma entrada neste período" />}
            columns={[
              { header: 'Data', render: (r) => formatDateTime(r.created_at || r.createdAt) },
              { header: 'Produto', render: (r) => <span className="cell-stack"><strong>{r.product?.name}</strong><small>{r.product?.sku}</small></span> },
              { header: 'Quantidade', render: (r) => `${r.quantity} ${r.type === 'BALE' ? 'fardos' : 'un.'}` },
              { header: 'Custo total', align: 'right', render: (r) => formatBRL(r.cost_price) },
              { header: 'Custo por fardo', align: 'right', render: (r) => formatBRL(costPerBale(r.product, r.quantity, r.type, r.cost_price)) },
              { header: 'Nota fiscal', render: (r) => <span className="break-all">{r.invoice_key || 'Entrada manual'}</span> },
            ]}
          />
        )}
      </Card>
    </>
  );
};

const emptyManual = { product: null, quantity: '1', type: 'BALE', cost: null };

const Replenishment = () => {
  const { toast, toastError, confirm } = useFeedback();
  const [tab, setTab] = useState('new');
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [source, setSource] = useState('xml');
  const [manual, setManual] = useState(emptyManual);
  const [invoice, setInvoice] = useState(null);
  const [queue, setQueue] = useState(() => readJson(QUEUE_KEY, []));
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const loadProducts = async () => {
    try {
      setProducts((await api.get('/products')).data.filter((p) => p.active));
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível carregar os produtos.'));
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadProducts(); }, []);

  useEffect(() => {
    if (queue.length) writeJson(QUEUE_KEY, queue);
    else removeKey(QUEUE_KEY);
  }, [queue]);

  const productOf = (id) => products.find((p) => p.id === id);
  const updateQueue = (index, patch) => setQueue((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const queueInvalid = queue.some((item) => !validQty(item.quantity) || !(item.cost_price > 0));

  const addManual = (e) => {
    e.preventDefault();
    if (!manual.product) { toastError('Escolha o produto.'); return; }
    if (!validQty(manual.quantity)) { toastError('Digite uma quantidade inteira maior que zero.'); return; }
    if (!(manual.cost > 0)) { toastError('Informe o custo total desta quantidade.'); return; }
    setQueue((list) => [...list, {
      product_id: manual.product.id,
      productName: manual.product.name,
      sku: manual.product.sku,
      quantity: Number(manual.quantity),
      type: manual.type,
      cost_price: manual.cost,
      invoice_key: null,
    }]);
    setManual(emptyManual);
  };

  const readXml = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = parseInvoice(await file.text(), products);
      if (!parsed.rows.length) { toastError('Nenhum item encontrado neste XML.'); return; }
      setInvoice(parsed);
    } catch {
      toastError('Não foi possível ler este XML. Confira se é a nota fiscal do fornecedor.');
    }
  };

  const confirmInvoice = (rows) => {
    setQueue((list) => [...list, ...rows.map((row) => ({
      product_id: row.product.id,
      productName: row.product.name,
      sku: row.product.sku,
      quantity: Number(row.quantity),
      type: row.type,
      cost_price: row.cost,
      invoice_key: invoice.key,
    }))]);
    setInvoice(null);
  };

  const submit = async () => {
    const ok = await confirm({
      title: 'Confirmar entrada de estoque?',
      message: `${queue.length} ${queue.length === 1 ? 'item entra' : 'itens entram'} no estoque e o custo médio é recalculado.`,
      confirmLabel: 'Confirmar entrada',
    });
    if (!ok) return;
    setSaving(true);
    try {
      await api.post('/replenishments', { replenishments: queue.map(({ product_id, quantity, type, cost_price, invoice_key }) => ({ product_id, quantity, type, cost_price, invoice_key })) });
      setQueue([]);
      toast('Entrada de estoque registrada.');
      await loadProducts();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível registrar a entrada. A fila continua salva.'));
    } finally {
      setSaving(false);
    }
  };

  const step = invoice ? 2 : queue.length ? 3 : 1;
  const manualUnit = costPerBale(manual.product, manual.quantity, manual.type, manual.cost);

  return (
    <div>
      <PageHeader
        title="Entrada de estoque"
        actions={<Segmented label="Seção" value={tab} onChange={setTab} options={[{ value: 'new', label: 'Nova entrada' }, { value: 'history', label: 'Histórico' }]} />}
      />
      {tab === 'history' ? <History /> : loading ? <Spinner /> : (
        <>
          <ol className="steps">
            {['Origem', 'Conferir itens', 'Confirmar entrada'].map((label, index) => (
              <li key={label} className={step === index + 1 ? 'current' : step > index + 1 ? 'done' : ''}><span>{index + 1}</span> {label}</li>
            ))}
          </ol>

          {invoice ? (
            <InvoiceReview invoice={invoice} products={products} onChange={setInvoice} onConfirm={confirmInvoice} onCancel={() => setInvoice(null)} />
          ) : (
            <Card>
              <div className="form-group">
                <span className="form-label">De onde vem a mercadoria?</span>
                <Segmented label="Origem" value={source} onChange={setSource} options={[{ value: 'xml', label: 'Nota fiscal (XML)' }, { value: 'manual', label: 'Sem nota (manual)' }]} />
              </div>
              {source === 'xml' ? (
                <button type="button" className="drop-zone" onClick={() => fileRef.current?.click()}>
                  <FileCode size={28} aria-hidden="true" />
                  <strong><Upload size={15} aria-hidden="true" /> Selecionar XML da nota</strong>
                  <small>O sistema lê os itens e tenta achar cada produto.</small>
                  <input type="file" accept=".xml" hidden ref={fileRef} onChange={readXml} />
                </button>
              ) : (
                <form onSubmit={addManual} className="manual-entry">
                  <div className="form-group grow">
                    <span className="form-label">Produto</span>
                    <ProductPicker products={products} selected={manual.product} onSelect={(product) => setManual({ ...manual, product })} />
                    {manual.product && <small className="form-hint">Estoque atual: {formatStock(manual.product.stock_quantity, manual.product.units_per_bale)}</small>}
                  </div>
                  <FormField label={manual.type === 'BALE' ? 'Quantidade em fardos' : 'Quantidade em unidades'}>
                    <input className="form-input" inputMode="numeric" value={manual.quantity} onChange={(e) => setManual({ ...manual, quantity: e.target.value.replace(/\D/g, '') })} required />
                  </FormField>
                  <div className="form-group">
                    <span className="form-label">Entrada em</span>
                    <Segmented label="Unidade da entrada" value={manual.type} onChange={(type) => setManual({ ...manual, type })} options={UNIT_OPTIONS} />
                  </div>
                  <FormField label="Custo total desta quantidade (R$)" hint={manualUnit !== null ? `${formatBRL(manualUnit)} por fardo` : undefined}>
                    <MoneyInput value={manual.cost} onChange={(cost) => setManual({ ...manual, cost })} required />
                  </FormField>
                  <Button type="submit"><Plus size={16} /> Adicionar à fila</Button>
                </form>
              )}
            </Card>
          )}

          <Card>
            <div className="cart-header">
              <h2 className="card-title">Fila de entrada</h2>
              <Badge tone="neutral">{queue.length} itens</Badge>
            </div>
            {queue.length === 0 ? (
              <EmptyState title="A fila está vazia">Importe um XML ou adicione um item manualmente.</EmptyState>
            ) : (
              <>
                <ul className="invoice-rows">
                  {queue.map((item, index) => {
                    const unit = costPerBale(productOf(item.product_id), item.quantity, item.type, item.cost_price);
                    return (
                      <li key={`${item.product_id}-${index}`}>
                        <div className="invoice-row-head">
                          <div className="cell-stack">
                            <strong>{item.productName}</strong>
                            <small className="break-all">{item.sku}, {item.invoice_key ? `NF ${item.invoice_key}` : 'entrada manual'}</small>
                          </div>
                          <button type="button" className="icon-btn danger" aria-label={`Remover ${item.productName}`} onClick={() => setQueue((list) => list.filter((_, i) => i !== index))}><Trash2 size={18} /></button>
                        </div>
                        <div className="invoice-row-fields">
                          <FormField label="Quantidade" error={validQty(item.quantity) ? '' : 'Número inteiro'}>
                            <input className="form-input" inputMode="numeric" value={item.quantity} onChange={(e) => updateQueue(index, { quantity: e.target.value === '' ? '' : Number(e.target.value.replace(/\D/g, '')) })} />
                          </FormField>
                          <div className="form-group">
                            <span className="form-label">Entrada em</span>
                            <Segmented label={`Unidade de ${item.productName}`} value={item.type} onChange={(type) => updateQueue(index, { type })} options={UNIT_OPTIONS} />
                          </div>
                          <FormField label="Custo total (R$)" hint={unit !== null ? `${formatBRL(unit)} por fardo` : undefined}>
                            <MoneyInput value={item.cost_price} onChange={(cost_price) => updateQueue(index, { cost_price })} />
                          </FormField>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <div className="dialog-actions">
                  <Button variant="outline" onClick={async () => { if (await confirm({ title: 'Limpar a fila?', message: 'Os itens ainda não entraram no estoque e serão descartados.', confirmLabel: 'Limpar fila', danger: true })) setQueue([]); }}>Limpar fila</Button>
                  <Button onClick={submit} disabled={saving || queueInvalid}>{saving ? 'Registrando...' : 'Confirmar entrada de estoque'}</Button>
                </div>
              </>
            )}
          </Card>
        </>
      )}
    </div>
  );
};

export default Replenishment;
