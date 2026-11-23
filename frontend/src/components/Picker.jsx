import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';

const MAX_RESULTS = 60;

// Busca com teclado: digitar, setas para escolher, Enter confirma, Esc fecha.
const Picker = ({ items, selected, getLabel, search, renderItem, isDisabled = () => false, onSelect, placeholder, emptyAction, inputRef, ariaLabel, autoFocus }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrapperRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();

  const results = (open ? search(items, query) : []).slice(0, MAX_RESULTS);
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    const close = (event) => {
      if (!wrapperRef.current?.contains(event.target)) { setOpen(false); setQuery(''); }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  useEffect(() => {
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const choose = (item) => {
    if (!item || isDisabled(item)) return;
    onSelect(item);
    setQuery('');
    setActive(0);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(Math.min(activeIndex + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(activeIndex - 1, 0)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); choose(results[activeIndex]); }
    else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setOpen(false); setQuery(''); }
  };

  return (
    <div className="picker" ref={wrapperRef}>
      <div className="picker-control">
        <input
          ref={inputRef}
          className="form-input"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listId}
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={selected ? getLabel(selected) : placeholder}
          value={open ? query : (selected ? getLabel(selected) : '')}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
          onKeyDown={onKeyDown}
        />
        <ChevronDown size={16} aria-hidden="true" />
      </div>
      {open && (
        <ul className="picker-list" id={listId} role="listbox" ref={listRef}>
          {results.map((item, index) => (
            <li
              key={item.id}
              role="option"
              aria-selected={index === activeIndex}
              aria-disabled={isDisabled(item)}
              className={`${index === activeIndex ? 'active' : ''} ${isDisabled(item) ? 'disabled' : ''}`}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(e) => { e.preventDefault(); choose(item); }}
            >
              {renderItem(item)}
            </li>
          ))}
          {results.length === 0 && <li className="picker-empty">Nada encontrado para “{query}”.</li>}
          {emptyAction && query.trim() && results.length === 0 && (
            <li className="picker-create">
              <button type="button" onMouseDown={(e) => { e.preventDefault(); emptyAction(query.trim()); setQuery(''); setOpen(false); }}>
                Cadastrar “{query.trim()}” agora
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
};

export default Picker;
