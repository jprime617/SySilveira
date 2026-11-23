import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, PackagePlus, Pencil, Plus, Power, Scale, Upload } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, DataTable, EmptyState, FormField, Modal, PageHeader, Segmented, Spinner } from '../components/ui';
import { useFeedback } from '../components/feedbackContext';
import CsvImportDialog from '../components/CsvImportDialog';
import { useUrlFilters } from '../components/useUrlFilters';
import MoneyInput from '../components/MoneyInput';
import { parseCsv, previewProducts } from '../utils/csv';
import { formatBRL, parseDecimal } from '../utils/money';
import { matchesQuery } from '../utils/search';
import { formatStock, isLowStock } from '../utils/stockFormatter';

const emptyForm = { sku: '', name: '', units_per_bale: '1', stock_quantity: '0', base_price: null, sell_by_unit: false, unit_price: null };

const ProductPanel = ({ product, onClose, onSaved, onAdjust }) => {
  const { toast, toastError } = useFeedback();
  const [form, setForm] = useState(product
    ? { ...product, units_per_bale: String(product.units_per_bale || 1), base_price: Number(product.base_price), unit_price: product.unit_price === null ? null : Number(product.unit_price) }
    : emptyForm);
  const [saving, setSaving] = useState(false);
  const set = (changes) => setForm((f) => ({ ...f, ...changes }));

  const save = async (e) => {
    e.preventDefault();
    const units = Number(form.units_per_bale);
    const stock = parseDecimal(form.stock_quantity);
    if (!Number.isInteger(units) || units < 1) { toastError('Unidades por fardo precisa ser um número inteiro.'); return; }
    if (form.base_price === null) { toastError('Informe o preço do fardo.'); return; }
    if (form.sell_by_unit && form.unit_price === null) { toastError('Informe o preço da unidade.'); return; }
    if (!product && (stock === null || stock < 0)) { toastError('Estoque inicial inválido.'); return; }

    const payload = {
      name: form.name.trim(),
      units_per_bale: units,
      base_price: form.base_price,
      sell_by_unit: form.sell_by_unit,
      ...(form.sell_by_unit ? { unit_price: form.unit_price } : {}),
    };
    setSaving(true);
    try {
      if (product) await api.put(`/products/${product.id}`, payload);
      else await api.post('/products', { ...payload, sku: form.sku.trim(), stock_quantity: stock });
      toast(product ? 'Produto atualizado.' : 'Produto cadastrado.');
      onSaved();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar o produto.'));
      setSaving(false);
    }
  };

  return (
    <Modal title={product ? `Editar ${product.name}` : 'Novo produto'} onClose={onClose} side>
      <form onSubmit={save}>
        <FormField label="SKU" hint={product ? 'O SKU não muda depois do cadastro.' : undefined}>
          <input className="form-input" value={form.sku} disabled={Boolean(product)} onChange={(e) => set({ sku: e.target.value })} required autoFocus={!product} />
        </FormField>
        <FormField label="Nome do produto">
          <input className="form-input" value={form.name} onChange={(e) => set({ name: e.target.value })} required />
        </FormField>
        <FormField label="Unidades por fardo" hint="Quantas unidades vêm em um fardo ou caixa.">
          <input className="form-input" inputMode="numeric" value={form.units_per_bale} onChange={(e) => set({ units_per_bale: e.target.value.replace(/\D/g, '') })} required />
        </FormField>
        {product ? (
          <div className="form-group">
            <span className="form-label">Estoque atual</span>
            <div className="readonly-row">
              <strong>{formatStock(product.stock_quantity, product.units_per_bale)}</strong>
              <Button variant="outline" onClick={() => onAdjust(product)}><Scale size={15} /> Ajustar estoque</Button>
            </div>
          </div>
        ) : (
          <FormField label="Estoque inicial (fardos)" hint="Aceita decimal, como 2,5.">
            <input className="form-input" inputMode="decimal" value={form.stock_quantity} onChange={(e) => set({ stock_quantity: e.target.value })} required />
          </FormField>
        )}
        <FormField label="Preço do fardo (R$)">
          <MoneyInput value={form.base_price} onChange={(base_price) => set({ base_price })} required />
        </FormField>
        <label className="check-field">
          <input type="checkbox" checked={form.sell_by_unit} onChange={(e) => set({ sell_by_unit: e.target.checked })} /> Vende avulso (por unidade)
        </label>
        {form.sell_by_unit && (
          <FormField label="Preço da unidade (R$)">
            <MoneyInput value={form.unit_price} onChange={(unit_price) => set({ unit_price })} required />
          </FormField>
        )}
        <div className="dialog-actions">
          <Button variant="outline" onClick={onClose}>Voltar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Salvando...' : product ? 'Salvar alterações' : 'Cadastrar produto'}</Button>
        </div>
      </form>
    </Modal>
  );
};

const REASONS = ['Contagem', 'Quebra', 'Perda', 'Vencimento'];

