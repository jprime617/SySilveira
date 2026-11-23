import { useState } from 'react';
import api, { errorMessage } from '../services/api';
import { Button, Card, FormField, PageHeader } from '../components/ui';
import { useFeedback } from '../components/feedbackContext';

const empty = { name: '', email: '', password: '' };

const Users = () => {
  const { toast, toastError } = useFeedback();
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/users', form);
      setForm(empty);
      toast('Conta de administrador criada.');
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível criar a conta.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title="Usuários" description="Toda conta nova é de administrador e tem acesso completo." />
      <Card className="narrow-card">
        <form onSubmit={submit}>
          <FormField label="Nome"><input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></FormField>
          <FormField label="E-mail de acesso"><input type="email" className="form-input" autoComplete="off" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required /></FormField>
          <FormField label="Senha provisória" hint="Mínimo de 6 caracteres.">
            <input type="password" className="form-input" autoComplete="new-password" minLength={6} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </FormField>
          <Button type="submit" disabled={saving}>{saving ? 'Criando...' : 'Criar conta'}</Button>
        </form>
      </Card>
    </div>
  );
};

export default Users;
