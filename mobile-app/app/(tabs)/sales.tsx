import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useDb } from '../_layout';
import type { Payment, PaymentMethod, Sale, SaleItem } from '../../src/db/types';
import type { Refund } from '../../src/db/repositories/RefundRepository';
import { spacing, shadows, type ThemeColors } from '../../src/ui/theme';
import { useTheme } from '../../src/ui/ThemeContext';
import { useLanguage } from '../../src/i18n/LanguageContext';
import { useNotification } from '../../src/ui/NotificationContext';
import { Header } from '../../src/ui/components/Header';
import { EmptyState } from '../../src/ui/components/EmptyState';
import { Button } from '../../src/ui/components/Button';
import { formatMonospaceReceipt } from '../../src/utils/escpos';
import { blePrinter } from '../../src/utils/blePrinter';
import { SalesAnalyticsCarousel } from '../../src/ui/components/SalesAnalyticsCarousel';
import type {
  WeeklySalesAnalytics,
  CategoryBreakdownAnalytics,
  TopProductAnalytics,
} from '../../src/db/services/ReportingService';

type SaleHistoryRow = Sale & { item_count: number; payment_methods: string };
type Filter = 'all' | 'today' | 'cash' | 'card';

const money = (cents: number) => `LKR ${(cents / 100).toFixed(2)}`;
const statusLabel: Record<string, string> = {
  completed: 'Completed',
  refunded: 'Refunded',
  partially_refunded: 'Partially refunded',
  cancelled: 'Cancelled',
};

