import { useEffect, useId, useRef, useState } from 'react';
import { Minus, Plus, X } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Button, FormField } from './ui';
import MoneyInput from './MoneyInput';
import { useFeedback } from './feedbackContext';
import { toDateInput } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { deliveryTotal, findByName, priceFor, repriceItems } from '../utils/sag';
import { normalizeText } from '../utils/search';

const toDateTimeInput = (date) => `${toDateInput(date)}T${date.toTimeString().slice(0, 5)}`;

const LOADING = { clients: [], people: [], products: [], prices: [] };

const MAX_CHIPS = 6;

// Os mais usados a um toque, sem abrir o teclado do celular.
const Chips = ({ rows, value, onPick, label }) => rows.length > 0 && (
  <div className="sag-chips" role="group" aria-label={label}>
    {rows.slice(0, MAX_CHIPS).map(({ name }) => (
      <button key={name} type="button" aria-pressed={normalizeText(name) === normalizeText(value)} onClick={() => onPick(name)}>{name}</button>
    ))}
  </div>
);

// Avisa que o nome vai virar cadastro, só quando ele não é o começo de um que já existe.
const newNameHint = (rows, name, current) => {
  const text = normalizeText(name);
  return text && name !== current && !rows.some((row) => normalizeText(row.name).startsWith(text))
    ? 'Nome novo: entra no cadastro ao salvar.'
    : null;
};

let lastKey = 0;
const newItem = (item) => ({
  key: ++lastKey,
  product: item?.product || '',
  quantity: String(item?.quantity || 1),
  unit_price: item ? Number(item.unit_price) : null,
});

const priceHint = (known, price) => {
  if (!known?.agreed) return null;
  return price === known.price ? `Preço combinado. Normal: ${formatBRL(known.normal)}.` : `Combinado com este cliente: ${formatBRL(known.price)}.`;
};

const ItemFields = ({ item, products, priceOf, newName, saved, single, onChange, onRemove }) => {
  const id = useId();
  const changeProduct = (product) => {
    const known = priceOf(product);
    onChange(known ? { product, unit_price: known.price } : { product });
  };
  const step = (delta) => onChange({ quantity: String(Math.min(9999, Math.max(1, (Number(item.quantity) || 1) + delta))) });

  return (
    <fieldset className="sag-item" aria-label={item.product || 'Produto'}>
      <div className="sag-product">
        <FormField label="Produto" hint={newName(products, item.product, saved)}>
          <input className="form-input" list="sag-products" placeholder="Ex.: Gás Liquigás" value={item.product} onChange={(e) => changeProduct(e.target.value)} maxLength={255} required autoComplete="off" enterKeyHint="next" />
        </FormField>
        {!single && <button type="button" className="icon-btn danger" aria-label={`Tirar ${item.product || 'este produto'} da entrega`} onClick={onRemove}><X size={20} /></button>}
        {/* Com vários produtos, os já escolhidos ficam compactos. */}
        {(single || !item.product) && <Chips label="Produtos mais usados" rows={products} value={item.product} onPick={changeProduct} />}
      </div>
      <div className="sag-amount">
        <div className="form-group">
          <label className="form-label" htmlFor={`${id}-qty`}>Quantidade</label>
          <span className="stepper">
            <button type="button" aria-label="Diminuir quantidade" onClick={() => step(-1)} disabled={Number(item.quantity) <= 1}><Minus size={18} /></button>
            <input id={`${id}-qty`} className="qty-input" type="number" inputMode="numeric" min="1" max="9999" step="1" value={item.quantity} onChange={(e) => onChange({ quantity: e.target.value })} onFocus={(e) => e.target.select()} required />
            <button type="button" aria-label="Aumentar quantidade" onClick={() => step(1)}><Plus size={18} /></button>
          </span>
        </div>
        <FormField label="Valor de cada (R$)" hint={priceHint(priceOf(item.product), item.unit_price)}>
          <MoneyInput value={item.unit_price} onChange={(unit_price) => onChange({ unit_price })} required />
        </FormField>
      </div>
    </fieldset>
  );
};

// O que foi digitado em "Lançar" sobrevive a uma ida às outras telas.
let draft = null;

