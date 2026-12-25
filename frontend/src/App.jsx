import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';

import Layout from './components/Layout';
import { FeedbackProvider } from './components/Feedback';
import { Button, EmptyState } from './components/ui';
import { setLoginRedirect } from './services/api';
import { clearSession, getToken, getUser } from './utils/auth';

import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Clients from './pages/Clients';
import Deliveries from './pages/Deliveries';
import POS from './pages/POS';
import EditSale from './pages/EditSale';
import DeliveryPeople from './pages/DeliveryPeople';
import Users from './pages/Users';
import SalesList from './pages/SalesList';
import AuditLogs from './pages/AuditLogs';
import Replenishment from './pages/Replenishment';
import SagHome from './pages/SagHome';
import SagNew from './pages/SagNew';
import SagCheck from './pages/SagCheck';
import { SagClients, SagDeliveryPeople, SagProducts } from './pages/SagRegister';
import Account from './pages/Account';

const NoAccess = () => {
  const navigate = useNavigate();
  return (
    <div className="login-page">
      <div className="card login-card">
        <EmptyState
          title="Sua conta não tem acesso"
          action={<Button variant="outline" onClick={() => { clearSession(); navigate('/login'); }}>Entrar com outra conta</Button>}
        >
          Só contas de administrador usam o sistema.
        </EmptyState>
      </div>
    </div>
  );
};

const PrivateRoute = ({ children }) => {
  if (!getToken()) return <Navigate to="/login" replace />;
  if (getUser()?.role !== 'ADMIN') return <NoAccess />;
  return <Layout>{children}</Layout>;
};

const LoginRedirect = () => {
  const navigate = useNavigate();
  useEffect(() => setLoginRedirect(() => navigate('/login', { replace: true })), [navigate]);
  return null;
};

const pages = {
  '/': Dashboard,
  '/products': Products,
  '/clients': Clients,
  '/deliveries': Deliveries,
  '/pos': POS,
  '/sales': SalesList,
  '/edit-sale/:id': EditSale,
  '/delivery-people': DeliveryPeople,
  '/users': Users,
  '/auditoria': AuditLogs,
  '/replenishment': Replenishment,
  '/agua-e-gas': SagHome,
  '/agua-e-gas/lancar': SagNew,
  '/agua-e-gas/conferir': SagCheck,
  '/agua-e-gas/clientes': SagClients,
  '/agua-e-gas/produtos': SagProducts,
  '/agua-e-gas/entregadores': SagDeliveryPeople,
  '/account': Account,
};

function App() {
  return (
    <BrowserRouter>
      <FeedbackProvider>
        <LoginRedirect />
        <Routes>
          <Route path="/login" element={<Login />} />
          {Object.entries(pages).map(([path, Page]) => (
            <Route key={path} path={path} element={<PrivateRoute><Page /></PrivateRoute>} />
          ))}
          <Route path="/logistics" element={<Navigate to="/deliveries" replace />} />
          <Route path="/reports" element={<Navigate to="/deliveries" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </FeedbackProvider>
    </BrowserRouter>
  );
}

export default App;
