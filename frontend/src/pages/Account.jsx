import { useState } from 'react';
import api, { errorMessage } from '../services/api';
import { Button, Card, FormField, PageHeader } from '../components/ui';
import { useFeedback } from '../components/feedbackContext';
import { getUser } from '../utils/auth';

const empty = { current_password: '', new_password: '', confirm: '' };

const Account = () => {
  const { toast, toastError } = useFeedback();
  const user = getUser();
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (form.new_password !== form.confirm) {
      toastError('A confirmação não é igual à nova senha.');
      return;
    }
    setSaving(true);
    try {
      await api.put('/users/me/password', { current_password: form.current_password, new_password: form.new_password });
      setForm(empty);
      toast('Senha alterada.');
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível alterar a senha.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader title="Minha conta" description={user?.email} />
      <Card className="narrow-card">
        <h2 className="card-title">Trocar minha senha</h2>
        <form onSubmit={submit}>
          <FormField label="Senha atual"><input type="password" className="form-input" autoComplete="current-password" value={form.current_password} onChange={set('current_password')} required /></FormField>
          <FormField label="Nova senha" hint="Mínimo de 6 caracteres."><input type="password" className="form-input" autoComplete="new-password" minLength={6} value={form.new_password} onChange={set('new_password')} required /></FormField>
          <FormField label="Confirme a nova senha"><input type="password" className="form-input" autoComplete="new-password" minLength={6} value={form.confirm} onChange={set('confirm')} required /></FormField>
          <Button type="submit" disabled={saving}>{saving ? 'Salvando...' : 'Trocar senha'}</Button>
        </form>
      </Card>
    </div>
  );
};

export default Account;
