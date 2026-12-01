import React, { useCallback, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useDb } from '../_layout';
import type { Sale } from '../../src/db/types';
import { spacing } from '../../src/ui/theme';
import { useTheme } from '../../src/ui/ThemeContext';
import { useLanguage } from '../../src/i18n/LanguageContext';
import { useNotification } from '../../src/ui/NotificationContext';
import { Header } from '../../src/ui/components/Header';
import { EmptyState } from '../../src/ui/components/EmptyState';

type RecentSale = Sale & { item_count: number; payment_methods: string };
type Metrics = {
  salesCents: number;
  transactionCount: number;
  avgOrderCents: number;
  grossProfitCents: number;
  profitMarginPct: number;
  lowStockCount: number;
  cashSalesCents: number;
  cardSalesCents: number;
};

type TimeFilter = 'today' | 'week' | 'month';

const money = (cents: number) => `LKR ${(cents / 100).toFixed(2)}`;

export default function DashboardScreen() {
  const db = useDb();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { t } = useLanguage();
  const { showToast } = useNotification();
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [recent, setRecent] = useState<RecentSale[]>([]);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('today');

  const load = useCallback(
    async (filter: TimeFilter = timeFilter) => {
      try {
        const now = new Date();
        const start = new Date(now);

        if (filter === 'today') {
          start.setHours(0, 0, 0, 0);
        } else if (filter === 'week') {
          start.setDate(now.getDate() - 7);
          start.setHours(0, 0, 0, 0);
        } else if (filter === 'month') {
          start.setDate(1);
          start.setHours(0, 0, 0, 0);
        }

        const end = new Date(now);
        end.setDate(end.getDate() + 1);
        end.setHours(23, 59, 59, 999);

        const [report, products, recentSales] = await Promise.all([
          db.reports.getReport(start.toISOString(), end.toISOString()),
          db.products.findAll(),
          db.sales.findHistory(6),
        ]);

        const quantities = await Promise.all(
          products.map(async (product) => ({
            product,
            onHand: await db.stock.getOnHand(product.id),
          }))
        );

        const cashSales = report.payments.find((p) => p.method === 'cash')?.total_cents ?? 0;
        const cardSales = report.payments.find((p) => p.method === 'card')?.total_cents ?? 0;
        const avgOrder =
          report.transaction_count > 0
            ? Math.round(report.net_sales_cents / report.transaction_count)
            : 0;

        setMetrics({
          salesCents: report.net_sales_cents,
          transactionCount: report.transaction_count,
          avgOrderCents: avgOrder,
          grossProfitCents: report.gross_profit_cents,
          profitMarginPct: report.profit_margin_pct,
          lowStockCount: quantities.filter(
            ({ product, onHand }) =>
              product.track_stock && onHand <= product.low_stock_threshold_milli
          ).length,
          cashSalesCents: cashSales,
          cardSalesCents: cardSales,
        });

        setRecent(recentSales);
      } catch (e) {
        showToast({
          type: 'error',
          title: 'Dashboard Error',
          message: e instanceof Error ? e.message : String(e),
        });
      }
    },
    [db, timeFilter, showToast]
  );

  useFocusEffect(
    useCallback(() => {
      load(timeFilter).catch(() => undefined);
    }, [load, timeFilter])
  );

  const handleFilterChange = (filter: TimeFilter) => {
    setTimeFilter(filter);
    void load(filter);
  };

  const revenueTitle =
    timeFilter === 'today'
      ? t('today_sales')
      : timeFilter === 'week'
      ? "This Week's Revenue"
      : "This Month's Revenue";

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <Header
        title={t('nav_dashboard')}
        subtitle={new Date().toLocaleDateString(undefined, {
          weekday: 'long',
          month: 'short',
          day: 'numeric',
        })}
      />

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {/* Horizontal Time Filter Chips */}
        <View style={styles.filterRow}>
          {(
            [
              { id: 'today', label: 'Today', icon: 'today-outline' },
              { id: 'week', label: 'This Week', icon: 'calendar-outline' },
              { id: 'month', label: 'This Month', icon: 'pie-chart-outline' },
            ] as const
          ).map((item) => {
            const isActive = timeFilter === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                onPress={() => handleFilterChange(item.id)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isActive ? colors.accent : colors.surface,
                    borderColor: isActive ? colors.accent : colors.border,
                  },
                ]}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={item.icon as any}
                  size={14}
                  color={isActive ? colors.white : colors.textSecondary}
                  style={styles.filterChipIcon}
                />
                <Text
                  style={[
                    styles.filterChipText,
                    {
                      color: isActive ? colors.white : colors.textSecondary,
                      fontWeight: isActive ? '700' : '600',
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Flagship Hero Gradient Banner */}
        <View
          style={[
            styles.heroCard,
            {
              backgroundColor: isDark ? '#1E3A8A' : '#2563EB',
            },
          ]}
        >
          {/* Header Inside Hero Banner */}
          <View style={styles.heroTopRow}>
            <View>
              <Text style={styles.heroLabel}>{revenueTitle}</Text>
              <Text style={styles.heroAmount}>{metrics ? money(metrics.salesCents) : '--'}</Text>
            </View>
            <View style={styles.heroTrendBadge}>
              <Ionicons name="trending-up" size={18} color="#FFFFFF" />
            </View>
          </View>

          {/* Frosted Glass Mini-Pills Embedded in Hero Banner */}
          <View style={styles.glassCardsRow}>
            {/* Profit Mini-card (Left & Wider) */}
            <View style={[styles.glassCard, styles.glassCardProfit]}>
              <Text style={styles.glassCardLabel} numberOfLines={1}>{t('gross_profit')}</Text>
              <Text style={styles.glassCardValue} numberOfLines={1}>
                {metrics ? money(metrics.grossProfitCents) : '--'}
              </Text>
              <View style={styles.glassCardFooter}>
                <Text style={styles.glassCardSub} numberOfLines={1}>
                  {metrics ? `${metrics.profitMarginPct}% Margin` : '0% Margin'}
                </Text>
                <View style={styles.glassCardIconBadge}>
                  <Ionicons name="analytics-outline" size={12} color="#FFFFFF" />
                </View>
              </View>
            </View>

            {/* Orders Mini-card (Center) */}
            <View style={[styles.glassCard, styles.glassCardOrders]}>
              <Text style={styles.glassCardLabel} numberOfLines={1}>{t('total_orders')}</Text>
              <Text style={styles.glassCardValue} numberOfLines={1}>
                {metrics ? String(metrics.transactionCount) : '0'}
              </Text>
              <View style={styles.glassCardFooter}>
                <Text style={styles.glassCardSub} numberOfLines={1}>
                  Avg: {metrics ? money(metrics.avgOrderCents) : '--'}
                </Text>
                <View style={styles.glassCardIconBadge}>
                  <Ionicons name="receipt-outline" size={12} color="#FFFFFF" />
                </View>
              </View>
            </View>

            {/* Low Stock Alerts Mini-card (Right) */}
            <View style={[styles.glassCard, styles.glassCardStock]}>
              <Text style={styles.glassCardLabel} numberOfLines={1}>Low Stock</Text>
              <Text style={styles.glassCardValue} numberOfLines={1}>
                {metrics ? String(metrics.lowStockCount) : '0'}
              </Text>
              <View style={styles.glassCardFooter}>
                <Text style={styles.glassCardSub} numberOfLines={1}>
                  {(metrics?.lowStockCount ?? 0) > 0 ? 'Attention' : 'All Good'}
                </Text>
                <View
                  style={[
                    styles.glassCardIconBadge,
                    (metrics?.lowStockCount ?? 0) > 0 && styles.glassCardIconBadgeAlert,
                  ]}
                >
                  <Ionicons
                    name={(metrics?.lowStockCount ?? 0) > 0 ? 'alert-circle-outline' : 'checkmark-circle-outline'}
                    size={12}
                    color="#FFFFFF"
                  />
                </View>
              </View>
            </View>
          </View>
        </View>

        {/* Payment Tender Distribution Bar */}
        {metrics && metrics.salesCents > 0 && (
          <View
            style={[
              styles.tenderMixCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.mixHeaderRow}>
              <Text style={[styles.cardHeaderTitle, { color: colors.text }]}>Today's Payment Mix</Text>
              <Text style={[styles.mixRatioText, { color: colors.textSecondary }]}>
                {Math.round((metrics.cashSalesCents / (metrics.salesCents || 1)) * 100)}% Cash
              </Text>
            </View>
            <View style={[styles.mixBarTrack, { backgroundColor: colors.backgroundSecondary }]}>
              <View
                style={[
                  styles.mixBarSegment,
                  {
                    flex: Math.max(0.01, metrics.cashSalesCents),
                    backgroundColor: colors.success,
                    borderTopLeftRadius: 6,
                    borderBottomLeftRadius: 6,
                  },
                ]}
              />
              <View
                style={[
                  styles.mixBarSegment,
                  {
                    flex: Math.max(0.01, metrics.cardSalesCents),
                    backgroundColor: colors.accent,
                    borderTopRightRadius: 6,
                    borderBottomRightRadius: 6,
                  },
                ]}
              />
            </View>
            <View style={styles.mixLegendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.success }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                  Cash ({money(metrics.cashSalesCents)})
                </Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: colors.accent }]} />
                <Text style={[styles.legendText, { color: colors.textSecondary }]}>
                  Card ({money(metrics.cardSalesCents)})
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* Recent Transactions List (Floating Cards 1:1 with Reference Design) */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              {t('recent_activity')}
            </Text>
            <TouchableOpacity onPress={() => router.push('/(tabs)/sales')}>
              <Text style={[styles.viewAllText, { color: colors.accent }]}>View All →</Text>
            </TouchableOpacity>
          </View>

          {recent.length ? (
            recent.map((sale) => {
              const isCash = (sale.payment_methods || '').toLowerCase().includes('cash');
              const isCard = (sale.payment_methods || '').toLowerCase().includes('card');

              const avatarBg = isCash
                ? isDark
                  ? 'rgba(16, 185, 129, 0.2)'
                  : '#ECFDF5'
                : isCard
                ? isDark
                  ? 'rgba(37, 99, 235, 0.2)'
                  : '#EFF6FF'
                : isDark
                ? 'rgba(124, 58, 237, 0.2)'
                : '#F5F3FF';

              const avatarIcon = isCash ? 'cash-outline' : isCard ? 'card-outline' : 'receipt-outline';
              const avatarColor = isCash ? colors.success : isCard ? colors.accent : '#7C3AED';

              return (
                <TouchableOpacity
                  key={sale.id}
                  style={[
                    styles.floatingSaleCard,
                    {
                      backgroundColor: colors.surface,
                      borderColor: colors.border,
                    },
                  ]}
                  activeOpacity={0.7}
                  onPress={() => router.push('/(tabs)/sales')}
                >
                  <View style={[styles.avatarCircle, { backgroundColor: avatarBg }]}>
                    <Ionicons name={avatarIcon as any} size={20} color={avatarColor} />
                  </View>

                  <View style={styles.saleDetails}>
                    <Text style={[styles.invoiceNumber, { color: colors.text }]}>
                      {sale.invoice_number}
                    </Text>
                    <View style={styles.metaBadgeRow}>
                      <Text style={[styles.metaTime, { color: colors.textSecondary }]}>
                        {new Date(sale.completed_at ?? sale.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        · {sale.payment_methods.toUpperCase() || 'PAID'}
                      </Text>
                      {sale.item_count ? (
                        <Text style={[styles.itemCountText, { color: colors.textMuted }]}>
                          · {sale.item_count} items
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.amountBadgeColumn}>
                    <View
                      style={[
                        styles.amountPill,
                        {
                          backgroundColor: isDark ? 'rgba(59, 130, 246, 0.15)' : '#EFF6FF',
                        },
                      ]}
                    >
                      <Text style={[styles.amountPillText, { color: colors.accent }]}>
                        {money(sale.total_cents)}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor:
                            sale.status === 'completed'
                              ? isDark
                                ? 'rgba(16, 185, 129, 0.2)'
                                : '#ECFDF5'
                              : isDark
                              ? 'rgba(239, 68, 68, 0.2)'
                              : '#FEF2F2',
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusPillText,
                          {
                            color: sale.status === 'completed' ? colors.success : colors.danger,
                          },
                        ]}
                      >
                        {sale.status}
                      </Text>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          ) : (
            <EmptyState
              title="No Sales Yet"
              description="Completed sales will appear here in real time."
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: 80,
  },

  // Horizontal Filter Chips
  filterRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  filterChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  filterChipIcon: {
    marginRight: 4,
  },
  filterChipText: {
    fontSize: 12,
  },

  // Flagship Hero Gradient Banner
  heroCard: {
    borderRadius: 22,
    padding: 18,
    ...Platform.select({
      ios: {
        shadowColor: '#2563EB',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.35,
        shadowRadius: 16,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  heroLabel: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: 27,
    fontWeight: '800',
    marginTop: 4,
    letterSpacing: 0.5,
  },
  heroTrendBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },

  // Frosted Glass Mini-Pills
  glassCardsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  glassCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    justifyContent: 'space-between',
    minHeight: 82,
  },
  glassCardProfit: {
    flex: 1.18,
  },
  glassCardOrders: {
    flex: 1.02,
  },
  glassCardStock: {
    flex: 0.95,
  },
  glassCardLabel: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 2,
  },
  glassCardValue: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  glassCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  glassCardSub: {
    flex: 1,
    color: 'rgba(255, 255, 255, 0.76)',
    fontSize: 9.5,
    fontWeight: '600',
    marginRight: 4,
  },
  glassCardIconBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  glassCardIconBadgeAlert: {
    backgroundColor: 'rgba(239, 68, 68, 0.35)',
    borderColor: 'rgba(239, 68, 68, 0.55)',
  },

  // Payment Mix Card
  tenderMixCard: {
    borderRadius: 18,
    padding: spacing.lg,
    borderWidth: 1,
    gap: spacing.sm,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 10,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  mixHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeaderTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  mixRatioText: {
    fontSize: 12,
    fontWeight: '600',
  },
  mixBarTrack: {
    height: 10,
    borderRadius: 5,
    flexDirection: 'row',
    overflow: 'hidden',
  },
  mixBarSegment: {
    height: '100%',
  },
  mixLegendRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 4,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '500',
  },

  // Recent Transactions Section
  section: {
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
  },

  // Floating Transaction Cards
  floatingSaleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    marginBottom: 10,
    gap: 12,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saleDetails: {
    flex: 1,
  },
  invoiceNumber: {
    fontSize: 15,
    fontWeight: '700',
  },
  metaBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    flexWrap: 'wrap',
  },
  metaTime: {
    fontSize: 11,
    fontWeight: '500',
  },
  itemCountText: {
    fontSize: 11,
    fontWeight: '500',
  },
  amountBadgeColumn: {
    alignItems: 'flex-end',
    gap: 4,
  },
  amountPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  amountPillText: {
    fontSize: 14,
    fontWeight: '800',
  },
  statusPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  statusPillText: {
    fontSize: 9,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
});
