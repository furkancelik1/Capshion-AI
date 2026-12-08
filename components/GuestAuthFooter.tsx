import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import HapticButton from '@/components/HapticButton';
import { GlassTheme } from '@/constants/LiquidGlass';
import { useAuth } from '@/hooks/useAuth';
import { logAppEvent } from '@/utils/analytics';

/**
 * Giriş/kayıt ekranlarının altındaki ikincil bağlantı:
 * - Oturumu olmayan kullanıcıya "Kayıt olmadan dene" (misafir oturumu açar)
 * - Misafire "Şimdilik değil" (denemeye geri döner)
 */
export default function GuestAuthFooter() {
  const { t } = useTranslation();
  const { user, startGuest } = useAuth();
  const [starting, setStarting] = useState(false);

  if (user && !user.is_guest) return null;

  if (user?.is_guest) {
    return (
      <HapticButton
        style={styles.button}
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      >
        <Text style={styles.text}>{t('guest.notNow')}</Text>
      </HapticButton>
    );
  }

  const handleTry = async () => {
    if (starting) return;
    setStarting(true);
    const { error } = await startGuest();
    setStarting(false);
    if (error) {
      Alert.alert(t('home.alertError'), error);
      return;
    }
    logAppEvent('guest_started', { source: 'auth_screen' });
    router.replace('/(tabs)');
  };

  return (
    <HapticButton style={styles.button} onPress={handleTry} disabled={starting}>
      {starting ? (
        <ActivityIndicator color={GlassTheme.textMuted} size="small" />
      ) : (
        <Text style={styles.text}>{t('guest.tryWithoutAccount')}</Text>
      )}
    </HapticButton>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'center',
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minHeight: 40,
    justifyContent: 'center',
  },
  text: {
    fontSize: 14,
    fontWeight: '600',
    color: GlassTheme.textMuted,
    textDecorationLine: 'underline',
  },
});