export default function SalesScreen() {
  const db = useDb();
  const { colors, isDark } = useTheme();
  const { t, language } = useLanguage();
  const { showToast, showDialog } = useNotification();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [history, setHistory] = useState<SaleHistoryRow[]>([]);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedSale, setSelectedSale] = useState<SaleHistoryRow | null>(null);
  const [saleItems, setSaleItems] = useState<SaleItem[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [refunds, setRefunds] = useState<Refund[]>([]);
  const [detailOpen, setDetailOpen] = useState(false);

  // Analytics Carousel Data
  const [weeklyAnalytics, setWeeklyAnalytics] = useState<WeeklySalesAnalytics | null>(null);
  const [categoryAnalytics, setCategoryAnalytics] = useState<CategoryBreakdownAnalytics | null>(null);
  const [topProducts, setTopProducts] = useState<TopProductAnalytics[]>([]);

  // Print Preview Modal
  const [previewOpen, setPreviewOpen] = useState(false);
  const [monospaceText, setMonospaceText] = useState('');
  const [paperWidthMm, setPaperWidthMm] = useState<'58' | '80'>('58');
  const [isPrintingBle, setIsPrintingBle] = useState(false);

  // Refund Modals
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundMode, setRefundMode] = useState<'full' | 'partial'>('full');
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('cash');
  const [refundReason, setRefundReason] = useState('');
  const [refundSaving, setRefundSaving] = useState(false);

  // Partial return state: maps sale_item_id -> quantity_milli to return
  const [partialQuantities, setPartialQuantities] = useState<Record<string, number>>({});

  // Manager PIN authorization state
  const [managerPin, setManagerPin] = useState('');
  const [requireRefundPin, setRequireRefundPin] = useState(false);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [hist, settings, weekly, cats, topProds] = await Promise.all([
        db.sales.findHistory(),
        db.settings.getAll(),
        db.reports.getWeeklySalesAnalytics().catch(() => null),
        db.reports.getCategorySalesAnalytics().catch(() => null),
        db.reports.getTopProductsAnalytics(6).catch(() => []),
      ]);
      setHistory(hist);
      setWeeklyAnalytics(weekly);
      setCategoryAnalytics(cats);
      setTopProducts(topProds);
      const cfg = Object.fromEntries(settings.map((s) => [s.key, s.value]));
      setManagerPin(cfg.manager_pin || '');
      setRequireRefundPin(cfg.require_refund_pin === '1');
    } catch (e) {
      showToast({ type: 'error', title: 'Sales Could Not Load', message: e instanceof Error ? e.message : String(e) });
    } finally {
      setRefreshing(false);
    }
  }, [db, showToast]);

  useFocusEffect(useCallback(() => { load().catch(() => undefined); }, [load]));

  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return history.filter((sale) => {
      const saleDate = new Date(sale.completed_at ?? sale.created_at);
      const invoiceMatch = !q || sale.invoice_number.toLocaleLowerCase().includes(q);
      const methods = sale.payment_methods.toLocaleLowerCase();
      const filterMatch =
        filter === 'all' ||
        (filter === 'today' && saleDate >= today) ||
        (filter === 'cash' && methods.includes('cash')) ||
        (filter === 'card' && methods.includes('card'));
      return invoiceMatch && filterMatch;
    });
  }, [history, search, filter]);

  const openSale = async (sale: SaleHistoryRow) => {
    setSelectedSale(sale);
    try {
      const [items, pays, refs] = await Promise.all([
        db.sales.findItems(sale.id),
        db.payments.findBySale(sale.id),
        db.refunds.findByOriginalSale(sale.id),
      ]);
      setSaleItems(items);
      setPayments(pays);
      setRefunds(refs);
      setDetailOpen(true);
    } catch (e) {
      showToast({ type: 'error', title: 'Sale Could Not Open', message: e instanceof Error ? e.message : String(e) });
    }
  };

  const getStoreProfile = async () => {
    const allSettings = await db.settings.getAll();
    return Object.fromEntries(allSettings.map((s) => [s.key, s.value]));
  };

  const shareReceipt = async () => {
    if (!selectedSale) return;
    try {
      const cfg = await getStoreProfile();
      const storeName = cfg.store_name || 'TechknowLK Store';
      const headerParts = [
        storeName,
        cfg.store_address,
        cfg.store_phone ? `Tel: ${cfg.store_phone}` : '',
        cfg.tax_id ? `Tax ID: ${cfg.tax_id}` : '',
      ].filter(Boolean);
      const storeHeader = headerParts.join('\n');
      const storeFooter = cfg.receipt_footer || '';

      const lines = saleItems.map((item) => `${item.product_name} × ${item.quantity_milli / 1000}  ${money(item.line_total_cents)}`);
      const tender = payments.map((p) => `${p.method.toUpperCase()}: ${money(p.amount_cents)}`).join('\n');
      const receipt = [
        storeHeader,
        '--------------------------------',
        `Invoice: ${selectedSale.invoice_number}`,
        `Date:    ${new Date(selectedSale.completed_at ?? selectedSale.created_at).toLocaleString()}`,
        '--------------------------------',
        ...lines,
        '--------------------------------',
        `Subtotal: ${money(selectedSale.subtotal_cents)}`,
        selectedSale.tax_cents ? `Tax:      ${money(selectedSale.tax_cents)}` : '',
        `Total:    ${money(selectedSale.total_cents)}`,
        `Paid:     ${money(selectedSale.paid_cents)}`,
        selectedSale.change_cents ? `Change:   ${money(selectedSale.change_cents)}` : '',
        tender ? `\nTender:\n${tender}` : '',
        refunds.length ? `\nRefunds:\n${refunds.map((r) => `${money(r.total_cents)} via ${r.refund_method}`).join('\n')}` : '',
        `Status:   ${statusLabel[selectedSale.status] ?? selectedSale.status}`,
        storeFooter ? `\n${storeFooter}` : '',
      ].filter(Boolean).join('\n');

      await Share.share({ message: receipt, title: `Receipt ${selectedSale.invoice_number}` });
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Share Failed',
        message: e instanceof Error ? e.message : String(e),
      });
    }
  };

  const openPrintPreview = async () => {
    if (!selectedSale) return;
    try {
      const cfg = await getStoreProfile();
      const widthMm: '58' | '80' = cfg.printer_paper_width === '80' ? '80' : '58';
      const widthChars: 32 | 48 = widthMm === '80' ? 48 : 32;
      setPaperWidthMm(widthMm);

      const formatted = formatMonospaceReceipt({
        storeName: cfg.store_name || 'TechknowLK Store',
        storeAddress: cfg.store_address,
        storePhone: cfg.store_phone,
        taxId: cfg.tax_id,
        invoiceNumber: selectedSale.invoice_number,
        dateStr: new Date(selectedSale.completed_at ?? selectedSale.created_at).toLocaleString(),
        items: saleItems.map((item) => ({
          name: item.product_name,
          quantity: item.quantity_milli / 1000,
          unitPriceCents: item.unit_price_cents,
          lineTotalCents: item.line_total_cents,
        })),
        subtotalCents: selectedSale.subtotal_cents,
        discountCents: selectedSale.discount_cents,
        taxCents: selectedSale.tax_cents,
        totalCents: selectedSale.total_cents,
        paidCents: selectedSale.paid_cents,
        changeCents: selectedSale.change_cents,
        paymentMethod: selectedSale.payment_methods || 'cash',
        payments: payments.map((p) => ({ method: p.method, amount_cents: p.amount_cents })),
        footerNote: cfg.receipt_footer,
      }, widthChars);

      setMonospaceText(formatted);
      setPreviewOpen(true);
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Preview Error',
        message: e instanceof Error ? e.message : 'Could not generate preview',
      });
    }
  };

  const handleReprintBle = async () => {
    if (!selectedSale) return;
    setIsPrintingBle(true);
    try {
      const cfg = await getStoreProfile();
      const widthChars: 32 | 48 = cfg.printer_paper_width === '80' ? 48 : 32;

      if (!blePrinter.getConnectedPrinter()) {
        const devices = blePrinter.getDiscoveredDevices();
        if (devices.length > 0) {
          await blePrinter.connect(devices[0].id);
        } else {
          await blePrinter.startScan(1500);
          const scanned = blePrinter.getDiscoveredDevices();
          if (scanned.length > 0) {
            await blePrinter.connect(scanned[0].id);
          }
        }
      }

      const res = await blePrinter.printReceipt(
        {
          storeName: cfg.store_name || 'TechknowLK Store',
          storeAddress: cfg.store_address,
          storePhone: cfg.store_phone,
          taxId: cfg.tax_id,
          invoiceNumber: selectedSale.invoice_number,
          dateStr: new Date(selectedSale.completed_at ?? selectedSale.created_at).toLocaleString(),
          items: saleItems.map((item) => ({
            name: item.product_name,
            quantity: item.quantity_milli / 1000,
            unitPriceCents: item.unit_price_cents,
            lineTotalCents: item.line_total_cents,
          })),
          subtotalCents: selectedSale.subtotal_cents,
          discountCents: selectedSale.discount_cents,
          taxCents: selectedSale.tax_cents,
          totalCents: selectedSale.total_cents,
          paidCents: selectedSale.paid_cents,
          changeCents: selectedSale.change_cents,
          paymentMethod: selectedSale.payment_methods || 'cash',
          payments: payments.map((p) => ({ method: p.method, amount_cents: p.amount_cents })),
          footerNote: cfg.receipt_footer,
        },
        widthChars
      );

      if (res.success) {
        showDialog({ type: 'success', title: 'Printed Successfully', message: res.message });
      } else {
        showDialog({ type: 'info', title: 'BLE Notice', message: res.message });
      }
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Printer Error',
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setIsPrintingBle(false);
    }
  };

  const openRefundModal = (mode: 'full' | 'partial') => {
    setRefundMode(mode);
    setRefundMethod('cash');
    setRefundReason('');
    const initialPartials: Record<string, number> = {};
    for (const item of saleItems) {
      initialPartials[item.id] = 0;
    }
    setPartialQuantities(initialPartials);
    setRefundOpen(true);
  };

  const changePartialQty = (itemId: string, maxMilli: number, deltaUnits: number) => {
    setPartialQuantities((prev) => {
      const current = prev[itemId] ?? 0;
      const next = Math.max(0, Math.min(maxMilli, current + deltaUnits * 1000));
      return { ...prev, [itemId]: next };
    });
  };

  const partialReturnTotal = useMemo(() => {
    let subtotal = 0;
    for (const item of saleItems) {
      const qtyMilli = partialQuantities[item.id] ?? 0;
      if (qtyMilli > 0) {
        subtotal += Math.round(item.unit_price_cents * qtyMilli / 1000);
      }
    }
    if (!selectedSale || selectedSale.subtotal_cents <= 0) return subtotal;
    const taxRatio = selectedSale.tax_cents / selectedSale.subtotal_cents;
    return subtotal + Math.round(subtotal * taxRatio);
  }, [partialQuantities, saleItems, selectedSale]);

  const executeRefund = async () => {
    if (!selectedSale) return;
    setRefundSaving(true);
    try {
      if (refundMode === 'full') {
        const result = await db.refundSale(selectedSale.id, refundMethod, refundReason);
        setRefundOpen(false);
        setDetailOpen(false);
        await load();
        showToast({
          type: 'success',
          title: 'Refund Complete',
          message: `Recorded full refund ${result.invoice_number} for ${money(result.total_cents)}.`,
        });
      } else {
        const returnLines = Object.entries(partialQuantities)
          .filter(([, qtyMilli]) => qtyMilli > 0)
          .map(([sale_item_id, quantity_milli]) => ({ sale_item_id, quantity_milli }));

        if (!returnLines.length) {
          showDialog({
            type: 'warning',
            title: 'No Items Selected',
            message: 'Choose at least one item quantity to return.',
          });
          setRefundSaving(false);
          return;
        }

        const result = await db.refundPartialSale(selectedSale.id, returnLines, refundMethod, refundReason);
        setRefundOpen(false);
        setDetailOpen(false);
        await load();
        showToast({
          type: 'success',
          title: 'Return Processed',
          message: `Recorded partial return ${result.invoice_number} for ${money(result.total_cents)}.`,
        });
      }
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Refund Failed',
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setRefundSaving(false);
    }
  };

  const confirmRefund = async () => {
    if (refundMode === 'partial') {
      const returnLines = Object.entries(partialQuantities).filter(([, qtyMilli]) => qtyMilli > 0);
      if (!returnLines.length) {
        showDialog({
          type: 'warning',
          title: 'No Items Selected',
          message: 'Choose at least one item quantity to return.',
        });
        return;
      }
    }

    if (requireRefundPin && managerPin) {
      setEnteredPin('');
      setPinModalVisible(true);
      return;
    }
    await executeRefund();
  };

  const verifyAndProceedRefund = async () => {
    if (enteredPin.trim() !== managerPin.trim()) {
      showDialog({
        type: 'error',
        title: 'Authorization Failed',
        message: 'Incorrect Manager PIN. Refund not authorized.',
      });
      return;
    }
    setPinModalVisible(false);
    await executeRefund();
  };

  const filters: { id: Filter; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'today', label: 'Today' },
    { id: 'cash', label: 'Cash' },
    { id: 'card', label: 'Card' },
  ];

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <Header title={t('sales_history')} subtitle="Receipts & Invoices" />

      {/* 3-Card Animated Analytics Carousel (Weekly Trend, Category Donut, Top Products) */}
      <SalesAnalyticsCarousel
        weekly={weeklyAnalytics}
        categories={categoryAnalytics}
        topProducts={topProducts}
        loading={refreshing}
      />

      <View style={styles.searchRow}>
        <View style={[styles.searchContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Ionicons name="search" size={18} color={colors.textMuted} style={styles.searchIcon} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search invoice number..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
            accessibilityLabel="Search invoice number"
          />
          {search ? (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={18} color={colors.textMuted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <View style={styles.filterRow}>
        {filters.map((item) => {
          const isActive = filter === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              style={[
                styles.filterChip,
                {
                  backgroundColor: isActive ? colors.accent : colors.surface,
                  borderColor: isActive ? colors.accent : colors.border,
                },
              ]}
              onPress={() => setFilter(item.id)}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
            >
              <Text
                style={[
                  styles.filterText,
                  { color: isActive ? colors.white : colors.textSecondary },
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={visible}
        keyExtractor={(sale) => sale.id}
        contentContainerStyle={visible.length ? styles.salesList : styles.emptyList}
        refreshing={refreshing}
        onRefresh={() => { load().catch(() => undefined); }}
        ListEmptyComponent={
          <EmptyState
            title={history.length ? 'No Matching Sales' : 'No Sales Recorded'}
            description={history.length ? 'Try a different invoice number or filter.' : 'Completed sales will appear here with their itemized receipts.'}
          />
        }
        renderItem={({ item }) => {
          const isRefunded = item.status === 'refunded';
          const isPartial = item.status === 'partially_refunded';
          return (
            <TouchableOpacity
              activeOpacity={0.7}
              style={[styles.saleCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => openSale(item)}
              accessibilityRole="button"
              accessibilityLabel={`Open invoice ${item.invoice_number}`}
            >
              <View style={styles.saleTop}>
                <View style={styles.invoiceBadgeRow}>
                  <View style={[styles.saleIconBubble, { backgroundColor: colors.backgroundSecondary }]}>
                    <Ionicons
                      name={item.payment_methods.toLowerCase().includes('card') ? 'card-outline' : 'cash-outline'}
                      size={18}
                      color={colors.accent}
                    />
                  </View>
                  <View style={styles.saleTitleGroup}>
                    <Text style={[styles.invoice, { color: colors.text }]}>{item.invoice_number}</Text>
                    <Text style={[styles.saleDate, { color: colors.textSecondary }]}>
                      {new Date(item.completed_at ?? item.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </Text>
                  </View>
                </View>
                <Text style={[styles.saleTotal, { color: colors.accent }]}>{money(item.total_cents)}</Text>
              </View>

              <View style={styles.saleBottom}>
                <Text style={[styles.saleMeta, { color: colors.textSecondary }]}>
                  {item.item_count} {item.item_count === 1 ? 'line' : 'lines'} · {item.payment_methods.split(',').filter(Boolean).join(', ').toUpperCase() || 'PAID'}
                </Text>
                <View style={[
                  styles.statusTag,
                  isRefunded && styles.statusTagRefunded,
                  isPartial && styles.statusTagPartial,
                ]}>
                  <Text style={[
                    styles.statusTagText,
                    isRefunded && styles.statusTagTextRefunded,
                    isPartial && styles.statusTagTextPartial,
                  ]}>
                    {statusLabel[item.status] ?? item.status}
                  </Text>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Sale Detail / Receipt Modal */}
      <Modal visible={detailOpen} animationType="slide" transparent onRequestClose={() => setDetailOpen(false)}>
        <View style={styles.modalShade}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Receipt {selectedSale?.invoice_number}</Text>
                {selectedSale && (
                  <Text style={[styles.saleDate, { color: colors.textSecondary }]}>
                    {new Date(selectedSale.completed_at ?? selectedSale.created_at).toLocaleString()} · {statusLabel[selectedSale.status] ?? selectedSale.status}
                  </Text>
                )}
              </View>
              <TouchableOpacity onPress={openPrintPreview} style={styles.previewBtn} accessibilityLabel="Thermal print preview">
                <Text style={[styles.previewBtnText, { color: colors.accent }]}>Print Preview</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.itemList}>
              {saleItems.map((item) => (
                <View key={item.id} style={[styles.itemRow, { borderBottomColor: colors.border }]}>
                  <View style={styles.itemDescription}>
                    <Text style={[styles.itemName, { color: colors.text }]}>{item.product_name}</Text>
                    <Text style={[styles.saleDate, { color: colors.textSecondary }]}>{item.quantity_milli / 1000} × {money(item.unit_price_cents)}</Text>
                  </View>
                  <Text style={[styles.itemTotal, { color: colors.text }]}>{money(item.line_total_cents)}</Text>
                </View>
              ))}
            </ScrollView>

            {selectedSale && (
              <View style={styles.receiptTotals}>
                <ReceiptValue label="Subtotal" value={selectedSale.subtotal_cents} />
                <ReceiptValue label="Tax" value={selectedSale.tax_cents} />
                <ReceiptValue label="Total" value={selectedSale.total_cents} emphasized />
                <ReceiptValue label="Paid" value={selectedSale.paid_cents} />
                <ReceiptValue label="Change" value={selectedSale.change_cents} />
              </View>
            )}

            <Text style={[styles.paymentHeading, { color: colors.textSecondary }]}>Payment</Text>
            {payments.map((payment) => (
              <View key={payment.id} style={styles.paymentRow}>
                <Text style={[styles.saleMeta, { color: colors.textSecondary }]}>{payment.method.toUpperCase()}</Text>
                <Text style={[styles.saleMeta, { color: colors.text }]}>{money(payment.amount_cents)}</Text>
              </View>
            ))}

            {refunds.map((refund) => (
              <Text key={refund.id} style={styles.refundNote}>
                Refunded {money(refund.total_cents)} via {refund.refund_method} · {refund.reason}
              </Text>
            ))}

            <View style={styles.modalActions}>
              <Button title="Close" variant="outline" onPress={() => setDetailOpen(false)} style={styles.modalButton} />
              <Button title="Share Receipt" onPress={shareReceipt} style={styles.modalButton} />
            </View>

            {(selectedSale?.status === 'completed' || selectedSale?.status === 'partially_refunded') && (
              <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
                <Button
                  title="Partial Return"
                  variant="outline"
                  onPress={() => openRefundModal('partial')}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Full Refund"
                  variant="danger"
                  onPress={() => openRefundModal('full')}
                  style={{ flex: 1 }}
                />
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Thermal Print Preview Modal */}
      <Modal visible={previewOpen} animationType="slide" transparent onRequestClose={() => setPreviewOpen(false)}>
        <View style={styles.modalShade}>
          <View style={[styles.modalCard, { maxHeight: '90%', backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Thermal Receipt Preview ({paperWidthMm}mm)</Text>
            <Text style={[styles.modalHint, { color: colors.textSecondary }]}>Standard ESC/POS monospace layout</Text>
            <ScrollView style={styles.thermalPaper}>
              <Text style={styles.thermalText}>{monospaceText}</Text>
            </ScrollView>
            <View style={styles.modalActions}>
              <Button title="Close" variant="outline" onPress={() => setPreviewOpen(false)} style={styles.modalButton} />
              <Button
                title={isPrintingBle ? 'Printing…' : 'Print (BLE)'}
                variant="primary"
                onPress={handleReprintBle}
                disabled={isPrintingBle}
                style={styles.modalButton}
              />
            </View>
            <Button
              title="Share Receipt"
              variant="outline"
              onPress={async () => {
                await Share.share({ message: monospaceText, title: 'ESC/POS Thermal Receipt' });
              }}
            />
          </View>
        </View>
      </Modal>

      {/* Refund / Return Modal */}
      <Modal visible={refundOpen} animationType="slide" transparent onRequestClose={() => setRefundOpen(false)}>
        <View style={styles.modalShade}>
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              {refundMode === 'full' ? 'Full Sale Refund' : 'Return Specific Items'}
            </Text>
            <Text style={[styles.saleDate, { color: colors.textSecondary }]}>
              Invoice {selectedSale?.invoice_number} · Total {money(refundMode === 'full' ? selectedSale?.total_cents ?? 0 : partialReturnTotal)}
            </Text>

            {/* Partial return item selector */}
            {refundMode === 'partial' && (
              <ScrollView style={{ maxHeight: 180, marginVertical: spacing.xs }}>
                {saleItems.map((item) => {
                  const maxUnits = item.quantity_milli / 1000;
                  const returningMilli = partialQuantities[item.id] ?? 0;
                  return (
                    <View key={item.id} style={styles.partialRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.itemName, { color: colors.text }]}>{item.product_name}</Text>
                        <Text style={[styles.saleDate, { color: colors.textSecondary }]}>Max: {maxUnits} · {money(item.unit_price_cents)}/ea</Text>
                      </View>
                      <View style={styles.partialControls}>
                        <TouchableOpacity style={[styles.qtyBtn, { backgroundColor: colors.backgroundSecondary }]} onPress={() => changePartialQty(item.id, item.quantity_milli, -1)}>
                          <Text style={[styles.qtyText, { color: colors.text }]}>−</Text>
                        </TouchableOpacity>
                        <Text style={[styles.qty, { color: colors.text }]}>{returningMilli / 1000}</Text>
                        <TouchableOpacity style={[styles.qtyBtn, { backgroundColor: colors.backgroundSecondary }]} onPress={() => changePartialQty(item.id, item.quantity_milli, 1)}>
                          <Text style={[styles.qtyText, { color: colors.text }]}>+</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>
            )}

            <Text style={[styles.paymentHeading, { color: colors.textSecondary }]}>Refund payment method</Text>
            <View style={styles.refundMethods}>
              {(['cash', 'card', 'transfer', 'other'] as PaymentMethod[]).map((method) => (
                <TouchableOpacity
                  key={method}
                  style={[
                    styles.refundMethod,
                    {
                      backgroundColor: refundMethod === method ? colors.accent : colors.backgroundSecondary,
                      borderColor: refundMethod === method ? colors.accent : colors.border,
                    },
                  ]}
                  onPress={() => setRefundMethod(method)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: refundMethod === method }}
                >
                  <Text style={[styles.refundMethodText, { color: refundMethod === method ? colors.white : colors.textSecondary }]}>
                    {method === 'transfer' ? 'Transfer' : method.charAt(0).toUpperCase() + method.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.paymentHeading, { color: colors.textSecondary }]}>Reason (optional)</Text>
            <TextInput
              value={refundReason}
              onChangeText={setRefundReason}
              placeholder="e.g. Customer return, damaged item"
              placeholderTextColor={colors.textMuted}
              style={[styles.reasonInput, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
              accessibilityLabel="Refund reason"
            />

            <Text style={[styles.saleDate, { color: colors.textSecondary }]}>
              Restores stock ledger entries for returned items.
            </Text>

            <View style={styles.modalActions}>
              <Button title="Back" variant="outline" onPress={() => setRefundOpen(false)} style={styles.modalButton} />
              <Button
                title={refundSaving ? 'Saving…' : 'Confirm Return'}
                onPress={confirmRefund}
                disabled={refundSaving || (refundMode === 'partial' && partialReturnTotal <= 0)}
                style={styles.modalButton}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Manager PIN Authorization Modal */}
      <Modal visible={pinModalVisible} transparent animationType="fade" onRequestClose={() => setPinModalVisible(false)}>
        <View style={styles.modalShade}>
          <View style={[styles.modalCard, { paddingBottom: spacing.xxl, backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Manager Authorization</Text>
            <Text style={[styles.modalHint, { color: colors.textSecondary }]}>Enter 4-digit manager PIN to authorize this refund</Text>
            <TextInput
              value={enteredPin}
              onChangeText={setEnteredPin}
              placeholder="Enter PIN"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              secureTextEntry
              maxLength={8}
              autoFocus
              style={[styles.reasonInput, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
              accessibilityLabel="Manager PIN"
            />
            <View style={styles.modalActions}>
              <Button title="Cancel" variant="outline" onPress={() => setPinModalVisible(false)} style={styles.modalButton} />
              <Button title="Authorize" onPress={verifyAndProceedRefund} style={styles.modalButton} />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function ReceiptValue(props: { label: string; value: number; emphasized?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={receiptValueStyles.row}>
      <Text
        style={[
          receiptValueStyles.label,
          { color: colors.textSecondary },
          props.emphasized && { color: colors.text, fontWeight: '700', fontSize: 15 },
        ]}
      >
        {props.label}
      </Text>
      <Text
        style={[
          receiptValueStyles.amount,
          { color: colors.text },
          props.emphasized && { color: colors.accent, fontWeight: '800', fontSize: 16 },
        ]}
      >
        {money(props.value)}
      </Text>
    </View>
  );
}

const receiptValueStyles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { fontSize: 13 },
  amount: { fontSize: 13 },
});

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    searchRow: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, paddingBottom: spacing.xs },
    searchContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: spacing.md,
      height: 44,
      ...shadows.sm,
    },
    searchIcon: { marginRight: spacing.sm },
    searchInput: { flex: 1, fontSize: 14, color: colors.text },
    filterRow: { flexDirection: 'row', paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
    filterChip: {
      flex: 1,
      paddingHorizontal: spacing.sm,
      borderRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
      alignItems: 'center',
      minHeight: 38,
    },
    filterChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    filterText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    filterTextActive: { color: colors.white, fontWeight: '700' },
    salesList: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm, paddingBottom: 110 },
    emptyList: { flexGrow: 1 },
    saleCard: {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 16,
      padding: spacing.lg,
      gap: spacing.md,
      ...shadows.card,
    },
    saleTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    invoiceBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flex: 1 },
    saleIconBubble: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor: colors.backgroundSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saleTitleGroup: { flex: 1 },
    invoice: { fontSize: 15, fontWeight: '800', color: colors.text },
    saleDate: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    saleTotal: { fontSize: 16, fontWeight: '800', color: colors.accent },
    saleBottom: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: spacing.sm,
    },
    saleMeta: { fontSize: 12, color: colors.textSecondary, fontWeight: '500' },
    statusTag: {
      backgroundColor: colors.successLight,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 8,
    },
    statusTagRefunded: { backgroundColor: colors.dangerLight },
    statusTagPartial: { backgroundColor: colors.warningLight },
    statusTagText: { fontSize: 11, fontWeight: '700', color: colors.successDark, textTransform: 'uppercase' },
    statusTagTextRefunded: { color: colors.dangerDark },
    statusTagTextPartial: { color: colors.warningDark },
    saleStatus: { fontSize: 13, fontWeight: '600', color: colors.accent },
    modalShade: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.45)',
    },
    modalCard: {
      maxHeight: '90%',
      backgroundColor: colors.surface,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
      borderTopWidth: isDark ? 1 : 0,
      borderColor: colors.border,
      padding: spacing.xl,
      gap: spacing.sm,
    },
    modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    modalTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
    modalHint: { fontSize: 12, color: colors.textSecondary, marginBottom: spacing.xs },
    previewBtn: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: isDark ? colors.accent : colors.borderDark,
      backgroundColor: isDark ? colors.primaryTint : 'transparent',
    },
    previewBtnText: { fontSize: 12, fontWeight: '600', color: colors.accent },
    itemList: { maxHeight: 180, marginVertical: spacing.xs },
    itemRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.xs,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    itemDescription: { flex: 1 },
    itemName: { fontSize: 14, fontWeight: '600', color: colors.text },
    itemTotal: { fontSize: 14, fontWeight: '600', color: colors.text },
    receiptTotals: { borderTopWidth: 1, borderColor: colors.border, paddingVertical: spacing.xs, gap: 2 },
    paymentHeading: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      marginTop: spacing.xs,
    },
    paymentRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
    refundNote: { fontSize: 12, color: isDark ? colors.dangerDark : colors.danger, fontWeight: '500', marginTop: 2 },
    modalActions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.xs },
    modalButton: { flex: 1 },
    refundMethods: { flexDirection: 'row', gap: spacing.xs, marginVertical: spacing.xs },
    refundMethod: {
      flex: 1,
      minHeight: spacing.touchTarget,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    refundMethodActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    refundMethodText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    refundMethodTextActive: { color: colors.white },
    reasonInput: {
      minHeight: spacing.touchTarget,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: spacing.md,
      fontSize: 14,
      color: colors.text,
      backgroundColor: colors.background,
    },
    thermalPaper: {
      backgroundColor: '#fefefe',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      padding: spacing.md,
      maxHeight: 300,
      marginVertical: spacing.sm,
    },
    thermalText: {
      fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
      fontSize: 12,
      color: '#111',
      lineHeight: 16,
    },
    partialRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.xs,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    partialControls: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    qtyBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qtyText: { fontSize: 16, fontWeight: '600', color: colors.text },
    qty: { minWidth: 24, textAlign: 'center', fontWeight: '600', fontSize: 14, color: colors.text },
  });
