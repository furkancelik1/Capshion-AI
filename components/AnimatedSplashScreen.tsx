import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from "react-native-svg";

/**
 * Açılış animasyonu — sistem splash'iyle kesintisiz devam eder.
 *
 * Sistem splash'i (app.json → expo-splash-screen) koyu zeminde yalnızca objektifi gösterir.
 * Bu bileşen aynı zemini ve aynı konumdaki objektifi çizer, sistem splash'ini gizler ve:
 *   1. "C" halkasını objektifin etrafına çizer (~550 ms)
 *   2. "Capshion AI" yazısını belirginleştirir
 *   3. Uygulama hâlâ yükleniyorsa objektif hafifçe nabız gibi atar
 *   4. `ready` olunca kısa bir büyüme + solma ile açılır ve onAnimationFinish'i çağırır
 *
 * Uygulama bu sırada arkada yüklenir; splash yalnızca gerektiği kadar ekranda kalır.
 * "Hareketi azalt" açıksa çizim ve nabız atlanır, sadece kısa bir solma kalır.
 */

const BG = "#1E1040";
const SIZE = 200; // splash-lens.png de 200dp genişlikte gösterilir (app.json imageWidth)
const ARC_LENGTH = 1420; // yarıçap 300, ~271° yayın uzunluğu (viewBox birimiyle)
const MIN_VISIBLE_MS = 900;

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface AnimatedSplashScreenProps {
  /** Oturum, dil vb. yüklendi mi? Hazır olunca splash kapanır. */
  ready: boolean;
  onAnimationFinish: () => void;
}

export default function AnimatedSplashScreen({ ready, onAnimationFinish }: AnimatedSplashScreenProps) {
  const reduceMotion = useReducedMotion();

  const draw = useSharedValue(reduceMotion ? 1 : 0); // 0 → 1: halka çizimi
  const ringOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const lensScale = useSharedValue(1);
  const wordOpacity = useSharedValue(reduceMotion ? 1 : 0);
  const wordShift = useSharedValue(reduceMotion ? 0 : 10);
  const exit = useSharedValue(0); // 0 → 1: çıkış

  const startedAt = useRef(Date.now());
  const exiting = useRef(false);

  // Giriş
  useEffect(() => {
    if (reduceMotion) return;
    ringOpacity.value = withTiming(1, { duration: 120 });
    draw.value = withTiming(1, { duration: 560, easing: Easing.bezier(0.22, 1, 0.36, 1) });
    lensScale.value = withSequence(
      withTiming(0.92, { duration: 140, easing: Easing.out(Easing.quad) }),
      withSpring(1, { damping: 11, stiffness: 180 }),
    );
    wordOpacity.value = withDelay(380, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
    wordShift.value = withDelay(380, withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) }));
  }, [reduceMotion]);

  // Bekleme: hâlâ yükleniyorsa objektif nabız gibi atar
  useEffect(() => {
    if (ready || reduceMotion) return;
    const t = setTimeout(() => {
      lensScale.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: 520, easing: Easing.inOut(Easing.sin) }),
          withTiming(1, { duration: 520, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
      );
    }, 700);
    return () => clearTimeout(t);
  }, [ready, reduceMotion]);

  // Çıkış
  useEffect(() => {
    if (!ready || exiting.current) return;
    const wait = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt.current));
    const t = setTimeout(() => {
      exiting.current = true;
      cancelAnimation(lensScale);
      lensScale.value = withTiming(1, { duration: 120 });
      exit.value = withTiming(1, { duration: reduceMotion ? 200 : 320, easing: Easing.in(Easing.cubic) }, (finished) => {
        if (finished) runOnJS(onAnimationFinish)();
      });
    }, reduceMotion ? 0 : wait);
    return () => clearTimeout(t);
  }, [ready, reduceMotion]);

  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: ARC_LENGTH * (1 - draw.value),
    opacity: ringOpacity.value,
  }));
  const lensStyle = useAnimatedStyle(() => ({ transform: [{ scale: lensScale.value }] }));
  const markStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + exit.value * 0.08 }] }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value * (1 - exit.value),
    transform: [{ translateY: wordShift.value }],
  }));
  const containerStyle = useAnimatedStyle(() => ({ opacity: 1 - exit.value }));

  return (
    <Animated.View
      style={[styles.container, containerStyle]}
      onLayout={() => SplashScreen.hideAsync().catch(() => {})}
      pointerEvents={ready ? "none" : "auto"}
      accessible
      accessibilityLabel="Capshion AI"
    >
      <StatusBar style="light" />
      <Animated.View style={[styles.mark, markStyle]}>
        {/* C halkası */}
        <Svg width={SIZE} height={SIZE} viewBox="0 0 1024 1024" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#C9B6FF" />
              <Stop offset="0.45" stopColor="#8B5CF6" />
              <Stop offset="1" stopColor="#5B21B6" />
            </LinearGradient>
          </Defs>
          <AnimatedPath
            d="M 728 300 A 300 300 0 1 0 728 724"
            fill="none"
            stroke="url(#ring)"
            strokeWidth={150}
            strokeLinecap="round"
            strokeDasharray={ARC_LENGTH}
            animatedProps={ringProps}
          />
        </Svg>
        {/* Objektif — sistem splash'iyle birebir aynı */}
        <Animated.View style={[StyleSheet.absoluteFill, lensStyle]}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 1024 1024">
            <Defs>
              <RadialGradient id="lens" cx="42%" cy="38%" r="70%">
                <Stop offset="0" stopColor="#6D5BA8" />
                <Stop offset="0.35" stopColor="#241843" />
                <Stop offset="1" stopColor="#07040F" />
              </RadialGradient>
            </Defs>
            <Circle cx={512} cy={512} r={148} fill="#15102A" stroke="#4C3A86" strokeWidth={14} />
            <Circle cx={512} cy={512} r={112} fill="url(#lens)" />
            <Circle cx={512} cy={512} r={56} fill="#05030B" />
            <Circle cx={476} cy={474} r={24} fill="#fff" opacity={0.75} />
            <Circle cx={548} cy={552} r={9} fill="#fff" opacity={0.35} />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.Text style={[styles.word, wordStyle]}>Capshion AI</Animated.Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    backgroundColor: BG,
    alignItems: "center",
    justifyContent: "center",
  },
  mark: { width: SIZE, height: SIZE },
  word: {
    position: "absolute",
    top: "50%",
    marginTop: SIZE / 2 - 8,
    fontSize: 20,
    fontWeight: "700",
    letterSpacing: 0.4,
    color: "rgba(255,255,255,0.86)",
  },
});
