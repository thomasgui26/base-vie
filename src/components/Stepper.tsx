import { Minus, Plus } from 'lucide-react';

interface Props {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (value: number) => string;
  label: string;
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1, format = String, label }: Props) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  return (
    <div className="pas" role="group" aria-label={label}>
      <button type="button" aria-label="Moins" disabled={value <= min} onClick={() => set(value - step)}>
        <Minus size={18} />
      </button>
      <output>{format(value)}</output>
      <button type="button" aria-label="Plus" disabled={value >= max} onClick={() => set(value + step)}>
        <Plus size={18} />
      </button>
    </div>
  );
}
