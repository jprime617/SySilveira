import { useState } from 'react';
import { Badge, Button, DataTable, Modal } from './ui';
import { useFeedback } from './feedbackContext';
import { errorMessage } from '../services/api';

const ACTIONS = {
  create: { label: 'Criar', tone: 'success' },
  update: { label: 'Atualizar', tone: 'info' },
  error: { label: 'Erro', tone: 'danger' },
};

// Mostra o que vai acontecer com cada linha antes de gravar.
const CsvImportDialog = ({ preview, nameOf, onConfirm, onClose }) => {
  const { toast, toastError } = useFeedback();
  const [saving, setSaving] = useState(false);
  const valid = preview.filter((row) => row.action !== 'error');
  const count = (action) => preview.filter((row) => row.action === action).length;

  const confirm = async () => {
    setSaving(true);
    try {
      const results = await onConfirm(valid.map((row) => row.data));
      toast(`Importação concluída: ${results.created} criados, ${results.updated} atualizados.`);
      onClose();
    } catch (err) {
      toastError(errorMessage(err, 'Não foi possível importar. Nada foi salvo.'));
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Conferir importação"
      onClose={onClose}
      footer={(
        <>
          <Button variant="outline" onClick={onClose}>Voltar</Button>
          <Button onClick={confirm} disabled={saving || valid.length === 0}>{saving ? 'Importando...' : `Importar ${valid.length} linhas`}</Button>
        </>
      )}
    >
      <p className="dialog-message">
        {count('create')} para criar, {count('update')} para atualizar e {count('error')} com erro. Linhas com erro não são importadas.
      </p>
      <DataTable
        rowKey={(row) => row.line}
        rows={preview}
        columns={[
          { header: 'Linha', render: (row) => row.line },
          { header: 'Registro', render: (row) => nameOf(row.data) || 'Sem nome' },
          { header: 'Ação', render: (row) => <Badge tone={ACTIONS[row.action].tone}>{ACTIONS[row.action].label}</Badge> },
          { header: 'Detalhe', render: (row) => row.reason },
        ]}
      />
    </Modal>
  );
};

export default CsvImportDialog;
