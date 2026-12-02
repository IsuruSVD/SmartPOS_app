import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  Platform,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../ThemeContext';

const LOGO_SOURCE = require('../../../assets/logo.png');
const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const PROGRESS_WIDTH = 184;

type BootPhase = 'vault' | 'catalog' | 'ready';

interface SplashScreenProps {
  /** Becomes true once SQLite database and core services are initialized. */
  isReady: boolean;
  /** Called after Portal Bloom exit completes so parent unmounts the splash completely. */
  onFinish: () => void;
}

/**
 * Multi-layer feathered ambient orb with an inner specular highlight dot so the
 * rolling physics is clearly visible during Drop -> Bounce -> Roll, then smoothly
 * softens into a dreamy ambient aura behind the logo.
 */
const SoftOrb: React.FC<{
  tone: 'blue' | 'cyan';
  isDark: boolean;
  highlightOpacity: Animated.Value;
}> = React.memo(({ tone, isDark, highlightOpacity }) => {
  const rgb = tone === 'blue' ? '37, 99, 235' : '6, 182, 212';
  const coreSolid = tone === 'blue' ? '#3B82F6' : '#22D3EE';
  const opacities = isDark
    ? [0.055, 0.09, 0.14, 0.22]
    : [0.045, 0.075, 0.115, 0.18];

  return (
    <View style={styles.orbShell} pointerEvents="none">
      <View style={[styles.orbLayer1, { backgroundColor: `rgba(${rgb}, ${opacities[0]})` }]} />
      <View style={[styles.orbLayer2, { backgroundColor: `rgba(${rgb}, ${opacities[1]})` }]} />
      <View style={[styles.orbLayer3, { backgroundColor: `rgba(${rgb}, ${opacities[2]})` }]} />
      <View style={[styles.orbLayer4, { backgroundColor: `rgba(${rgb}, ${opacities[3]})` }]} />
      {/* Luminous marble core + off-center specular pearl glint (visible while rolling!) */}
      <Animated.View
        style={[
          styles.orbRollingCore,
          { backgroundColor: coreSolid, opacity: highlightOpacity },
        ]}
      >
        <View style={styles.orbSpecularGlint} />
      </Animated.View>
    </View>
  );
});

/**
 * 5-Step Storyboard Splash Screen (~5.8s total):
 * 1. Top-Left (Blue) & Top-Right (Cyan) Soft Glow Orbs drop under gravity,
 *    bounce twice with real squash-and-stretch, roll smoothly into center,
 *    and bloom into a soft ambient aura.
 * 2. SmartPOS Logo springs out of center + Exact Rounded-Square Perimeter Light Line sweep.
 * 3. Staggered Wordmark ("Smart" -> "POS") -> Tagline ("Fast · Offline-First Retail POS") -> Footer.
 * 4. Loading Bar fills smoothly 0% -> 100%, then switches to Emerald "Store Ready" + subtle haptic.
 * 5. Cinematic Portal Bloom exit into Dashboard, then full unmount (0% residual CPU/RAM).
 *
 * Performance: 100% GPU-driven (`useNativeDriver: true`) — locked 60fps, zero heavy physics libs.
 */
