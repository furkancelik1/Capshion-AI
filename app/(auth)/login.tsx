import { useTranslation } from 'react-i18next';
import AmbientGlow from '@/components/AmbientGlow';
import GlassPanel from '@/components/GlassPanel';
import HapticButton from '@/components/HapticButton';
import GuestAuthFooter from '@/components/GuestAuthFooter';
import { GlassTheme } from '@/constants/LiquidGlass';
import { PRIVACY_URL, TERMS_URL } from '@/constants/links';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/services/supabase';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { usePostHog } from 'posthog-react-native';
import { useCallback, useState } from 'react';
import {
  Linking,
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

export default function LoginScreen() {
  const { t } = useTranslation();
  const { signInWithEmail, signUpWithEmail, signInWithSocial, loading } = useAuth();
  const { showToast } = useToast();
  const posthog = usePostHog();

  // Sosyal giriş öne çıkar; e-posta formu tek butonun arkasında
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState<'email' | 'password' | null>(null);

  const handleSocialAuth = useCallback(
    async (provider: 'apple' | 'google', idToken: string, userEmail?: string) => {
      let email = userEmail;

      if (supabase) {
        try {
          const { data, error } = await supabase.auth.signInWithIdToken({ provider, token: idToken });
          if (!error && data?.user?.email) {
            email = data.user.email;
          }
        } catch (sbErr) {
          console.warn('[SocialAuth] Supabase doğrulaması atlandı/hata verdi, backend ile devam ediliyor:', sbErr);
        }
      }

      const { error: socialError } = await signInWithSocial(provider, idToken, email);
      if (socialError) {
        throw new Error(socialError);
      }

      showToast(t('auth.loginSuccess'), 'success');
      posthog?.capture('kullanici_giris_yapti', { method: provider });
      router.replace('/(tabs)');
    },
    [signInWithSocial, showToast, posthog],
  );

  const handleAppleLogin = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const AppleAuthentication = require('expo-apple-authentication');
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) throw new Error(t('auth.appleTokenMissing'));
      await handleSocialAuth('apple', credential.identityToken, credential.email || undefined);
    } catch (err: any) {
      if (err.code !== 'ERR_CANCELED') {
        showToast(err.message || t('auth.appleFailed'), 'error');
      }
    }
  }, [showToast, handleSocialAuth]);

  const handleGoogleLogin = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      const { GoogleSignin, statusCodes } = require('@react-native-google-signin/google-signin');
      const webClientId =
        process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
        '155828266486-8b03t1gp1lk16irpvkkeu95vcpqk58n7.apps.googleusercontent.com';

      GoogleSignin.configure({
        webClientId,
        offlineAccess: false,
      });

      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      const response = await GoogleSignin.signIn();

      if (response?.type === 'cancelled') {
        return;


      }

      const idToken = response?.data?.idToken || response?.idToken;
      const email = response?.data?.user?.email || response?.user?.email;

      if (!idToken) {
        throw new Error(t('auth.googleTokenMissing'));
      }

      await handleSocialAuth('google', idToken, email);
    } catch (err: any) {
      const { statusCodes } = require('@react-native-google-signin/google-signin');
      if (
        err?.code === statusCodes?.SIGN_IN_CANCELLED ||
        err?.code === '12501' ||
        err?.message?.includes('CANCELLED') ||
        err?.message?.includes('Sign in action cancelled')
      ) {
        return;
      }
      if (err?.code === statusCodes?.IN_PROGRESS) {
        return;
      }
      if (err?.code === statusCodes?.PLAY_SERVICES_NOT_AVAILABLE) {
        showToast(t('auth.googlePlayUnavailable'), 'error');
        return;
      }

      console.error('[GoogleLogin] Giriş hatası:', err);
      showToast(err.message || t('auth.googleFailed'), 'error');
    }
  }, [showToast, handleSocialAuth]);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert(t('auth.warning'), t('auth.fieldsRequired'));
      return;
    }

    console.log('[Login] ADIM 0: handleLogin tetiklendi, buton basıldı →', email.trim());
    const { error } = await signInWithEmail(email.trim(), password);

    if (error) {
      console.log('[Login] ADIM 5: handleLogin error aldı, Alert basılıyor →', error);
      Alert.alert(t('auth.loginFailed'), error);
      return;
    }

    console.log('[Login] ADIM 5: handleLogin başarılı, (tabs)a yönlendiriliyor');
    posthog?.capture('kullanici_giris_yapti', { method: 'email' });
    router.replace('/(tabs)');
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <AmbientGlow />
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Image
            source={require('@/assets/images/logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <Text style={styles.brand}>CAPSHION</Text>
          <Text style={styles.title}>{t('auth.welcomeBack')}</Text>
          <Text style={styles.subtitle}>{t('auth.loginSubtitle')}</Text>
        </View>

        {/* ── Social Buttons ── */}
        <View style={styles.socialStack}>
          {Platform.OS === 'ios' && (
            <TouchableOpacity
              style={[styles.socialBtn, styles.socialBtnApple]}
              onPress={handleAppleLogin}
              activeOpacity={0.7}
            >
              <Ionicons name="logo-apple" size={20} color="#FFFFFF" />
              <Text style={[styles.socialBtnText, { color: '#FFFFFF' }]}>{t('auth.withApple')}</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.socialBtn}
            onPress={handleGoogleLogin}
            activeOpacity={0.7}
          >
            <Ionicons name="logo-google" size={20} color={GlassTheme.textMain} />
            <Text style={styles.socialBtnText}>{t('auth.withGoogle')}</Text>
          </TouchableOpacity>
        </View>


        {!showEmailForm && (
          <TouchableOpacity
            style={styles.socialBtn}
            onPress={() => setShowEmailForm(true)}
            activeOpacity={0.7}
          >
            <Ionicons name="mail-outline" size={20} color={GlassTheme.textMain} />
            <Text style={styles.socialBtnText}>{t('auth.continueWithEmail')}</Text>
          </TouchableOpacity>
        )}

        {showEmailForm && (
          <GlassPanel style={styles.formWrap}>
            <View style={styles.form}>
              <View
                style={[
                  styles.inputOuter,
                  focusedField === 'email' && styles.inputFocused,
                ]}
              >
                <TextInput
                  style={styles.input}
                  placeholder={t('auth.email')}
                  placeholderTextColor={GlassTheme.textPlaceholder}
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => setFocusedField('email')}
                  onBlur={() => setFocusedField(null)}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                />
              </View>

              <View
                style={[
                  styles.inputOuter,
                  focusedField === 'password' && styles.inputFocused,
                ]}
              >
                <View style={styles.passwordRow}>
                  <TextInput
                    style={[styles.input, styles.passwordInput]}
                    placeholder={t('auth.password')}
                    placeholderTextColor={GlassTheme.textPlaceholder}
                    value={password}
                    onChangeText={setPassword}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoComplete="password"
                  />
                  <HapticButton
                    style={styles.eyeButton}
                    onPress={() => setShowPassword((prev) => !prev)}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off' : 'eye'}
                      size={22}
                      color={GlassTheme.textMuted}
                    />
                  </HapticButton>
                </View>
              </View>

              <HapticButton
                style={styles.submitButton}
                onPress={handleLogin}
                activeOpacity={0.85}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.submitText}>{t('auth.signIn')}</Text>
                )}
              </HapticButton>
            </View>
          </GlassPanel>
        )}

        <Text style={styles.terms}>
          {t('auth.termsPrefix')}
          <Text style={styles.termsLink} onPress={() => Linking.openURL(TERMS_URL)}>{t('paywall.terms')}</Text>
          {t('auth.termsMiddle')}
          <Text style={styles.termsLink} onPress={() => Linking.openURL(PRIVACY_URL)}>{t('paywall.privacy')}</Text>
          {t('auth.termsSuffix')}
        </Text>

        <View style={styles.footer}>
          <Text style={styles.footerText}>{t('auth.noAccount')}</Text>
          <HapticButton onPress={() => router.push('/(auth)/register')}>
            <Text style={styles.footerLink}>{t('auth.signUp')}</Text>
          </HapticButton>
        </View>
        <GuestAuthFooter />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  socialStack: {
    gap: 12,
    marginBottom: 12,
  },
  socialBtnApple: {
    backgroundColor: '#000000',
    borderColor: '#000000',
  },
  terms: {
    marginTop: 18,
    fontSize: 12,
    lineHeight: 18,
    color: GlassTheme.textMuted,
    textAlign: 'center',
  },
  termsLink: {
    color: GlassTheme.textMain,
    fontWeight: '600',
  },
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingVertical: 48,
  },
  header: {
    alignItems: 'center',
    marginBottom: 36,
  },
  logo: {
    width: 96,
    height: 96,
    marginBottom: 12,
  },
  brand: {
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 3,
    textTransform: 'uppercase',
    color: GlassTheme.neonPlatinum,
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: GlassTheme.textMain,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    fontWeight: '400',
    color: GlassTheme.textMuted,
  },
  formWrap: {
    padding: 4,
  },
  form: {
    gap: 14,
    padding: 16,
  },
  inputOuter: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  inputFocused: {
    borderColor: GlassTheme.primary,
    borderWidth: 1.5,
  },
  input: {
    height: 52,
    paddingHorizontal: 16,
    fontSize: 16,
    fontWeight: '400',
    color: GlassTheme.textMain,
  },
  passwordRow: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  passwordInput: {
    flex: 1,
    paddingRight: 48,
  },
  eyeButton: {
    position: 'absolute',
    right: 14,
    height: '100%',
    justifyContent: 'center',
  },
  submitButton: {
    height: 52,
    borderRadius: 999,
    backgroundColor: GlassTheme.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  submitText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 28,
    marginBottom: 20,
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 0.5,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  dividerText: {
    fontSize: 13,
    fontWeight: '500',
    color: GlassTheme.textMuted,
  },
  socialRow: {
    gap: 12,
    marginBottom: 8,
  },
  socialBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    backgroundColor: '#FFFFFF',
  },
  socialBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: GlassTheme.textMain,
    letterSpacing: 0.3,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    marginTop: 32,
  },
  footerText: {
    fontSize: 14,
    fontWeight: '400',
    color: GlassTheme.textMuted,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '600',
    color: GlassTheme.primary,
  },
});
