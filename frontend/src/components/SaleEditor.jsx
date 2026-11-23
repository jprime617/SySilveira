import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, History, Minus, Plus, Printer, Repeat, RotateCcw, Snowflake, Trash2, XCircle } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, FormField, Modal, PageHeader, Segmented, Spinner } from './ui';
import { useFeedback } from './feedbackContext';
import { usePrint } from './usePrint';
import ClientPicker from './ClientPicker';
import ProductPicker from './ProductPicker';
import MoneyInput from './MoneyInput';
import Receipt from './Receipt';
import {
  addToCart, cartTotal, cartUnits, lineFromSaleItem, lineTotal, maxUnitsFor, priceFor,
  repriceCart, restoreCart, toSaleItems, unitsOfLine, updateLine,
} from '../utils/cart';
import { formatDateTime } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { saleToReceipt } from '../utils/receipt';
import { formatStock } from '../utils/stockFormatter';
import { readJson, removeKey, writeJson } from '../utils/storage';

const DRAFT_KEY = '@SySilveira:posDraft';
const canHover = () => window.matchMedia?.('(hover: hover)').matches;

const QtyInput = ({ value, onCommit, label }) => {
  const [draft, setDraft] = useState(null);
  const commit = () => {
    const parsed = Number(draft);
    if (draft !== null && Number.isInteger(parsed) && parsed > 0) onCommit(parsed);
    setDraft(null);
  };
  return (
    <input
      className="qty-input"
      inputMode="numeric"
      aria-label={label}
      value={draft ?? value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } }}
    />
  );
};

const CartLine = ({ line, index, isTransfer, readOnly, onChange, onRemove }) => {
  const { product } = line;
  const unitName = line.sellingUnit === 'BALE' ? 'fardo' : 'un.';
  return (
    <li className="cart-line">
      <div className="cart-line-title">
        <strong>{product.name}</strong>
        <small>{line.sellingUnit === 'BALE' && Number(product.units_per_bale) > 1 ? `${unitsOfLine(line)} unidades` : product.sku}</small>
        {line.isSmartPrice && !isTransfer && <Badge tone="info">Preço combinado</Badge>}
      </div>
      {readOnly ? (
        <span>{line.enteredQty} {unitName}{line.isCold ? ', gelado' : ''}</span>
      ) : (
        <div className="cart-line-controls">
          <div className="stepper">
            <button type="button" aria-label={`Diminuir ${product.name}`} disabled={line.enteredQty <= 1} onClick={() => onChange(index, { enteredQty: line.enteredQty - 1 })}><Minus size={16} /></button>
            <QtyInput value={line.enteredQty} label={`Quantidade de ${product.name}`} onCommit={(enteredQty) => onChange(index, { enteredQty })} />
            <button type="button" aria-label={`Aumentar ${product.name}`} onClick={() => onChange(index, { enteredQty: line.enteredQty + 1 })}><Plus size={16} /></button>
          </div>
          {product.sell_by_unit && (
            <Segmented
              label={`Vender ${product.name} por`}
              value={line.sellingUnit}
              onChange={(sellingUnit) => onChange(index, { sellingUnit })}
              options={[{ value: 'BALE', label: 'Fardo' }, { value: 'UNIT', label: 'Un.' }]}
            />
          )}
          <button
            type="button"
            className={`cold-toggle ${line.isCold ? 'active' : ''}`}
            aria-pressed={line.isCold}
            aria-label={`Gelado: ${product.name}`}
            title="Gelado"
            onClick={() => onChange(index, { isCold: !line.isCold })}
          >
            <Snowflake size={18} />
          </button>
        </div>
      )}
      {!isTransfer && (
        <div className="cart-line-price">
          {readOnly ? (
            <span>{formatBRL(line.price)}/{unitName}</span>
          ) : (
            <label>
              <span>R$/{unitName}</span>
              <MoneyInput
                className="form-input price-input"
                aria-label={`Preço de ${product.name} por ${unitName}`}
                value={line.price}
                onChange={(price) => onChange(index, { price, isSmartPrice: false })}
              />
            </label>
          )}
          {line.isSmartPrice && !readOnly && (
            <button type="button" className="link-btn" onClick={() => onChange(index, { price: line.originalPrice, isSmartPrice: false })}>
              Voltar ao preço normal
            </button>
          )}
          <strong>{formatBRL(lineTotal(line))}</strong>
        </div>
      )}
      {!readOnly && (
        <button type="button" className="icon-btn danger" aria-label={`Remover ${product.name}`} onClick={() => onRemove(index)}><Trash2 size={18} /></button>
      )}
    </li>
  );
};

