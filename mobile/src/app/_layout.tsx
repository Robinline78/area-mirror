import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';

import { loadSavedLanguage } from '../i18n';

export default function RootLayout() {
  // Attend la langue enregistrée : sinon l'app s'afficherait un instant dans celle du téléphone.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void loadSavedLanguage().finally(() => setReady(true));
  }, []);

  if (!ready) return null;
  return <Stack screenOptions={{ title: 'AREA' }} />;
}