const AdjustDialog = ({ product, onClose, onSaved }) => {
  const { toast, toastError } = useFeedback();
  const [direction, setDirection] = useState('OUT');
  const [bales, setBales] = useState('');
  const [units, setUnits] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [detail, setDetail] = useState('');
  const [saving, setSaving] = useState(false);
  const upb = Number(product.units_per_bale) || 1;

  const save = async (e) => {
    e.preventDefault();
    const baleAmount = bales.trim() ? parseDecimal(bales) : 0;
    const unitAmount = units.trim() ? Number(units) : 0;
    if (baleAmount === null || baleAmount < 0 || !Number.isInteger(unitAmount) || unitAmount < 0 || baleAmount + unitAmount === 0) {
      toastError('Informe a quantidade do ajuste.');
      return;
    }
    const amount = Number((baleAmount + unitAmount / upb).toFixed(3));
    setSaving(true);
    try {
      await api.post(`/products/${product.id}/stock-adjustments`, {
        quantity: direction === 'IN' ? amount : -amount,
        reason: detail.trim() ? `${reason}: ${detail.trim()}` : reason,
      });
      toast('Estoque ajustado.');
      onSaved();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível ajustar o estoque.'));
      setSaving(false);
    }
  };

  return (
    <Modal title={`Ajustar estoque de ${product.name}`} onClose={onClose}>
      <form onSubmit={save}>
        <p className="dialog-message">Estoque atual: <strong>{formatStock(product.stock_quantity, upb)}</strong>. Para compras, use Entrada de estoque.</p>
        <div className="form-group">
          <span className="form-label">Tipo de ajuste</span>
          <Segmented label="Tipo de ajuste" value={direction} onChange={setDirection} options={[{ value: 'OUT', label: 'Retirar' }, { value: 'IN', label: 'Adicionar' }]} />
        </div>
        <div className="field-pair">
          <FormField label="Fardos"><input className="form-input" inputMode="decimal" value={bales} onChange={(e) => setBales(e.target.value)} autoFocus /></FormField>
          {upb > 1 && <FormField label="Unidades"><input className="form-input" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value.replace(/\D/g, ''))} /></FormField>}
        </div>
        <FormField label="Motivo">
          <select className="form-select" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => <option key={r}>{r}</option>)}
          </select>
        </FormField>
        <FormField label="Detalhe (opcional)">
          <input className="form-input" value={detail} onChange={(e) => setDetail(e.target.value)} />
        </FormField>
        <div className="dialog-actions">
          <Button variant="outline" onClick={onClose}>Voltar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Salvando...' : 'Registrar ajuste'}</Button>
        </div>
      </form>
    </Modal>
  );
};

