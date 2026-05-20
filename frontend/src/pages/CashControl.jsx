import React, { useEffect, useState } from 'react';
import api from '../services/api';
import { Lock, Unlock, TrendingUp, AlertTriangle, CheckCircle, Calendar } from 'lucide-react';

const CashControl = () => {
  const [sessions, setSessions] = useState([]);
  const [currentSession, setCurrentSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [openingBalance, setOpeningBalance] = useState('');
  const [declaredBalance, setDeclaredBalance] = useState('');

  useEffect(() => {
    loadSessions();
    loadCurrentSession();
  }, []);

  const loadSessions = async () => {
    try {
      const res = await api.get('/cash');
      setSessions(res.data);
    } catch (err) {
      console.error('Erro ao buscar sessões de caixa:', err);
    }
  };

  const loadCurrentSession = async () => {
    try {
      const res = await api.get('/cash/current');
      setCurrentSession(res.data);
    } catch (err) {
      console.error('Erro ao buscar caixa atual:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCash = async (e) => {
    e.preventDefault();
    if (!openingBalance || isNaN(openingBalance) || Number(openingBalance) < 0) {
      alert('Por favor, insira um valor de abertura válido.');
      return;
    }

    try {
      setLoading(true);
      await api.post('/cash/open', { opening_balance: Number(openingBalance) });
      setOpeningBalance('');
      await loadCurrentSession();
      await loadSessions();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao abrir o caixa.');
    } finally {
      setLoading(false);
    }
  };

  const handleCloseCash = async (e) => {
    e.preventDefault();
    if (!declaredBalance || isNaN(declaredBalance) || Number(declaredBalance) < 0) {
      alert('Por favor, insira o saldo final declarado.');
      return;
    }

    const confirmClose = window.confirm('Deseja fechar o caixa atual? Esta ação encerrará o turno e registrará a conciliação.');
    if (!confirmClose) return;

    try {
      setLoading(true);
      await api.post('/cash/close', { declared_balance: Number(declaredBalance) });
      setDeclaredBalance('');
      await loadCurrentSession();
      await loadSessions();
    } catch (err) {
      alert(err.response?.data?.error || 'Erro ao fechar o caixa.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h3 style={{ fontWeight: 600, marginBottom: '1.5rem' }}>Fluxo e Controle de Caixa</h3>

      {/* Seção do Caixa Atual */}
      <div className="card" style={{ marginBottom: '2rem', padding: '1.5rem' }}>
        {currentSession ? (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <Unlock style={{ color: 'var(--success)' }} size={24} />
                <div>
                  <h4 style={{ margin: 0, fontWeight: 600 }}>Caixa Aberto</h4>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Operador: {currentSession.user?.name} | Desde: {new Date(currentSession.opened_at).toLocaleString()}</p>
                </div>
              </div>
              <span className="badge badge-success">Em Operação</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
              <div style={{ padding: '1rem', background: 'var(--background-color)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Saldo Inicial (Troco)</span>
                <h4 style={{ margin: '0.25rem 0 0 0', fontSize: '1.25rem', fontWeight: 700 }}>R$ {Number(currentSession.opening_balance).toFixed(2)}</h4>
              </div>
              <div style={{ padding: '1rem', background: 'var(--background-color)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Faturamento do Turno</span>
                <h4 style={{ margin: '0.25rem 0 0 0', fontSize: '1.25rem', fontWeight: 700, color: 'var(--primary)' }}>R$ {Number(currentSession.sales_total).toFixed(2)}</h4>
              </div>
              <div style={{ padding: '1rem', background: 'var(--background-color)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border)' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Total Esperado em Caixa</span>
                <h4 style={{ margin: '0.25rem 0 0 0', fontSize: '1.25rem', fontWeight: 700, color: 'var(--success)' }}>R$ {Number(currentSession.current_balance).toFixed(2)}</h4>
              </div>
            </div>

            {/* Formulário de Fechamento */}
            <form onSubmit={handleCloseCash} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap', background: 'var(--border-color)', padding: '1.25rem', borderRadius: 'var(--radius-md)' }}>
              <div className="form-group" style={{ flex: '1 1 200px', marginBottom: 0 }}>
                <label style={{ fontWeight: 600 }}>Dinheiro Físico no Caixa (R$)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  className="form-input" 
                  placeholder="Conte o dinheiro na gaveta e digite aqui"
                  value={declaredBalance} 
                  onChange={e => setDeclaredBalance(e.target.value)} 
                  required 
                />
              </div>
              <button type="submit" className="btn btn-outline" style={{ borderColor: 'var(--danger)', color: 'var(--danger)', height: '42px', minWidth: '150px' }}>
                <Lock size={18} /> Fechar Caixa
              </button>
            </form>
          </div>
        ) : (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
              <Lock style={{ color: 'var(--text-muted)' }} size={24} />
              <div>
                <h4 style={{ margin: 0, fontWeight: 600 }}>Nenhum Caixa Aberto</h4>
                <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>É necessário abrir o caixa antes de operar as vendas do PDV.</p>
              </div>
            </div>

            {/* Formulário de Abertura */}
            <form onSubmit={handleOpenCash} style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div className="form-group" style={{ flex: '1 1 200px', marginBottom: 0 }}>
                <label style={{ fontWeight: 600 }}>Saldo Inicial de Troco (R$)</label>
                <input 
                  type="number" 
                  step="0.01" 
                  className="form-input" 
                  placeholder="Ex: 100,00"
                  value={openingBalance} 
                  onChange={e => setOpeningBalance(e.target.value)} 
                  required 
                />
              </div>
              <button type="submit" className="btn btn-success" style={{ height: '42px', minWidth: '150px' }}>
                <Unlock size={18} /> Abrir Caixa
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Histórico de Caixas Passados */}
      <h4 style={{ fontWeight: 600, marginBottom: '1rem' }}>Histórico de Turnos Fechados</h4>
      <div className="card">
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Operador</th>
                <th>Abertura</th>
                <th>Fechamento</th>
                <th>Inicial</th>
                <th>Sistêmico (Final)</th>
                <th>Declarado</th>
                <th>Diferença</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map(session => {
                const diff = session.declared_balance !== null 
                  ? Number(session.declared_balance) - Number(session.closing_balance) 
                  : 0;

                return (
                  <tr key={session.id}>
                    <td style={{ fontWeight: 500 }}>{session.user?.name || 'Operador'}</td>
                    <td>{new Date(session.opened_at).toLocaleString()}</td>
                    <td>{session.closed_at ? new Date(session.closed_at).toLocaleString() : '-'}</td>
                    <td>R$ {Number(session.opening_balance).toFixed(2)}</td>
                    <td>R$ {session.closing_balance ? Number(session.closing_balance).toFixed(2) : '-'}</td>
                    <td>R$ {session.declared_balance ? Number(session.declared_balance).toFixed(2) : '-'}</td>
                    <td>
                      {session.status === 'CLOSED' ? (
                        diff === 0 ? (
                          <span style={{ color: 'var(--success)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                            <CheckCircle size={14} /> Batido
                          </span>
                        ) : diff < 0 ? (
                          <span style={{ color: 'var(--danger)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                            <AlertTriangle size={14} /> Falta R$ {Math.abs(diff).toFixed(2)}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--warning)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                            <TrendingUp size={14} /> Sobra R$ {diff.toFixed(2)}
                          </span>
                        )
                      ) : (
                        '-'
                      )}
                    </td>
                    <td>
                      <span className={`badge ${session.status === 'OPEN' ? 'badge-success' : ''}`} style={session.status === 'CLOSED' ? { backgroundColor: 'var(--border-color)', color: 'var(--text-muted)' } : {}}>
                        {session.status === 'OPEN' ? 'Aberto' : 'Fechado'}
                      </span>
                    </td>
                  </tr>
                );
              })}
              {sessions.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center' }}>Nenhuma sessão de caixa registrada.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default CashControl;
