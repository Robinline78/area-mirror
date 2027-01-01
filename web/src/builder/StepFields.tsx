import { useId } from 'react';
import type { AboutNodeDto } from '../api/client';
import type { Step } from './nodes';

type Props = {
  label: string;
  nodeKey: string;
  choices: AboutNodeDto[];
  step: Step;
  onChange: (step: Step) => void;
  onRemove?: () => void;
};

// choice of an action or a reaction, with its parameters
export function StepFields({ label, nodeKey, choices, step, onChange, onRemove }: Props) {
  const id = useId();
  const node = choices.find((choice) => choice.type === step.type);

  return (
    <fieldset className="builder-step glass">
      <legend>{label}</legend>
      <select aria-label={label} value={step.type} onChange={(e) => onChange({ type: e.target.value, values: {} })}>
        {choices.map((choice) => (
          <option key={choice.type} value={choice.type}>
            {choice.name}
          </option>
        ))}
      </select>
      {node?.parameters.map(({ name, description, required }) => (
        <div className="field" key={name}>
          <label htmlFor={`${id}-${name}`}>
            {name}
            {!required && ' (facultatif)'}
          </label>
          <input
            id={`${id}-${name}`}
            required={required}
            aria-describedby={description ? `${id}-${name}-hint` : undefined}
            value={step.values[name] ?? ''}
            onChange={(e) => onChange({ ...step, values: { ...step.values, [name]: e.target.value } })}
          />
          {description && (
            <p className="field-hint" id={`${id}-${name}-hint`}>
              {description}
            </p>
          )}
        </div>
      ))}
      {node && node.outputs.length > 0 && (
        <p className="builder-keys">
          Données disponibles ensuite : <code>{node.outputs.map((output) => `{{ ${nodeKey}.${output} }}`).join(' ')}</code>
        </p>
      )}
      {onRemove && (
        <div>
          <button type="button" className="admin-button" aria-label={`Retirer ${label}`} onClick={onRemove}>
            Retirer
          </button>
        </div>
      )}
    </fieldset>
  );
}