const Products = () => {
  const [filters, setFilter] = useUrlFilters();
  const query = filters.busca || '';
  const filter = filters.filtro || 'todos';
  const sort = filters.ordem || 'nome';

  const { toast, toastError, confirm } = useFeedback();
  const [products, setProducts] = useState([]);
  const [prices, setPrices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [panel, setPanel] = useState(null); // { product } ou {} para novo
  const [adjusting, setAdjusting] = useState(null);
  const [csvPreview, setCsvPreview] = useState(null);
  const fileRef = useRef(null);

  const load = async () => {
    try {
      const [p, c] = await Promise.all([api.get('/products'), api.get('/client_prices')]);
      setProducts(p.data);
      setPrices(c.data);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível carregar os produtos.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const priceCount = useMemo(() => prices.reduce((acc, p) => ({ ...acc, [p.product_id]: (acc[p.product_id] || 0) + 1 }), {}), [prices]);

  const visible = useMemo(() => {
    const list = products.filter((p) => {
      if (filter === 'inativos') { if (p.active) return false; } else if (!p.active) return false;
      if (filter === 'baixo' && !isLowStock(p)) return false;
      if (filter === 'sem' && Number(p.stock_quantity) > 0) return false;
      if (filter === 'avulso' && !p.sell_by_unit) return false;
      return matchesQuery(`${p.sku} ${p.name}`, query);
    });
    const sorters = {
      nome: (a, b) => a.name.localeCompare(b.name, 'pt-BR'),
      estoque: (a, b) => Number(a.stock_quantity) - Number(b.stock_quantity),
      preco: (a, b) => Number(b.base_price) - Number(a.base_price),
    };
    return [...list].sort(sorters[sort] || sorters.nome);
  }, [products, filter, query, sort]);

  const toggleActive = async (product) => {
    const next = !product.active;
    if (!next) {
      const ok = await confirm({
        title: `Inativar ${product.name}?`,
        message: 'Ele some do PDV e das buscas, mas as notas antigas continuam iguais.',
        confirmLabel: 'Inativar produto',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await api.put(`/products/${product.id}`, { active: next });
      toast(next ? `${product.name} reativado.` : `${product.name} inativado.`);
      load();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível alterar o produto.'));
    }
  };

  const readCsv = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const preview = previewProducts(parseCsv(await file.text()), products);
    if (preview.length === 0) toastError('O arquivo não tem linhas de produto.');
    else setCsvPreview(preview);
  };

  const refreshAdjusted = async () => {
    setAdjusting(null);
    setPanel(null);
    await load();
  };

  return (
    <div>
      <PageHeader
        title="Produtos"
        description={`${visible.length} de ${products.filter((p) => p.active).length} ativos`}
        actions={(
          <>
            <a href="/modelo_produtos.csv" download className="btn btn-outline"><Download size={16} /> Modelo CSV</a>
            <input type="file" accept=".csv" hidden ref={fileRef} onChange={readCsv} />
            <Button variant="outline" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importar CSV</Button>
            <Link to="/replenishment" className="btn btn-outline"><PackagePlus size={16} /> Entrada de estoque</Link>
            <Button onClick={() => setPanel({})}><Plus size={16} /> Novo produto</Button>
          </>
        )}
      />
      <Card className="filters-card">
        <div className="filters-row">
          <input className="form-input" type="search" aria-label="Buscar produto" placeholder="Nome ou SKU" value={query} onChange={(e) => setFilter({ busca: e.target.value })} />
          <select className="form-select" aria-label="Filtro" value={filter} onChange={(e) => setFilter({ filtro: e.target.value === 'todos' ? '' : e.target.value })}>
            <option value="todos">Todos os ativos</option>
            <option value="baixo">Estoque baixo</option>
            <option value="sem">Sem estoque</option>
            <option value="avulso">Vende avulso</option>
            <option value="inativos">Mostrar inativos</option>
          </select>
          <select className="form-select" aria-label="Ordenar" value={sort} onChange={(e) => setFilter({ ordem: e.target.value === 'nome' ? '' : e.target.value })}>
            <option value="nome">Ordem alfabética</option>
            <option value="estoque">Menor estoque</option>
            <option value="preco">Maior preço</option>
          </select>
        </div>
      </Card>
      {error && <div className="notice notice-danger">{error}</div>}
      <Card>
        {loading ? <Spinner label="Carregando produtos..." /> : (
          <DataTable
            rows={visible}
            rowClass={(p) => (p.active ? '' : 'row-inactive')}
            empty={<EmptyState title="Nenhum produto neste filtro">Mude a busca ou cadastre um produto novo.</EmptyState>}
            columns={[
              {
                header: 'Produto',
                render: (p) => (
                  <span className="cell-stack">
                    <strong>{p.name}</strong>
                    <small>{p.sku}{priceCount[p.id] ? `, ${priceCount[p.id]} ${priceCount[p.id] === 1 ? 'cliente' : 'clientes'} com preço combinado` : ''}</small>
                  </span>
                ),
              },
              { header: 'Un./fardo', render: (p) => p.units_per_bale || 1 },
              {
                header: 'Estoque',
                render: (p) => <Badge tone={Number(p.stock_quantity) <= 0 ? 'danger' : isLowStock(p) ? 'warning' : 'success'}>{formatStock(p.stock_quantity, p.units_per_bale)}</Badge>,
              },
              { header: 'Preço do fardo', align: 'right', render: (p) => formatBRL(p.base_price) },
              { header: 'Preço da unidade', align: 'right', render: (p) => (p.sell_by_unit ? formatBRL(p.unit_price) : 'Só fardo') },
              {
                header: 'Ações',
                align: 'right',
                render: (p) => (
                  <span className="row-actions">
                    <Button variant="outline" onClick={() => setPanel({ product: p })}><Pencil size={15} /> Editar</Button>
                    <Button variant="outline" title="Ajustar estoque" aria-label={`Ajustar estoque de ${p.name}`} onClick={() => setAdjusting(p)}><Scale size={15} /></Button>
                    <Button variant="outline" title={p.active ? 'Inativar' : 'Reativar'} aria-label={`${p.active ? 'Inativar' : 'Reativar'} ${p.name}`} onClick={() => toggleActive(p)}><Power size={15} /></Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Card>

      {panel && (
        <ProductPanel
          key={panel.product?.id || 'new'}
          product={panel.product}
          onClose={() => setPanel(null)}
          onSaved={() => { setPanel(null); load(); }}
          onAdjust={(p) => { setPanel(null); setAdjusting(p); }}
        />
      )}
      {adjusting && <AdjustDialog product={adjusting} onClose={() => setAdjusting(null)} onSaved={refreshAdjusted} />}
      {csvPreview && (
        <CsvImportDialog
          preview={csvPreview}
          nameOf={(row) => `${row.sku} ${row.name}`.trim()}
          onClose={() => setCsvPreview(null)}
          onConfirm={async (rows) => {
            const { data } = await api.post('/products/bulk', { products: rows });
            await load();
            return data.results;
          }}
        />
      )}
    </div>
  );
};

export default Products;
