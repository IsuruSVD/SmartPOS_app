import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '../ThemeContext';
import type {
  WeeklySalesAnalytics,
  CategoryBreakdownAnalytics,
  TopProductAnalytics,
} from '../../db/services/ReportingService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const CARD_WIDTH = Math.min(SCREEN_WIDTH - 44, 380);
const CARD_HEIGHT = 184;

const compactMoney = (cents: number) => {
  const lkr = cents / 100;
  if (lkr >= 1000000) return `LKR ${(lkr / 1000000).toFixed(1)}M`;
  if (lkr >= 1000) return `LKR ${(lkr / 1000).toFixed(1)}K`;
  return `LKR ${lkr.toFixed(0)}`;
};

interface Props {
  weekly: WeeklySalesAnalytics | null;
  categories: CategoryBreakdownAnalytics | null;
  topProducts: TopProductAnalytics[];
  loading?: boolean;
}

export function SalesAnalyticsCarousel({ weekly, categories, topProducts, loading }: Props) {
  const { colors, isDark } = useTheme();

  // Active front card: 0 = Weekly Trend, 1 = Category Breakdown, 2 = Top Best Sellers
  const [activeIndex, setActiveIndex] = useState(0);

  // Gesture Pan for swipe physics
  const pan = useRef(new Animated.ValueXY()).current;

  // Chart spring animation for bars / rings
  const chartAnim = useRef(new Animated.Value(0)).current;

  const triggerChartAnim = () => {
    chartAnim.setValue(0);
    Animated.spring(chartAnim, {
      toValue: 1,
      tension: 45,
      friction: 7,
      useNativeDriver: false,
    }).start();
  };

  useEffect(() => {
    triggerChartAnim();
  }, [activeIndex, weekly, categories, topProducts]);

  // Cycle to next or previous card with smooth slide animation
  const cycleCard = (direction: 'next' | 'prev' = 'next') => {
    const toX = direction === 'next' ? -SCREEN_WIDTH : SCREEN_WIDTH;
    Animated.timing(pan, {
      toValue: { x: toX, y: 0 },
      duration: 200,
      useNativeDriver: false,
    }).start(() => {
      pan.setValue({ x: 0, y: 0 });
      setActiveIndex((prev) =>
        direction === 'next' ? (prev + 1) % 3 : (prev - 1 + 3) % 3
      );
    });
  };

  // Jump directly to card index (from stepper dashes)
  const jumpToCard = (targetIndex: number) => {
    if (targetIndex === activeIndex) return;
    const toX = targetIndex > activeIndex ? -SCREEN_WIDTH : SCREEN_WIDTH;
    Animated.timing(pan, {
      toValue: { x: toX, y: 0 },
      duration: 180,
      useNativeDriver: false,
    }).start(() => {
      pan.setValue({ x: 0, y: 0 });
      setActiveIndex(targetIndex);
    });
  };

  // PanResponder to handle smooth card swiping
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          // Only capture horizontal swipes; allow vertical page scroll
          return Math.abs(gestureState.dx) > 15 && Math.abs(gestureState.dx) > Math.abs(gestureState.dy);
        },
        onPanResponderMove: Animated.event([null, { dx: pan.x }], {
          useNativeDriver: false,
        }),
        onPanResponderRelease: (_, gestureState) => {
          if (gestureState.dx < -70 || gestureState.vx < -0.5) {
            // Swiped Left -> Next Card
            cycleCard('next');
          } else if (gestureState.dx > 70 || gestureState.vx > 0.5) {
            // Swiped Right -> Previous Card
            cycleCard('prev');
          } else {
            // Small drag -> Spring back to center
            Animated.spring(pan, {
              toValue: { x: 0, y: 0 },
              friction: 6,
              useNativeDriver: false,
            }).start();
          }
        },
      }),
    [activeIndex]
  );

  // Max daily sales for weekly trend bar chart
  const maxDailyCents =
    weekly && weekly.dailyTrend.length > 0
      ? Math.max(...weekly.dailyTrend.map((d) => d.totalCents), 10000)
      : 10000;

  // Front card dynamic drag rotation
  const frontRotate = pan.x.interpolate({
    inputRange: [-200, 0, 200],
    outputRange: ['-12deg', '0deg', '12deg'],
    extrapolate: 'clamp',
  });

  // Front card dynamic drag scale
  const frontScale = pan.x.interpolate({
    inputRange: [-200, 0, 200],
    outputRange: [0.94, 1, 0.94],
    extrapolate: 'clamp',
  });

  // Middle card dynamic response as user drags front card
  const middleScale = pan.x.interpolate({
    inputRange: [-200, 0, 200],
    outputRange: [1, 0.94, 1],
    extrapolate: 'clamp',
  });
  const middleRotate = pan.x.interpolate({
    inputRange: [-200, 0, 200],
    outputRange: ['0deg', '-3.5deg', '0deg'],
    extrapolate: 'clamp',
  });

  // Card Metadata for Stepper labels (Dark-mode brightened accents for crisp contrast)
  const cardMeta = [
    { label: 'Weekly Performance', color: isDark ? '#60A5FA' : '#2563EB', icon: 'trending-up' as const },
    { label: 'Category Breakdown', color: isDark ? '#2DD4BF' : '#0D9488', icon: 'pie-chart' as const },
    { label: 'Top Best Sellers', color: isDark ? '#818CF8' : '#4F46E5', icon: 'trophy' as const },
  ];

  // ── Render Individual Card Contents ──
  const renderCardContent = (cardId: number) => {
    if (cardId === 0) {
      // ── CARD 0: Weekly Performance ──
      const targetPct = weekly?.targetAchievementPct ?? 16;
      const growth = weekly?.growthPct ?? 0;
      const isGrowthPos = growth >= 0;

      return (
        <View style={[styles.card, styles.heroCard, { backgroundColor: isDark ? '#1D4ED8' : '#2563EB' }]}>
          <View style={styles.heroGlowAccent} />

          {/* Top Row: Metric & Circular Progress Ring */}
          <View style={styles.cardHeaderRow}>
            <View style={styles.heroTextCol}>
              <View style={styles.heroBadge}>
                <Ionicons name="trending-up" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.heroBadgeText}>Weekly Performance</Text>
              </View>
              <Text style={styles.heroMainValue}>
                {compactMoney(weekly?.thisWeekTotalCents ?? 0)}
              </Text>
              <View style={styles.heroSubRow}>
                <View style={[styles.growthChip, { backgroundColor: isGrowthPos ? 'rgba(16, 185, 129, 0.25)' : 'rgba(239, 68, 68, 0.25)' }]}>
                  <Ionicons
                    name={isGrowthPos ? 'arrow-up' : 'arrow-down'}
                    size={11}
                    color={isGrowthPos ? '#6EE7B7' : '#FCA5A5'}
                  />
                  <Text style={[styles.growthChipText, { color: isGrowthPos ? '#A7F3D0' : '#FECACA' }]}>
                    {Math.abs(growth)}% vs last wk
                  </Text>
                </View>
              </View>
            </View>

            {/* Circular Progress Ring */}
            <View style={styles.ringContainer}>
              <View style={styles.ringTrack}>
                <Animated.View
                  style={[
                    styles.ringFillArc,
                    {
                      transform: [
                        {
                          rotate: chartAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: ['0deg', `${Math.min(360, (targetPct / 100) * 360)}deg`],
                          }),
                        },
                      ],
                    },
                  ]}
                />
                <View style={styles.ringInner}>
                  <Text style={styles.ringText}>{targetPct}%</Text>
                  <Text style={styles.ringSubtext}>Goal</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Bottom Row: 7-Day Animated Bar Chart */}
          <View style={styles.barChartContainer}>
            <View style={styles.barChartRow}>
              {(weekly?.dailyTrend ?? [
                { day: 'Sun', totalCents: 0, isToday: false },
                { day: 'Mon', totalCents: 0, isToday: false },
                { day: 'Tue', totalCents: 0, isToday: false },
                { day: 'Wed', totalCents: 0, isToday: false },
                { day: 'Thu', totalCents: 0, isToday: false },
                { day: 'Fri', totalCents: 0, isToday: false },
                { day: 'Sat', totalCents: 0, isToday: true },
              ]).map((item, idx) => {
                const barHeightRatio = Math.max(0.12, item.totalCents / maxDailyCents);
                const animHeight = chartAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [6, Math.max(8, barHeightRatio * 44)],
                });

                return (
                  <View key={`${item.day}-${idx}`} style={styles.barCol}>
                    <View style={styles.barTrack}>
                      <Animated.View
                        style={[
                          styles.barPill,
                          {
                            height: animHeight,
                            backgroundColor: item.isToday
                              ? '#F59E0B'
                              : item.totalCents > 0
                              ? 'rgba(255, 255, 255, 0.95)'
                              : 'rgba(255, 255, 255, 0.25)',
                          },
                        ]}
                      />
                    </View>
                    <Text
                      style={[
                        styles.barDayLabel,
                        item.isToday && { color: '#FCD34D', fontWeight: '800' },
                      ]}
                    >
                      {item.day}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      );
    }

    if (cardId === 1) {
      // ── CARD 1: Category Breakdown ──
      const neonPalette = ['#34D399', '#FBBF24', '#38BDF8', '#F472B6'];
      const cats =
        categories?.categories && categories.categories.length > 0
          ? categories.categories.slice(0, 3).map((c, idx) => ({
              ...c,
              displayColor: neonPalette[idx % neonPalette.length],
            }))
          : [
              { id: '1', name: 'Dairy & Chilled', displayColor: '#34D399', totalCents: 0, percentage: 65 },
              { id: '2', name: 'Beverages', displayColor: '#FBBF24', totalCents: 0, percentage: 20 },
              { id: '3', name: 'Bakery & Breakfast', displayColor: '#38BDF8', totalCents: 0, percentage: 15 },
            ];

      const totalCategoryCents = categories?.totalCents ?? 0;
      const catCount = categories?.categoryCount || cats.length;

      return (
        <View style={[styles.card, styles.heroCard, { backgroundColor: isDark ? '#0F766E' : '#0D9488' }]}>
          <View style={styles.heroGlowAccent} />

          {/* Header */}
          <View style={styles.cardHeaderRow}>
            <View>
              <Text style={styles.heroWhiteTitle}>Category Breakdown</Text>
              <Text style={styles.heroWhiteSub}>Sales by department</Text>
            </View>
            <View style={styles.heroBadgeRight}>
              <Ionicons name="pie-chart" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
              <Text style={styles.heroBadgeRightText}>{catCount} categories</Text>
            </View>
          </View>

          {/* Donut Summary & Progress Bars Row */}
          <View style={styles.categoryMainRow}>
            {/* Donut Visual */}
            <View style={styles.donutContainer}>
              <Animated.View
                style={[
                  styles.donutRing,
                  {
                    borderColor: cats[0]?.displayColor || '#34D399',
                    transform: [
                      {
                        rotate: chartAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['-60deg', '0deg'],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View style={[styles.donutRingAccent, { borderColor: cats[1]?.displayColor || '#FBBF24' }]} />
                <View style={[styles.donutHole, { backgroundColor: isDark ? '#115E59' : '#0F766E' }]}>
                  <Text style={styles.donutValueWhite}>
                    {compactMoney(totalCategoryCents)}
                  </Text>
                  <Text style={styles.donutSubWhite}>
                    in {catCount} cats
                  </Text>
                </View>
              </Animated.View>
            </View>

            {/* Category Progress Bars */}
            <View style={styles.categoryBarsCol}>
              {cats.map((cat, idx) => {
                const animWidth = chartAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', `${Math.max(8, cat.percentage)}%`],
                });

                return (
                  <View key={cat.id || idx} style={styles.catBarItem}>
                    <View style={styles.catMetaRow}>
                      <Text style={[styles.catPctText, { color: cat.displayColor }]}>
                        {cat.percentage}%
                      </Text>
                      <Text style={styles.catNameWhite} numberOfLines={1}>
                        {cat.name}
                      </Text>
                      <Text style={styles.catAmountWhite}>
                        {compactMoney(cat.totalCents)}
                      </Text>
                    </View>

                    {/* Progress Track */}
                    <View style={styles.catTrackGlass}>
                      <Animated.View
                        style={[
                          styles.catFill,
                          {
                            width: animWidth,
                            backgroundColor: cat.displayColor,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      );
    }

    // ── CARD 2: Top Best Sellers (Matching Card 1 Layout) ──
    const top3 = topProducts.length > 0 ? topProducts.slice(0, 3) : [];
    const medalColors = ['#F59E0B', '#38BDF8', '#FB923C'];

    const totalTopRevenue = top3.reduce((sum, p) => sum + p.revenueCents, 0);

    return (
      <View style={[styles.card, styles.heroCard, { backgroundColor: isDark ? '#4338CA' : '#4F46E5' }]}>
        <View style={styles.heroGlowAccent} />

        {/* Header */}
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.heroWhiteTitle}>Top Best Sellers</Text>
            <Text style={styles.heroWhiteSub}>Volume leaders</Text>
          </View>
          <View style={styles.heroBadgeRight}>
            <Ionicons name="trophy" size={13} color="#FBBF24" style={{ marginRight: 4 }} />
            <Text style={styles.heroBadgeRightText}>Top 3</Text>
          </View>
        </View>

        {top3.length === 0 ? (
          <View style={styles.emptyLeaderboard}>
            <Ionicons name="trophy-outline" size={26} color="rgba(255, 255, 255, 0.6)" />
            <Text style={styles.emptyLeaderboardWhite}>
              Complete sales to view top performing items
            </Text>
          </View>
        ) : (
          <View style={styles.categoryMainRow}>
            {/* Donut Visual */}
            <View style={styles.donutContainer}>
              <Animated.View
                style={[
                  styles.donutRing,
                  {
                    borderColor: medalColors[0],
                    transform: [
                      {
                        rotate: chartAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: ['-60deg', '0deg'],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <View style={[styles.donutRingAccent, { borderColor: medalColors[1] }]} />
                <View style={[styles.donutHole, { backgroundColor: isDark ? '#3730A3' : '#4338CA' }]}>
                  <Text style={styles.donutValueWhite}>
                    {compactMoney(totalTopRevenue)}
                  </Text>
                  <Text style={styles.donutSubWhite}>
                    in Top 3
                  </Text>
                </View>
              </Animated.View>
            </View>

            {/* Top 3 Product Progress Bars */}
            <View style={styles.categoryBarsCol}>
              {top3.map((prod, idx) => {
                const color = medalColors[idx] || medalColors[0];
                const rankLabel = `#${idx + 1}`;
                const qtyFormatted = (prod.quantityMilli / 1000).toFixed(0);
                const animWidth = chartAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', `${Math.max(10, prod.percentage)}%`],
                });

                return (
                  <View key={prod.productId || idx} style={styles.catBarItem}>
                    <View style={styles.catMetaRow}>
                      <Text style={[styles.catPctText, { color }]}>
                        {rankLabel}
                      </Text>
                      <Text style={styles.catNameWhite} numberOfLines={1}>
                        {prod.name}
                      </Text>
                      <Text style={styles.catAmountWhite}>
                        {qtyFormatted} {prod.unit}
                      </Text>
                    </View>

                    {/* Progress Track */}
                    <View style={styles.catTrackGlass}>
                      <Animated.View
                        style={[
                          styles.catFill,
                          {
                            width: animWidth,
                            backgroundColor: color,
                          },
                        ]}
                      />
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </View>
    );
  };

  // Stack Order: Back Card first, Middle Card second, Active Front Card last (so front is on top)
  const stackOrder = [
    (activeIndex + 2) % 3, // Back Card (relativeIndex = 2)
    (activeIndex + 1) % 3, // Middle Card (relativeIndex = 1)
    activeIndex,           // Front Card (relativeIndex = 0)
  ];

  return (
    <View style={styles.container}>
      {/* ── Segmented Dash Stepper Header (Inspired by reference image) ── */}
      <View style={styles.stepperContainer}>
        {/* Left: Dash Stepper */}
        <View style={styles.dashRow}>
          {[0, 1, 2].map((idx) => {
            const isCurrent = idx === activeIndex;
            return (
              <TouchableOpacity
                key={`dash-${idx}`}
                onPress={() => jumpToCard(idx)}
                activeOpacity={0.7}
                style={[
                  styles.dashSegment,
                  {
                    backgroundColor: isCurrent ? cardMeta[idx].color : isDark ? '#334155' : '#CBD5E1',
                    width: isCurrent ? 28 : 18,
                  },
                ]}
              />
            );
          })}
        </View>

        {/* Center: Card Counter Tag */}
        <View style={styles.deckTagRow}>
          <Text style={[styles.deckStepText, { color: colors.textSecondary }]}>
            0{activeIndex + 1} / 03 ·{' '}
          </Text>
          <Text style={[styles.deckStepActiveText, { color: cardMeta[activeIndex].color }]}>
            {cardMeta[activeIndex].label}
          </Text>
        </View>

        {/* Right: Quick Shuffle Button */}
        <TouchableOpacity
          onPress={() => cycleCard('next')}
          activeOpacity={0.6}
          style={[
            styles.shuffleBtn,
            {
              backgroundColor: isDark ? colors.surface : colors.backgroundSecondary,
              borderWidth: isDark ? 1 : 0,
              borderColor: colors.border,
            },
          ]}
          accessibilityLabel="Shuffle to next card"
        >
          <Ionicons name="swap-horizontal" size={14} color={colors.accent} />
          <Text style={[styles.shuffleText, { color: colors.accent }]}>Next</Text>
        </TouchableOpacity>
      </View>

      {/* ── 3D Stacked Deck of Cards ── */}
      <View style={styles.deckStackWrapper}>
        {stackOrder.map((cardId) => {
          const relativePos = (cardId - activeIndex + 3) % 3;

          if (relativePos === 0) {
            // ── FRONT CARD (Interactive with PanResponder & Tap) ──
            return (
              <Animated.View
                key={`card-${cardId}`}
                style={[
                  styles.cardAbsolute,
                  {
                    zIndex: 3,
                    transform: [
                      { translateX: pan.x },
                      { rotate: frontRotate },
                      { scale: frontScale },
                    ],
                  },
                ]}
                {...panResponder.panHandlers}
              >
                <TouchableOpacity
                  activeOpacity={0.96}
                  onPress={() => cycleCard('next')}
                >
                  {renderCardContent(cardId)}
                </TouchableOpacity>
              </Animated.View>
            );
          }

          if (relativePos === 1) {
            // ── MIDDLE CARD (Tilted Left Peeking, -3.5°) ──
            return (
              <Animated.View
                key={`card-${cardId}`}
                style={[
                  styles.cardAbsolute,
                  {
                    zIndex: 2,
                    transform: [
                      { translateY: 7 },
                      { translateX: -4 },
                      { rotate: middleRotate },
                      { scale: middleScale },
                    ],
                  },
                ]}
              >
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => jumpToCard(cardId)}
                >
                  {renderCardContent(cardId)}
                </TouchableOpacity>
              </Animated.View>
            );
          }

          // ── BACK CARD (Tilted Right Peeking, +4°) ──
          return (
            <Animated.View
              key={`card-${cardId}`}
              style={[
                styles.cardAbsolute,
                {
                  zIndex: 1,
                  transform: [
                    { translateY: 14 },
                    { translateX: 6 },
                    { rotate: '4deg' },
                    { scale: 0.88 },
                  ],
                },
              ]}
            >
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => jumpToCard(cardId)}
              >
                {renderCardContent(cardId)}
              </TouchableOpacity>
            </Animated.View>
          );
        })}
      </View>

      {/* ── Micro-hint footer ── */}
      <View style={styles.hintFooter}>
        <Ionicons name="hand-left-outline" size={11} color={colors.textMuted} style={{ marginRight: 4 }} />
        <Text style={[styles.hintText, { color: colors.textMuted }]}>
          Swipe card or tap to shuffle deck
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginVertical: 4,
    paddingHorizontal: 20,
  },
  // Segmented Stepper Bar
  stepperContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  dashRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dashSegment: {
    height: 3.5,
    borderRadius: 2,
  },
  deckTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  deckStepText: {
    fontSize: 10,
    fontWeight: '600',
  },
  deckStepActiveText: {
    fontSize: 10,
    fontWeight: '800',
  },
  shuffleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    gap: 3,
  },
  shuffleText: {
    fontSize: 10,
    fontWeight: '700',
  },

  // 3D Deck Stack Container
  deckStackWrapper: {
    width: '100%',
    height: 204, // Ample height for tilted edges
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
  },
  cardAbsolute: {
    position: 'absolute',
    top: 4,
    width: CARD_WIDTH,
  },
  card: {
    borderRadius: 22,
    borderWidth: 0,
    padding: 16,
    height: CARD_HEIGHT,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 8,
    overflow: 'hidden',
  },
  heroCard: {
    borderWidth: 0,
  },
  heroGlowAccent: {
    position: 'absolute',
    top: -40,
    right: -40,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  heroTextCol: {
    flex: 1,
    paddingRight: 10,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  heroBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  heroMainValue: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  heroSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  growthChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  growthChipText: {
    fontSize: 10,
    fontWeight: '700',
    marginLeft: 3,
  },
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringTrack: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 5,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  ringFillArc: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 5,
    borderTopColor: '#FFFFFF',
    borderRightColor: '#FFFFFF',
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
  },
  ringInner: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
  },
  ringSubtext: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 8,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  barChartContainer: {
    marginTop: 10,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.15)',
  },
  barChartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 50,
  },
  barCol: {
    alignItems: 'center',
    flex: 1,
  },
  barTrack: {
    height: 40,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barPill: {
    width: 10,
    borderRadius: 5,
  },
  barDayLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 9,
    fontWeight: '600',
    marginTop: 3,
  },

  // Shared White Header styles
  heroWhiteTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  heroWhiteSub: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  heroBadgeRight: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  heroBadgeRightText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },

  // Donut & Progress Bars Two-Column Row
  categoryMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
  },
  donutContainer: {
    marginRight: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 7,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  donutRingAccent: {
    position: 'absolute',
    top: -7,
    left: -7,
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 7,
    borderTopColor: 'transparent',
    borderRightColor: 'transparent',
    borderLeftColor: 'transparent',
  },
  donutHole: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 2,
  },
  donutValueWhite: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    textAlign: 'center',
  },
  donutSubWhite: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 8,
    fontWeight: '600',
    textAlign: 'center',
  },
  categoryBarsCol: {
    flex: 1,
    justifyContent: 'center',
  },
  catBarItem: {
    marginBottom: 7,
  },
  catMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  catPctText: {
    fontSize: 11,
    fontWeight: '800',
    width: 26,
  },
  catNameWhite: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '600',
    flex: 1,
    marginRight: 4,
  },
  catAmountWhite: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 10,
    fontWeight: '700',
  },
  catTrackGlass: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    overflow: 'hidden',
  },
  catFill: {
    height: '100%',
    borderRadius: 3,
  },

  emptyLeaderboard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
  },
  emptyLeaderboardWhite: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 11,
    marginTop: 6,
    textAlign: 'center',
  },

  // Footer micro-hint
  hintFooter: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
  },
  hintText: {
    fontSize: 10,
    fontWeight: '500',
  },
});
