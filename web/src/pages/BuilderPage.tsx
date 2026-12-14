import { useEffect, useState, type FormEvent } from 'react';
import { aboutControllerGetAbout, workflowsControllerCreate, type AboutNodeDto } from '../api/client';
import { buildNodes, OPERATORS, type Step } from '../builder/nodes';
import { saveErrorMessages } from '../builder/saveErrors';
import { StepFields } from '../builder/StepFields';

type Catalog = { triggers: AboutNodeDto[]; reactions: AboutNodeDto[] };

// load the service catalog get /about.json
export function BuilderPage() {
  const [catalog, setCatalog] = useState<Catalog>();
  const [error, setError] = useState('');

  useEffect(() => {
    aboutControllerGetAbout().then(({ data }) => {
      if (!data) 
        return setError('Impossible de charger les services. Réessayer plus tard.');
      setCatalog({
        triggers: data.services.flatMap((service) => service.actions),
        reactions: data.services.flatMap((service) => service.reactions),
      });
    });
  }, []);

  if (error) 
    return <p role="alert">{error}</p>;
  if (!catalog) 
    return <p>Chargement…</p>;
  return <BuilderForm {...catalog} />;
}

type ReactionsProps = {
  branch: 'then' | 'else';
  title: string;
  choices: AboutNodeDto[];
  steps: Step[];
  setSteps: (steps: Step[]) => void;
};

function Reactions({ branch, title, choices, steps, setSteps }: ReactionsProps) {
  return (
    <section>
      <h2>{title}</h2>
      {steps.map((step, index) => (
        <div key={index}>
          <StepFields
            label={`Réaction ${branch}_${index + 1}`}
            nodeKey={`${branch}_${index + 1}`}
            choices={choices}
            step={step}
            onChange={(changed) => setSteps(steps.map((s, i) => (i === index ? changed : s)))}
          />
          <button type="button" onClick={() => setSteps(steps.filter((_, i) => i !== index))}>
            Retirer {branch}_{index + 1}
          </button>
        </div>
      ))}
      <button type="button" onClick={() => setSteps([...steps, { type: choices[0].type, values: {} }])}>
        Add a reaction
      </button>
    </section>
  );
}

function BuilderForm({ triggers, reactions }: Catalog) {
  const [name, setName] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [trigger, setTrigger] = useState<Step>({ type: triggers[0].type, values: {} });
  const [condition, setCondition] = useState({ left: '', operator: 'eq', right: '' });
  const [thenSteps, setThenSteps] = useState<Step[]>([{ type: reactions[0].type, values: {} }]);
  const [elseSteps, setElseSteps] = useState<Step[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState('');

  const parametersOf = (type: string) =>
    [...triggers, ...reactions].find((node) => node.type === type)?.parameters ?? [];

    async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors([]);
    setSaved('');
    const nodes = buildNodes({ trigger, condition, thenSteps, elseSteps }, parametersOf);
    const { data, error, response } = await workflowsControllerCreate({ body: { name, enabled, nodes } });
    if (data) 
      setSaved(`Workflow « ${data.name} » enregistré.`);
    else 
      setErrors(saveErrorMessages(response?.status, error));
  }

  return (
    <form onSubmit={submit}>
      <h1>New Workflow</h1>
      <label htmlFor="name">Name</label>
      <input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
      <label>
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Enable on save
      </label>
      <StepFields label="Trigger" nodeKey="trigger" choices={triggers} step={trigger} onChange={setTrigger} />
      <fieldset>
        <legend>Condition</legend>
        <label htmlFor="left">Value</label>
        <input
          id="left"
          required
          placeholder="{{ trigger.time }}"
          value={condition.left}
          onChange={(e) => setCondition({ ...condition, left: e.target.value })}
        />
        <label htmlFor="operator">Operator</label>
        <select
          id="operator"
          value={condition.operator}
          onChange={(e) => setCondition({ ...condition, operator: e.target.value })}
        >
          {OPERATORS.map((operator) => (
            <option key={operator}>{operator}</option>
          ))}
        </select>
        <label htmlFor="right">Compared to</label>
        <input id="right" value={condition.right} onChange={(e) => setCondition({ ...condition, right: e.target.value })} />
      </fieldset>
      <Reactions branch="then" title="If true" choices={reactions} steps={thenSteps} setSteps={setThenSteps} />
      <Reactions branch="else" title="Else" choices={reactions} steps={elseSteps} setSteps={setElseSteps} />
      {errors.length > 0 && (
        <ul role="alert">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      {saved && <p role="status">{saved}</p>}
      <button type="submit">Save</button>
    </form>
  );
}