import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  Modal,
  TextInput,
  Share,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { useDb } from '../_layout';
import { spacing, type ThemeColors } from '../../src/ui/theme';
import { useTheme } from '../../src/ui/ThemeContext';
import { useLanguage } from '../../src/i18n/LanguageContext';
import { useNotification } from '../../src/ui/NotificationContext';
import { Header } from '../../src/ui/components/Header';
import { Card } from '../../src/ui/components/Card';
import { Badge } from '../../src/ui/components/Badge';
import { Button } from '../../src/ui/components/Button';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useCameraPermissions } from 'expo-camera';
import type { ReportSummary } from '../../src/db/services/ReportingService';
import type { BackupValidationResult } from '../../src/db/services/BackupRestoreService';
import { blePrinter, type BlePrinterDevice } from '../../src/utils/blePrinter';
import { formatMonospaceReceipt } from '../../src/utils/escpos';

const money = (cents: number) => `LKR ${(cents / 100).toFixed(2)}`;

export default function SettingsScreen() {
  const db = useDb();
  const { colors, themePreference, setThemePreference, isDark } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { showToast, showDialog } = useNotification();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  // Settings state
  const [storeName, setStoreName] = useState('TechknowLK Store');
  const [storePhone, setStorePhone] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [receiptFooter, setReceiptFooter] = useState('Thank you for shopping with us!');
  const [taxId, setTaxId] = useState('');
  const [taxRateBps, setTaxRateBps] = useState('0');
  const [taxInclusive, setTaxInclusive] = useState('1');
  const [managerPin, setManagerPin] = useState('');
  const [requireRefundPin, setRequireRefundPin] = useState('0');

  // Hardware & Printer state
  const [printerPaperWidth, setPrinterPaperWidth] = useState<'58' | '80'>('58');
  const [printerAutoPrint, setPrinterAutoPrint] = useState('0');
  const [savedPrinterName, setSavedPrinterName] = useState('');
  const [printerModalVisible, setPrinterModalVisible] = useState(false);
  const [printerDevices, setPrinterDevices] = useState<BlePrinterDevice[]>(() => blePrinter.getDiscoveredDevices());
  const [connectedPrinter, setConnectedPrinter] = useState<BlePrinterDevice | null>(() => blePrinter.getConnectedPrinter());
  const [isScanningPrinters, setIsScanningPrinters] = useState(false);
  const [isTestPrinting, setIsTestPrinting] = useState(false);
  const [showSamplePreview, setShowSamplePreview] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();

  // Modals
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [reportsModalVisible, setReportsModalVisible] = useState(false);
  const [taxModalVisible, setTaxModalVisible] = useState(false);
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [restoreModalVisible, setRestoreModalVisible] = useState(false);

  // Disaster Recovery / Backup Restore
  const [restoreJsonInput, setRestoreJsonInput] = useState('');
  const [restoreValidation, setRestoreValidation] = useState<BackupValidationResult | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);

  // Form states
  const [editStoreName, setEditStoreName] = useState('');
  const [editStorePhone, setEditStorePhone] = useState('');
  const [editStoreAddress, setEditStoreAddress] = useState('');
  const [editReceiptFooter, setEditReceiptFooter] = useState('');
  const [editTaxId, setEditTaxId] = useState('');
  const [editTaxRateBps, setEditTaxRateBps] = useState('');
  const [editPin, setEditPin] = useState('');

  // Report state
  const [reportPeriod, setReportPeriod] = useState<'today' | 'week' | 'month'>('today');
  const [reportData, setReportData] = useState<ReportSummary | null>(null);
  const [reportLoading, setReportLoading] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const allSettings = await db.settings.getAll();
      const cfg = Object.fromEntries(allSettings.map((s) => [s.key, s.value]));
      if (cfg.store_name) setStoreName(cfg.store_name);
      if (cfg.store_phone) setStorePhone(cfg.store_phone);
      if (cfg.store_address) setStoreAddress(cfg.store_address);
      if (cfg.receipt_footer) setReceiptFooter(cfg.receipt_footer);
      if (cfg.tax_id) setTaxId(cfg.tax_id);
      if (cfg.tax_rate_bps !== undefined) setTaxRateBps(cfg.tax_rate_bps);
      if (cfg.tax_inclusive !== undefined) setTaxInclusive(cfg.tax_inclusive);
      if (cfg.manager_pin) setManagerPin(cfg.manager_pin);
      if (cfg.require_refund_pin !== undefined) setRequireRefundPin(cfg.require_refund_pin);
      if (cfg.printer_paper_width === '80' || cfg.printer_paper_width === '58') {
        setPrinterPaperWidth(cfg.printer_paper_width);
      }
      if (cfg.printer_auto_print !== undefined) setPrinterAutoPrint(cfg.printer_auto_print);
      if (cfg.printer_device_name) setSavedPrinterName(cfg.printer_device_name);
      setConnectedPrinter(blePrinter.getConnectedPrinter());
    } catch {
      // Fallback to default state
    }
  }, [db]);

  useEffect(() => {
    const unsubscribe = blePrinter.onDeviceListChange((devices) => {
      setPrinterDevices([...devices]);
      setConnectedPrinter(blePrinter.getConnectedPrinter());
    });
    return unsubscribe;
  }, []);

  useFocusEffect(useCallback(() => { loadSettings(); }, [loadSettings]));

  const handleSelectPaperWidth = async (width: '58' | '80') => {
    setPrinterPaperWidth(width);
    try {
      await db.settings.set('printer_paper_width', width);
      showToast({
        type: 'success',
        title: 'Paper Width Updated',
        message: `Receipts formatted for ${width}mm (${width === '80' ? '48' : '32'} chars).`,
      });
    } catch (e) {
      showDialog({ type: 'error', title: 'Error', message: e instanceof Error ? e.message : 'Could not save paper width' });
    }
  };

  const handleToggleAutoPrint = async () => {
    const next = printerAutoPrint === '1' ? '0' : '1';
    setPrinterAutoPrint(next);
    try {
      await db.settings.set('printer_auto_print', next);
      showToast({
        type: 'info',
        title: next === '1' ? 'Auto-Print Enabled' : 'Auto-Print Disabled',
        message: next === '1'
          ? 'Connected printer will print automatically after checkout.'
          : 'Receipts will print only when requested manually.',
      });
    } catch (e) {
      showDialog({ type: 'error', title: 'Error', message: e instanceof Error ? e.message : 'Could not save auto-print setting' });
    }
  };

  const handleScanPrinters = async () => {
    setIsScanningPrinters(true);
    try {
      const devices = await blePrinter.startScan(1500);
      setPrinterDevices([...devices]);
      setTimeout(() => {
        setIsScanningPrinters(false);
      }, 900);
    } catch (e) {
      setIsScanningPrinters(false);
      showDialog({ type: 'error', title: 'Scan Error', message: e instanceof Error ? e.message : 'Failed to scan for printers' });
    }
  };

  const handleConnectPrinter = async (device: BlePrinterDevice) => {
    try {
      await blePrinter.connect(device.id);
      const active = blePrinter.getConnectedPrinter();
      setConnectedPrinter(active);
      setSavedPrinterName(device.name);
      await db.settings.set('printer_device_id', device.id);
      await db.settings.set('printer_device_name', device.name);
      showDialog({
        type: 'success',
        title: 'Printer Connected',
        message: `Connected to ${device.name} (${printerPaperWidth}mm mode).`,
      });
    } catch (e) {
      showDialog({ type: 'error', title: 'Connection Failed', message: e instanceof Error ? e.message : 'Could not connect printer' });
    }
  };

  const handleDisconnectPrinter = async () => {
    try {
      await blePrinter.disconnect();
      setConnectedPrinter(null);
      showDialog({
        type: 'info',
        title: 'Printer Disconnected',
        message: 'Thermal printer has been disconnected.',
      });
    } catch (e) {
      showDialog({ type: 'error', title: 'Error', message: e instanceof Error ? e.message : 'Could not disconnect printer' });
    }
  };

  const handleTestPrint = async () => {
    if (!blePrinter.getConnectedPrinter()) {
      showDialog({
        type: 'warning',
        title: 'No Printer Connected',
        message: 'Please scan and connect a thermal printer from the list above before running a test print.',
      });
      return;
    }
    setIsTestPrinting(true);
    try {
      const widthChars = printerPaperWidth === '80' ? 48 : 32;
      const res = await blePrinter.printTestPage({
        storeName,
        storeAddress,
        storePhone,
        taxId,
        footerNote: receiptFooter,
        widthChars,
      });
      if (res.success) {
        showDialog({
          type: 'success',
          title: 'Test Print Sent',
          message: res.message || `Printed ${printerPaperWidth}mm test receipt successfully.`,
        });
      } else {
        showDialog({ type: 'warning', title: 'Print Notice', message: res.message || 'Test print could not complete.' });
      }
    } catch (e) {
      showDialog({ type: 'error', title: 'Print Error', message: e instanceof Error ? e.message : 'Test print failed' });
    } finally {
      setIsTestPrinting(false);
    }
  };

  const handleCameraRowPress = async () => {
    if (Platform.OS === 'web') {
      showToast({ type: 'info', title: 'Barcode Scanner Ready', message: 'Use manual code entry or camera on mobile devices.' });
      return;
    }
    if (cameraPermission?.granted) {
      showToast({ type: 'success', title: 'Camera Scanner Active', message: 'Phone camera barcode scanning is enabled in Billing & Products.' });
      return;
    }
    const res = await requestCameraPermission();
    if (res.granted) {
      showToast({ type: 'success', title: 'Camera Access Granted', message: 'Barcode scanner is ready to use.' });
    } else {
      showDialog({
        type: 'warning',
        title: 'Camera Permission Needed',
        message: 'Please allow camera permission in your phone settings to scan barcodes.',
      });
    }
  };

  const sampleReceiptText = useMemo(() => {
    const widthChars = printerPaperWidth === '80' ? 48 : 32;
    const data = blePrinter.buildTestReceiptData({
      storeName,
      storeAddress,
      storePhone,
      taxId,
      footerNote: receiptFooter,
    });
    return formatMonospaceReceipt(data, widthChars);
  }, [printerPaperWidth, storeName, storeAddress, storePhone, taxId, receiptFooter]);

  const openProfileModal = () => {
    setEditStoreName(storeName);
    setEditStorePhone(storePhone);
    setEditStoreAddress(storeAddress);
    setEditReceiptFooter(receiptFooter);
    setEditTaxId(taxId);
    setProfileModalVisible(true);
  };

  const saveProfile = async () => {
    try {
      const name = editStoreName.trim() || 'TechknowLK Store';
      await db.settings.set('store_name', name);
      await db.settings.set('store_phone', editStorePhone.trim());
      await db.settings.set('store_address', editStoreAddress.trim());
      await db.settings.set('receipt_footer', editReceiptFooter.trim());
      await db.settings.set('tax_id', editTaxId.trim());

      setStoreName(name);
      setStorePhone(editStorePhone.trim());
      setStoreAddress(editStoreAddress.trim());
      setReceiptFooter(editReceiptFooter.trim());
      setTaxId(editTaxId.trim());
      setProfileModalVisible(false);
      showToast({ type: 'success', title: 'Profile Saved', message: 'Business profile has been updated.' });
    } catch (e) {
      showDialog({ type: 'error', title: 'Error', message: e instanceof Error ? e.message : 'Failed to save profile' });
    }
  };

  const openTaxModal = () => {
    setEditTaxRateBps(taxRateBps);
    setTaxModalVisible(true);
  };

  const saveTax = async () => {
    try {
      const rate = Math.max(0, parseInt(editTaxRateBps || '0', 10));
      await db.settings.set('tax_rate_bps', String(rate));
      setTaxRateBps(String(rate));
      setTaxModalVisible(false);
      showToast({ type: 'success', title: 'Tax Updated', message: `Tax rate set to ${(rate / 100).toFixed(2)}%.` });
    } catch (e) {
      showDialog({ type: 'error', title: 'Error', message: e instanceof Error ? e.message : 'Failed to save tax' });
    }
  };

  const openPinModal = () => {
    setEditPin(managerPin);
    setPinModalVisible(true);
  };

  const savePin = async () => {
    try {
      const pin = editPin.trim();
      await db.settings.set('manager_pin', pin);
      const req = pin ? '1' : '0';
      await db.settings.set('require_refund_pin', req);
      setManagerPin(pin);
      setRequireRefundPin(req);
      setPinModalVisible(false);
      showToast({ type: 'success', title: 'Security Updated', message: pin ? 'Manager PIN set.' : 'Manager PIN cleared.' });
    } catch (e) {
      showDialog({ type: 'error', title: 'Error', message: e instanceof Error ? e.message : 'Could not save PIN' });
    }
  };

  const toggleRefundPin = async () => {
    try {
      const next = requireRefundPin === '1' ? '0' : '1';
      await db.settings.set('require_refund_pin', next);
      setRequireRefundPin(next);
    } catch (e) {
      showToast({ type: 'error', title: 'Error', message: e instanceof Error ? e.message : 'Could not toggle setting' });
    }
  };

  const loadReport = useCallback(async (period: 'today' | 'week' | 'month') => {
    setReportLoading(true);
    try {
      const now = new Date();
      let start = new Date(now);
      start.setHours(0, 0, 0, 0);

      if (period === 'week') {
        start.setDate(now.getDate() - 7);
      } else if (period === 'month') {
        start.setDate(now.getDate() - 30);
      }

      const end = new Date(now);
      end.setDate(now.getDate() + 1);
      end.setHours(0, 0, 0, 0);

      const data = await db.getReport(start.toISOString(), end.toISOString());
      setReportData(data);
    } catch (e) {
      showDialog({ type: 'error', title: 'Report Error', message: e instanceof Error ? e.message : 'Could not generate report' });
    } finally {
      setReportLoading(false);
    }
  }, [db, showDialog]);

  const openReportsModal = () => {
    setReportsModalVisible(true);
    loadReport(reportPeriod);
  };

  const shareZReport = async () => {
    try {
      const text = await db.generateZReport(new Date().toISOString());
      await Share.share({
        title: `Z-Report - ${new Date().toLocaleDateString()}`,
        message: text,
      });
    } catch (e) {
      showDialog({ type: 'error', title: 'Share Error', message: e instanceof Error ? e.message : 'Failed to share report' });
    }
  };

  const exportBackup = async () => {
    try {
      const json = await db.exportBackupJson();
      await Share.share({
        title: `SmartPOS-Backup-${new Date().toISOString().slice(0, 10)}.json`,
        message: json,
      });
    } catch (e) {
      showToast({ type: 'error', title: 'Export Error', message: e instanceof Error ? e.message : 'Failed to export backup' });
    }
  };

  const handleValidateBackup = () => {
    const trimmed = restoreJsonInput.trim();
    if (!trimmed) {
      showDialog({ type: 'warning', title: 'Empty Input', message: 'Please paste JSON backup contents to validate.' });
      return;
    }
    const val = db.validateBackupJson(trimmed);
    setRestoreValidation(val);
    if (val.valid) {
      showDialog({
        type: 'success',
        title: 'Backup Validated',
        message:
          `Version: ${val.version}\n` +
          `Products: ${val.counts?.products}\n` +
          `Categories: ${val.counts?.categories}\n` +
          `Sales: ${val.counts?.sales}\n` +
          `Stock Movements: ${val.counts?.stock_movements}\n\n` +
          `Schema and foreign-key integrity confirmed.`,
      });
    } else {
      showDialog({ type: 'error', title: 'Validation Error', message: val.error || 'Failed schema validation.' });
    }
  };

  const handleLoadCurrentBackupPreview = async () => {
    try {
      const json = await db.exportBackupJson();
      setRestoreJsonInput(json);
      const val = db.validateBackupJson(json);
      setRestoreValidation(val);
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Preview Error',
        message: e instanceof Error ? e.message : 'Failed to generate backup preview.',
      });
    }
  };

  const executeRestore = async () => {
    if (!restoreValidation?.valid) {
      showDialog({ type: 'warning', title: 'Validation Required', message: 'Please validate the backup schema first.' });
      return;
    }

    showDialog({
      type: 'warning',
      title: 'Overwrite Local Database?',
      message: `Restoring will replace all current database records with the backup (${restoreValidation.counts?.products} products, ${restoreValidation.counts?.sales} sales).\n\nAre you sure you want to proceed?`,
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore Now',
          style: 'destructive',
          onPress: async () => {
            setIsRestoring(true);
            try {
              const res = await db.restoreBackupJson(restoreJsonInput);
              await loadSettings();
              setIsRestoring(false);
              setRestoreModalVisible(false);
              setRestoreJsonInput('');
              setRestoreValidation(null);
              showDialog({
                type: 'success',
                title: 'Restore Complete',
                message:
                  `Successfully restored database!\n\n` +
                  `• Products: ${res.counts.products}\n` +
                  `• Categories: ${res.counts.categories}\n` +
                  `• Sales History: ${res.counts.sales}\n` +
                  `• Stock Movements: ${res.counts.stockMovements}\n` +
                  `• Payments: ${res.counts.payments}`,
              });
            } catch (err) {
              setIsRestoring(false);
              showDialog({
                type: 'error',
                title: 'Restore Failed',
                message: err instanceof Error ? err.message : String(err),
              });
            }
          },
        },
      ],
    });
  };

  const handleSeedDemoProducts = () => {
    showDialog({
      type: 'info',
      title: 'Load 50 Test Products?',
      message: 'This will insert 50 Sri Lankan retail products across 6 departments (Beverages, Snacks, Dairy, Groceries, Bakery, Household) with opening inventory.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Load 50 Products',
          style: 'default',
          onPress: async () => {
            try {
              const res = await db.seedDemoData();
              await loadSettings();
              showToast({
                type: 'success',
                title: 'Demo Catalog Loaded',
                message: `Added ${res.productsCount} products across ${res.categoriesCount} departments.`,
              });
            } catch (e) {
              showToast({ type: 'error', title: 'Seed Failed', message: String(e) });
            }
          },
        },
      ],
    });
  };

  const handleClearAllTestData = () => {
    showDialog({
      type: 'error',
      title: 'Clear All Database Data?',
      message: 'Warning: This will permanently wipe all products, categories, inventory ledger, and sales history. Invoice numbering will reset to 1.',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear All Data',
          style: 'destructive',
          onPress: async () => {
            try {
              await db.clearAllTestData();
              await loadSettings();
              showToast({
                type: 'success',
                title: 'Database Cleared',
                message: 'All products, categories, and sales have been reset.',
              });
            } catch (e) {
              showToast({ type: 'error', title: 'Clear Failed', message: String(e) });
            }
          },
        },
      ],
    });
  };

  const taxPct = (parseInt(taxRateBps, 10) / 100).toFixed(2);

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <Header
        title={t('settings_title')}
        subtitle="Configuration & Operations"
      />

      <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
        {/* Reports & Auditing */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Analytics & Auditing</Text>
          <Card style={styles.card}>
            <TouchableOpacity style={styles.row} onPress={openReportsModal}>
              <View style={styles.infoCol}>
                <Text style={[styles.itemTitle, { color: colors.text }]}>Daily Reports & Z-Report</Text>
                <Text style={[styles.itemSub, { color: colors.textSecondary }]}>View profit, sales breakdown, and share daily audit</Text>
              </View>
              <Badge label="Active" variant="success" />
            </TouchableOpacity>
          </Card>
        </View>

        {/* Dynamic Light/Dark Theme */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('theme')}</Text>
          <Card style={styles.card}>
            <Text style={[styles.settingSubtitle, { color: colors.textSecondary }]}>{t('theme_sub')}</Text>
            <View style={styles.segmentedRow}>
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  themePreference === 'system' && { backgroundColor: colors.accent, borderColor: colors.accent }
                ]}
                onPress={() => setThemePreference('system')}
              >
                <Ionicons
                  name="phone-portrait-outline"
                  size={16}
                  color={themePreference === 'system' ? colors.white : colors.text}
                />
                <Text style={[
                  styles.segmentText,
                  { color: colors.text },
                  themePreference === 'system' && { color: colors.white, fontWeight: '700' }
                ]}>
                  {t('theme_system')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  themePreference === 'light' && { backgroundColor: colors.accent, borderColor: colors.accent }
                ]}
                onPress={() => setThemePreference('light')}
              >
                <Ionicons
                  name="sunny-outline"
                  size={16}
                  color={themePreference === 'light' ? colors.white : colors.text}
                />
                <Text style={[
                  styles.segmentText,
                  { color: colors.text },
                  themePreference === 'light' && { color: colors.white, fontWeight: '700' }
                ]}>
                  {t('theme_light')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  themePreference === 'dark' && { backgroundColor: colors.accent, borderColor: colors.accent }
                ]}
                onPress={() => setThemePreference('dark')}
              >
                <Ionicons
                  name="moon-outline"
                  size={16}
                  color={themePreference === 'dark' ? colors.white : colors.text}
                />
                <Text style={[
                  styles.segmentText,
                  { color: colors.text },
                  themePreference === 'dark' && { color: colors.white, fontWeight: '700' }
                ]}>
                  {t('theme_dark')}
                </Text>
              </TouchableOpacity>
            </View>
          </Card>
        </View>

        {/* Application Language (English & Sinhala) */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{t('language')}</Text>
          <Card style={styles.card}>
            <Text style={[styles.settingSubtitle, { color: colors.textSecondary }]}>{t('language_sub')}</Text>
            <View style={styles.segmentedRow}>
              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  language === 'en' && { backgroundColor: colors.accent, borderColor: colors.accent }
                ]}
                onPress={() => setLanguage('en')}
              >
                <Ionicons
                  name="globe-outline"
                  size={16}
                  color={language === 'en' ? colors.white : colors.text}
                />
                <Text style={[
                  styles.segmentText,
                  { color: colors.text },
                  language === 'en' && { color: colors.white, fontWeight: '700' }
                ]}>
                  {t('lang_en')}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.segmentBtn,
                  { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  language === 'si' && { backgroundColor: colors.accent, borderColor: colors.accent }
                ]}
                onPress={() => setLanguage('si')}
              >
                <Ionicons
                  name="language-outline"
                  size={16}
                  color={language === 'si' ? colors.white : colors.text}
                />
                <Text style={[
                  styles.segmentText,
                  { color: colors.text },
                  language === 'si' && { color: colors.white, fontWeight: '700' }
                ]}>
                  {t('lang_si')}
                </Text>
              </TouchableOpacity>
            </View>
          </Card>
        </View>

        {/* Store & Profile */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Store Configuration</Text>
          <Card style={styles.card}>
            <TouchableOpacity style={styles.row} onPress={openProfileModal}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Business Profile</Text>
                <Text style={styles.itemSub}>
                  {storeName}{storePhone ? ` · ${storePhone}` : ''}
                </Text>
              </View>
              <Badge label="Configure" variant="neutral" />
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.row} onPress={openTaxModal}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Tax / VAT Settings</Text>
                <Text style={styles.itemSub}>
                  Current: {taxPct}% {taxInclusive === '1' ? '(Inclusive)' : '(Exclusive)'}
                </Text>
              </View>
              <Badge label={`${taxPct}%`} variant={taxRateBps === '0' ? 'neutral' : 'success'} />
            </TouchableOpacity>
          </Card>
        </View>

        {/* Security & Access Control */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Security & Access Control</Text>
          <Card style={styles.card}>
            <TouchableOpacity style={styles.row} onPress={openPinModal}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Manager Security PIN</Text>
                <Text style={styles.itemSub}>
                  {managerPin ? '•••• (PIN Configured)' : 'Disabled (Open Access)'}
                </Text>
              </View>
              <Badge label={managerPin ? 'Enabled' : 'Disabled'} variant={managerPin ? 'success' : 'neutral'} />
            </TouchableOpacity>
            {managerPin ? (
              <>
                <View style={styles.divider} />
                <TouchableOpacity style={styles.row} onPress={toggleRefundPin}>
                  <View style={styles.infoCol}>
                    <Text style={styles.itemTitle}>Require PIN for Refunds</Text>
                    <Text style={styles.itemSub}>Prompt for Manager PIN on full/partial returns</Text>
                  </View>
                  <Badge label={requireRefundPin === '1' ? 'Active' : 'Off'} variant={requireRefundPin === '1' ? 'success' : 'neutral'} />
                </TouchableOpacity>
              </>
            ) : null}
          </Card>
        </View>

        {/* Currency & Regional */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Currency & Regional</Text>
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Default Currency</Text>
                <Text style={styles.itemSub}>Sri Lankan Rupee (LKR · Rs.)</Text>
              </View>
              <Badge label="LKR (Default)" variant="success" />
            </View>
          </Card>
        </View>

        {/* Hardware & Peripherals */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hardware & Receipts</Text>
          <Card style={styles.card}>
            <TouchableOpacity
              style={styles.row}
              onPress={() => {
                setShowSamplePreview(false);
                setPrinterModalVisible(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Configure Bluetooth Thermal Printer"
            >
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Bluetooth Thermal Printer</Text>
                <Text style={styles.itemSub}>
                  {connectedPrinter
                    ? `${connectedPrinter.name} · ${printerPaperWidth}mm${printerAutoPrint === '1' ? ' · Auto-Print' : ''}`
                    : `${savedPrinterName ? `Last: ${savedPrinterName}` : 'ESC/POS Thermal'} · ${printerPaperWidth}mm${printerAutoPrint === '1' ? ' · Auto-Print' : ''}`}
                </Text>
              </View>
              <Badge
                label={connectedPrinter ? 'Connected' : 'Configure'}
                variant={connectedPrinter ? 'success' : 'neutral'}
              />
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity
              style={styles.row}
              onPress={handleCameraRowPress}
              accessibilityRole="button"
              accessibilityLabel="Barcode Camera Scanner status"
            >
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Barcode Camera Scanner</Text>
                <Text style={styles.itemSub}>
                  {cameraPermission?.granted
                    ? 'Phone camera scanning ready in Billing & Products'
                    : 'Tap to grant phone camera permission for barcode scanning'}
                </Text>
              </View>
              <Badge
                label={cameraPermission?.granted ? 'Active' : 'Enable'}
                variant={cameraPermission?.granted ? 'success' : 'warning'}
              />
            </TouchableOpacity>
          </Card>
        </View>

        {/* Database & Offline Storage */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Data & Offline Storage</Text>
          <Card style={styles.card}>
            <View style={styles.row}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Local Database Engine</Text>
                <Text style={styles.itemSub}>expo-sqlite ACID local store (Shared connection)</Text>
              </View>
              <Badge label="Configured" variant="success" />
            </View>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.row} onPress={exportBackup}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Database Backup & Export</Text>
                <Text style={styles.itemSub}>Export complete catalog, sales & stock as JSON</Text>
              </View>
              <Badge label="Export" variant="neutral" />
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.row} onPress={() => setRestoreModalVisible(true)}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Disaster Recovery & Restore</Text>
                <Text style={styles.itemSub}>Validate schema, foreign keys & restore database from JSON</Text>
              </View>
              <Badge label="Restore" variant="neutral" />
            </TouchableOpacity>
          </Card>
        </View>

        {/* Testing & Demo Tools */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Testing & Catalog Tools</Text>
          <Card style={styles.card}>
            <TouchableOpacity style={styles.row} onPress={handleSeedDemoProducts}>
              <View style={styles.infoCol}>
                <Text style={styles.itemTitle}>Load 50 Test Products</Text>
                <Text style={styles.itemSub}>Seeds 50 retail items across 6 departments with opening stock</Text>
              </View>
              <Badge label="Load 50" variant="success" />
            </TouchableOpacity>
            <View style={styles.divider} />
            <TouchableOpacity style={styles.row} onPress={handleClearAllTestData}>
              <View style={styles.infoCol}>
                <Text style={[styles.itemTitle, { color: isDark ? colors.dangerDark : colors.danger }]}>Clear All Database Data</Text>
                <Text style={styles.itemSub}>Permanently wipes all catalog, inventory, and sales history</Text>
              </View>
              <Badge label="Reset All" variant="danger" />
            </TouchableOpacity>
          </Card>
        </View>

        {/* App Info */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>SmartPOS v1.0.0 (Phase 4 Active)</Text>
          <Text style={styles.footerSub}>TechknowLK Mobile Applications</Text>
        </View>
      </ScrollView>

      {/* Profile Edit Modal */}
      <Modal visible={profileModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Business Profile</Text>
            <Text style={[styles.modalSub, { color: colors.textSecondary }]}>Appears on itemized receipts and reports</Text>
            <ScrollView style={styles.modalForm}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Store Name</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editStoreName}
                onChangeText={setEditStoreName}
                placeholder="Store Name"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Phone Number</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editStorePhone}
                onChangeText={setEditStorePhone}
                placeholder="e.g. +94 77 123 4567"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
              />
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Address / Location</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editStoreAddress}
                onChangeText={setEditStoreAddress}
                placeholder="e.g. 123 Main St, Colombo"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Tax / Business Reg No</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editTaxId}
                onChangeText={setEditTaxId}
                placeholder="e.g. VAT-123456"
                placeholderTextColor={colors.textMuted}
              />
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Receipt Footer Message</Text>
              <TextInput
                style={[styles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                value={editReceiptFooter}
                onChangeText={setEditReceiptFooter}
                placeholder="Thank you for shopping with us!"
                placeholderTextColor={colors.textMuted}
              />
            </ScrollView>
            <View style={styles.modalActions}>
              <Button title="Cancel" variant="outline" onPress={() => setProfileModalVisible(false)} style={styles.actionBtn} />
              <Button title="Save Profile" variant="primary" onPress={saveProfile} style={styles.actionBtn} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Tax Rate Modal */}
      <Modal visible={taxModalVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Tax / VAT Settings</Text>
            <Text style={[styles.modalSub, { color: colors.textSecondary }]}>Enter basis points (e.g. 1500 = 15.00%, 0 = exempt)</Text>
            <TextInput
              style={[styles.input, { marginTop: spacing.md, backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
              value={editTaxRateBps}
              onChangeText={setEditTaxRateBps}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
            />
            <View style={[styles.modalActions, { marginTop: spacing.lg }]}>
              <Button title="Cancel" variant="outline" onPress={() => setTaxModalVisible(false)} style={styles.actionBtn} />
              <Button title="Save Tax" variant="primary" onPress={saveTax} style={styles.actionBtn} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Manager PIN Modal */}
      <Modal visible={pinModalVisible} animationType="fade" transparent onRequestClose={() => setPinModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Manager Security PIN</Text>
            <Text style={[styles.modalSub, { color: colors.textSecondary }]}>Enter a 4-digit PIN to protect refunds and managerial operations. Leave blank to disable.</Text>
            <TextInput
              style={[styles.input, { marginTop: spacing.md, textAlign: 'center', fontSize: 24, letterSpacing: 8, backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
              value={editPin}
              onChangeText={setEditPin}
              placeholder="••••"
              placeholderTextColor={colors.textMuted}
              keyboardType="number-pad"
              maxLength={6}
              secureTextEntry
            />
            <View style={[styles.modalActions, { marginTop: spacing.lg }]}>
              <Button title="Cancel" variant="outline" onPress={() => setPinModalVisible(false)} style={styles.actionBtn} />
              <Button title="Save PIN" variant="primary" onPress={savePin} style={styles.actionBtn} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Reports & Z-Report Modal */}
      <Modal visible={reportsModalVisible} animationType="slide">
        <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background }]}>
          <Header
            title="Sales & Profit Reports"
            subtitle="Financial Performance & Z-Report"
          />
          <View style={styles.reportTabs}>
            {(['today', 'week', 'month'] as const).map((p) => {
              const isActive = reportPeriod === p;
              return (
                <TouchableOpacity
                  key={p}
                  style={[
                    styles.reportTab,
                    {
                      backgroundColor: isActive ? colors.accent : colors.surface,
                      borderColor: isActive ? colors.accent : colors.border,
                    },
                  ]}
                  onPress={() => { setReportPeriod(p); loadReport(p); }}
                >
                  <Text
                    style={[
                      styles.reportTabText,
                      { color: isActive ? colors.white : colors.textSecondary },
                    ]}
                  >
                    {p === 'today' ? 'Today' : p === 'week' ? 'Last 7 Days' : 'Last 30 Days'}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <ScrollView contentContainerStyle={styles.reportScroll}>
            {reportData && (
              <>
                <View style={styles.reportGrid}>
                  <Card style={styles.reportCard}>
                    <Text style={[styles.reportCardLabel, { color: colors.textSecondary }]}>Net Sales</Text>
                    <Text style={[styles.reportCardVal, { color: colors.text }]}>{money(reportData.net_sales_cents)}</Text>
                    <Text style={[styles.reportCardSub, { color: colors.textMuted }]}>After refunds deducted</Text>
                  </Card>
                  <Card style={styles.reportCard}>
                    <Text style={[styles.reportCardLabel, { color: colors.textSecondary }]}>Est. Gross Profit</Text>
                    <Text style={[styles.reportCardVal, { color: colors.text }]}>{money(reportData.gross_profit_cents)}</Text>
                    <Text style={[styles.reportCardSub, { color: colors.textMuted }]}>{reportData.profit_margin_pct}% margin</Text>
                  </Card>
                  <Card style={styles.reportCard}>
                    <Text style={[styles.reportCardLabel, { color: colors.textSecondary }]}>Transactions</Text>
                    <Text style={[styles.reportCardVal, { color: colors.text }]}>{reportData.transaction_count}</Text>
                    <Text style={[styles.reportCardSub, { color: colors.textMuted }]}>{reportData.completed_sales_count} sales · {reportData.refunds_count} refunds</Text>
                  </Card>
                  <Card style={styles.reportCard}>
                    <Text style={[styles.reportCardLabel, { color: colors.textSecondary }]}>Cost of Goods (COGS)</Text>
                    <Text style={[styles.reportCardVal, { color: colors.text }]}>{money(reportData.cogs_cents)}</Text>
                    <Text style={[styles.reportCardSub, { color: colors.textMuted }]}>Product cost snapshot</Text>
                  </Card>
                </View>

                {/* Tender Breakdown */}
                <Text style={[styles.reportSectionHeader, { color: colors.textSecondary }]}>Payment Breakdown</Text>
                <Card style={styles.card}>
                  {reportData.payments.length === 0 ? (
                    <Text style={[styles.itemSub, { color: colors.textSecondary }]}>No payments recorded in this period</Text>
                  ) : (
                    reportData.payments.map((p, idx) => (
                      <React.Fragment key={p.method}>
                        {idx > 0 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
                        <View style={styles.row}>
                          <Text style={[styles.itemTitle, { color: colors.text, textTransform: 'capitalize' }]}>{p.method}</Text>
                          <Text style={[styles.itemTitle, { color: colors.text }]}>{money(p.total_cents)} ({p.count})</Text>
                        </View>
                      </React.Fragment>
                    ))
                  )}
                </Card>

                {/* Top Products */}
                {reportData.top_products.length > 0 && (
                  <>
                    <Text style={[styles.reportSectionHeader, { color: colors.textSecondary }]}>Top Selling Products</Text>
                    <Card style={styles.card}>
                      {reportData.top_products.map((prod, idx) => (
                        <React.Fragment key={prod.product_id}>
                          {idx > 0 && <View style={[styles.divider, { backgroundColor: colors.border }]} />}
                          <View style={styles.row}>
                            <View style={styles.infoCol}>
                              <Text style={[styles.itemTitle, { color: colors.text }]}>{prod.product_name}</Text>
                              <Text style={[styles.itemSub, { color: colors.textSecondary }]}>Qty: {(prod.quantity_milli / 1000).toFixed(1)} units</Text>
                            </View>
                            <Text style={[styles.itemTitle, { color: colors.accent }]}>{money(prod.revenue_cents)}</Text>
                          </View>
                        </React.Fragment>
                      ))}
                    </Card>
                  </>
                )}

                <View style={styles.reportBtnRow}>
                  <Button
                    title="Share Daily Z-Report"
                    variant="primary"
                    onPress={shareZReport}
                    style={{ flex: 1 }}
                  />
                </View>
              </>
            )}
            <View style={{ height: spacing.xl }} />
          </ScrollView>

          <View style={styles.reportFooterClose}>
            <Button title="Close Reports" variant="outline" onPress={() => setReportsModalVisible(false)} />
          </View>
        </SafeAreaView>
      </Modal>

      {/* Disaster Recovery / Restore Modal */}
      <Modal visible={restoreModalVisible} animationType="slide" transparent onRequestClose={() => setRestoreModalVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '92%', width: '92%', maxWidth: 500, backgroundColor: colors.surface }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="shield-checkmark-outline" size={22} color={colors.accent} />
                <Text style={[styles.modalTitle, { color: colors.text }]}>Database Disaster Recovery</Text>
              </View>
              <TouchableOpacity onPress={() => setRestoreModalVisible(false)} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: spacing.md }}>
              <View style={[styles.warningBox, isDark && { backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                <Ionicons name="warning-outline" size={18} color={isDark ? '#FBBF24' : '#D97706'} />
                <Text style={[styles.warningBoxText, { color: isDark ? '#FBBF24' : '#B45309' }]}>
                  Restoring replaces current local database records with the imported snapshot. Operations are wrapped in an atomic SQLite transaction.
                </Text>
              </View>

              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Backup JSON Payload</Text>
              <TextInput
                style={[styles.restoreTextArea, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
                multiline
                numberOfLines={8}
                value={restoreJsonInput}
                onChangeText={(text) => {
                  setRestoreJsonInput(text);
                  setRestoreValidation(null);
                }}
                placeholder="Paste backup JSON string here..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
              />

              <View style={{ flexDirection: 'row', gap: spacing.xs, marginVertical: spacing.sm }}>
                <Button
                  title="Validate Schema"
                  variant="outline"
                  onPress={handleValidateBackup}
                  disabled={!restoreJsonInput.trim() || isRestoring}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Load Preview"
                  variant="outline"
                  onPress={handleLoadCurrentBackupPreview}
                  disabled={isRestoring}
                  style={{ flex: 1 }}
                />
                <Button
                  title="Clear"
                  variant="outline"
                  onPress={() => {
                    setRestoreJsonInput('');
                    setRestoreValidation(null);
                  }}
                  disabled={!restoreJsonInput || isRestoring}
                />
              </View>

              {/* Validation Status Indicator */}
              {restoreValidation && (
                <View style={[styles.validationCard, restoreValidation.valid ? styles.validationCardSuccess : styles.validationCardError]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Ionicons
                      name={restoreValidation.valid ? 'checkmark-circle' : 'alert-circle'}
                      size={18}
                      color={restoreValidation.valid ? colors.success : colors.danger}
                    />
                    <Text style={[styles.validationTitle, { color: restoreValidation.valid ? colors.success : colors.danger }]}>
                      {restoreValidation.valid ? 'Schema & Foreign Keys Validated' : 'Validation Failed'}
                    </Text>
                  </View>

                  {restoreValidation.valid ? (
                    <View style={styles.statsGrid}>
                      <Text style={[styles.statLine, { color: colors.text }]}>• Format Version: <Text style={{ fontWeight: '700' }}>{restoreValidation.version}</Text></Text>
                      <Text style={[styles.statLine, { color: colors.text }]}>• Products: <Text style={{ fontWeight: '700' }}>{restoreValidation.counts?.products}</Text></Text>
                      <Text style={[styles.statLine, { color: colors.text }]}>• Categories: <Text style={{ fontWeight: '700' }}>{restoreValidation.counts?.categories}</Text></Text>
                      <Text style={[styles.statLine, { color: colors.text }]}>• Sales Records: <Text style={{ fontWeight: '700' }}>{restoreValidation.counts?.sales}</Text></Text>
                      <Text style={[styles.statLine, { color: colors.text }]}>• Stock Ledger: <Text style={{ fontWeight: '700' }}>{restoreValidation.counts?.stock_movements}</Text></Text>
                      <Text style={[styles.statLine, { color: colors.text }]}>• Payments: <Text style={{ fontWeight: '700' }}>{restoreValidation.counts?.payments}</Text></Text>
                    </View>
                  ) : (
                    <Text style={[styles.statErrorText, { color: colors.danger }]}>{restoreValidation.error}</Text>
                  )}
                </View>
              )}

              <View style={{ marginTop: spacing.md, gap: spacing.sm }}>
                <Button
                  title={isRestoring ? 'Restoring Database…' : 'Execute Restore (Atomic Transaction)'}
                  onPress={executeRestore}
                  disabled={!restoreValidation?.valid || isRestoring}
                />
                <Button
                  title="Cancel"
                  variant="outline"
                  onPress={() => setRestoreModalVisible(false)}
                  disabled={isRestoring}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Bluetooth Thermal Printer & Receipt Setup Modal */}
      <Modal
        visible={printerModalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setPrinterModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <View style={[styles.printerIconBadge, { backgroundColor: colors.primaryTint }]}>
                  <Ionicons name="print-outline" size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>Thermal Printer & Receipts</Text>
                  <Text style={styles.printerHeaderSub}>
                    {connectedPrinter ? `Connected: ${connectedPrinter.name}` : 'ESC/POS 58mm & 80mm Setup'}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setPrinterModalVisible(false)}
                style={styles.modalCloseCircle}
                accessibilityLabel="Close printer settings"
              >
                <Ionicons name="close" size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: spacing.sm, gap: spacing.md }}>
              {/* Bridge Mode Info Notice */}
              <View style={styles.printerInfoBanner}>
                <Ionicons name="bluetooth" size={16} color={colors.accent} />
                <Text style={styles.printerInfoBannerText}>
                  ESC/POS Bridge Mode active. Test receipt layouts, 58mm/80mm formatting, and simulated BLE printing without physical hardware.
                </Text>
              </View>

              {/* Paper Width Selector */}
              <View>
                <Text style={styles.printerSectionLabel}>Receipt Paper Width</Text>
                <View style={styles.segmentedRow}>
                  {(['58', '80'] as const).map((w) => {
                    const active = printerPaperWidth === w;
                    return (
                      <TouchableOpacity
                        key={w}
                        style={[
                          styles.segmentBtn,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                          active && { backgroundColor: colors.accent, borderColor: colors.accent },
                        ]}
                        onPress={() => handleSelectPaperWidth(w)}
                      >
                        <Ionicons
                          name="receipt-outline"
                          size={15}
                          color={active ? colors.white : colors.text}
                        />
                        <Text
                          style={[
                            styles.segmentText,
                            { color: active ? colors.white : colors.text },
                            active && { fontWeight: '700' },
                          ]}
                        >
                          {w}mm ({w === '80' ? '48' : '32'} cols)
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Auto-Print Toggle */}
              <TouchableOpacity
                style={styles.printerToggleRow}
                onPress={handleToggleAutoPrint}
                activeOpacity={0.8}
              >
                <View style={styles.infoCol}>
                  <Text style={styles.itemTitle}>Auto-Print on Checkout</Text>
                  <Text style={styles.itemSub}>Automatically print receipt when a sale completes</Text>
                </View>
                <Badge
                  label={printerAutoPrint === '1' ? 'Enabled' : 'Off'}
                  variant={printerAutoPrint === '1' ? 'success' : 'neutral'}
                />
              </TouchableOpacity>

              {/* Bluetooth Printer Devices */}
              <View style={{ gap: spacing.xs }}>
                <View style={styles.printerDeviceHeader}>
                  <Text style={styles.printerSectionLabel}>Available Printers</Text>
                  <TouchableOpacity
                    style={styles.scanChipBtn}
                    onPress={handleScanPrinters}
                    disabled={isScanningPrinters}
                  >
                    {isScanningPrinters ? (
                      <ActivityIndicator size="small" color={colors.accent} />
                    ) : (
                      <Ionicons name="refresh" size={14} color={colors.accent} />
                    )}
                    <Text style={styles.scanChipText}>
                      {isScanningPrinters ? 'Scanning…' : 'Scan'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.printerDeviceList}>
                  {printerDevices.map((device, idx) => {
                    const isConnected = connectedPrinter?.id === device.id && device.connected;
                    return (
                      <React.Fragment key={device.id}>
                        {idx > 0 && <View style={styles.printerDeviceDivider} />}
                        <View style={styles.printerDeviceRow}>
                          <View style={[styles.printerDeviceIcon, { backgroundColor: isConnected ? colors.successLight : colors.primaryTint }]}>
                            <Ionicons
                              name="print"
                              size={16}
                              color={isConnected ? colors.successDark : colors.accent}
                            />
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.printerDeviceName} numberOfLines={1}>{device.name}</Text>
                            <Text style={styles.printerDeviceMeta}>
                              {device.macAddress || device.id}
                              {device.rssi ? ` · ${device.rssi} dBm` : ''}
                            </Text>
                          </View>
                          {isConnected ? (
                            <TouchableOpacity
                              style={styles.disconnectChip}
                              onPress={handleDisconnectPrinter}
                            >
                              <Text style={styles.disconnectChipText}>Disconnect</Text>
                            </TouchableOpacity>
                          ) : (
                            <TouchableOpacity
                              style={styles.connectChip}
                              onPress={() => handleConnectPrinter(device)}
                            >
                              <Text style={styles.connectChipText}>Connect</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </React.Fragment>
                    );
                  })}
                </View>
              </View>

              {/* Collapsible Live Sample Receipt Preview */}
              {showSamplePreview && (
                <View style={styles.sampleReceiptBox}>
                  <Text style={styles.sampleReceiptLabel}>
                    Sample {printerPaperWidth}mm ESC/POS Layout
                  </Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                    <Text style={styles.sampleReceiptText}>{sampleReceiptText}</Text>
                  </ScrollView>
                </View>
              )}

              {/* Bottom Actions */}
              <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <Button
                    title={showSamplePreview ? 'Hide Preview' : `Preview ${printerPaperWidth}mm`}
                    variant="outline"
                    onPress={() => setShowSamplePreview((v) => !v)}
                    style={{ flex: 1 }}
                  />
                  <Button
                    title={isTestPrinting ? 'Printing…' : 'Test Print'}
                    variant="primary"
                    onPress={handleTestPrint}
                    disabled={isTestPrinting}
                    style={{ flex: 1 }}
                  />
                </View>
                <Button
                  title="Done"
                  variant="outline"
                  onPress={() => setPrinterModalVisible(false)}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    container: {
      padding: spacing.lg,
      paddingBottom: 100,
      gap: spacing.lg,
    },
    section: {
      gap: spacing.sm,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
    },
    card: {
      padding: spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      minHeight: spacing.touchTarget,
    },
    infoCol: {
      flex: 1,
      marginRight: spacing.md,
    },
    itemTitle: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    itemSub: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    divider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.sm,
    },
    footer: {
      alignItems: 'center',
      marginTop: spacing.md,
      marginBottom: spacing.xl,
    },
    footerText: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    footerSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    modalOverlay: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(0,0,0,0.72)' : 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      padding: spacing.lg,
    },
    modalContent: {
      backgroundColor: colors.surface,
      borderRadius: 12,
      padding: spacing.lg,
      maxHeight: '85%',
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    modalTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    modalSub: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 4,
      marginBottom: spacing.md,
    },
    modalForm: {
      maxHeight: 320,
    },
    inputLabel: {
      fontSize: 12,
      fontWeight: '600',
      color: colors.textSecondary,
      marginTop: spacing.sm,
      marginBottom: 4,
    },
    input: {
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      fontSize: 15,
      color: colors.text,
      backgroundColor: colors.background,
      minHeight: 44,
    },
    modalActions: {
      flexDirection: 'row',
      gap: spacing.md,
      marginTop: spacing.lg,
    },
    actionBtn: {
      flex: 1,
    },
    reportTabs: {
      flexDirection: 'row',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: spacing.sm,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    reportTab: {
      flex: 1,
      paddingVertical: spacing.sm,
      alignItems: 'center',
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    reportTabActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    reportTabText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    reportTabTextActive: {
      color: colors.white,
    },
    reportScroll: {
      padding: spacing.lg,
      gap: spacing.md,
    },
    reportGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    reportCard: {
      flexBasis: '47%',
      flexGrow: 1,
      padding: spacing.md,
    },
    reportCardLabel: {
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    reportCardVal: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginTop: 4,
    },
    reportCardSub: {
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
    reportSectionHeader: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textSecondary,
      marginTop: spacing.sm,
    },
    reportBtnRow: {
      marginTop: spacing.md,
    },
    reportFooterClose: {
      padding: spacing.lg,
      borderTopWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surface,
    },
    warningBox: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      backgroundColor: isDark ? 'rgba(245, 158, 11, 0.15)' : 'rgba(217, 119, 6, 0.12)',
      borderWidth: 1,
      borderColor: isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(217, 119, 6, 0.3)',
      borderRadius: 10,
      padding: spacing.sm,
      marginBottom: spacing.md,
    },
    warningBoxText: {
      flex: 1,
      fontSize: 12,
      color: isDark ? '#FBBF24' : '#B45309',
      lineHeight: 16,
      fontWeight: '500',
    },
    restoreTextArea: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: spacing.md,
      color: colors.text,
      fontSize: 11,
      fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
      height: 120,
      textAlignVertical: 'top',
    },
    validationCard: {
      borderRadius: 10,
      borderWidth: 1,
      padding: spacing.sm,
      marginTop: spacing.xs,
    },
    validationCardSuccess: {
      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : 'rgba(16, 185, 129, 0.08)',
      borderColor: 'rgba(16, 185, 129, 0.35)',
    },
    validationCardError: {
      backgroundColor: isDark ? 'rgba(239, 68, 68, 0.14)' : 'rgba(239, 68, 68, 0.08)',
      borderColor: 'rgba(239, 68, 68, 0.35)',
    },
    validationTitle: {
      fontSize: 13,
      fontWeight: '700',
    },
    statsGrid: {
      gap: 2,
      marginTop: 4,
    },
    statLine: {
      fontSize: 12,
      color: colors.text,
    },
    statErrorText: {
      fontSize: 12,
      color: colors.dangerDark,
      marginTop: 2,
      fontWeight: '500',
    },
    settingSubtitle: {
      fontSize: 12,
      marginBottom: spacing.sm,
    },
    segmentedRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: 2,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingVertical: spacing.sm + 2,
      paddingHorizontal: spacing.xs,
      borderRadius: 8,
      borderWidth: 1,
    },
    segmentText: {
      fontSize: 12,
      fontWeight: '600',
    },

    // Printer Configuration Modal
    printerIconBadge: {
      width: 38,
      height: 38,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    printerHeaderSub: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 1,
    },
    modalCloseCircle: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.backgroundSecondary,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    printerInfoBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: spacing.sm,
      borderRadius: 10,
      backgroundColor: colors.primaryTint,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(59, 130, 246, 0.35)' : '#BFDBFE',
    },
    printerInfoBannerText: {
      flex: 1,
      fontSize: 12,
      color: isDark ? '#93C5FD' : '#1D4ED8',
      lineHeight: 16,
      fontWeight: '500',
    },
    printerSectionLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.4,
      marginBottom: 6,
    },
    printerToggleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: spacing.md,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.backgroundSecondary,
    },
    printerDeviceHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    scanChipBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
      backgroundColor: colors.primaryTint,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : '#BFDBFE',
    },
    scanChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.accent,
    },
    printerDeviceList: {
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.backgroundSecondary,
      overflow: 'hidden',
    },
    printerDeviceRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
    },
    printerDeviceDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginHorizontal: spacing.md,
    },
    printerDeviceIcon: {
      width: 34,
      height: 34,
      borderRadius: 17,
      alignItems: 'center',
      justifyContent: 'center',
    },
    printerDeviceName: {
      fontSize: 14,
      fontWeight: '700',
      color: colors.text,
    },
    printerDeviceMeta: {
      fontSize: 11,
      color: colors.textSecondary,
      marginTop: 1,
    },
    connectChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.accent,
    },
    connectChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.white,
    },
    disconnectChip: {
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: colors.dangerLight,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(248, 113, 113, 0.35)' : 'rgba(239, 68, 68, 0.3)',
    },
    disconnectChipText: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.dangerDark,
    },
    sampleReceiptBox: {
      backgroundColor: '#FEFEFE',
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 10,
      padding: spacing.md,
    },
    sampleReceiptLabel: {
      fontSize: 11,
      fontWeight: '700',
      color: '#475569',
      marginBottom: 6,
      textTransform: 'uppercase',
    },
    sampleReceiptText: {
      fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
      fontSize: 11,
      color: '#111111',
      lineHeight: 15,
    },
  });
