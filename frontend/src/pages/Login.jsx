import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { Button, FormField } from '../components/ui';
import { saveSession } from '../utils/auth';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const { data } = await api.post('/sessions', { email, password });
      saveSession(data.token, data.user);
      navigate('/');
    } catch (err) {
      setError(err.response?.status === 401
        ? 'E-mail ou senha incorretos.'
        : 'Sem conexão com o servidor. Confira a internet e tente de novo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="card login-card">
        <img src="/LogoSySilveira.png" alt="" />
        <h1>SySilveira</h1>
        {error && <div className="notice notice-danger" role="alert">{error}</div>}
        <form onSubmit={handleLogin}>
          <FormField label="E-mail">
            <input type="email" className="form-input" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </FormField>
          <FormField label="Senha">
            <input type="password" className="form-input" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </FormField>
          <Button type="submit" className="full-width" disabled={loading}>{loading ? 'Entrando...' : 'Entrar'}</Button>
        </form>
      </div>
    </div>
  );
};

export default Login;
