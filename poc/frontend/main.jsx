import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'

// Workflow d'exemple : mail facture = 4 else 1
const nodes = [
  { id: 'trigger', position: { x: 200, y: 0 }, data: { label: 'trigger · Gmail : nouveau mail' } },
  { id: 'condition', position: { x: 200, y: 100 }, data: { label: 'Le sujet contient « facture » ?' } },
  { id: 'node_1', position: { x: 0, y: 200 }, data: { label: 'node_1 · Drive : enregistrer la pièce jointe' } },
  { id: 'node_2', position: { x: 0, y: 300 }, data: { label: 'node_2 · Sheets : ajouter une ligne' } },
  { id: 'node_3', position: { x: 0, y: 400 }, data: { label: 'node_3 · Discord : envoyer un message' } },
  { id: 'node_4', position: { x: 0, y: 500 }, data: { label: 'node_4 · Calendar : créer un rappel' } },
  { id: 'node_5', position: { x: 400, y: 200 }, data: { label: 'node_5 · Discord : envoyer un message' } },
]

const edges = [
  { id: 'e1', source: 'trigger', target: 'condition' },
  { id: 'e2', source: 'condition', target: 'node_1', label: 'oui' },
  { id: 'e3', source: 'node_1', target: 'node_2' },
  { id: 'e4', source: 'node_2', target: 'node_3' },
  { id: 'e5', source: 'node_3', target: 'node_4' },
  { id: 'e6', source: 'condition', target: 'node_5', label: 'non' },
]

// node_3 ne peut utiliser que les clé publié par les nœuds executé avant lui.
const allowed = ['trigger.subject', 'trigger.from', 'node_1.file_url', 'node_2.row_id']

// Data example le sujet a du HTML pour verifier qu'il n'est jamais interprété.
const sample = new Map([
  ['trigger.subject', 'Facture <img src=x onerror=alert(1)>'],
  ['trigger.from', 'compta@example.com'],
  ['node_1.file_url', 'https://drive.example.com/f_42'],
  ['node_2.row_id', '17'],
])

const KEY_PATH = /\{\{\s*([\w.]+)\s*\}\}/g

function App() {
  const [message, setMessage] = useState('Nouvelle facture : {{ trigger.subject }}')

  const refs = [...message.matchAll(KEY_PATH)].map((match) => match[1])
  const refused = refs.filter((ref) => !allowed.includes(ref))
  const preview = message.replace(KEY_PATH, (_, ref) => sample.get(ref) ?? '')

  return (
    <main style={{ fontFamily: 'sans-serif', padding: 16, maxWidth: 900 }}>
      <h1>PoC frontend</h1>

      <div style={{ height: 450, border: '1px solid #767676' }}>
        <ReactFlow defaultNodes={nodes} defaultEdges={edges} nodesDraggable={false} nodesConnectable={false} fitView />
      </div>

      <h2>
        <label htmlFor="message">Message envoyé par node_3</label>
      </h2>
      <input id="message" value={message} onChange={(e) => setMessage(e.target.value)} style={{ width: '100%' }} />

      <p>Références autorisées : {allowed.join(', ')}</p>
      <p role="status">{refused.length > 0 ? `Refusé : ${refused.join(', ')}` : 'Toutes les références sont valides.'}</p>
      {refused.length === 0 && <p>Aperçu : {preview}</p>}
    </main>
  )
}

createRoot(document.getElementById('root')).render(<App />)
