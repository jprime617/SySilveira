import React, { useEffect, useState, useRef } from 'react';
import api from '../services/api';
import { Upload, Plus, FileCode, Check, AlertCircle, ShoppingBag, Trash2 } from 'lucide-react';
import { formatStock } from '../utils/stockFormatter';

const Replenishment = () => {
  const [products, setProducts] = useState([]);
  const [replenishmentList, setReplenishmentList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Manual Form State
  const [manualForm, setManualForm] = useState({
    product_id: '',
    quantity: 1,
    type: 'BALE',
    cost_price: ''
  });

  // XML State
  const [parsedXmlItems, setParsedXmlItems] = useState([]);
  const [invoiceKey, setInvoiceKey] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      const res = await api.get('/products');
      setProducts(res.data);
    } catch (err) {
      console.error('Erro ao carregar produtos:', err);
    } finally {
      setLoading(false);
    }
  };

  // Handle Manual Form Submission
  const handleManualAdd = (e) => {
    e.preventDefault();
    const { product_id, quantity, type, cost_price } = manualForm;

    if (!product_id) {
      alert('Selecione um produto.');
      return;
    }
    if (!quantity || isNaN(quantity) || Number(quantity) <= 0) {
      alert('Insira uma quantidade válida.');
      return;
    }
    if (!cost_price || isNaN(cost_price) || Number(cost_price) <= 0) {
      alert('Insira um preço de custo válido.');
      return;
    }

    const product = products.find(p => p.id === Number(product_id));

    const newItem = {
      product_id: Number(product_id),
      productName: product.name,
      sku: product.sku,
      quantity: Number(quantity),
      type,
      cost_price: Number(cost_price),
      invoice_key: null
    };

    setReplenishmentList([...replenishmentList, newItem]);
    setManualForm({
      product_id: '',
      quantity: 1,
      type: 'BALE',
      cost_price: ''
    });
  };

  // Remove Item from Replenishment List
  const handleRemoveItem = (index) => {
    const newList = [...replenishmentList];
    newList.splice(index, 1);
    setReplenishmentList(newList);
  };

  // Handle NFe XML file load and parse
  const handleXmlUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(event.target.result, 'text/xml');

        // Extract Invoice Key (chNFe under infProt or infNFe Id attribute)
        let chNFe = '';
        const chNFeNode = xmlDoc.getElementsByTagName('chNFe')[0];
        if (chNFeNode) {
          chNFe = chNFeNode.textContent;
        } else {
          const infNFeNode = xmlDoc.getElementsByTagName('infNFe')[0];
          if (infNFeNode && infNFeNode.getAttribute('Id')) {
            chNFe = infNFeNode.getAttribute('Id').replace('NFe', '');
          }
        }
        setInvoiceKey(chNFe || 'XML Importado');

        // Extract Items (<det>)
        const detNodes = xmlDoc.getElementsByTagName('det');
        const items = [];

        for (let i = 0; i < detNodes.length; i++) {
          const det = detNodes[i];
          const prodNode = det.getElementsByTagName('prod')[0];
          if (prodNode) {
            const cProd = prodNode.getElementsByTagName('cProd')[0]?.textContent || '';
            const xProd = prodNode.getElementsByTagName('xProd')[0]?.textContent || '';
            const qCom = Number(prodNode.getElementsByTagName('qCom')[0]?.textContent) || 0;
            const vUnCom = Number(prodNode.getElementsByTagName('vUnCom')[0]?.textContent) || 0;
            const uCom = prodNode.getElementsByTagName('uCom')[0]?.textContent || '';

            // Attempt matching based on SKU / Name
            const matchedProduct = products.find(p => 
              p.sku.toLowerCase() === cProd.toLowerCase() ||
              p.name.toLowerCase().includes(xProd.toLowerCase()) ||
              xProd.toLowerCase().includes(p.name.toLowerCase())
            );

            items.push({
              xmlSku: cProd,
              xmlName: xProd,
              xmlQty: qCom,
              xmlUnit: uCom,
              xmlPrice: vUnCom,
              matchedProductId: matchedProduct ? matchedProduct.id : ''
            });
          }
        }

        setParsedXmlItems(items);
      } catch (err) {
        alert('Erro ao ler ou parsear o XML da Nota Fiscal. Verifique se o arquivo está correto.');
        console.error(err);
      }
    };
    reader.readAsText(file);
  };

  // Confirm XML matched items list into the main replenishment queue
  const handleConfirmXml = () => {
    const listToAdd = [];
    let unmatchedFound = false;

    for (let item of parsedXmlItems) {
      if (!item.matchedProductId) {
        unmatchedFound = true;
        continue;
      }

      const product = products.find(p => p.id === Number(item.matchedProductId));
      const isBale = item.xmlUnit.toUpperCase().includes('FD') || item.xmlUnit.toUpperCase().includes('CX');

      listToAdd.push({
        product_id: product.id,
        productName: product.name,
        sku: product.sku,
        quantity: Number(item.xmlQty),
        type: isBale ? 'BALE' : 'UNIT',
        cost_price: Number(item.xmlPrice) * Number(item.xmlQty), // total cost for this item
        invoice_key: invoiceKey
      });
    }

    if (unmatchedFound) {
      const confirmIgnore = window.confirm('Existem itens da nota que não foram associados a nenhum produto do sistema. Deseja prosseguir ignorando-os?');
      if (!confirmIgnore) return;
    }

    setReplenishmentList([...replenishmentList, ...listToAdd]);
    setParsedXmlItems([]);
    setInvoiceKey('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Submit consolidated replenishment queue to the API
  const handleSubmitReplenishment = async () => {
    if (replenishmentList.length === 0) {
      alert('Adicione pelo menos um item à lista de reposição.');
      return;
    }

    try {
      setLoading(true);
      await api.post('/replenishments', { replenishments: replenishmentList });
      alert('Entrada de estoque realizada com absoluto sucesso!');
      setReplenishmentList([]);
      loadProducts();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao realizar reposição de estoque.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h3 style={{ fontWeight: 600, marginBottom: '1.5rem' }}>Reposição e Entrada de Estoque</h3>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(350px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        {/* Painel 1: Entrada Manual */}
        <div className="card" style={{ padding: '1.5rem' }}>
          <h4 style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
            <Plus size={20} style={{ color: 'var(--primary)' }} /> Entrada Manual (Sem Nota)
          </h4>
          <form onSubmit={handleManualAdd}>
            <div className="form-group">
              <label>Selecionar Produto</label>
              <select 
                className="form-input" 
                value={manualForm.product_id}
                onChange={e => setManualForm({...manualForm, product_id: e.target.value})}
                required
              >
                <option value="">-- Escolha o Produto --</option>
                {products.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name} (SKU: {p.sku} | Atual: {formatStock(p.stock_quantity, p.units_per_bale)})
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
              <div className="form-group" style={{ flex: 1, minWidth: '120px' }}>
                <label>Quantidade</label>
                <input 
                  type="number" 
                  min="1" 
                  className="form-input"
                  value={manualForm.quantity}
                  onChange={e => setManualForm({...manualForm, quantity: Number(e.target.value) || 1})}
                  required
                />
              </div>
              <div className="form-group" style={{ flex: 1, minWidth: '120px' }}>
                <label>Unidade de Entrada</label>
                <select 
                  className="form-input"
                  value={manualForm.type}
                  onChange={e => setManualForm({...manualForm, type: e.target.value})}
                  required
                >
                  <option value="BALE">Fardos / Caixas</option>
                  <option value="UNIT">Unidades avulsas</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label>Preço de Custo Total Pago (R$)</label>
              <input 
                type="number" 
                step="0.01" 
                min="0.01" 
                className="form-input"
                placeholder="Ex: Valor total pago nesta quantidade"
                value={manualForm.cost_price}
                onChange={e => setManualForm({...manualForm, cost_price: e.target.value})}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary" style={{ width: '100%', height: '42px', marginTop: '0.5rem' }}>
              <Plus size={18} /> Adicionar à Fila
            </button>
          </form>
        </div>

        {/* Painel 2: Importação de NFe XML */}
        <div className="card" style={{ padding: '1.5rem' }}>
          <h4 style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
            <FileCode size={20} style={{ color: '#8B5CF6' }} /> Importar Nota Fiscal (XML)
          </h4>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            Carregue o arquivo XML da NFe enviada pelo fornecedor. O sistema irá extrair as quantidades, valores de compra e tentará associar automaticamente aos produtos cadastrados.
          </p>

          <div style={{ border: '2px dashed var(--border)', borderRadius: 'var(--radius-md)', padding: '1.5rem', textAlign: 'center', background: 'var(--background-color)', position: 'relative', cursor: 'pointer' }} onClick={() => fileInputRef.current.click()}>
            <Upload size={32} style={{ color: 'var(--text-muted)', marginBottom: '0.5rem' }} />
            <p style={{ margin: 0, fontWeight: 500, fontSize: '0.9rem' }}>Clique para selecionar o XML</p>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>Apenas arquivos .xml</p>
            <input 
              type="file" 
              accept=".xml" 
              ref={fileInputRef} 
              style={{ display: 'none' }} 
              onChange={handleXmlUpload} 
            />
          </div>

          {invoiceKey && (
            <div style={{ marginTop: '1rem', background: '#F3F4F6', padding: '0.5rem 1rem', borderRadius: 'var(--radius-md)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', justifySelf: 'stretch', gap: '0.5rem' }}>
              <Check size={16} style={{ color: 'var(--success)' }} />
              <span style={{ fontWeight: 500, wordBreak: 'break-all' }}>Chave: {invoiceKey}</span>
            </div>
          )}
        </div>
      </div>

      {/* Painel de Configuração/Associação do XML */}
      {parsedXmlItems.length > 0 && (
        <div className="card" style={{ padding: '1.5rem', marginBottom: '2rem' }}>
          <h4 style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <AlertCircle size={20} style={{ color: 'var(--warning)' }} /> Associar Itens do XML
          </h4>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
            Revise as correspondências encontradas no banco de dados. Para os itens sem correspondência automática (ou com correspondência errada), selecione manualmente o produto correto no ERP.
          </p>

          <div className="table-wrapper" style={{ maxHeight: '350px', overflowY: 'auto', marginBottom: '1.5rem' }}>
            <table>
              <thead>
                <tr>
                  <th>Item no XML (Nome e Cód.)</th>
                  <th>Quant.</th>
                  <th>Unid.</th>
                  <th>Preço XML</th>
                  <th>Produto no Sistema (Correspondente)</th>
                </tr>
              </thead>
              <tbody>
                {parsedXmlItems.map((item, idx) => (
                  <tr key={idx}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{item.xmlName}</div>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Cód: {item.xmlSku}</span>
                    </td>
                    <td>{item.xmlQty}</td>
                    <td><span className="badge" style={{ backgroundColor: 'var(--border-color)' }}>{item.xmlUnit}</span></td>
                    <td>R$ {item.xmlPrice.toFixed(2)}</td>
                    <td>
                      <select 
                        className="form-input"
                        value={item.matchedProductId}
                        onChange={e => {
                          const updated = [...parsedXmlItems];
                          updated[idx].matchedProductId = e.target.value;
                          setParsedXmlItems(updated);
                        }}
                        style={{ padding: '0.25rem 0.5rem', height: 'auto', minWidth: '200px' }}
                      >
                        <option value="">-- Não Associado --</option>
                        {products.map(p => (
                          <option key={p.id} value={p.id}>{p.name} (SKU: {p.sku})</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
            <button className="btn btn-outline" onClick={() => setParsedXmlItems([])}>Cancelar XML</button>
            <button className="btn btn-success" onClick={handleConfirmXml}>Confirmar e Enfileirar</button>
          </div>
        </div>
      )}

      {/* Fila Geral de Reposições */}
      <h4 style={{ fontWeight: 600, marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
        <ShoppingBag size={20} /> Fila de Reposição de Estoque ({replenishmentList.length} itens)
      </h4>
      <div className="card" style={{ padding: '1.5rem' }}>
        {replenishmentList.length > 0 ? (
          <div>
            <div className="table-wrapper" style={{ marginBottom: '1.5rem' }}>
              <table>
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Produto</th>
                    <th>Tipo</th>
                    <th>Quant. Adicionada</th>
                    <th>Custo Total</th>
                    <th>Chave NF / Documento</th>
                    <th style={{ textAlign: 'right' }}>Ação</th>
                  </tr>
                </thead>
                <tbody>
                  {replenishmentList.map((item, index) => (
                    <tr key={index}>
                      <td><span className="badge" style={{ backgroundColor: '#E0E7FF', color: 'var(--primary)' }}>{item.sku}</span></td>
                      <td style={{ fontWeight: 500 }}>{item.productName}</td>
                      <td>{item.type === 'BALE' ? 'Fardos/Caixas' : 'Unidades'}</td>
                      <td>{item.quantity}</td>
                      <td>R$ {item.cost_price.toFixed(2)}</td>
                      <td>
                        <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {item.invoice_key || 'Entrada Manual'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button className="btn" style={{ padding: '0.25rem', backgroundColor: 'var(--danger)', color: 'white' }} onClick={() => handleRemoveItem(index)}>
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
              <button className="btn btn-outline" onClick={() => setReplenishmentList([])}>Limpar Fila</button>
              <button className="btn btn-primary" onClick={handleSubmitReplenishment}>
                Confirmar Entrada de Estoque
              </button>
            </div>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '2rem 0', color: 'var(--text-muted)' }}>
            A fila de reposição está vazia. Adicione itens manualmente acima ou faça upload de um XML de Nota Fiscal.
          </div>
        )}
      </div>
    </div>
  );
};

export default Replenishment;