const RevisionsDialog = ({ revisions, onClose }) => (
  <Modal title="Versões anteriores da nota" onClose={onClose} side>
    <ol className="revision-list">
      {revisions.map((revision) => (
        <li key={revision.id}>
          <p><strong>Antes da edição de {formatDateTime(revision.created_at || revision.createdAt)}</strong></p>
          <p>Editada por {revision.user?.name || 'conta removida'}. Cliente: {revision.snapshot.client_name}. Total: {formatBRL(revision.snapshot.total_price)}</p>
          <ul>
            {revision.snapshot.items.map((item, index) => (
              <li key={index}>{item.quantity} un. de {item.product_name}{item.is_cold ? ' (gelado)' : ''}, {formatBRL(item.price_sold)}/un.</li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  </Modal>
);

const SaleEditor = ({ saleId }) => {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const repeatId = saleId ? null : params.get('repetir');
  const { toast, toastError, confirm, askText } = useFeedback();

  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [deliveryPeople, setDeliveryPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [mode, setMode] = useState('SALE');
  const [clientId, setClientId] = useState('');
  const [clientPrices, setClientPrices] = useState([]);
  const [deliveryType, setDeliveryType] = useState('DELIVERY');
  const [deliveryPersonId, setDeliveryPersonId] = useState('');
  const [cart, setCart] = useState([]);
  const [dirty, setDirty] = useState(false);

  const [selected, setSelected] = useState(null);
  const [qty, setQty] = useState('1');
  const [unit, setUnit] = useState('BALE');
  const [isCold, setIsCold] = useState(false);

  const [sale, setSale] = useState(null);
  const [creditUnits, setCreditUnits] = useState({});
  const [lastSale, setLastSale] = useState(null);
  const [pendingDraft, setPendingDraft] = useState(null);
  const [draftReady, setDraftReady] = useState(false);
  const [showRevisions, setShowRevisions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [printable, print] = usePrint();

  const searchRef = useRef(null);
  const qtyRef = useRef(null);

  const selectedClient = useMemo(() => clients.find((c) => c.id === Number(clientId)) || null, [clients, clientId]);
  const isTransfer = Boolean(selectedClient?.is_internal) || (!selectedClient && mode === 'TRANSFER');
  const isCanceled = sale?.status === 'CANCELED';
  const total = cartTotal(cart, isTransfer);

  const loadPrices = useCallback(async (id) => (await api.get(`/clients/${id}/prices`)).data, []);

  const applySale = useCallback(async (data, loadedProducts) => {
    const prices = data.client?.is_internal ? [] : await loadPrices(data.client_id);
    setSale(data);
    setMode(data.client?.is_internal ? 'TRANSFER' : 'SALE');
    setClientId(data.client_id);
    setClientPrices(prices);
    setDeliveryType(data.delivery_type || 'DELIVERY');
    setDeliveryPersonId(data.delivery_person_id || '');
    setCart(data.items.map((item) => lineFromSaleItem(item, loadedProducts.find((p) => p.id === item.product_id) || item.product, prices)));
    setCreditUnits(data.status === 'CANCELED' ? {} : data.items.reduce((acc, item) => ({ ...acc, [item.product_id]: (acc[item.product_id] || 0) + item.quantity }), {}));
    setDirty(false);
  }, [loadPrices]);

  const reloadSale = useCallback(async () => {
    const [{ data: fresh }, { data: freshProducts }] = await Promise.all([api.get(`/sales/${saleId}`), api.get('/products')]);
    setProducts(freshProducts);
    await applySale(fresh, freshProducts);
    return fresh;
  }, [saleId, applySale]);

  const repeatOrder = useCallback(async (id, loadedClients, loadedProducts) => {
    const { data: original } = await api.get(`/sales/${id}`);
    const client = loadedClients.find((c) => c.id === original.client_id);
    if (!client?.active) {
      toastError('O cliente dessa nota está inativo. Reative para repetir o pedido.');
      return;
    }
    const prices = client.is_internal ? [] : await loadPrices(client.id);
    let next = [];
    const skipped = [];
    for (const item of original.items) {
      const product = loadedProducts.find((p) => p.id === item.product_id);
      const line = product && lineFromSaleItem(item, product, prices);
      if (!product?.active || (line.sellingUnit === 'UNIT' && !product.sell_by_unit) || unitsOfLine(line) > maxUnitsFor(product, next)) {
        skipped.push(item.product?.name || `Produto ${item.product_id}`);
      } else {
        next = addToCart(next, product, line.enteredQty, line.sellingUnit, line.isCold, prices);
      }
    }
    setMode(client.is_internal ? 'TRANSFER' : 'SALE');
    setClientId(client.id);
    setClientPrices(prices);
    setDeliveryType(original.delivery_type);
    setDeliveryPersonId(original.delivery_person_id || '');
    setCart(next);
    setDirty(next.length > 0);
    toast(`Pedido #${id} copiado com os preços de hoje.`);
    if (skipped.length) toastError(`Sem estoque ou inativo, ficou de fora: ${skipped.join(', ')}`);
  }, [loadPrices, toast, toastError]);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [c, p, d] = await Promise.all([api.get('/clients'), api.get('/products'), api.get('/delivery_people')]);
        if (!alive) return;
        setClients(c.data);
        setProducts(p.data);
        setDeliveryPeople(d.data);
        if (saleId) {
          const { data } = await api.get(`/sales/${saleId}`);
          if (alive) await applySale(data, p.data);
        } else if (repeatId) {
          const draft = readJson(DRAFT_KEY);
          const replace = !draft?.cart?.length || await confirm({
            title: 'Substituir a venda em andamento?',
            message: `Você tem uma venda com ${draft.cart.length} ${draft.cart.length === 1 ? 'item' : 'itens'} ainda não finalizada.`,
            confirmLabel: 'Substituir pelo pedido',
            cancelLabel: 'Manter venda atual',
          });
          if (!alive) return;
          if (replace) await repeatOrder(repeatId, c.data, p.data);
          else setPendingDraft(draft);
          setParams({}, { replace: true });
        } else {
          const draft = readJson(DRAFT_KEY);
          if (draft?.cart?.length) setPendingDraft(draft);
        }
        if (alive) setDraftReady(true);
      } catch (err) {
        if (alive) setLoadError(err.response?.status === 404 ? 'Nota não encontrada.' : errorMessage(err, 'Não foi possível carregar os dados.'));
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
    // Carrega uma vez por nota; repetir pedido limpa o próprio parâmetro da URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [saleId]);

  useEffect(() => {
    if (saleId || !draftReady || pendingDraft) return;
    if (cart.length) writeJson(DRAFT_KEY, { mode, clientId, deliveryType, deliveryPersonId, cart });
    else removeKey(DRAFT_KEY);
  }, [saleId, draftReady, pendingDraft, mode, clientId, deliveryType, deliveryPersonId, cart]);

  useEffect(() => {
    if (!dirty || !cart.length) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, cart.length]);

  const changeCart = (next) => { setCart(next); setDirty(true); };

  const continueDraft = async () => {
    const draft = pendingDraft;
    setPendingDraft(null);
    const client = clients.find((c) => c.id === Number(draft.clientId) && c.active);
    let prices = [];
    if (client && !client.is_internal) {
      try { prices = await loadPrices(client.id); } catch (err) { toastError(errorMessage(err, 'Não foi possível carregar os preços.')); }
    }
    const restored = restoreCart(draft.cart, products.filter((p) => p.active));
    setMode(draft.mode || 'SALE');
    setClientId(client?.id || '');
    setClientPrices(prices);
    setDeliveryType(draft.deliveryType || 'DELIVERY');
    setDeliveryPersonId(draft.deliveryPersonId || '');
    setCart(restored);
    setDirty(restored.length > 0);
  };

  const discardDraft = () => { removeKey(DRAFT_KEY); setPendingDraft(null); };

  const chooseClient = async (client) => {
    let prices = [];
    try {
      if (client && !client.is_internal) prices = await loadPrices(client.id);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível carregar os preços deste cliente.'));
      return false;
    }
    if (cart.length) {
      const ok = await confirm({
        title: 'Trocar o cliente?',
        message: 'Os itens continuam na nota, mas os preços voltam aos deste cliente.',
        confirmLabel: 'Manter itens e recalcular',
      });
      if (!ok) return false;
      const { cart: repriced, changed } = repriceCart(cart, prices);
      changeCart(repriced);
      if (changed.length && !client?.is_internal) toast(`Preço alterado em: ${changed.join(', ')}`);
    }
    setClientId(client?.id || '');
    setClientPrices(prices);
    if (client) setMode(client.is_internal ? 'TRANSFER' : 'SALE');
    return true;
  };

  const availableClients = clients.filter((c) => (c.active || c.id === sale?.client_id) && Boolean(c.is_internal) === (mode === 'TRANSFER'));

  const changeMode = async (next) => {
    if (next === mode) return;
    const options = clients.filter((c) => c.active && Boolean(c.is_internal) === (next === 'TRANSFER'));
    if (next === 'TRANSFER' && options.length === 0) {
      toastError('Nenhum cliente está marcado como interno. Marque em Clientes.');
      return;
    }
    const target = next === 'TRANSFER' && options.length === 1 ? options[0] : null;
    if (await chooseClient(target)) setMode(next);
  };

  const createClient = async (name) => {
    try {
      const { data } = await api.post('/clients', { name });
      setClients((list) => [data, ...list]);
      await chooseClient(data);
      toast(`Cliente ${data.name} cadastrado.`);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível cadastrar o cliente.'));
    }
  };

  const pickProduct = (product) => {
    setSelected(product);
    setUnit('BALE');
    setQty('1');
    setIsCold(false);
    setTimeout(() => { qtyRef.current?.focus(); qtyRef.current?.select(); }, 0);
  };

  const noStockMessage = (product) => `Estoque insuficiente de ${product.name}. Disponível: ${formatStock(product.stock_quantity, product.units_per_bale)}.`;

  const addItem = (e) => {
    e.preventDefault();
    if (!selected) return;
    const amount = Number(qty);
    if (!Number.isInteger(amount) || amount <= 0) {
      toastError('Digite uma quantidade inteira maior que zero.');
      return;
    }
    const units = unit === 'BALE' ? amount * (Number(selected.units_per_bale) || 1) : amount;
    if (units > maxUnitsFor(selected, cart, -1, creditUnits)) {
      toastError(noStockMessage(selected));
      return;
    }
    changeCart(addToCart(cart, selected, amount, unit, isCold, clientPrices));
    setSelected(null);
    setQty('1');
    setUnit('BALE');
    setIsCold(false);
    if (canHover()) setTimeout(() => searchRef.current?.focus(), 0);
  };

  const changeLine = (index, patch) => {
    const next = updateLine(cart, index, patch, clientPrices);
    const line = next[index];
    if (unitsOfLine(line) > maxUnitsFor(line.product, next, index, creditUnits)) {
      toastError(noStockMessage(line.product));
      return;
    }
    changeCart(next);
  };

  const removeLine = (index) => {
    const line = cart[index];
    changeCart(cart.filter((_, i) => i !== index));
    toast(`${line.product.name} removido.`, {
      duration: 6000,
      action: { label: 'Desfazer', onClick: () => setCart((list) => [...list.slice(0, index), line, ...list.slice(index)]) },
    });
  };

  const resetSale = () => {
    setCart([]);
    setClientId('');
    setClientPrices([]);
    setDeliveryPersonId('');
    setDeliveryType('DELIVERY');
    setMode('SALE');
    setDirty(false);
    setLastSale(null);
    setTimeout(() => document.querySelector('[aria-label="Buscar cliente"]')?.focus(), 0);
  };

  const submit = async () => {
    if (submittingRef.current) return;
    if (!clientId) { toastError('Escolha o cliente antes de finalizar.'); return; }
    if (!cart.length) { toastError('Adicione pelo menos um item.'); return; }
    if (!isTransfer && cart.some((line) => line.price === null)) { toastError('Corrija o preço marcado antes de finalizar.'); return; }

    const payload = {
      client_id: clientId,
      delivery_person_id: deliveryType === 'PICKUP' ? null : (deliveryPersonId || null),
      delivery_type: deliveryType,
      frontend_total: total,
      items: toSaleItems(cart),
    };

    submittingRef.current = true;
    setSubmitting(true);
    let saved = null;
    try {
      saved = saleId ? (await api.put(`/sales/${saleId}`, payload)).data : (await api.post('/sales', payload)).data;
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar a nota.'));
    }

    // A nota já está gravada: falha ao atualizar a tela não pode sugerir que precisa vender de novo.
    if (saved) {
      try {
        if (saleId) {
          const fresh = await reloadSale();
          setLastSale(fresh);
          toast(`Nota #${saleId} atualizada.`);
        } else {
          removeKey(DRAFT_KEY);
          setCart([]);
          setClientId('');
          setClientPrices([]);
          setDeliveryPersonId('');
          setDeliveryType('DELIVERY');
          setMode('SALE');
          setDirty(false);
          setLastSale({ ...saved, items: [] });
          const [{ data: full }, { data: freshProducts }] = await Promise.all([api.get(`/sales/${saved.id}`), api.get('/products')]);
          setLastSale(full);
          setProducts(freshProducts);
        }
      } catch {
        toastError('Nota salva, mas a tela não atualizou. Recarregue a página para ver os dados novos.');
      }
    }
    submittingRef.current = false;
    setSubmitting(false);
  };

  const cancelSale = async () => {
    const reason = await askText({
      title: `Cancelar nota #${saleId}?`,
      message: 'A nota continua guardada, o estoque volta e ela sai dos totais e relatórios.',
      inputLabel: 'Motivo do cancelamento',
      confirmLabel: 'Cancelar nota',
      cancelLabel: 'Manter nota',
      danger: true,
    });
    if (!reason) return;
    try {
      await api.post(`/sales/${saleId}/cancel`, { reason });
      await reloadSale();
      setLastSale(null);
      toast(`Nota #${saleId} cancelada. Estoque devolvido.`);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível cancelar a nota.'));
    }
  };

  const reopenSale = async () => {
    const ok = await confirm({
      title: `Reabrir nota #${saleId}?`,
      message: 'A nota volta aos totais e o estoque destes itens é baixado de novo.',
      confirmLabel: 'Reabrir nota',
    });
    if (!ok) return;
    try {
      await api.post(`/sales/${saleId}/reopen`);
      await reloadSale();
      toast(`Nota #${saleId} reaberta.`);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível reabrir a nota.'));
    }
  };

  if (loading) return <Spinner label="Carregando..." />;
  if (loadError) {
    return (
      <Card>
        <p className="form-error">{loadError}</p>
        <Link to="/sales" className="btn btn-outline">Voltar para as notas</Link>
      </Card>
    );
  }

  const activeProducts = products.filter((p) => p.active);
  const deliveryOptions = deliveryPeople.filter((d) => d.active || d.id === Number(deliveryPersonId));
  const revisions = sale?.revisions || [];
  const receipt = printable || (lastSale?.items?.length ? saleToReceipt(lastSale) : null);

  return (
    <div>
      <div className="no-print">
        <PageHeader
          title={saleId ? `Nota #${saleId}` : 'Vender'}
          description={sale ? `Lançada em ${formatDateTime(sale.date)}` : undefined}
          actions={saleId && (
            <>
              <Button variant="outline" onClick={() => navigate('/sales')}><ArrowLeft size={16} /> Voltar para as notas</Button>
              <Button variant="outline" onClick={() => print(saleToReceipt(sale))}><Printer size={16} /> Imprimir</Button>
              <Link className="btn btn-outline" to={`/pos?repetir=${saleId}`}><Repeat size={16} /> Repetir pedido</Link>
              {isCanceled
                ? <Button onClick={reopenSale}><RotateCcw size={16} /> Reabrir nota</Button>
                : <Button variant="danger-outline" onClick={cancelSale}><XCircle size={16} /> Cancelar nota</Button>}
            </>
          )}
        />

        {revisions.length > 0 && (
          <button type="button" className="revision-link" onClick={() => setShowRevisions(true)}>
            <History size={15} /> Editada {revisions.length === 1 ? '1 vez' : `${revisions.length} vezes`}. Ver versões
          </button>
        )}

        {isCanceled && (
          <div className="notice notice-danger">
            <strong>Nota cancelada em {formatDateTime(sale.canceled_at)}.</strong> Motivo: {sale.cancel_reason}
          </div>
        )}

        {pendingDraft && (
          <div className="notice notice-info notice-actions">
            <span>Você tinha uma venda em andamento com {pendingDraft.cart.length} {pendingDraft.cart.length === 1 ? 'item' : 'itens'}.</span>
            <span>
              <Button onClick={continueDraft}>Continuar venda</Button>
              <Button variant="outline" onClick={discardDraft}>Descartar</Button>
            </span>
          </div>
        )}

        {lastSale && (
          <div className="notice notice-success notice-actions">
            <span><strong>{saleId ? `Nota #${lastSale.id} atualizada.` : `Venda #${lastSale.id} registrada.`}</strong> Estoque atualizado.</span>
            <span>
              <Button variant="success" disabled={!lastSale.items?.length} onClick={() => print(saleToReceipt(lastSale))}><Printer size={16} /> Imprimir</Button>
              {saleId
                ? <Button variant="outline" onClick={() => navigate('/sales')}>Voltar para as notas</Button>
                : <Button variant="outline" onClick={resetSale}>Nova venda</Button>}
            </span>
          </div>
        )}

        <div className="pos-grid">
          <div className="pos-column">
            <Card>
              {!isCanceled && (
                <div className="form-group">
                  <span className="form-label">Tipo de operação</span>
                  <Segmented
                    label="Tipo de operação"
                    value={mode}
                    onChange={changeMode}
                    options={[{ value: 'SALE', label: 'Venda' }, { value: 'TRANSFER', label: 'Transferência para o Mercadinho' }]}
                  />
                </div>
              )}
              <div className="form-group">
                <span className="form-label">Cliente</span>
                {isCanceled
                  ? <strong>{selectedClient?.name}</strong>
                  : <ClientPicker clients={availableClients} selected={selectedClient} onSelect={chooseClient} onCreate={mode === 'SALE' ? createClient : undefined} autoFocus={!saleId} />}
                {isTransfer && <small className="form-hint">Transferência: a nota é gravada com valor R$ 0,00.</small>}
              </div>
              {!isCanceled && (
                <>
                  <div className="form-group">
                    <span className="form-label">Entrega</span>
                    <Segmented
                      label="Forma de entrega"
                      value={deliveryType}
                      onChange={(value) => { setDeliveryType(value); if (value === 'PICKUP') setDeliveryPersonId(''); setDirty(true); }}
                      options={[{ value: 'DELIVERY', label: 'Entrega' }, { value: 'PICKUP', label: 'Retirada no local' }]}
                    />
                  </div>
                  {deliveryType === 'DELIVERY' && (
                    <FormField label="Entregador (opcional)">
                      <select className="form-select" value={deliveryPersonId} onChange={(e) => { setDeliveryPersonId(e.target.value); setDirty(true); }}>
                        <option value="">Sem entregador</option>
                        {deliveryOptions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </FormField>
                  )}
                </>
              )}
            </Card>

            {!isCanceled && (
              <Card>
                <h2 className="card-title">Adicionar item</h2>
                {!clientId && <p className="notice notice-muted">Escolha o cliente para liberar os produtos.</p>}
                <form onSubmit={addItem} className={clientId ? '' : 'locked'}>
                  <fieldset disabled={!clientId}>
                    <div className="form-group">
                      <span className="form-label">Produto</span>
                      <ProductPicker
                        products={activeProducts}
                        selected={selected}
                        onSelect={pickProduct}
                        clientPrices={clientPrices}
                        blockOutOfStock
                        inputRef={searchRef}
                      />
                    </div>
                    {selected && (
                      <>
                        <p className="selected-stock">Em estoque: {formatStock(selected.stock_quantity, selected.units_per_bale)}</p>
                        <div className="add-row">
                          <div className="form-group">
                            <span className="form-label">Vender por</span>
                            <Segmented
                              label="Vender por"
                              value={unit}
                              onChange={setUnit}
                              options={[
                                { value: 'BALE', label: `Fardo ${formatBRL(priceFor(selected, 'BALE', clientPrices).price)}` },
                                ...(selected.sell_by_unit ? [{ value: 'UNIT', label: `Unidade ${formatBRL(selected.unit_price)}` }] : []),
                              ]}
                            />
                          </div>
                          <FormField label="Quantidade" className="qty-field">
                            <input ref={qtyRef} className="form-input" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} required />
                          </FormField>
                          <label className="check-field">
                            <input type="checkbox" checked={isCold} onChange={(e) => setIsCold(e.target.checked)} /> Gelado
                          </label>
                          <Button type="submit"><Plus size={18} /> Incluir</Button>
                        </div>
                      </>
                    )}
                  </fieldset>
                </form>
              </Card>
            )}
          </div>

          <Card className="cart-card">
            <div className="cart-header">
              <h2 className="card-title">Itens da nota</h2>
              <Badge tone="neutral">{cartUnits(cart)} un.</Badge>
            </div>
            {isTransfer && <p className="notice notice-warning">Transferência para o Mercadinho: valor R$ 0,00 na nota e nos relatórios.</p>}
            {cart.length === 0 ? (
              <p className="cart-empty">Nenhum item ainda. Busque um produto e pressione Enter.</p>
            ) : (
              <ul className="cart-list">
                {cart.map((line, index) => (
                  <CartLine key={line.key} line={line} index={index} isTransfer={isTransfer} readOnly={isCanceled} onChange={changeLine} onRemove={removeLine} />
                ))}
              </ul>
            )}
            <div className="cart-footer">
              <div className="cart-total">
                <span>Total</span>
                <strong>{formatBRL(total)}</strong>
              </div>
              {!isCanceled && (
                <Button className="finish-btn" onClick={submit} disabled={!cart.length || submitting}>
                  <Check size={20} /> {submitting ? 'Salvando...' : saleId ? 'Salvar alterações' : 'Finalizar venda'}
                </Button>
              )}
            </div>
          </Card>
        </div>
      </div>

      {showRevisions && <RevisionsDialog revisions={revisions} onClose={() => setShowRevisions(false)} />}
      <Receipt receipt={receipt} />
    </div>
  );
};

export default SaleEditor;
