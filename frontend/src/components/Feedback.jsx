import { useCallback, useMemo, useRef, useState } from 'react';
import { Button, FormField, Modal } from './ui';
import { FeedbackContext } from './feedbackContext';

const AskDialog = ({ dialog, onDone }) => {
  const [text, setText] = useState('');
  const needsText = Boolean(dialog.inputLabel);
  const submit = (e) => {
    e.preventDefault();
    if (needsText && !text.trim()) return;
    onDone(needsText ? text.trim() : true);
  };

  return (
    <Modal title={dialog.title} onClose={() => onDone(needsText ? null : false)}>
      <form onSubmit={submit}>
        {dialog.message && <p className="dialog-message">{dialog.message}</p>}
        {needsText && (
          <FormField label={dialog.inputLabel}>
            <input className="form-input" value={text} onChange={(e) => setText(e.target.value)} autoFocus required />
          </FormField>
        )}
        <div className="dialog-actions">
          <Button variant="outline" onClick={() => onDone(needsText ? null : false)}>{dialog.cancelLabel || 'Voltar'}</Button>
          <Button type="submit" variant={dialog.danger ? 'danger' : 'primary'}>{dialog.confirmLabel || 'Confirmar'}</Button>
        </div>
      </form>
    </Modal>
  );
};

export const FeedbackProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  const toast = useCallback((message, { type = 'success', action, duration } = {}) => {
    const id = nextId.current++;
    setToasts((list) => [...list, { id, message, type, action }]);
    setTimeout(() => dismiss(id), duration ?? (type === 'error' ? 7000 : 4000));
  }, [dismiss]);

  const ask = useCallback((options) => new Promise((resolve) => setDialog({ ...options, resolve })), []);

  const value = useMemo(() => ({
    toast,
    toastError: (message) => toast(message, { type: 'error' }),
    confirm: ask,
    askText: ask,
  }), [toast, ask]);

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      {dialog && <AskDialog dialog={dialog} onDone={(result) => { dialog.resolve(result); setDialog(null); }} />}
      <div className="toast-area no-print" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.type}`}>
            <span>{t.message}</span>
            {t.action && (
              <button type="button" onClick={() => { t.action.onClick(); dismiss(t.id); }}>{t.action.label}</button>
            )}
          </div>
        ))}
      </div>
    </FeedbackContext.Provider>
  );
};
