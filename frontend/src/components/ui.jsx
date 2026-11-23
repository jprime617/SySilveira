import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export const Button = ({ variant = 'primary', className = '', ...props }) => (
  <button type="button" className={`btn btn-${variant} ${className}`} {...props} />
);

export const Card = ({ className = '', ...props }) => <section className={`card ${className}`} {...props} />;

export const Badge = ({ tone = 'neutral', children }) => <span className={`badge badge-${tone}`}>{children}</span>;

export const PageHeader = ({ title, description, actions }) => (
  <div className="page-header">
    <div>
      <h1>{title}</h1>
      {description && <p>{description}</p>}
    </div>
    {actions && <div className="page-actions">{actions}</div>}
  </div>
);

export const FormField = ({ label, hint, error, children, className = '' }) => (
  <label className={`form-group ${className}`}>
    <span className="form-label">{label}</span>
    {children}
    {hint && !error && <small className="form-hint">{hint}</small>}
    {error && <small className="form-error">{error}</small>}
  </label>
);

export const Spinner = ({ label = 'Carregando...' }) => (
  <div className="spinner" role="status"><span className="spinner-dot" aria-hidden="true" />{label}</div>
);

export const EmptyState = ({ title, children, action }) => (
  <div className="empty-state">
    <strong>{title}</strong>
    {children && <p>{children}</p>}
    {action}
  </div>
);

export const DataTable = ({ columns, rows, rowKey = (row) => row.id, rowClass, empty }) => {
  if (rows.length === 0) return empty;
  return (
    <div className="table-wrapper">
      <table className="data-table">
        <thead>
          <tr>{columns.map((c) => <th key={c.header} className={c.align === 'right' ? 'align-right' : ''}>{c.header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)} className={rowClass?.(row) || ''}>
              {columns.map((c) => (
                <td key={c.header} data-label={c.header} className={c.align === 'right' ? 'align-right' : ''}>{c.render(row)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export const Segmented = ({ options, value, onChange, label }) => (
  <div className="segmented" role="radiogroup" aria-label={label}>
    {options.map((option) => (
      <button
        key={option.value}
        type="button"
        role="radio"
        aria-checked={option.value === value}
        className={option.value === value ? 'active' : ''}
        onClick={() => onChange(option.value)}
      >
        {option.label}
      </button>
    ))}
  </div>
);

export const Modal = ({ title, onClose, children, footer, side = false }) => {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    if (!ref.current.open) ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className={`modal ${side ? 'modal-side' : ''}`}
      aria-labelledby={titleId}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onMouseDown={(e) => { if (e.target === ref.current) onClose(); }}
    >
      <div className="modal-box">
        <header className="modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={20} /></button>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-footer">{footer}</footer>}
      </div>
    </dialog>
  );
};
