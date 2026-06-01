import React, { useEffect, useState, useMemo } from 'react';
import api from '../services/api';
import { ShoppingCart, Printer, Check, Trash2, Lock } from 'lucide-react';
import SearchableSelect from '../components/SearchableSelect';
import { formatStock } from '../utils/stockFormatter';

const POS = () => {
  const [clients, setClients] = useState([]);
  const [products, setProducts] = useState([]);
  const [deliveryPeople, setDeliveryPeople] = useState([]);
  const [loading, setLoading] = useState(true);

  const [clientId, setClientId] = useState('');
  const [deliveryPersonId, setDeliveryPersonId] = useState('');
  const [deliveryType, setDeliveryType] = useState('DELIVERY');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cart, setCart] = useState([]); // [{product, quantity, price, sellingUnit, enteredQty}]
  
  const [selectedProductId, setSelectedProductId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [sellingUnit, setSellingUnit] = useState('UNIDADE'); // 'UNIDADE' or 'FARDO'
  const [isCold, setIsCold] = useState(false);

  const [lastSale, setLastSale] = useState(null);
  const [cashSession, setCashSession] = useState({ id: 1 });
  const [cashLoading, setCashLoading] = useState(false);

  const userString = localStorage.getItem('@ERPLite:user');
  let user = null;
  try { user = JSON.parse(userString); } catch (e) {}
  const isMarketWorker = user?.role === 'MARKET_WORKER';

  const selectedClient = useMemo(() => {
    return clients.find(c => String(c.id) === String(clientId));
  }, [clients, clientId]);

  const isTransferMode = isMarketWorker || (selectedClient && (selectedClient.name.toLowerCase() === 'mercado' || selectedClient.name.toLowerCase() === 'mercadinho'));

  const selectedProduct = useMemo(() => {
    return products.find(p => p.id === Number(selectedProductId));
  }, [products, selectedProductId]);

  useEffect(() => {
    if (selectedProduct) {
      if (!selectedProduct.sell_by_unit) {
        setSellingUnit('FARDO');
      } else {
        setSellingUnit('UNIDADE');
      }
    }
  }, [selectedProductId, selectedProduct]);

  const loadCashSession = async () => {
    try {
      const res = await api.get('/cash/current');
      setCashSession(res.data);
    } catch (err) {
      console.error('Erro ao verificar sessão de caixa:', err);
    } finally {
      setCashLoading(false);
    }
  };

  useEffect(() => {
    async function loadData() {
      try {
        const [cRes, pRes, dRes] = await Promise.all([
          api.get('/clients'), 
          api.get('/products'),
          api.get('/delivery_people')
        ]);
        const loadedClients = Array.isArray(cRes.data) ? cRes.data : [];
        setClients(loadedClients);
        setProducts(Array.isArray(pRes.data) ? pRes.data : []);
        const loadedDelivery = Array.isArray(dRes.data) ? dRes.data : [];
        setDeliveryPeople(loadedDelivery);

        if (isMarketWorker) {
          const mercadoClient = loadedClients.find(c => c.name.toLowerCase().includes('mercado'));
          if (mercadoClient) {
            setClientId(mercadoClient.id);
          }
          const mercadoDelivery = loadedDelivery.find(d => d.name.toLowerCase().includes('mercado'));
          if (mercadoDelivery) {
            setDeliveryPersonId(mercadoDelivery.id);
          }
          setDeliveryType('DELIVERY');
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handleAddToCart = async (e) => {
    e.preventDefault();
    if (!clientId) {
      alert('Selecione um cliente primeiro para calcular o preço correto.');
      return;
    }
    
    const product = selectedProduct;
    if (!product) return;

    const unitsPerBale = Number(product.units_per_bale) || 1;
    const unitsToCart = sellingUnit === 'FARDO' ? Number(quantity) * unitsPerBale : Number(quantity);

    const availableUnits = Number(product.stock_quantity) * unitsPerBale;
    if (availableUnits < unitsToCart) {
      alert('Estoque insuficiente para essa quantidade!');
      return;
    }

    // Check if there is a smart price
    let priceToApply = Number(product.base_price);
    let isSmartPrice = false;
    
    if (sellingUnit === 'UNIDADE') {
      priceToApply = Number(product.unit_price) || 0;
    } else {
      try {
        const priceRes = await api.get(`/clients/${clientId}/prices`);
        const customPrice = priceRes.data.find(p => p.product_id === product.id);
        if (customPrice) {
          priceToApply = Number(customPrice.agreed_price);
          isSmartPrice = true;
        }
      } catch (err) {
        console.error(err);
      }
    }

    const existingItemIndex = cart.findIndex(item => item.product.id === product.id && item.isCold === isCold && item.sellingUnit === sellingUnit);
    if (existingItemIndex >= 0) {
      const newCart = [...cart];
      newCart[existingItemIndex].quantity += Number(unitsToCart);
      newCart[existingItemIndex].enteredQty += Number(quantity);
      setCart(newCart);
    } else {
      setCart([...cart, { 
        product, 
        quantity: Number(unitsToCart), 
        enteredQty: Number(quantity),
        sellingUnit,
        price: priceToApply, 
        originalPrice: sellingUnit === 'UNIDADE' ? (Number(product.unit_price) || 0) : Number(product.base_price), 
        isSmartPrice, 
        isCold 
      }]);
    }

    setSelectedProductId('');
    setQuantity(1);
    setIsCold(false);
    setSellingUnit('UNIDADE');
  };

  const removeFromCart = (index) => {
    const newCart = [...cart];
    newCart.splice(index, 1);
    setCart(newCart);
  };

  const cartTotals = useMemo(() => {
    let totalItems = 0;
    let totalPrice = 0;
    cart.forEach(item => {
      totalItems += Number(item.quantity);
      totalPrice += Number(item.price) * Number(item.enteredQty);
    });
    return { totalItems, totalPrice: isTransferMode ? 0 : totalPrice };
  }, [cart, isTransferMode]);

  const handleCheckout = async () => {
    if (!clientId || cart.length === 0 || isSubmitting) return;
    
    setIsSubmitting(true);
    setLastSale(null); // Clear previous receipt to prevent phantom data on slow network

    try {
      const payload = {
        client_id: clientId,
        delivery_person_id: deliveryType === 'PICKUP' ? null : (deliveryPersonId || null),
        delivery_type: deliveryType,
        frontend_total: cartTotals.totalPrice, // Dual-validation
        items: cart.map(item => {
          const upb = Number(item.product.units_per_bale) || 1;
          const unitPriceSold = item.sellingUnit === 'FARDO' ? Number(item.price) / upb : Number(item.price);
          return {
            product_id: item.product.id,
            quantity: item.quantity,
            override_price: unitPriceSold,
            is_cold: item.isCold
          };
        })
      };
      
      const res = await api.post('/sales', payload, { headers: { 'Cache-Control': 'no-cache' } });
      
      setLastSale({
        id: res.data.id,
        client: clients.find(c => String(c.id) === String(clientId)) || { name: 'Cliente Desconhecido' },
        delivery_person: deliveryType === 'PICKUP' ? null : (deliveryPeople.find(d => String(d.id) === String(deliveryPersonId)) || { name: 'Sem Entregador' }),
        delivery_type: deliveryType,
        total: Number(res.data.total_price),
        items: [...cart],
        date: new Date()
      });

      setCart([]);
      
      if (isMarketWorker) {
        const mercadoClient = clients.find(c => c.name.toLowerCase().includes('mercado'));
        if (mercadoClient) setClientId(mercadoClient.id);
        
        const mercadoDelivery = deliveryPeople.find(d => d.name.toLowerCase().includes('mercado'));
        if (mercadoDelivery) setDeliveryPersonId(mercadoDelivery.id);
      } else {
        setClientId('');
        setDeliveryPersonId('');
      }
      
      setDeliveryType('DELIVERY');

      // Refresh products to update stock
      const pRes = await api.get('/products');
      setProducts(Array.isArray(pRes.data) ? pRes.data : []);

    } catch (error) {
      console.error('Erro de rede ou na API ao finalizar venda via Axios/Tailscale:', error);
      alert(error.response?.data?.error || 'Erro ao finalizar venda. Verifique a conexão com o servidor ou logs no console.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading || cashLoading) {
    return <div style={{ textAlign: 'center', padding: '3rem' }}>Carregando dados do PDV...</div>;
  }

  if (!isTransferMode && !cashSession) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '60vh', textAlign: 'center' }}>
        <div className="card" style={{ maxWidth: '450px', width: '100%', padding: '2rem', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <Lock size={48} style={{ color: 'var(--danger)', marginBottom: '1rem' }} />
          <h3 style={{ fontWeight: 600, marginBottom: '0.5rem' }}>Caixa Fechado</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.5rem', lineHeight: 1.5 }}>
            Você precisa abrir o caixa antes de registrar vendas comerciais. Insira o saldo inicial de troco para iniciar as operações.
          </p>
          <form onSubmit={async (e) => {
            e.preventDefault();
            const bal = e.target.opening_balance.value;
            if (!bal || isNaN(bal) || Number(bal) < 0) {
              alert('Insira um saldo de abertura válido.');
              return;
            }
            try {
              setCashLoading(true);
              await api.post('/cash/open', { opening_balance: Number(bal) });
              await loadCashSession();
            } catch (err) {
              alert(err.response?.data?.error || 'Erro ao abrir o caixa.');
              setCashLoading(false);
            }
          }} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
            <div className="form-group" style={{ textAlign: 'left', marginBottom: 0 }}>
              <label style={{ fontWeight: 600 }}>Saldo Inicial de Troco (R$)</label>
              <input type="number" step="0.01" name="opening_balance" className="form-input" placeholder="Ex: 100,00" required />
            </div>
            <button type="submit" className="btn btn-success" style={{ width: '100%', height: '42px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
              Abrir Caixa e Iniciar
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Area TELA PADRAO */}
      <div className="no-print">
        <div className="pos-grid" style={{ gap: '2rem' }}>
          
          {/* Coluna 1: Formulário e Produtos */}
          <div>
            <div className="card" style={{ marginBottom: '1.5rem' }}>
              {isMarketWorker ? (
                <div style={{ textAlign: 'center', padding: '1rem 0' }}>
                  <h4 style={{ color: 'var(--primary)', marginBottom: '0.5rem' }}>Transferência de Estoque</h4>
                  <p style={{ color: 'var(--text-muted)' }}>Destino: Mercado | Transporte: Mercado</p>
                  {!clientId && <p style={{ color: 'var(--danger)', fontSize: '0.875rem', marginTop: '0.5rem' }}>Atenção: Cliente "Mercado" não encontrado. Crie o cliente no painel.</p>}
                  {!deliveryPersonId && <p style={{ color: 'var(--danger)', fontSize: '0.875rem', marginTop: '0.5rem' }}>Atenção: Motoboy "Mercado" não encontrado. Crie-o no painel.</p>}
                </div>
              ) : (
                <>
                  <h4 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>1. Selecione o Cliente</h4>
                  <SearchableSelect 
                    options={clients.map(c => ({ id: c.id, label: c.name }))}
                    value={clientId}
                    onChange={id => { setClientId(id); setCart([]); }}
                    placeholder="Busque o cliente pelo nome..."
                  />
                  {isTransferMode ? (
                    <p style={{ fontSize: '0.75rem', color: 'var(--primary)', marginTop: '0.5rem', marginBottom: '1rem', fontWeight: 'bold' }}>* CLIENTE DE TRANSFERÊNCIA ATIVADO (VALOR R$ 0,00).</p>
                  ) : (
                    <p style={{ fontSize: '0.75rem', color: 'var(--warning)', marginTop: '0.5rem', marginBottom: '1rem' }}>* O cliente afeta o preço do produto.</p>
                  )}

                  <h4 style={{ marginBottom: '1rem', color: 'var(--primary)', marginTop: '1rem' }}>Logística de Entrega</h4>
                  <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input type="radio" name="deliveryType" checked={deliveryType === 'DELIVERY'} onChange={() => setDeliveryType('DELIVERY')} /> Entrega (Motoboy)
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
                      <input type="radio" name="deliveryType" checked={deliveryType === 'PICKUP'} onChange={() => { setDeliveryType('PICKUP'); setDeliveryPersonId(''); }} /> Retirada no Local
                    </label>
                  </div>

                  {deliveryType === 'DELIVERY' && (
                    <>
                      <h4 style={{ marginBottom: '1rem', color: 'var(--primary)', marginTop: '0.5rem' }}>Entregador (Opcional)</h4>
                      <select className="form-select" value={deliveryPersonId} onChange={e => setDeliveryPersonId(e.target.value)} style={{ width: '100%' }}>
                        <option value="">Selecione o Entregador</option>
                        {deliveryPeople.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                      </select>
                    </>
                  )}
                </>
              )}
            </div>

            <div className="card" style={{ opacity: clientId ? 1 : 0.5, pointerEvents: clientId ? 'auto' : 'none' }}>
              <h4 style={{ marginBottom: '1rem', color: 'var(--primary)' }}>2. Adicionar Itens</h4>
              <form onSubmit={handleAddToCart} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label style={{ fontWeight: 600 }}>Produto</label>
                  <SearchableSelect 
                    options={products.filter(p => Number(p.stock_quantity) > 0).map(p => ({ id: p.id, label: `${p.sku} - ${p.name} (Est: ${formatStock(p.stock_quantity, p.units_per_bale)})` }))}
                    value={selectedProductId}
                    onChange={id => setSelectedProductId(id)}
                    placeholder="Busque por SKU ou Nome do Produto..."
                    required={true}
                  />
                </div>
                
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'end', flexWrap: 'wrap' }}>
                  {selectedProduct && selectedProduct.sell_by_unit && (
                    <div className="form-group" style={{ width: '140px', marginBottom: 0 }}>
                      <label style={{ fontWeight: 600 }}>Unidade de Venda</label>
                      <select className="form-select" value={sellingUnit} onChange={e => setSellingUnit(e.target.value)} style={{ width: '100%' }}>
                        <option value="UNIDADE">Unidade (un)</option>
                        <option value="FARDO">Fardo (f)</option>
                      </select>
                    </div>
                  )}
                  <div className="form-group" style={{ width: '100px', marginBottom: 0 }}>
                    <label style={{ fontWeight: 600 }}>Qtd</label>
                    <input type="number" min="1" className="form-input" value={quantity} onChange={e => setQuantity(e.target.value)} required />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0, display: 'flex', alignItems: 'flex-end', paddingBottom: '0.6rem' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', margin: 0, fontWeight: 500, color: 'var(--primary)' }}>
                      <input type="checkbox" checked={isCold} onChange={e => setIsCold(e.target.checked)} /> ❄️ Gelado
                    </label>
                  </div>
                  <button type="submit" className="btn btn-primary" style={{ height: '42px', flex: 1, minWidth: '120px' }}>Incluir Item</button>
                </div>
              </form>
            </div>
          </div>

          {/* Coluna 2: Carrinho */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h4 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}><ShoppingCart size={20} /> Checkout</h4>
              <span className="badge badge-success">{cartTotals.totalItems} itens</span>
            </div>
            
            <div style={{ minHeight: '300px', backgroundColor: '#F9FAFB', borderRadius: 'var(--radius-md)', padding: '1rem', marginBottom: '1rem' }}>
              {isTransferMode && (
                <div style={{ padding: '0.75rem', backgroundColor: '#FEF3C7', color: '#D97706', borderRadius: 'var(--radius-md)', marginBottom: '1rem', fontSize: '0.875rem', fontWeight: 500, lineHeight: 1.4 }}>
                  ⚠️ MODO DE TRANSFERÊNCIA ATIVADO<br/>
                  <span style={{ fontSize: '0.75rem', fontWeight: 'normal' }}>Os valores financeiros desta movimentação serão gravados como R$ 0,00 no banco de dados e relatórios.</span>
                </div>
              )}
              {cart.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', marginTop: '4rem' }}>Carrinho vazio.</div>
              ) : (
                <table style={{ width: '100%' }}>
                  <tbody>
                  {cart.map((item, index) => (
                    <tr key={index} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '0.5rem 0' }}>
                        {item.sellingUnit === 'FARDO' ? `${item.enteredQty} f.` : `${item.quantity} un.`}
                      </td>
                      <td style={{ padding: '0.5rem 0' }}>
                        {item.product.name} {item.isCold && <span style={{ color: '#0284c7', fontSize: '0.75rem', fontWeight: 'bold' }}>(GELADO)</span>}
                        {item.sellingUnit === 'FARDO' && <span style={{ color: '#6b7280', fontSize: '0.75rem', marginLeft: '0.5rem' }}>({item.quantity} un.)</span>}
                      </td>
                      {!isTransferMode && (
                        <>
                          <td style={{ padding: '0.5rem 0', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.2rem' }}>
                              <span style={{ color: item.isSmartPrice ? 'var(--danger)' : 'var(--text-muted)', fontWeight: item.isSmartPrice ? 'bold' : 'normal' }}>R$</span>
                              <input 
                                type="number"
                                step="0.01"
                                className="form-input"
                                style={{ 
                                  padding: '0.1rem 0.3rem', 
                                  height: '24px', 
                                  width: '70px', 
                                  fontSize: '0.875rem',
                                  color: item.isSmartPrice ? 'var(--danger)' : 'inherit',
                                  fontWeight: item.isSmartPrice ? 'bold' : 'normal'
                                }}
                                value={item.price}
                                onChange={(e) => {
                                  const newCart = [...cart];
                                  newCart[index].price = e.target.value;
                                  setCart(newCart);
                                }}
                              />
                            </div>
                            {item.isSmartPrice && (
                              <div style={{ fontSize: '0.7rem', marginTop: '0.2rem' }}>
                                 <span style={{ color: 'var(--danger)' }}>(Preço Especial)</span><br/>
                                 <button type="button" style={{ background: 'none', border: 'none', color: 'var(--primary)', textDecoration: 'underline', cursor: 'pointer', padding: 0 }} onClick={() => {
                                   const newCart = [...cart];
                                   newCart[index].price = newCart[index].originalPrice;
                                   newCart[index].isSmartPrice = false;
                                   setCart(newCart);
                                 }}>
                                    Reverter Base
                                 </button>
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '0.5rem 0', fontWeight: 600 }}>{(Number(item.price) * Number(item.enteredQty)).toLocaleString('pt-br', { style: 'currency', currency: 'BRL' })}</td>
                        </>
                      )}
                      <td style={{ padding: '0.5rem 0', textAlign: 'right' }}>
                         <button type="button" className="btn btn-outline" style={{ padding: '0.2rem 0.5rem', color: 'var(--danger)' }} onClick={() => removeFromCart(index)}><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                  </tbody>
                </table>
              )}
            </div>

            {isTransferMode ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', fontSize: '1.25rem', fontWeight: 700 }}>
                <span>Total:</span>
                <span style={{ color: 'var(--primary)' }}>R$ 0,00 (Transferência)</span>
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', fontSize: '1.25rem', fontWeight: 700 }}>
                <span>Total:</span>
                <span style={{ color: 'var(--primary)' }}>{cartTotals.totalPrice.toLocaleString('pt-br', { style: 'currency', currency: 'BRL' })}</span>
              </div>
            )}

            <button className="btn btn-primary" style={{ width: '100%', padding: '1rem', cursor: isSubmitting ? 'not-allowed' : 'pointer' }} onClick={handleCheckout} disabled={cart.length === 0 || isSubmitting}>
              {isSubmitting ? (
                 <>Processando Venda...</>
              ) : (
                 <><Check size={20} /> Finalizar Venda</>
              )}
            </button>
          </div>

        </div>

        {/* Bloco caso tenha finalizado a venda para IMPRIMIR */}
        {lastSale && (
          <div className="card" style={{ marginTop: '2rem', backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h4 style={{ color: '#065F46' }}>Venda #{lastSale.id} criada com sucesso!</h4>
                <p style={{ color: '#047857', fontSize: '0.875rem' }}>O estoque já foi atualizado e a transação confirmada no PostgreSQL.</p>
              </div>
              <button className="btn" style={{ backgroundColor: '#059669', color: 'white' }} onClick={handlePrint}>
                <Printer size={20} /> Imprimir Nota
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Area TELA DE IMPRESSAO (somente vísivel ctrl+p) */}
      {lastSale && (
      <div className="print-only" style={{ display: 'none' }}>
        {['Via do Estabelecimento', 'Via do Cliente'].map((via, index) => (
          <div key={index} style={{ flex: 1, paddingRight: index === 0 ? '1rem' : 0, borderRight: index === 0 ? '1px dashed black' : 'none', paddingLeft: index === 1 ? '1rem' : 0 }}>
            <div style={{ textAlign: 'center', marginBottom: '0.5rem', borderBottom: '1px dashed #000', paddingBottom: '0.5rem' }}>
              <h1 style={{ fontSize: '14px', margin: 0, textTransform: 'uppercase' }}>SySilveira ERP</h1>
              <p style={{ margin: '0.2rem 0', fontSize: '10px' }}>Comprovante Não Fiscal - {via}</p>
              <p style={{ margin: 0, fontSize: '10px' }}>{lastSale.date.toLocaleString()}</p>
              <p style={{ margin: 0, fontWeight: 'bold', fontSize: '12px' }}>Pedido Nº: {lastSale.id}</p>
            </div>

            <div style={{ marginBottom: '0.5rem', fontSize: '11px' }}>
              <p style={{ margin: '0.1rem 0' }}><strong>CLIENTE:</strong> {lastSale.client?.name?.toUpperCase() || 'N/I'}</p>
              <p style={{ margin: '0.1rem 0' }}><strong>ENDEREÇO:</strong> {lastSale.client?.address || 'N/I'}</p>
              {lastSale.delivery_type === 'PICKUP' ? (
                <p style={{ margin: '0.1rem 0', fontWeight: 'bold' }}>FORMA DE ENTREGA: RETIRADA NO LOCAL</p>
              ) : (
                <p style={{ margin: '0.1rem 0' }}><strong>ENTREGADOR:</strong> {lastSale.delivery_person?.name?.toUpperCase() || 'Não Informado'}</p>
              )}
            </div>

            <table style={{ width: '100%', marginBottom: '0.5rem', borderTop: '1px solid black', borderBottom: '1px solid black', fontSize: '13px' }}>
              <thead>
                <tr>
                  <th style={{ padding: '0.4rem 0', textAlign: 'left' }}>QTD</th>
                  <th style={{ padding: '0.4rem 0', textAlign: 'left' }}>ITEM</th>
                  {!isTransferMode && (
                    <>
                      <th style={{ padding: '0.4rem 0', textAlign: 'right' }}>V.UN</th>
                      <th style={{ padding: '0.4rem 0', textAlign: 'right' }}>TOTAL</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {lastSale.items.map((item, idx) => (
                  <tr key={idx}>
                    <td style={{ padding: '0.2rem 0', fontWeight: 'bold' }}>
                      {item?.sellingUnit === 'FARDO' ? item?.enteredQty : item?.quantity}
                    </td>
                    <td style={{ padding: '0.2rem 0', fontWeight: 'bold' }}>
                      {item?.product?.name || 'Produto'} {item?.isCold ? '❄️(GELADO)' : ''}
                    </td>
                    {!isTransferMode && (
                      <>
                        <td style={{ padding: '0.2rem 0', textAlign: 'right' }}>{Number(item?.price || 0).toLocaleString('pt-br', { style: 'currency', currency: 'BRL' })}</td>
                        <td style={{ padding: '0.2rem 0', textAlign: 'right' }}>{(Number(item?.price || 0) * Number(item?.enteredQty || 1)).toLocaleString('pt-br', { style: 'currency', currency: 'BRL' })}</td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>

            {isTransferMode ? (
              <div style={{ textAlign: 'right', fontSize: '14px', fontWeight: 'bold', textTransform: 'uppercase' }}>
                  TRANSFERÊNCIA DE ESTOQUE (VALOR ZERADO)
              </div>
            ) : (
              <div style={{ textAlign: 'right', fontSize: '16px', fontWeight: 'bold' }}>
                  TOTAL {Number(lastSale.total).toLocaleString('pt-br', { style: 'currency', currency: 'BRL' })}
              </div>
            )}

            <div style={{ textAlign: 'center', marginTop: '1.5rem', fontSize: '0.875rem' }}>
                Obrigado pela preferência!<br />
                <strong>Contato: (48) 33570478</strong>
            </div>


          </div>
        ))}
      </div>
      )}
    </div>
  );
};

export default POS;
