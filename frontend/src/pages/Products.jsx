import React, { useEffect, useState, useRef } from 'react';
import api from '../services/api';
import { Plus, Upload, Download, Trash2 } from 'lucide-react';
import { formatStock } from '../utils/stockFormatter';

const Products = () => {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState('');
  const fileInputRef = useRef(null);

  const [form, setForm] = useState({ sku: '', name: '', stock_quantity: '0', base_price: '', units_per_bale: 1, sell_by_unit: false, unit_price: '' });

  const [editingProduct, setEditingProduct] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', stock_quantity: '0', base_price: '', units_per_bale: 1, sell_by_unit: false, unit_price: '' });

  useEffect(() => {
    const user = JSON.parse(localStorage.getItem('@ERPLite:user') || '{}');
    setUserRole(user.role);
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      const response = await api.get('/products');
      setProducts(response.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const parsedStock = Number(form.stock_quantity.toString().replace(',', '.')) || 0;
      await api.post('/products', {
        ...form,
        stock_quantity: parsedStock
      });
      setForm({ sku: '', name: '', stock_quantity: '0', base_price: '', units_per_bale: 1, sell_by_unit: false, unit_price: '' });
      loadProducts();
    } catch (error) {
      alert(error.response?.data?.error || 'Erro ao criar produto');
    }
  };

  const handleAddStock = async (product) => {
    const unitsPerBale = Number(product.units_per_bale) || 1;
    const qtd = window.prompt(`Quantos fardos deseja adicionar ao estoque de ${product.name}?\n(Você pode digitar valores decimais como 0.5 para meio fardo)`);
    if (!qtd) return;
    
    const parsedQtd = Number(qtd.replace(',', '.'));
    if (isNaN(parsedQtd) || parsedQtd <= 0) {
      alert('Quantidade inválida!');
      return;
    }

    try {
      const newStock = Number(product.stock_quantity) + parsedQtd;
      await api.put(`/products/${product.id}`, {
        name: product.name,
        base_price: product.base_price,
        stock_quantity: newStock,
        units_per_bale: product.units_per_bale
      });
      loadProducts();
    } catch (err) {
      alert('Erro ao atualizar estoque');
    }
  };

  const handleEditClick = (product) => {
    setEditingProduct(product.id);
    setEditForm({
      name: product.name,
      stock_quantity: Number(product.stock_quantity).toString(),
      base_price: product.base_price,
      units_per_bale: product.units_per_bale || 1,
      sell_by_unit: product.sell_by_unit || false,
      unit_price: product.unit_price || ''
    });
  };

  const handleEditSave = async (id) => {
    try {
      const parsedStock = Number(editForm.stock_quantity.toString().replace(',', '.')) || 0;
      await api.put(`/products/${id}`, {
        ...editForm,
        stock_quantity: parsedStock
      });
      setEditingProduct(null);
      loadProducts();
    } catch (err) {
      alert('Erro ao salvar edições do produto.');
    }
  };

  const handleEditCancel = () => {
    setEditingProduct(null);
  };

  const handleDelete = async (id) => {
    if (window.confirm('Tem certeza absoluta que deseja apagar este produto permanentemente? Esta ação não pode ser desfeita.')) {
      try {
        await api.delete(`/products/${id}`);
        setProducts(products.filter(p => p.id !== id));
      } catch (err) {
        alert(err.response?.data?.error || 'Erro ao apagar o produto do sistema.');
      }
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      const text = event.target.result;
      const lines = text.split('\n');
      
      const parsedProducts = [];

      // Começa do índice 1 p/ pular o cabeçalho (SKU,Nome,Estoque,Preco)
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        
        // Suporta tanto o CSV de vírgula quanto o CSV europeu/brasileiro de Excel usando ponto-e-vírgula
        const separator = line.includes(';') ? ';' : ',';
        const cols = line.split(separator);

        if (cols.length >= 4) {
          parsedProducts.push({
            sku: cols[0].trim(),
            name: cols[1].trim(),
            stock_quantity: Number(cols[2].trim().replace(',', '.')), // protege contra casas decimais erradas no estoque
            base_price: Number(cols[3].trim().replace(',', '.')),
            units_per_bale: cols[4] ? Number(cols[4].trim()) : 1
          });
        }
      }

      if (parsedProducts.length === 0) {
        alert('Nenhum produto válido encontrado no arquivo CSV.');
        return;
      }

      try {
        const res = await api.post('/products/bulk', { products: parsedProducts });
        alert(`Sucesso! Criados: ${res.data.results.created}, Atualizados: ${res.data.results.updated}. (Erros: ${res.data.results.errors.length})`);
        loadProducts();
      } catch (error) {
        alert(error.response?.data?.error || 'Erro Crítico ao importar lotes CSV.');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset file input
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h3>Gerenciar Produtos</h3>
      </div>

      {userRole === 'ADMIN' && (
        <div className="card" style={{ marginBottom: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h4 style={{ color: 'var(--text-muted)' }}>Novo Produto</h4>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <a href="/modelo_produtos.csv" download className="btn btn-outline" style={{ fontSize: '0.875rem' }}>
                <Download size={16} /> Baixar Modelo CSV
              </a>
              <input type="file" accept=".csv" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileUpload} />
              <button className="btn btn-success" style={{ fontSize: '0.875rem' }} onClick={() => fileInputRef.current?.click()}>
                <Upload size={16} /> Importar CSV
              </button>
            </div>
          </div>
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'end' }}>
            <div className="form-group" style={{ flex: '1 1 120px', marginBottom: 0 }}>
              <label>SKU</label>
              <input type="text" className="form-input" value={form.sku} onChange={e => setForm({...form, sku: e.target.value})} required />
            </div>
            <div className="form-group" style={{ flex: '2 1 240px', marginBottom: 0 }}>
              <label>Nome do Produto</label>
              <input type="text" className="form-input" value={form.name} onChange={e => setForm({...form, name: e.target.value})} required />
            </div>
            <div className="form-group" style={{ flex: '1 1 140px', marginBottom: 0 }}>
              <label>Unidades por Fardo</label>
              <input type="number" min="1" className="form-input" value={form.units_per_bale} onChange={e => setForm({...form, units_per_bale: Number(e.target.value) || 1})} required />
            </div>
            <div className="form-group" style={{ flex: '1 1 120px', marginBottom: 0 }}>
              <label>Estoque Inicial (Fardos)</label>
              <input type="number" step="0.001" className="form-input" value={form.stock_quantity} onChange={e => setForm({...form, stock_quantity: e.target.value})} required />
            </div>
            <div className="form-group" style={{ flex: '1 1 120px', marginBottom: 0 }}>
              <label>Preço Base (R$)</label>
              <input type="number" step="0.01" className="form-input" value={form.base_price} onChange={e => setForm({...form, base_price: e.target.value})} required />
            </div>
            <div className="form-group" style={{ flex: '1 1 140px', marginBottom: 0, display: 'flex', alignItems: 'flex-end', paddingBottom: '0.6rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', cursor: 'pointer', margin: 0, fontSize: '0.875rem' }}>
                <input type="checkbox" checked={form.sell_by_unit} onChange={e => setForm({...form, sell_by_unit: e.target.checked})} /> Vende por Unidade?
              </label>
            </div>
            <div className="form-group" style={{ flex: '1 1 120px', marginBottom: 0 }}>
              <label>Preço Unidade (R$)</label>
              <input type="number" step="0.01" className="form-input" value={form.unit_price} onChange={e => setForm({...form, unit_price: e.target.value})} disabled={!form.sell_by_unit} required={form.sell_by_unit} />
            </div>
            <button type="submit" className="btn btn-primary" style={{ height: '42px', flex: '1 0 auto', minWidth: '130px' }}><Plus size={18} /> Cadastrar</button>
          </form>
        </div>
      )}

      <div className="card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Produto</th>
                <th>Unid./Fardo</th>
                <th>Estoque</th>
                <th>Preço Base</th>
                <th>Preço Unid.</th>
                {userRole === 'ADMIN' && <th style={{ textAlign: 'right' }}>Ações</th>}
              </tr>
            </thead>
            <tbody>
              {products.map(product => (
                editingProduct === product.id ? (
                  <tr key={product.id}>
                    <td><span className="badge" style={{ backgroundColor: '#E0E7FF', color: 'var(--primary)' }}>{product.sku}</span></td>
                    <td><input type="text" className="form-input" value={editForm.name} onChange={e => setEditForm({...editForm, name: e.target.value})} style={{ padding: '0.2rem', height: 'auto' }} /></td>
                    <td><input type="number" min="1" className="form-input" value={editForm.units_per_bale} onChange={e => setEditForm({...editForm, units_per_bale: Number(e.target.value) || 1})} style={{ padding: '0.2rem', height: 'auto', width: '70px' }} /></td>
                    <td><input type="number" step="0.001" className="form-input" value={editForm.stock_quantity} onChange={e => setEditForm({...editForm, stock_quantity: e.target.value})} style={{ padding: '0.2rem', height: 'auto', width: '80px' }} /></td>
                    <td><input type="number" step="0.01" className="form-input" value={editForm.base_price} onChange={e => setEditForm({...editForm, base_price: e.target.value})} style={{ padding: '0.2rem', height: 'auto', width: '100px' }} /></td>
                    <td style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', padding: '0.2rem' }}>
                      <label style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.2rem' }}><input type="checkbox" checked={editForm.sell_by_unit} onChange={e => setEditForm({...editForm, sell_by_unit: e.target.checked})} /> Permite?</label>
                      <input type="number" step="0.01" className="form-input" value={editForm.unit_price} onChange={e => setEditForm({...editForm, unit_price: e.target.value})} style={{ padding: '0.2rem', height: 'auto', width: '80px' }} disabled={!editForm.sell_by_unit} />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                        <button className="btn btn-success" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleEditSave(product.id)}>Salvar</button>
                        <button className="btn" style={{ backgroundColor: 'var(--danger)', color: 'white', padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={handleEditCancel}>Cancelar</button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={product.id}>
                    <td><span className="badge" style={{ backgroundColor: '#E0E7FF', color: 'var(--primary)' }}>{product.sku}</span></td>
                    <td style={{ fontWeight: 500 }}>{product.name}</td>
                    <td>{product.units_per_bale || 1} un.</td>
                    <td>
                      <span className={`badge ${Number(product.stock_quantity) > 0 ? 'badge-success' : ''}`} style={Number(product.stock_quantity) <= 0 ? { backgroundColor: 'var(--danger-bg)', color: 'var(--danger)' } : {}}>
                        {formatStock(product.stock_quantity, product.units_per_bale)}
                      </span>
                    </td>
                    <td>R$ {Number(product.base_price).toFixed(2)}</td>
                    <td>{product.sell_by_unit ? `R$ ${Number(product.unit_price).toFixed(2)}` : <span style={{ color: '#9ca3af' }}>N/A</span>}</td>
                    {userRole === 'ADMIN' && (
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                          <button className="btn btn-primary" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleEditClick(product)}>
                            Editar
                          </button>
                          <button className="btn btn-outline" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }} onClick={() => handleAddStock(product)}>
                            + Estoque
                          </button>
                          <button className="btn" style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem', backgroundColor: 'var(--danger)', color: 'white' }} onClick={() => handleDelete(product.id)}>
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                )
              ))}
              {!loading && products.length === 0 && (
                <tr><td colSpan={userRole === 'ADMIN' ? 7 : 6} style={{ textAlign: 'center' }}>Nenhum produto cadastrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default Products;
