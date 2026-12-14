import { useEffect, useState } from 'react';
import { aboutControllerGetAbout, type AboutNodeDto } from '../api/client';
import type { Step } from '../builder/nodes';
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

function BuilderForm({ triggers }: Catalog) {
  const [name, setName] = useState('');
  const [trigger, setTrigger] = useState<Step>({ type: triggers[0].type, values: {} });

  return (
    <form>
      <h1>Nouveau workflow</h1>
      <label htmlFor="name">Nom</label>
      <input id="name" required value={name} onChange={(e) => setName(e.target.value)} />
      <StepFields label="Déclencheur" nodeKey="trigger" choices={triggers} step={trigger} onChange={setTrigger} />
    </form>
  );
}