import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Bike, ClipboardList, Home, LogOut, Menu, Package, PackagePlus, PlusCircle, ShoppingCart, Truck, UserRound, Users, X } from 'lucide-react';
import { clearSession, getUser } from '../utils/auth';

const DDB_MENU = [
  { items: [{ to: '/', label: 'Início', icon: Home }] },
  {
    title: 'Vendas',
    items: [
      { to: '/pos', label: 'Vender', icon: ShoppingCart },
      { to: '/sales', label: 'Notas e vendas', icon: ClipboardList },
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

const SAG_MENU = [
  { items: [{ to: '/agua-e-gas', label: 'Início', icon: Home }] },
  {
    title: 'Entregas',
    items: [
      { to: '/agua-e-gas/lancar', label: 'Lançar entrega', icon: PlusCircle },
      { to: '/agua-e-gas/conferir', label: 'Conferir entregas', icon: ClipboardList },
    ],
  },
  {
    title: 'Cadastros',
    items: [
      { to: '/agua-e-gas/clientes', label: 'Clientes', icon: Users },
      { to: '/agua-e-gas/produtos', label: 'Produtos', icon: Package },
      { to: '/agua-e-gas/entregadores', label: 'Entregadores', icon: Bike },
    ],
  },
];

const SYSTEMS = {
  DDB: { name: 'SySilveira_DDB', hint: 'Bebidas', home: '/', menu: DDB_MENU },
  SAG: { name: 'SySilveira_SAG', hint: 'Água e gás', home: '/agua-e-gas', menu: SAG_MENU },
};

const SystemSwitch = ({ system, onSwitch }) => (
  <nav className="system-switch" aria-label="Escolher o sistema">
    {Object.entries(SYSTEMS).map(([key, { name, hint, home }]) => (
      <Link key={key} to={home} title={name} aria-label={`${name}, ${hint}`} aria-current={key === system ? 'true' : undefined} onClick={onSwitch}>
        <strong>{key}</strong>
        <small>{hint}</small>
      </Link>
    ))}
  </nav>
);

const Layout = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const user = getUser();
  // O endereço diz em qual sistema se está; "Minha conta" é comum e leva o sistema no state.
  const system = location.pathname.startsWith(SYSTEMS.SAG.home) || location.state?.system === 'SAG' ? 'SAG' : 'DDB';
  const closeMenu = () => setMenuOpen(false);

  const logout = () => {
    clearSession();
    navigate('/login');
  };

  return (
    <div className={`main-layout system-${system.toLowerCase()}`}>
      {menuOpen && <div className="sidebar-overlay no-print" onClick={closeMenu} />}
      <aside className={`sidebar no-print ${menuOpen ? 'open' : ''}`}>
        <div className="brand">
          <img src="/LogoSySilveira.png" alt="" />
          <span>SySilveira</span>
          <button type="button" className="icon-btn sidebar-close" onClick={closeMenu} aria-label="Fechar menu"><X size={20} /></button>
        </div>
        <SystemSwitch system={system} onSwitch={closeMenu} />
        <nav aria-label="Menu principal">
          {SYSTEMS[system].menu.map((group, index) => (
            <div className="nav-group" key={group.title || index}>
              {group.title && <p>{group.title}</p>}
              {group.items.map(({ to, label, icon: Icon }) => (
                <NavLink key={to} to={to} end={to === SYSTEMS[system].home} className={({ isActive }) => `sidebar-item ${isActive ? 'active' : ''}`} onClick={closeMenu}>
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
          <SystemSwitch system={system} onSwitch={closeMenu} />
          <div className="topbar-user">
            <NavLink to="/account" state={{ system }} className="user-link" title="Minha conta" aria-label={`Minha conta: ${user?.name || ''}`}>
              <UserRound size={16} aria-hidden="true" />
              <span>{user?.name || 'Minha conta'}</span>
              <small>Administrador</small>
            </NavLink>
            <button type="button" className="btn btn-outline" onClick={logout} aria-label="Sair"><LogOut size={16} /> <span>Sair</span></button>
          </div>
        </header>
        <main className="content-area" key={location.pathname}>{children}</main>
      </div>
    </div>
  );
};

export default Layout;
