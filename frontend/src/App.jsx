import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import Login from './pages/Login';
import Layout from './components/Layout';

import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Clients from './pages/Clients';
import Logistics from './pages/Logistics'; // Delivery Reports
import POS from './pages/POS'; // Point of Sale
import EditSale from './pages/EditSale';
import DeliveryPeople from './pages/DeliveryPeople';
import Users from './pages/Users';
import Reports from './pages/Reports';
import SalesList from './pages/SalesList';

import AuditLogs from './pages/AuditLogs';
import CashControl from './pages/CashControl';
import Replenishment from './pages/Replenishment';

const PrivateRoute = ({ children }) => {
  const token = localStorage.getItem('@ERPLite:token');
  if (!token) return <Navigate to="/login" />;

  try {
    const user = JSON.parse(localStorage.getItem('@ERPLite:user') || '{}');
    if (user.role === 'MARKET_WORKER' && window.location.pathname !== '/pos') {
      return <Navigate to="/pos" />;
    }
  } catch (err) {}

  return <Layout>{children}</Layout>;
};

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        
        <Route path="/" element={<PrivateRoute><Dashboard /></PrivateRoute>} />
        <Route path="/products" element={<PrivateRoute><Products /></PrivateRoute>} />
        <Route path="/clients" element={<PrivateRoute><Clients /></PrivateRoute>} />
        <Route path="/logistics" element={<PrivateRoute><Logistics /></PrivateRoute>} />
        <Route path="/pos" element={<PrivateRoute><POS /></PrivateRoute>} />
        <Route path="/sales" element={<PrivateRoute><SalesList /></PrivateRoute>} />
        <Route path="/edit-sale/:id" element={<PrivateRoute><EditSale /></PrivateRoute>} />
        <Route path="/delivery-people" element={<PrivateRoute><DeliveryPeople /></PrivateRoute>} />
        <Route path="/users" element={<PrivateRoute><Users /></PrivateRoute>} />
        <Route path="/reports" element={<PrivateRoute><Reports /></PrivateRoute>} />
        <Route path="/auditoria" element={<PrivateRoute><AuditLogs /></PrivateRoute>} />
        <Route path="/cash" element={<PrivateRoute><CashControl /></PrivateRoute>} />
        <Route path="/replenishment" element={<PrivateRoute><Replenishment /></PrivateRoute>} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
