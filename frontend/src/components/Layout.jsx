import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bike, ClipboardList, Home, LogOut, Menu, Package, PackagePlus, ShoppingCart, Truck, UserRound, Users, Wallet, X } from 'lucide-react';
import { clearSession, getUser } from '../utils/auth';

const MENU = [
  { items: [{ to: '/', label: 'Início', icon: Home }] },
  {
    title: 'Vendas',
    items: [
      { to: '/pos', label: 'Vender', icon: ShoppingCart },
      { to: '/sales', label: 'Notas e vendas', icon: ClipboardList },
      { to: '/cash', label: 'Caixa', icon: Wallet },
    ],
  },
  {
    title: 'Estoque',
    items: [
      { to: '/products', label: 'Produtos', icon: Package },
      { to: '/replenishment', label: 'Entrada de estoque', icon: PackagePlus },
    ],
  },
  {
    title: 'Cadastros',
    items: [
      { to: '/clients', label: 'Clientes', icon: Users },
      { to: '/delivery-people', label: 'Entregadores', icon: Bike },
    ],
  },
  { title: 'Entregas', items: [{ to: '/deliveries', label: 'Entregas e fretes', icon: Truck }] },
];

const Layout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const user = getUser();
  const closeMenu = () => setMenuOpen(false);

  const logout = () => {
    clearSession();
    navigate('/login');
  };

  return (
    <div className="main-layout">
      {menuOpen && <div className="sidebar-overlay no-print" onClick={closeMenu} />}
      <aside className={`sidebar no-print ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <img src="/LogoSySilveira.png" alt="" />
          <span>SySilveira</span>
          <button type="button" className="icon-btn sidebar-close" onClick={closeMenu} aria-label="Fechar menu"><X size={20} /></button>
        </div>
        <nav aria-label="Menu principal">
          {MENU.map((group, index) => (
            <div className="nav-group" key={group.title || index}>
              {group.title && <p>{group.title}</p>}
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`} onClick={closeMenu}>
                  <Icon size={18} aria-hidden="true" /> {label}
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="content-column">
        <header className="topbar no-print">
          <button type="button" className="icon-btn mobile-menu-btn" onClick={() => setMenuOpen(true)} aria-label="Abrir menu"><Menu size={22} /></button>
          <div className="topbar-user">
            <NavLink to="/account" className="user-link" title="Minha conta">
              <UserRound size={16} aria-hidden="true" />
              <span>{user?.name || 'Minha conta'}</span>
              <small>Administrador</small>
            </NavLink>
            <button type="button" className="btn btn-outline" onClick={logout}><LogOut size={16} /> Sair</button>
          </div>
        </header>
        <main className="content-area" key={location.pathname}>{children}</main>
      </div>
    </div>
  );
};

export default Layout;
