import { datePresets } from '../utils/dates';

const DateRange = ({ start, end, onChange }) => {
  const presets = datePresets();
  return (
    <div className="date-range">
      <div className="preset-group" role="group" aria-label="Atalhos de período">
        {Object.entries(presets).map(([key, preset]) => (
          <button
            key={key}
            type="button"
            className={preset.start === start && preset.end === end ? 'active' : ''}
            onClick={() => onChange(preset.start, preset.end)}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <div className="date-inputs">
        <input type="date" className="form-input" aria-label="Data inicial" value={start} max={end} onChange={(e) => e.target.value && onChange(e.target.value, end)} />
        <span>até</span>
        <input type="date" className="form-input" aria-label="Data final" value={end} min={start} onChange={(e) => e.target.value && onChange(start, e.target.value)} />
      </div>
    </div>
  );
};

export default DateRange;
