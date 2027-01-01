import { useEffect, useState, type FormEvent } from 'react';
import { aboutControllerGetAbout, workflowsControllerCreate, type AboutNodeDto } from '../api/client';
import { buildNodes, needsRight, OPERATORS, type Condition, type Step } from '../builder/nodes';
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
        return setError('Impossible de charger les services. Réessaie plus tard.');
      setCatalog({
        triggers: data.services.flatMap((service) => service.actions),
        reactions: data.services.flatMap((service) => service.reactions),
      });
    });
  }, []);

  return (
    <>
      <div className="page-head">
        <h1 className="page-title">Nouveau workflow</h1>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!catalog && !error && <p>Chargement…</p>}
      {catalog && <BuilderForm {...catalog} />}
    </>
  );
}

type ReactionsProps = {
  branch: 'main' | 'then' | 'else';
  title: string;
  choices: AboutNodeDto[];
  steps: Step[];
  setSteps: (steps: Step[]) => void;
};

function Reactions({ branch, title, choices, steps, setSteps }: ReactionsProps) {
  return (
    <section className="builder-branch">
      <h2>{title}</h2>
      {steps.map((step, index) => (
        <StepFields
          key={index}
          label={`Réaction ${branch}_${index + 1}`}
          nodeKey={`${branch}_${index + 1}`}
          choices={choices}
          step={step}
          onChange={(changed) => setSteps(steps.map((s, i) => (i === index ? changed : s)))}
          onRemove={() => setSteps(steps.filter((_, i) => i !== index))}
        />
      ))}
      <button
        type="button"
        className="admin-button"
        aria-label={`Ajouter une réaction : ${title}`}
        onClick={() => setSteps([...steps, { type: choices[0].type, values: {} }])}
      >
        Ajouter une réaction
      </button>
    </section>
  );
}

function BuilderForm({ triggers, reactions }: Catalog) {
  const [name, setName] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [trigger, setTrigger] = useState<Step>({ type: triggers[0].type, values: {} });
  const [mainSteps, setMainSteps] = useState<Step[]>([{ type: reactions[0].type, values: {} }]);
  const [withCondition, setWithCondition] = useState(false);
  const [condition, setCondition] = useState<Condition>({ left: '', operator: 'eq', right: '' });
  const [thenSteps, setThenSteps] = useState<Step[]>([{ type: reactions[0].type, values: {} }]);
  const [elseSteps, setElseSteps] = useState<Step[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);

  const parametersOf = (type: string) =>
    [...triggers, ...reactions].find((node) => node.type === type)?.parameters ?? [];

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrors([]);
    setSaved('');
    setBusy(true);
    const nodes = buildNodes(
      { trigger, mainSteps, condition: withCondition ? condition : null, thenSteps, elseSteps },
      parametersOf,
    );
    const { data, error, response } = await workflowsControllerCreate({ body: { name, enabled, nodes } });
    setBusy(false);
    if (data)
      setSaved(`Workflow « ${data.name} » enregistré.`);
    else
      setErrors(saveErrorMessages(response?.status, error));
  }

  return (
    <form className="builder" onSubmit={submit}>
      <div className="field">
        <label htmlFor="name">Nom</label>
        <input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
      </div>

      <StepFields label="Déclencheur" nodeKey="trigger" choices={triggers} step={trigger} onChange={setTrigger} />
      <Reactions branch="main" title="Ensuite" choices={reactions} steps={mainSteps} setSteps={setMainSteps} />

      <label className="builder-check">
        <input type="checkbox" checked={withCondition} onChange={(e) => setWithCondition(e.target.checked)} />
        Ajouter une condition
      </label>

      {withCondition && (
        <>
          <fieldset className="builder-step glass">
            <legend>Condition</legend>
            <div className="field">
              <label htmlFor="left">Valeur</label>
              <input
                id="left"
                required
                placeholder="{{ trigger.time }}"
                value={condition.left}
                onChange={(e) => setCondition({ ...condition, left: e.target.value })}
              />
            </div>
            <div className="field">
              <label htmlFor="operator">Opérateur</label>
              <select
                id="operator"
                value={condition.operator}
                onChange={(e) => setCondition({ ...condition, operator: e.target.value })}
              >
                {Object.entries(OPERATORS).map(([operator, label]) => (
                  <option key={operator} value={operator}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            {needsRight(condition.operator) && (
              <div className="field">
                <label htmlFor="right">Comparée à</label>
                <input
                  id="right"
                  value={condition.right}
                  onChange={(e) => setCondition({ ...condition, right: e.target.value })}
                />
              </div>
            )}
          </fieldset>
          <Reactions branch="then" title="Si c'est vrai" choices={reactions} steps={thenSteps} setSteps={setThenSteps} />
          <Reactions branch="else" title="Sinon" choices={reactions} steps={elseSteps} setSteps={setElseSteps} />
        </>
      )}

      <label className="builder-check">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        Activer dès l'enregistrement
      </label>

      {errors.length > 0 && (
        <ul className="form-error builder-errors" role="alert">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
      <p className="admin-done" role="status">
        {saved}
      </p>
      <div>
        <button type="submit" className="btn-arrow glass" disabled={busy}>
          {busy ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>
    </form>
  );
}