const SagDeliveryForm = ({ delivery, onSaved, onCancelDelivery }) => {
  const { toast, toastError } = useFeedback();
  const clientRef = useRef(null);
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [suggestions, setSuggestions] = useState(LOADING);
  const [form, setForm] = useState(() => (!delivery && draft) || ({
    client_name: delivery?.client_name || '',
    delivery_person: delivery?.delivery_person || '',
    items: delivery ? delivery.items.map(newItem) : [newItem()],
    when: delivery ? toDateTimeInput(new Date(delivery.delivered_at)) : '', // vazio = agora
  }));

  const loadSuggestions = async () => {
    try {
      setSuggestions((await api.get('/sag/suggestions')).data);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível carregar os cadastros.'));
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadSuggestions(); }, []);
  useEffect(() => { if (!delivery) draft = form; }, [delivery, form]);

  const newName = (...args) => (suggestions === LOADING ? null : newNameHint(...args));
  const set = (patch) => setForm((current) => ({ ...current, ...patch }));

  const setItems = (change) => setForm((current) => ({ ...current, items: change(current.items) }));
  const setClient = (client_name) => setForm((current) => ({ ...current, client_name, items: repriceItems(suggestions, current.items, current.client_name, client_name) }));
  const setItem = (key, patch) => setItems((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const total = deliveryTotal({ items: form.items.map((item) => ({ unit_price: item.unit_price || 0, quantity: Number(item.quantity) || 0 })) });

  const save = async (e) => {
    e.preventDefault();
    const noPrice = form.items.find((item) => item.unit_price === null);
    if (noPrice) {
      toastError(`Informe o valor de ${noPrice.product}.`);
      return;
    }
    setSaving(true);
    const { when, ...data } = form;
    // Sem mexer na data da edição, mantém os segundos originais.
    const untouched = delivery && when === toDateTimeInput(new Date(delivery.delivered_at));
    const payload = {
      ...data,
      items: form.items.map(({ product, quantity, unit_price }) => ({ product, unit_price, quantity: Number(quantity) })),
      delivered_at: untouched ? delivery.delivered_at : (when ? new Date(when) : new Date()).toISOString(),
    };
    try {
      const { data: saved } = delivery
        ? await api.put(`/sag/deliveries/${delivery.id}`, payload)
        : await api.post('/sag/deliveries', payload);
      toast(delivery ? 'Entrega atualizada.' : `Entrega lançada: ${saved.client_name}, ${formatBRL(deliveryTotal(saved))}.`);
      if (!delivery) {
        // Entregador, primeiro produto e data ficam para o próximo; o valor volta ao normal, sem o combinado deste cliente.
        const [first] = form.items;
        set({ client_name: '', items: [{ ...first, quantity: '1', unit_price: priceFor(suggestions, '', first.product)?.price ?? first.unit_price }] });
        loadSuggestions();
        clientRef.current?.focus();
      }
      onSaved?.(saved);
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar a entrega.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <datalist id="sag-clients">{suggestions.clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
      <datalist id="sag-people">{suggestions.people.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <datalist id="sag-products">{suggestions.products.map((p) => <option key={p.id} value={p.name} />)}</datalist>
      <div className="sag-form">
        <FormField label="Cliente" hint={findByName(suggestions.clients, form.client_name)?.address || newName(suggestions.clients, form.client_name, delivery?.client_name)}>
          <input ref={clientRef} className="form-input" list="sag-clients" value={form.client_name} onChange={(e) => setClient(e.target.value)} maxLength={255} required autoComplete="off" autoCapitalize="words" enterKeyHint="next" />
        </FormField>
        <div>
          <FormField label="Entregador" hint={newName(suggestions.people, form.delivery_person, delivery?.delivery_person)}>
            <input className="form-input" list="sag-people" value={form.delivery_person} onChange={(e) => set({ delivery_person: e.target.value })} maxLength={255} required autoComplete="off" autoCapitalize="words" enterKeyHint="next" />
          </FormField>
          <Chips label="Entregadores mais usados" rows={suggestions.people} value={form.delivery_person} onPick={(delivery_person) => set({ delivery_person })} />
        </div>
        <div className="sag-items">
          {form.items.map((item) => (
            <ItemFields
              key={item.key}
              item={item}
              products={suggestions.products}
              priceOf={(product) => priceFor(suggestions, form.client_name, product)}
              newName={newName}
              saved={delivery?.items.find((old) => old.product === item.product)?.product}
              single={form.items.length === 1}
              onChange={(patch) => setItem(item.key, patch)}
              onRemove={() => setItems((items) => items.filter((other) => other.key !== item.key))}
            />
          ))}
          <Button variant="outline" className="sag-add" onClick={() => setItems((items) => [...items, newItem()])}><Plus size={18} aria-hidden="true" /> Adicionar outro produto</Button>
        </div>
        <div className="sag-date">
          <label className="form-label" htmlFor={`${id}-when`}>Data e hora</label>
          <div className="sag-when">
            {form.when || delivery ? (
              <>
                <input id={`${id}-when`} className="form-input" type="datetime-local" value={form.when} onChange={(e) => set({ when: e.target.value })} required={Boolean(delivery)} />
                {!delivery && <button type="button" className="link-btn" onClick={() => set({ when: '' })}>Usar agora</button>}
              </>
            ) : (
              <>
                <span>Agora, ao lançar</span>
                <button type="button" id={`${id}-when`} className="link-btn" onClick={() => set({ when: toDateTimeInput(new Date()) })}>Mudar</button>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="sag-submit">
        <p>Total <strong>{formatBRL(total)}</strong></p>
        <span>
          {onCancelDelivery && <Button variant="danger-outline" onClick={onCancelDelivery}>Cancelar entrega</Button>}
          <Button type="submit" disabled={saving}>{saving ? 'Salvando...' : delivery ? 'Salvar alterações' : 'Lançar entrega'}</Button>
        </span>
      </div>
    </form>
  );
};

export default SagDeliveryForm;
