import { Link, useLocation } from 'react-router-dom';
import { ClipboardList, Contact, Home, PlusCircle, ReceiptText } from 'lucide-react';

const TABS = [
  { to: '/agua-e-gas', label: 'Início', icon: Home },
  { to: '/agua-e-gas/lancar', label: 'Lançar', icon: PlusCircle },
  { to: '/agua-e-gas/conferir', label: 'Conferir', icon: ClipboardList },
  { to: '/agua-e-gas/conferir?tela=relatorio', label: 'Relatório', icon: ReceiptText },
  { to: '/agua-e-gas/clientes', label: 'Cadastros', icon: Contact },
];

// Barra de baixo do SAG no celular (no computador o menu lateral faz esse papel).
const SagNav = () => {
  const { pathname, search } = useLocation();
  const report = new URLSearchParams(search).get('tela') === 'relatorio';
  const index = TABS.findIndex((tab) => tab.to === (report ? `${pathname}?tela=relatorio` : pathname));
  const current = index === -1 ? TABS.length - 1 : index;

  return (
    <nav className="sag-nav" aria-label="Telas de água e gás">
      {TABS.map(({ to, label, icon: Icon }, i) => (
        <Link key={to} to={to} aria-current={i === current ? 'page' : undefined}>
          <Icon size={22} aria-hidden="true" /> {label}
        </Link>
      ))}
    </nav>
  );
};

export default SagNav;
