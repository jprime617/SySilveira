import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FolderOpen, Printer, Repeat } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, DataTable, EmptyState, PageHeader, Spinner } from '../components/ui';
import DateRange from '../components/DateRange';
import Receipt from '../components/Receipt';
import { usePrint } from '../components/usePrint';
import { useUrlFilters } from '../components/useUrlFilters';
import { dayRange, formatDateTime, todayLocal } from '../utils/dates';
import { formatBRL } from '../utils/money';
import { saleToReceipt } from '../utils/receipt';
import { matchesQuery } from '../utils/search';

const saleValue = (sale) => (sale.client?.is_internal ? 0 : Number(sale.total_price));

const SalesList = () => {
  const [filters, setFilter] = useUrlFilters();
  const today = todayLocal();
  const start = filters.inicio || today;
  const end = filters.fim || start;
  const query = filters.busca || '';
  const type = filters.tipo || 'todas';
  const person = filters.entregador || 'todos';
  const showCanceled = filters.canceladas === '1';
  const sort = filters.ordem || 'data';

  const [sales, setSales] = useState([]);
  const [deliveryPeople, setDeliveryPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printable, print] = usePrint();

  useEffect(() => {
    api.get('/delivery_people').then((res) => setDeliveryPeople(res.data)).catch(() => {});
  }, []);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    api.get('/sales', { params: { ...dayRange(start, end), include_canceled: true } })
      .then((res) => { if (alive) { setSales(res.data); setError(''); } })
      .catch((err) => { if (alive) setError(errorMessage(err, 'Não foi possível carregar as notas.')); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [start, end]);

  const visible = useMemo(() => {
    const list = sales.filter((sale) => {
      if (!showCanceled && sale.status === 'CANCELED') return false;
      if (type === 'venda' && sale.client?.is_internal) return false;
      if (type === 'transferencia' && !sale.client?.is_internal) return false;
      if (person === 'retirada' && sale.delivery_type !== 'PICKUP') return false;
      if (!['todos', 'retirada'].includes(person) && String(sale.delivery_person_id) !== person) return false;
      return matchesQuery(`${sale.id} ${sale.client?.name || ''}`, query);
    });
    return sort === 'valor' ? [...list].sort((a, b) => saleValue(b) - saleValue(a)) : list;
  }, [sales, showCanceled, type, person, query, sort]);

  const activeVisible = visible.filter((s) => s.status !== 'CANCELED');
  const totalVisible = activeVisible.reduce((sum, s) => sum + saleValue(s), 0);

  return (
    <div>
      <div className="no-print">
        <PageHeader title="Notas e vendas" description={`${activeVisible.length} notas, ${formatBRL(totalVisible)}`} actions={<Link to="/pos" className="btn btn-primary">Nova venda</Link>} />
        <Card className="filters-card">
          <DateRange start={start} end={end} onChange={(s, e) => setFilter({ inicio: s, fim: e })} />
          <div className="filters-row">
            <input className="form-input" type="search" aria-label="Buscar nota" placeholder="Nº da nota ou cliente" value={query} onChange={(e) => setFilter({ busca: e.target.value })} />
            <select className="form-select" aria-label="Tipo" value={type} onChange={(e) => setFilter({ tipo: e.target.value === 'todas' ? '' : e.target.value })}>
              <option value="todas">Vendas e transferências</option>
              <option value="venda">Só vendas</option>
              <option value="transferencia">Só transferências</option>
            </select>
            <select className="form-select" aria-label="Entregador" value={person} onChange={(e) => setFilter({ entregador: e.target.value === 'todos' ? '' : e.target.value })}>
              <option value="todos">Todos os entregadores</option>
              <option value="retirada">Retirada no local</option>
              {deliveryPeople.map((d) => <option key={d.id} value={d.id}>{d.name}{d.active ? '' : ' (inativo)'}</option>)}
            </select>
            <select className="form-select" aria-label="Ordenar" value={sort} onChange={(e) => setFilter({ ordem: e.target.value === 'data' ? '' : e.target.value })}>
              <option value="data">Mais recentes</option>
              <option value="valor">Maior valor</option>
            </select>
            <label className="check-field"><input type="checkbox" checked={showCanceled} onChange={(e) => setFilter({ canceladas: e.target.checked ? '1' : '' })} /> Mostrar canceladas</label>
          </div>
        </Card>
        {error && <div className="notice notice-danger">{error}</div>}
        <Card>
          {loading ? <Spinner label="Carregando notas..." /> : (
            <DataTable
              rows={visible}
              rowClass={(sale) => (sale.status === 'CANCELED' ? 'row-canceled' : '')}
              empty={<EmptyState title="Nenhuma nota neste filtro">Mude o período ou limpe a busca.</EmptyState>}
              columns={[
                { header: 'Nota', render: (sale) => <Link to={`/edit-sale/${sale.id}`} className="table-link">#{sale.id}</Link> },
                { header: 'Data', render: (sale) => formatDateTime(sale.date) },
                {
                  header: 'Cliente',
                  render: (sale) => (
                    <span className="cell-badges">
                      {sale.client?.name || 'Não informado'}
                      {sale.client?.is_internal && <Badge tone="warning">Transferência</Badge>}
                      {sale.status === 'CANCELED' && <Badge tone="danger">Cancelada</Badge>}
                    </span>
                  ),
                },
                { header: 'Entrega', render: (sale) => (sale.delivery_type === 'PICKUP' ? 'Retirada no local' : sale.delivery_person?.name || 'Sem entregador') },
                { header: 'Itens', render: (sale) => sale.items?.length || 0 },
                { header: 'Total', align: 'right', render: (sale) => <strong>{formatBRL(saleValue(sale))}</strong> },
                {
                  header: 'Ações',
                  align: 'right',
                  render: (sale) => (
                    <span className="row-actions">
                      <Link to={`/edit-sale/${sale.id}`} className="btn btn-outline"><FolderOpen size={15} /> Abrir</Link>
                      <Button variant="outline" aria-label={`Imprimir nota ${sale.id}`} title="Imprimir" onClick={() => print(saleToReceipt(sale))}><Printer size={15} /></Button>
                      <Link to={`/pos?repetir=${sale.id}`} className="btn btn-outline" aria-label={`Repetir pedido ${sale.id}`} title="Repetir pedido"><Repeat size={15} /></Link>
                    </span>
                  ),
                },
              ]}
            />
          )}
        </Card>
      </div>
      <Receipt receipt={printable} />
    </div>
  );
};

export default SalesList;
