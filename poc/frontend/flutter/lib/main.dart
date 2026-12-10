import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

// node_3 utilise les clé publié avant lui
const allowed = ['trigger.subject', 'trigger.from', 'node_1.file_url', 'node_2.row_id'];

// verif de l'interpretation du html : ne doit pas l'etre
const sample = {
  'trigger.subject': 'Facture <img src=x onerror=alert(1)>',
  'trigger.from': 'compta@example.com',
  'node_1.file_url': 'https://drive.example.com/f_42',
  'node_2.row_id': '17',
};

final keyPath = RegExp(r'\{\{\s*([\w.]+)\s*\}\}');

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  // web =  accessibilité de Flutter désactive par défaut :
  // necessaire pour qu'il ne regarde pas dans le vide mais dans le canvas
  SemanticsBinding.instance.ensureSemantics();
  runApp(const MaterialApp(title: 'AREA PoC frontend', home: PocPage()));
}

class PocPage extends StatefulWidget {
  const PocPage({super.key});

  @override
  State<PocPage> createState() => _PocPageState();
}

class _PocPageState extends State<PocPage> {
  final controller = TextEditingController(text: 'Nouvelle facture : {{ trigger.subject }}');

  @override
  Widget build(BuildContext context) {
    final message = controller.text;
    final refs = keyPath.allMatches(message).map((m) => m.group(1)!);
    final refused = refs.where((ref) => !allowed.contains(ref)).toList();
    final preview = message.replaceAllMapped(keyPath, (m) => sample[m.group(1)] ?? '');

    return Scaffold(
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Semantics(header: true, child: Text('PoC frontend', style: Theme.of(context).textTheme.headlineMedium)),
            const SizedBox(height: 16),
            const Workflow(),
            const SizedBox(height: 16),
            TextField(
              controller: controller,
              decoration: const InputDecoration(labelText: 'Message envoyé par node_3'),
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: 16),
            Text('Références autorisées : ${allowed.join(', ')}'),
            Semantics(
              liveRegion: true,
              child: Text(refused.isNotEmpty ? 'Refusé : ${refused.join(', ')}' : 'Toutes les références sont valides.'),
            ),
            if (refused.isEmpty) Text('Aperçu : $preview'),
          ],
        ),
      ),
    );
  }
}

// Pas d'éditeur de nodes en Flutter dessiné a la main et en collones
class Workflow extends StatelessWidget {
  const Workflow({super.key});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(border: Border.all(color: const Color(0xFF767676))),
      child: const Column(
        children: [
          Node('trigger · Gmail : nouveau mail'),
          Arrow(),
          Node('Le sujet contient « facture » ?'),
          Arrow(),
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Column(children: [
                  Text('oui'),
                  Node('node_1 · Drive : enregistrer la pièce jointe'),
                  Arrow(),
                  Node('node_2 · Sheets : ajouter une ligne'),
                  Arrow(),
                  Node('node_3 · Discord : envoyer un message'),
                  Arrow(),
                  Node('node_4 · Calendar : créer un rappel'),
                ]),
              ),
              SizedBox(width: 16),
              Expanded(
                child: Column(children: [
                  Text('non'),
                  Node('node_5 · Discord : envoyer un message'),
                ]),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class Node extends StatelessWidget {
  const Node(this.label, {super.key});

  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(border: Border.all(), borderRadius: BorderRadius.circular(4)),
      child: Text(label),
    );
  }
}

class Arrow extends StatelessWidget {
  const Arrow({super.key});

  @override
  Widget build(BuildContext context) => const Icon(Icons.arrow_downward, size: 16);
}
