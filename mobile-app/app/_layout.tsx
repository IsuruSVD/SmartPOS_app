import React, { useCallback, useEffect, useState, createContext, useContext } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Slot } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DatabaseService } from '../src/db/services/DatabaseService';
import { ThemeProvider } from '../src/ui/ThemeContext';
import { LanguageProvider } from '../src/i18n/LanguageContext';
import { NotificationProvider } from '../src/ui/NotificationContext';
import { SplashScreen } from '../src/ui/components/SplashScreen';

export const DbContext = createContext<DatabaseService | null>(null);

/** Convenience hook — throws if used outside DbContext.Provider. */
export function useDb(): DatabaseService {
  const ctx = useContext(DbContext);
  if (!ctx) throw new Error('useDb must be used inside DbContext.Provider');
  return ctx;
}

/**
 * Root layout — initialises the SQLite database before rendering any screen.
 *
 * React Strict Mode calls useEffect twice in development, which would normally
 * trigger two init() calls. DatabaseService.init() is promise-memoised so the
 * second call receives the same in-flight Promise and the same instance.
 */
export default function RootLayout() {
  const [db,    setDb]    = useState<DatabaseService | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [splashDone, setSplashDone] = useState(false);

  const handleSplashFinish = useCallback(() => {
    setSplashDone(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    DatabaseService.init()
      .then((instance) => { if (!cancelled) setDb(instance); })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      });
    // Cleanup: mark cancelled so a Strict Mode second-pass doesn't double-set state.
    // The DB itself is not closed — DatabaseService is a singleton.
    return () => { cancelled = true; };
  }, []);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>Database initialisation failed:{'\n'}{error}</Text>
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        {db ? (
          <DbContext.Provider value={db}>
            <ThemeProvider db={db}>
              <LanguageProvider db={db}>
                <NotificationProvider>
                  <Slot />
                </NotificationProvider>
              </LanguageProvider>
            </ThemeProvider>
          </DbContext.Provider>
        ) : null}
        {!splashDone && (
          <SplashScreen isReady={Boolean(db)} onFinish={handleSplashFinish} />
        )}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: '#090D16' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 24, backgroundColor: '#090D16' },
  error:  { color: '#F87171', textAlign: 'center', fontSize: 14 },
});
