// Écran « Mes workflows » : un workflow avec son interrupteur, et un bouton de déconnexion.
import 'package:flutter/material.dart';

import 'session.dart';

void main() => runApp(const MaterialApp(home: WorkflowScreen()));

class WorkflowScreen extends StatefulWidget {
  const WorkflowScreen({super.key});

  @override
  State<WorkflowScreen> createState() => _WorkflowScreenState();
}

class _WorkflowScreenState extends State<WorkflowScreen> {
  bool enabled = true;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mes workflows')),
      body: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            // SwitchListTile : le texte sert aussi de nom à l'interrupteur pour TalkBack.
            SwitchListTile(
              title: const Text('Issue GitHub → Discord'),
              value: enabled,
              onChanged: (value) => setState(() => enabled = value),
            ),
            FilledButton(onPressed: logout, child: const Text('Se déconnecter')),
          ],
        ),
      ),
    );
  }
}
