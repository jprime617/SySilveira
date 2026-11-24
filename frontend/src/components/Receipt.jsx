import { formatDateTime } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { receiptLines } from '../utils/cart';

const VIAS = ['Via do estabelecimento', 'Via do cliente'];

const Receipt = ({ receipt }) => {
  if (!receipt) return null;
  const lines = receiptLines(receipt.items);

  return (
    <div className="print-only receipt">
      {VIAS.map((via) => (
        <article key={via} className="receipt-via">
          <header>
            <h1>SySilveira</h1>
            <p>Comprovante não fiscal, {via.toLowerCase()}</p>
            <p>{formatDateTime(receipt.date)}</p>
            <p><strong>Pedido nº {receipt.id}</strong></p>
          </header>
          <div className="receipt-info">
            <p><strong>Cliente:</strong> {receipt.clientName}</p>
            <p><strong>Endereço:</strong> {receipt.clientAddress || 'Não informado'}</p>
            {receipt.isPickup
              ? <p><strong>Retirada no local</strong></p>
              : <p><strong>Entregador:</strong> {receipt.deliveryPersonName || 'Não informado'}</p>}
          </div>
          <table>
            <thead>
              <tr>
                <th>Qtd</th>
                <th>Item</th>
                {!receipt.isTransfer && <th className="align-right">V. un.</th>}
                {!receipt.isTransfer && <th className="align-right">Total</th>}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={index}>
                  <td>{line.qty}</td>
                  <td>{line.name}{line.isCold ? ' ❄️ (GELADO)' : ''}</td>
                  {!receipt.isTransfer && <td className="align-right">{formatBRL(line.unitPrice)}</td>}
                  {!receipt.isTransfer && <td className="align-right">{formatBRL(line.total)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="receipt-total">
            {receipt.isTransfer ? 'Transferência de estoque (sem valor)' : `Total ${formatBRL(receipt.total)}`}
          </p>
          <footer>
            Obrigado pela preferência!<br />
            <strong>Contato: (48) 33570478</strong>
          </footer>
        </article>
      ))}
    </div>
  );
};

export default Receipt;
