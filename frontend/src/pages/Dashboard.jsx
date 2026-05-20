import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api';
import { Package, Users, ShoppingCart, TrendingUp, Edit, AlertOctagon, CheckCircle } from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, BarChart, Bar, Legend } from 'recharts';

const Dashboard = () => {
  const [allSales, setAllSales] = useState([]);
  const [products, setProducts] = useState([]);
  const [clientsCount, setClientsCount] = useState(0);
  const [filterDate, setFilterDate] = useState(new Date().toISOString().split('T')[0]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStats() {
      try {
        setLoading(true);
        // Load last 7 days of sales for the chart trend
        const sevenDaysAgo = new Date();
        sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
        const startDate = `${sevenDaysAgo.toISOString().split('T')[0]}T00:00:00.000Z`;
        const endDate = `${filterDate}T23:59:59.999Z`;

        const [salesRes, clientsRes, productsRes] = await Promise.all([
          api.get('/sales', { params: { startDate, endDate } }),
          api.get('/clients'),
          api.get('/products'),
        ]);

        setAllSales(salesRes.data);
        setClientsCount(clientsRes.data.length);
        setProducts(productsRes.data);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }
    loadStats();
  }, [filterDate]);

  // Active metrics for the SELECTED day
  const dailySales = useMemo(() => {
    return allSales.filter(sale => {
      const saleDate = sale.date.split('T')[0];
      return saleDate === filterDate;
    });
  }, [allSales, filterDate]);

  const totalRevenue = useMemo(() => {
    return dailySales.reduce((acc, sale) => acc + Number(sale.total_price), 0);
  }, [dailySales]);

  // 7-Day Trend Calculations
  const chartData = useMemo(() => {
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      days.push({
        dateStr: d.toLocaleDateString('pt-br', { day: '2-digit', month: '2-digit' }),
        rawDate: d.toISOString().split('T')[0],
        Faturamento: 0,
        Vendas: 0,
        Transferencias: 0
      });
    }

    allSales.forEach(sale => {
      const saleDate = sale.date.split('T')[0];
      const match = days.find(d => d.rawDate === saleDate);
      if (match) {
        const clientName = sale.client?.name?.toLowerCase() || '';
        const isTransfer = clientName.includes('mercado') || clientName.includes('mercadinho');
        if (isTransfer) {
          match.Transferencias += 1;
        } else {
          match.Faturamento += Number(sale.total_price);
          match.Vendas += 1;
        }
      }
    });

    return days;
  }, [allSales]);

  // Critical Stock Level (stock <= 10 units)
  const lowStockProducts = useMemo(() => {
    return products
      .filter(p => p.stock_quantity <= 15)
      .sort((a, b) => a.stock_quantity - b.stock_quantity)
      .slice(0, 5);
  }, [products]);

  const handleCleanup = async () => {
    if (!window.confirm("Atenção: Esta ação vai varrer o banco de dados e excluir o histórico de TODAS as vendas e movimentos de estoque mais antigos que 12 meses. Esta ação é IRREVERSÍVEL. Tem certeza que deseja otimizar o banco?")) return;
    
    try {
      const res = await api.delete('/system/cleanup');
      alert(`Limpeza concluída! ${res.data.details.salesDeleted} vendas antigas de antes de ${new Date(res.data.details.cutoffDate).toLocaleDateString()} foram removidas para liberar espaço.`);
      window.location.reload();
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 403) {
        alert("Ação negada. Apenas Administradores podem limpar o banco de dados.");
      } else {
        alert("Erro ao tentar limpar o banco.");
      }
    }
  };

  // User checking
  const userStr = localStorage.getItem('@ERPLite:user');
  const user = userStr ? JSON.parse(userStr) : null;
  const isAdmin = user && user.role === 'ADMIN';

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <h3 style={{ fontWeight: 600 }}>Visão Geral</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          {isAdmin && (
            <button className="btn btn-outline hide-on-mobile" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', fontSize: '0.8rem', padding: '0.3rem 0.6rem' }} onClick={handleCleanup}>
              Limpar Dados Antigos (&gt; 1 ano)
            </button>
          )}

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <label style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--text-muted)' }}>Filtrar Data:</label>
            <input type="date" className="form-input" value={filterDate} onChange={e => setFilterDate(e.target.value)} />
          </div>
        </div>
      </div>

      {/* Cards de Métricas Diárias */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        <div className="card metric-card" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="metric-icon" style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '1rem', borderRadius: 'var(--radius-md)' }}><ShoppingCart size={24} /></div>
          <div>
            <p className="metric-title" style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 500 }}>Vendas Comercial (Hoje)</p>
            <h3 className="metric-value" style={{ fontSize: '1.5rem', fontWeight: 700 }}>{dailySales.filter(s => !(s.client?.name?.toLowerCase().includes('mercado') || s.client?.name?.toLowerCase().includes('mercadinho'))).length}</h3>
          </div>
        </div>
        <div className="card metric-card" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="metric-icon" style={{ backgroundColor: 'var(--success)', color: 'white', padding: '1rem', borderRadius: 'var(--radius-md)' }}><TrendingUp size={24} /></div>
          <div>
            <p className="metric-title" style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 500 }}>Faturamento (Hoje)</p>
            <h3 className="metric-value" style={{ fontSize: '1.5rem', fontWeight: 700 }}>R$ {totalRevenue.toFixed(2)}</h3>
          </div>
        </div>
        <div className="card metric-card" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="metric-icon" style={{ backgroundColor: 'var(--warning)', color: 'white', padding: '1rem', borderRadius: 'var(--radius-md)' }}><Users size={24} /></div>
          <div>
            <p className="metric-title" style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 500 }}>Clientes</p>
            <h3 className="metric-value" style={{ fontSize: '1.5rem', fontWeight: 700 }}>{clientsCount}</h3>
          </div>
        </div>
        <div className="card metric-card" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div className="metric-icon" style={{ backgroundColor: '#8B5CF6', color: 'white', padding: '1rem', borderRadius: 'var(--radius-md)' }}><Package size={24} /></div>
          <div>
            <p className="metric-title" style={{ color: 'var(--text-muted)', fontSize: '0.875rem', fontWeight: 500 }}>Total de Produtos</p>
            <h3 className="metric-value" style={{ fontSize: '1.5rem', fontWeight: 700 }}>{products.length}</h3>
          </div>
        </div>
      </div>

      {/* Gráficos Recharts */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        {/* Gráfico 1: Faturamento */}
        <div className="card animate-fade-in" style={{ padding: '1.5rem' }}>
          <h4 style={{ fontWeight: 600, marginBottom: '1.25rem' }}>Faturamento Diário (Últimos 7 dias)</h4>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="colorFaturamento" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="dateStr" stroke="#9CA3AF" fontSize={12} tickLine={false} />
                <YAxis stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} tickFormatter={(val) => `R$${val}`} />
                <Tooltip formatter={(value) => [`R$ ${Number(value).toFixed(2)}`, 'Faturamento']} />
                <Area type="monotone" dataKey="Faturamento" stroke="var(--primary)" strokeWidth={2} fillOpacity={1} fill="url(#colorFaturamento)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Gráfico 2: Comercial vs Transferência */}
        <div className="card animate-fade-in" style={{ padding: '1.5rem' }}>
          <h4 style={{ fontWeight: 600, marginBottom: '1.25rem' }}>Vendas vs Transferências (Operações)</h4>
          <div style={{ width: '100%', height: 300 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E7EB" />
                <XAxis dataKey="dateStr" stroke="#9CA3AF" fontSize={12} tickLine={false} />
                <YAxis stroke="#9CA3AF" fontSize={12} tickLine={false} axisLine={false} />
                <Tooltip />
                <Legend iconType="circle" />
                <Bar dataKey="Vendas" fill="var(--primary)" radius={[4, 4, 0, 0]} name="Vendas Comerciais" />
                <Bar dataKey="Transferencias" fill="var(--warning)" radius={[4, 4, 0, 0]} name="Envios p/ Mercadinho" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Alerta de Estoque Crítico & Banner de Notas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1.5rem', marginBottom: '2rem' }}>
        {/* Painel Alerta de Estoque */}
        <div className="card" style={{ padding: '1.5rem' }}>
          <h4 style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: 'var(--danger)' }}>
            <AlertOctagon size={20} /> Alerta de Estoque Crítico
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {lowStockProducts.map(p => {
              const percent = Math.min(100, (p.stock_quantity / 15) * 100);
              return (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', borderBottom: '1px solid var(--border)', paddingBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span style={{ fontWeight: 500 }}>{p.name}</span>
                    <span style={{ color: p.stock_quantity <= 3 ? 'var(--danger)' : 'var(--warning)', fontWeight: 600 }}>
                      {p.stock_quantity} un. {p.units_per_bale > 1 && `(${Math.floor(p.stock_quantity / p.units_per_bale)} fd)`}
                    </span>
                  </div>
                  <div style={{ height: '6px', background: '#E5E7EB', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${percent}%`, backgroundColor: p.stock_quantity <= 3 ? 'var(--danger)' : 'var(--warning)', borderRadius: '3px' }} />
                  </div>
                </div>
              );
            })}
            {lowStockProducts.length === 0 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--success)', padding: '1rem 0' }}>
                <CheckCircle size={18} /> Todos os produtos estão com estoque saudável!
              </div>
            )}
          </div>
        </div>

        {/* Banner Gerenciamento */}
        <div className="card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center', background: 'linear-gradient(135deg, var(--card-bg) 0%, var(--border-color) 100%)' }}>
          <h3 style={{ marginBottom: '1rem', fontWeight: 600 }}>Revisão de Notas Fiscais</h3>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem', marginBottom: '1.5rem', maxWidth: '350px' }}>
            Consulte a DRE, o histórico e faça auditorias detalhadas das notas fiscais e vendas emitidas.
          </p>
          <Link to="/sales" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', textDecoration: 'none' }}>
            <Edit size={18} /> Acessar Painel de Notas
          </Link>
        </div>
      </div>
    </div>
  );
}

export default Dashboard;