export const SplashScreen: React.FC<SplashScreenProps> = ({ isReady, onFinish }) => {
  const { isDark } = useTheme();
  const [phase, setPhase] = useState<BootPhase>('vault');
  const [readyForCompletion, setReadyForCompletion] = useState(false);
  const exitStartedRef = useRef(false);

  // Container & Portal Bloom Exit
  const containerOpacity = useRef(new Animated.Value(1)).current;
  const logoBloomScale = useRef(new Animated.Value(1)).current;
  const logoBloomOpacity = useRef(new Animated.Value(1)).current;
  const contentExitY = useRef(new Animated.Value(0)).current;
  const contentExitOpacity = useRef(new Animated.Value(1)).current;

  // Stage 1: Top-Left & Top-Right Gravity Drop -> Bounce -> Roll Physics Orbs
  const startX = Math.max(SCREEN_WIDTH * 0.42, 145);
  const startY = -Math.min(SCREEN_HEIGHT * 0.42, 330);

  const orbsOpacity = useRef(new Animated.Value(0)).current;
  const orbHighlightOpacity = useRef(new Animated.Value(0.85)).current;

  const orb1X = useRef(new Animated.Value(-startX)).current;
  const orb1Y = useRef(new Animated.Value(startY)).current;
  const orb1ScaleX = useRef(new Animated.Value(0.36)).current;
  const orb1ScaleY = useRef(new Animated.Value(0.42)).current;
  const orb1Rotate = useRef(new Animated.Value(0)).current;

  const orb2X = useRef(new Animated.Value(startX)).current;
  const orb2Y = useRef(new Animated.Value(startY)).current;
  const orb2ScaleX = useRef(new Animated.Value(0.36)).current;
  const orb2ScaleY = useRef(new Animated.Value(0.42)).current;
  const orb2Rotate = useRef(new Animated.Value(0)).current;

  // Post-merge gentle zero-gravity float offsets
  const float1X = useRef(new Animated.Value(0)).current;
  const float1Y = useRef(new Animated.Value(0)).current;
  const float2X = useRef(new Animated.Value(0)).current;
  const float2Y = useRef(new Animated.Value(0)).current;

  // Stage 2: Logo Pop + Exact Rounded-Square Perimeter Light Line + Shimmer
  const logoScale = useRef(new Animated.Value(0.55)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const beamRotate = useRef(new Animated.Value(0)).current;
  const beamOpacity = useRef(new Animated.Value(0)).current;
  const shimmerX = useRef(new Animated.Value(-150)).current;

  // Stage 3: Staggered Brand Typography
  const smartY = useRef(new Animated.Value(22)).current;
  const smartOpacity = useRef(new Animated.Value(0)).current;
  const posY = useRef(new Animated.Value(22)).current;
  const posOpacity = useRef(new Animated.Value(0)).current;
  const posScale = useRef(new Animated.Value(0.84)).current;
  const taglineY = useRef(new Animated.Value(14)).current;
  const taglineOpacity = useRef(new Animated.Value(0)).current;
  const footerOpacity = useRef(new Animated.Value(0)).current;

  // Stage 4: Loading Bar & Status Pill
  const loaderY = useRef(new Animated.Value(14)).current;
  const loaderOpacity = useRef(new Animated.Value(0)).current;
  const progressTranslateX = useRef(new Animated.Value(-PROGRESS_WIDTH)).current;

  useEffect(() => {
    let floatLoop: Animated.CompositeAnimation | null = null;

    // Helper: Gravity Drop -> 2 Elastic Bounces -> Settle on Floor Plane
    const makeGravityBounceY = (yVal: Animated.Value, delayMs: number) =>
      Animated.sequence([
        Animated.delay(delayMs),
        // Drop 1 (quadratic gravity acceleration)
        Animated.timing(yVal, {
          toValue: 34,
          duration: 430,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        // Bounce 1 Up
        Animated.timing(yVal, {
          toValue: -56,
          duration: 230,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        // Drop 2
        Animated.timing(yVal, {
          toValue: 22,
          duration: 200,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        // Bounce 2 Smaller Hop
        Animated.timing(yVal, {
          toValue: -14,
          duration: 130,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        // Final Settle onto Center Plane
        Animated.timing(yVal, {
          toValue: 0,
          duration: 120,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]);

    // Helper: Synchronized Impact Squash-and-Stretch -> Ambient Aura Bloom on Merge
    const makeImpactSquash = (
      sx: Animated.Value,
      sy: Animated.Value,
      delayMs: number
    ) =>
      Animated.sequence([
        Animated.delay(delayMs + 400),
        // Impact 1 Squash
        Animated.parallel([
          Animated.timing(sx, { toValue: 0.52, duration: 65, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(sy, { toValue: 0.27, duration: 65, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]),
        // Rebound 1 Vertical Stretch
        Animated.parallel([
          Animated.timing(sx, { toValue: 0.34, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(sy, { toValue: 0.45, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]),
        Animated.delay(225),
        // Impact 2 Softer Squash
        Animated.parallel([
          Animated.timing(sx, { toValue: 0.46, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(sy, { toValue: 0.33, duration: 60, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]),
        // Settle Sphere while Rolling into Center
        Animated.parallel([
          Animated.timing(sx, { toValue: 0.40, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
          Animated.timing(sy, { toValue: 0.40, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        ]),
        Animated.delay(250),
        // Bloom into Soft Diffused Ambient Aura right as both orbs meet at center!
        Animated.parallel([
          Animated.spring(sx, { toValue: 1, stiffness: 68, damping: 11, useNativeDriver: true }),
          Animated.spring(sy, { toValue: 1, stiffness: 68, damping: 11, useNativeDriver: true }),
        ]),
      ]);

    // Helper: Smooth Inward Roll (X travel + physical angular rotation)
    const makeInwardRoll = (
      xVal: Animated.Value,
      rotVal: Animated.Value,
      targetX: number,
      delayMs: number
    ) =>
      Animated.sequence([
        Animated.delay(delayMs),
        Animated.parallel([
          Animated.timing(xVal, {
            toValue: targetX,
            duration: 1320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(rotVal, {
            toValue: 1,
            duration: 1320,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]);

    // ── STAGE 1: Gravity Drop -> Bounce -> Roll -> Bloom Physics ──
    const orbsPhysics = Animated.parallel([
      Animated.timing(orbsOpacity, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }),
      // Left Blue Orb (drops immediately from Top-Left)
      makeGravityBounceY(orb1Y, 0),
      makeImpactSquash(orb1ScaleX, orb1ScaleY, 0),
      makeInwardRoll(orb1X, orb1Rotate, -18, 0),
      // Right Cyan Orb (tiny 70ms organic stagger from Top-Right for natural realism!)
      makeGravityBounceY(orb2Y, 70),
      makeImpactSquash(orb2ScaleX, orb2ScaleY, 70),
      makeInwardRoll(orb2X, orb2Rotate, 18, 70),
      // Fade solid marble core softly as orbs bloom into dreamy background aura
      Animated.sequence([
        Animated.delay(1300),
        Animated.timing(orbHighlightOpacity, {
          toValue: 0,
          duration: 360,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]);

    // Start gentle zero-gravity float after orbs settle & bloom behind logo
    const floatTimer = setTimeout(() => {
      floatLoop = Animated.loop(
        Animated.sequence([
          Animated.parallel([
            Animated.timing(float1X, { toValue: 10, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float1Y, { toValue: 8, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float2X, { toValue: -10, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float2Y, { toValue: -8, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ]),
          Animated.parallel([
            Animated.timing(float1X, { toValue: 0, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float1Y, { toValue: 0, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float2X, { toValue: 0, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
            Animated.timing(float2Y, { toValue: 0, duration: 1650, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          ]),
        ])
      );
      floatLoop.start();
    }, 1750);

    const catalogPhaseTimer = setTimeout(() => {
      setPhase((prev) => (prev === 'vault' ? 'catalog' : prev));
    }, 4550);

    // ── STRICTLY SEQUENTIAL STAGES 2 -> 3 -> 4 ──
    const storyboard = Animated.sequence([
      // Wait for orbs to drop, bounce, roll into center & trigger aura bloom
      Animated.delay(1360),

      // ── STAGE 2: Logo Pops Out + Exact Rounded-Square Border Light Line Sweep ──
      Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          stiffness: 115,
          damping: 10.5,
          mass: 0.9,
          useNativeDriver: true,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 340,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(beamOpacity, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(beamRotate, {
        toValue: 1,
        duration: 1050,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(shimmerX, {
          toValue: 155,
          duration: 440,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(beamOpacity, {
          toValue: 0.35,
          duration: 360,
          useNativeDriver: true,
        }),
      ]),

      // ── STAGE 3: Staggered "Smart" -> "POS" -> Tagline & Footer ──
      Animated.parallel([
        Animated.timing(smartY, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(smartOpacity, { toValue: 1, duration: 280, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(posY, { toValue: 0, duration: 300, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(posOpacity, { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.spring(posScale, { toValue: 1, stiffness: 130, damping: 10, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(taglineY, { toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(taglineOpacity, { toValue: 1, duration: 320, useNativeDriver: true }),
        Animated.timing(footerOpacity, { toValue: 1, duration: 380, useNativeDriver: true }),
      ]),

      // ── STAGE 4: Loading Bar & Status Pill appear, then fill smoothly 0% -> 92% ──
      Animated.delay(100),
      Animated.parallel([
        Animated.timing(loaderY, { toValue: 0, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(loaderOpacity, { toValue: 1, duration: 260, useNativeDriver: true }),
      ]),
      Animated.timing(progressTranslateX, {
        toValue: -Math.round(PROGRESS_WIDTH * 0.44),
        duration: 540,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(progressTranslateX, {
        toValue: -Math.round(PROGRESS_WIDTH * 0.08),
        duration: 580,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    orbsPhysics.start();
    storyboard.start(({ finished }) => {
      if (finished) {
        setReadyForCompletion(true);
      }
    });

    return () => {
      clearTimeout(floatTimer);
      clearTimeout(catalogPhaseTimer);
      orbsPhysics.stop();
      storyboard.stop();
      if (floatLoop) floatLoop.stop();
    };
  }, [
    beamOpacity,
    beamRotate,
    float1X,
    float1Y,
    float2X,
    float2Y,
    footerOpacity,
    loaderOpacity,
    loaderY,
    logoOpacity,
    logoScale,
    orb1Rotate,
    orb1ScaleX,
    orb1ScaleY,
    orb1X,
    orb1Y,
    orb2Rotate,
    orb2ScaleX,
    orb2ScaleY,
    orb2X,
    orb2Y,
    orbHighlightOpacity,
    orbsOpacity,
    posOpacity,
    posScale,
    posY,
    progressTranslateX,
    shimmerX,
    smartOpacity,
    smartY,
    taglineOpacity,
    taglineY,
  ]);

  // ── STAGE 5: Reach 100% -> Emerald "Store Ready" -> Portal Bloom Exit (~5.8s total) ──
  useEffect(() => {
    if (!isReady || !readyForCompletion || exitStartedRef.current) return;
    exitStartedRef.current = true;

    const finishBar = Animated.timing(progressTranslateX, {
      toValue: 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    let exitAnim: Animated.CompositeAnimation | null = null;

    finishBar.start(({ finished }) => {
      if (!finished) return;

      setPhase('ready');
      if (Platform.OS !== 'web') {
        try {
          Vibration.vibrate(15);
        } catch {
          // Safe fallback if vibration hardware unavailable
        }
      }

      exitAnim = Animated.sequence([
        Animated.delay(300),
        Animated.parallel([
          Animated.timing(contentExitY, {
            toValue: 22,
            duration: 280,
            easing: Easing.in(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(contentExitOpacity, {
            toValue: 0,
            duration: 240,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(logoBloomScale, {
            toValue: 1.22,
            duration: 380,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(logoBloomOpacity, {
            toValue: 0,
            duration: 340,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(containerOpacity, {
            toValue: 0,
            duration: 380,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
      ]);

      exitAnim.start(({ finished: exitDone }) => {
        if (exitDone) {
          onFinish();
        }
      });
    });

    return () => {
      finishBar.stop();
      if (exitAnim) exitAnim.stop();
    };
  }, [
    containerOpacity,
    contentExitOpacity,
    contentExitY,
    isReady,
    logoBloomOpacity,
    logoBloomScale,
    onFinish,
    progressTranslateX,
    readyForCompletion,
  ]);

  const orb1Spin = orb1Rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '420deg'],
  });
  const orb2Spin = orb2Rotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '-420deg'],
  });
  const beamAngle = beamRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const isPhaseReady = phase === 'ready';
  const statusLabel =
    phase === 'ready'
      ? 'Store Ready'
      : phase === 'catalog'
      ? 'Loading Store Data…'
      : 'Initializing Store Vault…';

  // Light & Dark Theme Adaptive Palette
  const palette = isDark
    ? {
        bg: '#090D16',
        smartText: '#F8FAFC',
        posText: '#38BDF8',
        tagline: '#94A3B8',
        trackBg: 'rgba(148, 163, 184, 0.18)',
        barColor: isPhaseReady ? '#34D399' : '#38BDF8',
        pillBg: isPhaseReady ? 'rgba(16, 185, 129, 0.16)' : 'rgba(30, 41, 59, 0.85)',
        pillBorder: isPhaseReady ? 'rgba(52, 211, 153, 0.48)' : 'rgba(51, 65, 85, 0.9)',
        pillText: isPhaseReady ? '#6EE7B7' : '#CBD5E1',
        dotColor: '#38BDF8',
        readyIcon: '#34D399',
        shellBg: isPhaseReady ? '#34D399' : 'rgba(148, 163, 184, 0.18)',
        beamHead: '#38BDF8',
        beamTail: 'rgba(59, 130, 246, 0.55)',
        footerBrand: '#94A3B8',
        footerVersion: '#475569',
      }
    : {
        bg: '#FFFFFF',
        smartText: '#0F172A',
        posText: '#2563EB',
        tagline: '#64748B',
        trackBg: '#E2E8F0',
        barColor: isPhaseReady ? '#10B981' : '#2563EB',
        pillBg: isPhaseReady ? '#ECFDF5' : '#F1F5F9',
        pillBorder: isPhaseReady ? '#A7F3D0' : '#E2E8F0',
        pillText: isPhaseReady ? '#059669' : '#475569',
        dotColor: '#2563EB',
        readyIcon: '#059669',
        shellBg: isPhaseReady ? '#10B981' : '#DBEAFE',
        beamHead: '#2563EB',
        beamTail: 'rgba(56, 189, 248, 0.65)',
        footerBrand: '#475569',
        footerVersion: '#94A3B8',
      };

  return (
    <Animated.View
      style={[
        styles.root,
        {
          backgroundColor: palette.bg,
          opacity: containerOpacity,
        },
      ]}
      pointerEvents="auto"
    >
      {/* Centerpiece Stage */}
      <View style={styles.centerContent}>
        {/* Stage 1: Top-Left & Top-Right Gravity Drop -> Bounce -> Roll Orbs */}
        <Animated.View style={[styles.orbsStage, { opacity: orbsOpacity }]} pointerEvents="none">
          <Animated.View
            style={[
              styles.orbAnchor,
              {
                transform: [
                  { translateX: Animated.add(orb1X, float1X) },
                  { translateY: Animated.add(orb1Y, float1Y) },
                  { scaleX: orb1ScaleX },
                  { scaleY: orb1ScaleY },
                  { rotate: orb1Spin },
                ],
              },
            ]}
          >
            <SoftOrb tone="blue" isDark={isDark} highlightOpacity={orbHighlightOpacity} />
          </Animated.View>

          <Animated.View
            style={[
              styles.orbAnchor,
              {
                transform: [
                  { translateX: Animated.add(orb2X, float2X) },
                  { translateY: Animated.add(orb2Y, float2Y) },
                  { scaleX: orb2ScaleX },
                  { scaleY: orb2ScaleY },
                  { rotate: orb2Spin },
                ],
              },
            ]}
          >
            <SoftOrb tone="cyan" isDark={isDark} highlightOpacity={orbHighlightOpacity} />
          </Animated.View>
        </Animated.View>

        {/* Stage 2: Rounded-Square Logo with Exact Perimeter Light Line */}
        <Animated.View
          style={[
            styles.logoStage,
            {
              opacity: Animated.multiply(logoOpacity, logoBloomOpacity),
              transform: [{ scale: Animated.multiply(logoScale, logoBloomScale) }],
            },
          ]}
        >
          <View
            style={[
              styles.logoOuterShell,
              {
                backgroundColor: palette.shellBg,
                shadowColor: isPhaseReady ? '#10B981' : '#2563EB',
              },
            ]}
          >
            {/* Rotating Light Comet clipped strictly to the 3.5px rounded-square border */}
            {!isPhaseReady && (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.perimeterBeamRotator,
                  {
                    opacity: beamOpacity,
                    transform: [{ rotate: beamAngle }],
                  },
                ]}
              >
                <View style={[styles.beamHeadWedge, { backgroundColor: palette.beamHead }]} />
                <View style={[styles.beamTailWedge, { backgroundColor: palette.beamTail }]} />
              </Animated.View>
            )}

            {/* Inner Opaque Rounded-Square Logo Tile */}
            <View style={styles.logoInnerMask}>
              <Image source={LOGO_SOURCE} style={styles.logoImage} resizeMode="cover" />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.shimmerBeam,
                  {
                    transform: [{ translateX: shimmerX }, { rotate: '28deg' }],
                  },
                ]}
              />
            </View>
          </View>
        </Animated.View>

        {/* Stage 3 & Stage 4: Staggered Brand Typography & Sequential Loading Bar */}
        <Animated.View
          style={[
            styles.brandBlock,
            {
              opacity: contentExitOpacity,
              transform: [{ translateY: contentExitY }],
            },
          ]}
        >
          <View style={styles.wordmarkRow}>
            <Animated.Text
              style={[
                styles.wordmarkSmart,
                {
                  color: palette.smartText,
                  opacity: smartOpacity,
                  transform: [{ translateY: smartY }],
                },
              ]}
            >
              Smart
            </Animated.Text>
            <Animated.Text
              style={[
                styles.wordmarkPos,
                {
                  color: palette.posText,
                  opacity: posOpacity,
                  transform: [{ translateY: posY }, { scale: posScale }],
                },
              ]}
            >
              POS
            </Animated.Text>
          </View>

          <Animated.Text
            style={[
              styles.tagline,
              {
                color: palette.tagline,
                opacity: taglineOpacity,
                transform: [{ translateY: taglineY }],
              },
            ]}
          >
            Fast · Offline-First Retail POS
          </Animated.Text>

          {/* Stage 4: Loading Bar & Live Status Pill */}
          <Animated.View
            style={[
              styles.loaderBlock,
              {
                opacity: loaderOpacity,
                transform: [{ translateY: loaderY }],
              },
            ]}
          >
            <View style={[styles.progressTrack, { backgroundColor: palette.trackBg }]}>
              <Animated.View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: palette.barColor,
                    transform: [{ translateX: progressTranslateX }],
                  },
                ]}
              />
            </View>

            <View
              style={[
                styles.statusPill,
                {
                  backgroundColor: palette.pillBg,
                  borderColor: palette.pillBorder,
                },
              ]}
            >
              {isPhaseReady ? (
                <Ionicons name="checkmark-circle" size={14} color={palette.readyIcon} />
              ) : (
                <View style={[styles.statusDot, { backgroundColor: palette.dotColor }]} />
              )}
              <Text style={[styles.statusText, { color: palette.pillText }]}>
                {statusLabel}
              </Text>
            </View>
          </Animated.View>
        </Animated.View>
      </View>

      {/* Bottom Watermark Footer */}
      <Animated.View
        style={[
          styles.footer,
          {
            opacity: Animated.multiply(footerOpacity, contentExitOpacity),
            transform: [{ translateY: contentExitY }],
          },
        ]}
      >
        <Text style={[styles.footerBrand, { color: palette.footerBrand }]}>Powered by TechknowLK</Text>
        <Text style={[styles.footerVersion, { color: palette.footerVersion }]}>v1.0.0 · Secure Local SQLite</Text>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 52,
    paddingHorizontal: 24,
    zIndex: 99999,
    elevation: 50,
    overflow: 'hidden',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },

  // Feathered Ambient Glow Orbs + Rolling Marble Specular Core
  orbsStage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbAnchor: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbShell: {
    width: 300,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orbLayer1: {
    position: 'absolute',
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  orbLayer2: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
  },
  orbLayer3: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: 75,
  },
  orbLayer4: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  orbRollingCore: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    paddingTop: 12,
    paddingLeft: 14,
  },
  orbSpecularGlint: {
    width: 20,
    height: 12,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    transform: [{ rotate: '-28deg' }],
  },

  // Logo Tile with Exact Rounded-Square Perimeter Light Trace
  logoStage: {
    width: 124,
    height: 124,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 26,
  },
  logoOuterShell: {
    width: 114,
    height: 114,
    borderRadius: 30,
    padding: 3.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 22,
    elevation: 14,
  },
  perimeterBeamRotator: {
    position: 'absolute',
    width: 196,
    height: 196,
    alignItems: 'center',
    justifyContent: 'center',
  },
  beamHeadWedge: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 98,
    height: 98,
  },
  beamTailWedge: {
    position: 'absolute',
    top: 0,
    left: 26,
    width: 72,
    height: 98,
  },
  logoInnerMask: {
    width: '100%',
    height: '100%',
    borderRadius: 26.5,
    overflow: 'hidden',
    backgroundColor: '#2563EB',
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  shimmerBeam: {
    position: 'absolute',
    top: -36,
    left: 28,
    width: 34,
    height: 175,
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
  },

  // Brand Typography & Sequential Loader
  brandBlock: {
    alignItems: 'center',
  },
  wordmarkRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  wordmarkSmart: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -0.8,
  },
  wordmarkPos: {
    fontSize: 36,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  tagline: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 6,
    letterSpacing: 0.35,
  },
  loaderBlock: {
    alignItems: 'center',
    marginTop: 28,
  },
  progressTrack: {
    width: PROGRESS_WIDTH,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    width: PROGRESS_WIDTH,
    height: 4,
    borderRadius: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 14,
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.2,
  },

  // Footer
  footer: {
    alignItems: 'center',
    gap: 2,
  },
  footerBrand: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  footerVersion: {
    fontSize: 10.5,
    fontWeight: '500',
  },
});
