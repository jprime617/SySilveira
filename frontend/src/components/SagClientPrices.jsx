import { useState } from 'react';
import { Plus } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Button, EmptyState, FormField } from './ui';
import MoneyInput from './MoneyInput';
import { useFeedback } from './feedbackContext';
import { formatBRL } from '../utils/money';

const PriceRow = ({ rule, product, send }) => {
  const { confirm } = useFeedback();
  const [price, setPrice] = useState(Number(rule.agreed_price));

  const end = async () => {
    if (await confirm({
      title: `Encerrar preço de ${product.name}?`,
      message: 'O cliente volta ao preço normal. O valor fica guardado e pode ser reativado.',
      confirmLabel: 'Encerrar preço',
      danger: true,
    })) send({ product_id: product.id, active: false }, 'Preço combinado encerrado.');
  };

  return (
    <li className={rule.active ? '' : 'row-inactive'}>
      <div className="cell-stack">
        <strong>{product.name}</strong>
        <small>Normal {formatBRL(product.unit_price)}{!rule.active && ', encerrado'}</small>
      </div>
      {rule.active ? (
        <div className="price-rule-actions">
          <MoneyInput aria-label={`Preço combinado de ${product.name}`} value={price} onChange={setPrice} />
          <Button variant="outline" onClick={() => send({ product_id: product.id, agreed_price: price }, 'Preço combinado atualizado.')} disabled={price === Number(rule.agreed_price)}>Salvar</Button>
          <Button variant="danger-outline" onClick={end}>Encerrar</Button>
        </div>
      ) : (
        <div className="price-rule-actions">
          <span>{formatBRL(rule.agreed_price)}</span>
          <Button variant="outline" onClick={() => send({ product_id: product.id, active: true }, 'Preço combinado reativado.')}>Reativar</Button>
        </div>
      )}
    </li>
  );
};

// Mesmo funcionamento do "Preços combinados" do DDB, com os clientes e produtos do SAG.
const SagClientPrices = ({ client, products, prices, onChanged }) => {
  const { toast, toastError } = useFeedback();
  const [productId, setProductId] = useState('');
  const [price, setPrice] = useState(null);
  const rules = prices.filter((rule) => rule.client_id === client.id);
  const available = products.filter((p) => p.active && !rules.some((rule) => rule.active && rule.product_id === p.id));

  const send = async (body, message) => {
    if (body.agreed_price === null) { toastError('Informe o valor.'); return; }
    try {
      await api.put('/sag/client-prices', { client_id: client.id, ...body });
      toast(message);
      setProductId('');
      setPrice(null);
      await onChanged();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar o preço.'));
    }
  };

  const choose = (id) => {
    setProductId(id);
    const product = products.find((p) => p.id === Number(id));
    setPrice(product ? Number(product.unit_price) : null);
  };

  return (
    <div>
      <form className="price-add" onSubmit={(e) => { e.preventDefault(); send({ product_id: Number(productId), agreed_price: price }, 'Preço combinado salvo.'); }}>
        <FormField label="Produto">
          <select className="form-select" value={productId} onChange={(e) => choose(e.target.value)} required>
            <option value="">Escolha o produto</option>
            {available.map((p) => <option key={p.id} value={p.id}>{p.name} ({formatBRL(p.unit_price)})</option>)}
          </select>
        </FormField>
        <FormField label="Valor combinado (R$)"><MoneyInput key={productId} value={price} onChange={setPrice} required /></FormField>
        <Button type="submit"><Plus size={16} aria-hidden="true" /> Adicionar</Button>
      </form>
      {rules.length === 0
        ? <EmptyState title="Nenhum preço combinado">Este cliente paga o valor normal de cada produto.</EmptyState>
        : <ul className="price-rules">{rules.map((rule) => <PriceRow key={`${rule.id}-${rule.active}-${rule.agreed_price}`} rule={rule} product={products.find((p) => p.id === rule.product_id)} send={send} />)}</ul>}
    </div>
  );
};

export default SagClientPrices;
