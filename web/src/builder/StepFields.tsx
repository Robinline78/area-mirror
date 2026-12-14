import type { AboutNodeDto } from '../api/client';
import type { Step } from './nodes';

type Props = {
  label: string;
  nodeKey: string;
  choices: AboutNodeDto[];
  step: Step;
  onChange: (step: Step) => void;
};

// choice of action or a reaction
export function StepFields({ label, nodeKey, choices, step, onChange }: Props) {
  const node = choices.find((choice) => choice.type === step.type);

  return (
    <fieldset>
      <legend>{label}</legend>
      <select aria-label={label} value={step.type} onChange={(e) => onChange({ type: e.target.value, values: {} })}>
        {choices.map((choice) => (
          <option key={choice.type} value={choice.type}>
            {choice.name}
          </option>
        ))}
      </select>
      {node?.parameters.map((parameter) => (
        <label key={parameter.name}>
          {' '}
          {parameter.name}
          {parameter.description && ` (${parameter.description})`}
          <input
            required={parameter.required}
            value={step.values[parameter.name] ?? ''}
            onChange={(e) => onChange({ ...step, values: { ...step.values, [parameter.name]: e.target.value } })}
          />
        </label>
      ))}
      {node && <p>Données disponibles après : {node.outputs.map((output) => `{{ ${nodeKey}.${output} }}`).join(' ')}</p>}
    </fieldset>
  );
}