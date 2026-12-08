import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import HapticButton from '@/components/HapticButton';
import { GlassTheme } from '@/constants/LiquidGlass';
import { useAuth } from '@/hooks/useAuth';
import { logAppEvent } from '@/utils/analytics';

/**
 * Misafir ilk sonucunu gördüğü anda hesap oluşturmaya davet eder:
 * başlıklar kaybolmasın + 3 kredi hediye. Gerçek hesaplarda hiç görünmez.
 */
export default function GuestSaveBanner({ source }: { source: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  if (!user?.is_guest) return null;

  return (
    <View style={styles.wrap}>
      <Ionicons name="bookmark" size={20} color={GlassTheme.primary} />
      <View style={styles.textCol}>
        <Text style={styles.title}>{t('guest.saveTitle')}</Text>
        <Text style={styles.body}>{t('guest.saveBody')}</Text>
      </View>
      <HapticButton
        style={styles.cta}
        onPress={() => {
          logAppEvent('guest_signup_prompt_tapped', { source });
          router.push('/(auth)/register');
        }}
        activeOpacity={0.85}
      >
        <Text style={styles.ctaText}>{t('guest.saveCta')}</Text>
      </HapticButton>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(52, 199, 89, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(52, 199, 89, 0.25)',
  },
  textCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    color: GlassTheme.textMain,
  },
  body: {
    fontSize: 12,
    lineHeight: 16,
    color: GlassTheme.textMuted,
  },
  cta: {
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: GlassTheme.primary,
  },
  ctaText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#fff',
  },
});
