import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Power } from 'lucide-react';
import api, { errorMessage } from '../services/api';
import { Badge, Button, Card, DataTable, EmptyState, FormField, Modal, PageHeader, Spinner } from '../components/ui';
import { useFeedback } from '../components/feedbackContext';
import { matchesQuery } from '../utils/search';

const PersonDialog = ({ person, onClose, onSaved }) => {
  const { toast, toastError } = useFeedback();
  const [name, setName] = useState(person?.name || '');
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (person) await api.put(`/delivery_people/${person.id}`, { name });
      else await api.post('/delivery_people', { name });
      toast(person ? 'Entregador atualizado.' : 'Entregador cadastrado.');
      onSaved();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível salvar o entregador.'));
      setSaving(false);
    }
  };

  return (
    <Modal title={person ? `Editar ${person.name}` : 'Novo entregador'} onClose={onClose}>
      <form onSubmit={save}>
        <FormField label="Nome do entregador">
          <input className="form-input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        </FormField>
        <div className="dialog-actions">
          <Button variant="outline" onClick={onClose}>Voltar</Button>
          <Button type="submit" disabled={saving}>{saving ? 'Salvando...' : person ? 'Salvar alterações' : 'Cadastrar entregador'}</Button>
        </div>
      </form>
    </Modal>
  );
};

const DeliveryPeople = () => {
  const { toast, toastError, confirm } = useFeedback();
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [dialog, setDialog] = useState(null);

  const load = async () => {
    try {
      setPeople((await api.get('/delivery_people')).data);
      setError('');
    } catch (err) {
      setError(errorMessage(err, 'Não foi possível carregar os entregadores.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const visible = useMemo(
    () => people.filter((p) => (showInactive || p.active) && matchesQuery(p.name, query)),
    [people, showInactive, query],
  );

  const toggleActive = async (person) => {
    const next = !person.active;
    if (!next) {
      const ok = await confirm({
        title: `Inativar ${person.name}?`,
        message: 'Ele some do PDV, mas continua nas entregas antigas.',
        confirmLabel: 'Inativar entregador',
        danger: true,
      });
      if (!ok) return;
    }
    try {
      await api.put(`/delivery_people/${person.id}`, { active: next });
      toast(next ? `${person.name} reativado.` : `${person.name} inativado.`);
      load();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível alterar o entregador.'));
    }
  };

  return (
    <div>
      <PageHeader title="Entregadores" actions={<Button onClick={() => setDialog({})}><Plus size={16} /> Novo entregador</Button>} />
      <Card className="filters-card">
        <div className="filters-row">
          <input className="form-input" type="search" aria-label="Buscar entregador" placeholder="Nome" value={query} onChange={(e) => setQuery(e.target.value)} />
          <label className="check-field"><input type="checkbox" checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} /> Mostrar inativos</label>
        </div>
      </Card>
      {error && <div className="notice notice-danger">{error}</div>}
      <Card>
        {loading ? <Spinner label="Carregando entregadores..." /> : (
          <DataTable
            rows={visible}
            rowClass={(p) => (p.active ? '' : 'row-inactive')}
            empty={<EmptyState title="Nenhum entregador neste filtro" />}
            columns={[
              { header: 'Nome', render: (p) => <strong>{p.name}</strong> },
              { header: 'Situação', render: (p) => <Badge tone={p.active ? 'success' : 'neutral'}>{p.active ? 'Ativo' : 'Inativo'}</Badge> },
              {
                header: 'Ações',
                align: 'right',
                render: (p) => (
                  <span className="row-actions">
                    <Button variant="outline" onClick={() => setDialog({ person: p })}><Pencil size={15} /> Editar</Button>
                    <Button variant="outline" onClick={() => toggleActive(p)}><Power size={15} /> {p.active ? 'Inativar' : 'Reativar'}</Button>
                  </span>
                ),
              },
            ]}
          />
        )}
      </Card>
      {dialog && <PersonDialog person={dialog.person} onClose={() => setDialog(null)} onSaved={() => { setDialog(null); load(); }} />}
    </div>
  );
};

export default DeliveryPeople;
