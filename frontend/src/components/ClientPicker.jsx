import Picker from './Picker';
import { matchesQuery } from '../utils/search';

const search = (items, query) =>
  items
    .filter((c) => matchesQuery(`${c.name} ${c.address || ''}`, query))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

const ClientPicker = ({ clients, selected, onSelect, onCreate, inputRef, autoFocus }) => (
  <Picker
    items={clients}
    selected={selected}
    getLabel={(c) => c.name}
    search={search}
    onSelect={onSelect}
    emptyAction={onCreate}
    placeholder="Busque por nome ou endereço"
    ariaLabel="Buscar cliente"
    inputRef={inputRef}
    autoFocus={autoFocus}
    renderItem={(c) => (
      <div className="client-option">
        <span>{c.name}</span>
        {c.address && <small>{c.address}</small>}
      </div>
    )}
  />
);

export default ClientPicker;
