// Les trois tests de la PoC, écrits avec flutter_test.
// Ils tournent sur un PC, sans téléphone : l'écran est dessiné en mémoire.
import 'package:area_poc/main.dart';
import 'package:area_poc/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets("1. L'interrupteur a un nom lu par TalkBack et change d'état", (tester) async {
    await tester.pumpWidget(const MaterialApp(home: WorkflowScreen()));

    // On cherche l'interrupteur comme TalkBack le décrit : par son nom.
    final interrupteur = find.bySemanticsLabel('Issue GitHub → Discord');
    expect(tester.getSemantics(interrupteur), containsSemantics(isToggled: true));

    await tester.tap(interrupteur); // l'utilisateur le désactive
    await tester.pump(); // Flutter redessine l'écran
    expect(tester.getSemantics(interrupteur), containsSemantics(isToggled: false));
  });

  testWidgets('2. Tout ce qui se touche fait au moins 48 dp et a un nom', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: WorkflowScreen()));

    // Règles d'accessibilité fournies par Flutter, vérifiées sur la vraie taille à l'écran.
    await expectLater(tester, meetsGuideline(androidTapTargetGuideline)); // 48 x 48 dp
    await expectLater(tester, meetsGuideline(labeledTapTargetGuideline)); // un nom pour TalkBack
  });

  testWidgets('3. Le token est rangé dans le stockage chiffré, puis effacé à la déconnexion', (tester) async {
    // Le Keystore Android n'existe pas sur un PC : flutter_secure_storage fournit
    // un remplaçant en mémoire.
    FlutterSecureStorage.setMockInitialValues({});

    await login('token-123');
    expect(await storage.read(key: 'token'), 'token-123');

    await tester.pumpWidget(const MaterialApp(home: WorkflowScreen()));
    await tester.tap(find.text('Se déconnecter'));
    await tester.pump();

    expect(await storage.read(key: 'token'), isNull);
  });
}
