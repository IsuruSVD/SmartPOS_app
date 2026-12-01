import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';

const LOGO_SOURCE = require('../../../assets/logo.png');

interface SplashScreenProps {
  /** Becomes true once SQLite database and core services are initialized. */
  isReady: boolean;
  /** Called after the exit fade-out finishes so the parent can unmount the splash completely. */
  onFinish: () => void;
}

/**
 * Fintech Pulse & Brand Reveal Splash Screen.
 * All animations strictly run on the native UI driver (60fps, zero JS-thread layout thrash)
 * and unmount completely once the transition finishes.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ isReady, onFinish }) => {
  const [minDurationDone, setMinDurationDone] = useState(false);
  const [showReadyBadge, setShowReadyBadge] = useState(false);
  const exitStartedRef = useRef(false);

  // Entrance & exit values (all useNativeDriver: true)
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;

  const logoScale = useRef(new Animated.Value(0.72)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;

  const textTranslateY = useRef(new Animated.Value(18)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;

  const footerOpacity = useRef(new Animated.Value(0)).current;

  // Progress bar fill using GPU translateX (-160 -> 0)
  const progressTranslateX = useRef(new Animated.Value(-160)).current;

  // Ambient sonar pulse rings
  const pulse1Scale = useRef(new Animated.Value(0.95)).current;
  const pulse1Opacity = useRef(new Animated.Value(0.55)).current;
  const pulse2Scale = useRef(new Animated.Value(0.95)).current;
  const pulse2Opacity = useRef(new Animated.Value(0.4)).current;

  // 1. Entrance Choreography & Looping Sonar Pulse
  useEffect(() => {
    const entrance = Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          tension: 65,
          friction: 8,
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.parallel([
        Animated.timing(textTranslateY, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 360,
          useNativeDriver: true,
        }),
        Animated.timing(footerOpacity, {
          toValue: 1,
          duration: 420,
          useNativeDriver: true,
        }),
        Animated.timing(progressTranslateX, {
          toValue: -28,
          duration: 850,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]);

    const makePulseLoop = (scaleVal: Animated.Value, opacityVal: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.parallel([
            Animated.timing(scaleVal, {
              toValue: 1.85,
              duration: 1650,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
            Animated.timing(opacityVal, {
              toValue: 0,
              duration: 1650,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
          Animated.parallel([
            Animated.timing(scaleVal, { toValue: 0.95, duration: 0, useNativeDriver: true }),
            Animated.timing(opacityVal, { toValue: 0.5, duration: 0, useNativeDriver: true }),
          ]),
        ])
      );

    const pulse1 = makePulseLoop(pulse1Scale, pulse1Opacity, 0);
    const pulse2 = makePulseLoop(pulse2Scale, pulse2Opacity, 680);

    entrance.start();
    pulse1.start();
    pulse2.start();

    const minTimer = setTimeout(() => {
      setMinDurationDone(true);
    }, 1550);

    return () => {
      clearTimeout(minTimer);
      entrance.stop();
      pulse1.stop();
      pulse2.stop();
    };
  }, [
    footerOpacity,
    logoOpacity,
    logoScale,
    progressTranslateX,
    pulse1Opacity,
    pulse1Scale,
    pulse2Opacity,
    pulse2Scale,
    textOpacity,
    textTranslateY,
  ]);

  // 2. Smooth Exit Transition once both DB is ready & minimum showcase completes
  useEffect(() => {
    if (!isReady || !minDurationDone || exitStartedRef.current) return;
    exitStartedRef.current = true;
    setShowReadyBadge(true);

    // Complete progress bar smoothly, hold Ready state briefly, then cross-fade out
    const exitAnim = Animated.sequence([
      Animated.timing(progressTranslateX, {
        toValue: 0,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(180),
      Animated.parallel([
        Animated.timing(containerOpacity, {
          toValue: 0,
          duration: 340,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(containerScale, {
          toValue: 1.06,
          duration: 340,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]);

    exitAnim.start(({ finished }) => {
      if (finished) {
        onFinish();
      }
    });

    return () => {
      exitAnim.stop();
    };
  }, [containerOpacity, containerScale, isReady, minDurationDone, onFinish, progressTranslateX]);

  return (
    <Animated.View
      style={[
        styles.root,
        {
          opacity: containerOpacity,
          transform: [{ scale: containerScale }],
        },
      ]}
      pointerEvents="auto"
    >
      <StatusBar barStyle="light-content" />

      {/* Subtle Ambient Blue Glow Orbs */}
      <View style={styles.glowOrbPrimary} pointerEvents="none" />
      <View style={styles.glowOrbSecondary} pointerEvents="none" />

      {/* Centerpiece Brand Stack */}
      <View style={styles.centerContent}>
        <View style={styles.logoStage}>
          {/* Expanding Sonar Pulse Rings */}
          <Animated.View
            style={[
              styles.pulseRing,
              {
                opacity: pulse1Opacity,
                transform: [{ scale: pulse1Scale }],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.pulseRing,
              styles.pulseRingSecondary,
              {
                opacity: pulse2Opacity,
                transform: [{ scale: pulse2Scale }],
              },
            ]}
          />

          {/* Frosted Glass Icon Frame + Custom SmartPOS Logo */}
          <Animated.View
            style={[
              styles.logoGlassFrame,
              {
                opacity: logoOpacity,
                transform: [{ scale: logoScale }],
              },
            ]}
          >
            <Image source={LOGO_SOURCE} style={styles.logoImage} resizeMode="cover" />
          </Animated.View>
        </View>

        {/* Wordmark & Tagline */}
        <Animated.View
          style={[
            styles.brandBlock,
            {
              opacity: textOpacity,
              transform: [{ translateY: textTranslateY }],
            },
          ]}
        >
          <View style={styles.wordmarkRow}>
            <Text style={styles.wordmarkSmart}>Smart</Text>
            <Text style={styles.wordmarkPos}>POS</Text>
          </View>
          <Text style={styles.tagline}>Fast · Offline-First Retail POS</Text>

          {/* Slim GPU Progress Bar */}
          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  backgroundColor: showReadyBadge ? '#34D399' : '#38BDF8',
                  transform: [{ translateX: progressTranslateX }],
                },
              ]}
            />
          </View>

          {/* Live Status Pill */}
          <View
            style={[
              styles.statusPill,
              showReadyBadge && styles.statusPillReady,
            ]}
          >
            {showReadyBadge ? (
              <Ionicons name="checkmark-circle" size={14} color="#34D399" />
            ) : (
              <View style={styles.statusDot} />
            )}
            <Text
              style={[
                styles.statusText,
                showReadyBadge && styles.statusTextReady,
              ]}
            >
              {showReadyBadge ? 'Store Ready' : 'Initializing Store Vault…'}
            </Text>
          </View>
        </Animated.View>
      </View>

      {/* Bottom Watermark Footer */}
      <Animated.View style={[styles.footer, { opacity: footerOpacity }]}>
        <Text style={styles.footerBrand}>Powered by TechknowLK</Text>
        <Text style={styles.footerVersion}>v1.0.0 · Secure Local SQLite</Text>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#090D16',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 52,
    paddingHorizontal: 24,
    zIndex: 99999,
    elevation: 50,
    overflow: 'hidden',
  },
  glowOrbPrimary: {
    position: 'absolute',
    width: 340,
    height: 340,
    borderRadius: 170,
    backgroundColor: 'rgba(37, 99, 235, 0.22)',
    top: '22%',
  },
  glowOrbSecondary: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    top: '30%',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  logoStage: {
    width: 140,
    height: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  pulseRing: {
    position: 'absolute',
    width: 108,
    height: 108,
    borderRadius: 34,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.45)',
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  pulseRingSecondary: {
    borderColor: 'rgba(59, 130, 246, 0.35)',
  },
  logoGlassFrame: {
    width: 104,
    height: 104,
    borderRadius: 28,
    padding: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1.5,
    borderColor: 'rgba(147, 197, 253, 0.45)',
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 16,
  },
  logoImage: {
    width: '100%',
    height: '100%',
    borderRadius: 23,
  },
  brandBlock: {
    alignItems: 'center',
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  wordmarkSmart: {
    fontSize: 34,
    fontWeight: '800',
    color: '#F8FAFC',
    letterSpacing: -0.8,
  },
  wordmarkPos: {
    fontSize: 34,
    fontWeight: '800',
    color: '#38BDF8',
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 13,
    fontWeight: '500',
    color: '#94A3B8',
    marginTop: 6,
    letterSpacing: 0.4,
  },
  progressTrack: {
    width: 160,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
    overflow: 'hidden',
    marginTop: 28,
  },
  progressFill: {
    width: 160,
    height: 4,
    borderRadius: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: 'rgba(30, 41, 59, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(51, 65, 85, 0.8)',
  },
  statusPillReady: {
    backgroundColor: 'rgba(16, 185, 129, 0.14)',
    borderColor: 'rgba(52, 211, 153, 0.35)',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#38BDF8',
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#CBD5E1',
    letterSpacing: 0.2,
  },
  statusTextReady: {
    color: '#6EE7B7',
  },
  footer: {
    alignItems: 'center',
    gap: 2,
  },
  footerBrand: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
    letterSpacing: 0.4,
  },
  footerVersion: {
    fontSize: 10.5,
    fontWeight: '500',
    color: '#475569',
  },
});
