import React, { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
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
import type { Category, Product, StockMovement } from '../../src/db/types';
import type { Supplier } from '../../src/db/repositories/SupplierRepository';
import type { Purchase } from '../../src/db/repositories/PurchaseRepository';
import { spacing, shadows, type ThemeColors } from '../../src/ui/theme';
import { useTheme } from '../../src/ui/ThemeContext';
import { useLanguage } from '../../src/i18n/LanguageContext';
import { useNotification } from '../../src/ui/NotificationContext';
import { Header } from '../../src/ui/components/Header';
import { EmptyState } from '../../src/ui/components/EmptyState';
import { Button } from '../../src/ui/components/Button';
import { BarcodeScannerModal } from '../../src/ui/components/BarcodeScannerModal';

type InventoryTab = 'products' | 'movements' | 'lowStock' | 'suppliers';
type Draft = {
  name: string;
  name_en: string;
  name_si: string;
  category_id: string;
  sku: string;
  barcode: string;
  unit: string;
  price: string;
  cost: string;
  stock: string;
  low_stock_threshold: string;
};
type MovementRow = StockMovement & { product_name: string; unit: string };
type PurchaseRow = Purchase & { supplier_name: string | null };
type PurchaseDraftLine = { product_id: string; quantity: string; unit_cost: string };

const COMMON_UNITS = ['pcs', 'kg', 'g', 'l', 'ml', 'pkt', 'bottle'];

const emptyDraft: Draft = {
  name: '',
  name_en: '',
  name_si: '',
  category_id: '',
  sku: '',
  barcode: '',
  unit: 'pcs',
  price: '',
  cost: '',
  stock: '0',
  low_stock_threshold: '5',
};
const moneyText = (cents: number) => `LKR ${(cents / 100).toFixed(2)}`;
const moneyCents = (s: string) => Math.round(Number(s) * 100);
const movementTitle = (type: string) =>
  ({
    initial_stock: 'Opening stock',
    sale: 'Sale',
    sale_refund: 'Refund returned',
    adjustment_add: 'Stock added',
    adjustment_remove: 'Stock removed',
    purchase_received: 'Purchase received',
    wastage: 'Wastage',
  } as Record<string, string>)[type] ?? 'Stock movement';

export default function ProductsScreen() {
  const db = useDb();
  const { colors, isDark } = useTheme();
  const { language, t, getProductName } = useLanguage();
  const { showToast, showDialog } = useNotification();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [activeTab, setActiveTab] = useState<InventoryTab>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [barcodeScannerOpen, setBarcodeScannerOpen] = useState(false);
  const [searchScannerOpen, setSearchScannerOpen] = useState(false);

  // Category modal
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [newCatName, setNewCatName] = useState('');

  // Quick category creation inside product form
  const [quickCatOpen, setQuickCatOpen] = useState(false);
  const [quickCatName, setQuickCatName] = useState('');
  const [quickCatSaving, setQuickCatSaving] = useState(false);

  // Stock Adjustment
  const [adjustmentOpen, setAdjustmentOpen] = useState(false);
  const [adjustmentProductId, setAdjustmentProductId] = useState('');
  const [adjustmentDirection, setAdjustmentDirection] = useState<'add' | 'remove'>('add');
  const [adjustmentQuantity, setAdjustmentQuantity] = useState('');
  const [adjustmentNote, setAdjustmentNote] = useState('');
  const [adjustmentSaving, setAdjustmentSaving] = useState(false);

  // Manager PIN authorization state
  const [managerPin, setManagerPin] = useState('');
  const [pinModalVisible, setPinModalVisible] = useState(false);
  const [enteredPin, setEnteredPin] = useState('');

  // Suppliers & Purchases
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRow[]>([]);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [supplierName, setSupplierName] = useState('');
  const [supplierPhone, setSupplierPhone] = useState('');
  const [supplierEmail, setSupplierEmail] = useState('');
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [purchaseSupplierId, setPurchaseSupplierId] = useState<string | null>(null);
  const [purchaseReference, setPurchaseReference] = useState('');
  const [purchaseNote, setPurchaseNote] = useState('');
  const [purchaseProductId, setPurchaseProductId] = useState('');
  const [purchaseQuantity, setPurchaseQuantity] = useState('1');
  const [purchaseUnitCost, setPurchaseUnitCost] = useState('0.00');
  const [purchaseLines, setPurchaseLines] = useState<PurchaseDraftLine[]>([]);
  const [purchaseSaving, setPurchaseSaving] = useState(false);

  const load = useCallback(async () => {
    const [all, cats, settings] = await Promise.all([
      db.products.findAll(),
      db.categories.findAll(),
      db.settings.getAll(),
    ]);
    setProducts(all);
    setCategories(cats);
    const cfg = Object.fromEntries(settings.map((s) => [s.key, s.value]));
    setManagerPin(cfg.manager_pin || '');
    const stockPairs = await Promise.all(all.map(async (p) => [p.id, await db.stock.getOnHand(p.id)] as const));
    setQuantities(Object.fromEntries(stockPairs));
    setMovements(await db.stock.findRecentMovements());
    setSuppliers(await db.suppliers.findAll());
    setPurchases(await db.purchases.findRecent());
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load().catch((e) => showToast({ type: 'error', title: 'Inventory could not load', message: String(e) }));
    }, [load, showToast])
  );

  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    return products.filter((p) => {
      if (activeTab === 'lowStock' && (!p.track_stock || (quantities[p.id] ?? 0) > p.low_stock_threshold_milli)) return false;
      if (selectedCategory && p.category_id !== selectedCategory) return false;
      if (!q) return true;
      return [p.name, p.name_en, p.name_si, p.sku, p.barcode].some((v) => v?.toLocaleLowerCase().includes(q));
    });
  }, [products, quantities, search, activeTab, selectedCategory]);

  const visibleMovements = useMemo(() => {
    const q = search.trim().toLocaleLowerCase();
    return movements.filter((movement) =>
      !q || [movement.product_name, movement.note, movementTitle(movement.movement_type)].some((value) => value?.toLocaleLowerCase().includes(q))
    );
  }, [movements, search]);

  const saveProduct = async () => {
    const nameEn = draft.name_en.trim();
    const nameSi = draft.name_si.trim();
    const primaryName = nameEn || nameSi || draft.name.trim();
    const validMoney = /^\d+(\.\d{1,2})?$/.test(draft.price) && /^\d+(\.\d{1,2})?$/.test(draft.cost);
    const validStock = /^\d+(\.\d{1,3})?$/.test(draft.stock);
    const validThreshold = !draft.low_stock_threshold.trim() || /^\d+(\.\d{1,3})?$/.test(draft.low_stock_threshold.trim());
    if (!primaryName || !validMoney || (!editingProductId && !validStock) || !validThreshold || Number(draft.price) <= 0) {
      showDialog({
        type: 'warning',
        title: 'Check Product Details',
        message: 'Enter at least one name (English or Sinhala), a price greater than zero, a valid cost, and valid numeric quantities (up to 3 decimal places).',
      });
      return;
    }

    // Uniqueness pre-checks for Barcode and SKU
    const trimmedBarcode = draft.barcode.trim();
    if (trimmedBarcode) {
      const existingWithBarcode = products.find(
        (p) => p.barcode && p.barcode.trim().toLowerCase() === trimmedBarcode.toLowerCase() && p.id !== editingProductId
      );
      if (existingWithBarcode) {
        const prodName = getProductName(existingWithBarcode, language) || existingWithBarcode.name;
        showDialog({
          type: 'warning',
          title: 'Barcode in Use',
          message: `This barcode is already assigned to "${prodName}". Please use a unique barcode.`,
        });
        return;
      }
    }

    const trimmedSku = draft.sku.trim();
    if (trimmedSku) {
      const existingWithSku = products.find(
        (p) => p.sku && p.sku.trim().toLowerCase() === trimmedSku.toLowerCase() && p.id !== editingProductId
      );
      if (existingWithSku) {
        showDialog({
          type: 'warning',
          title: 'SKU in Use',
          message: `A product with SKU "${trimmedSku}" already exists. Please use a unique SKU.`,
        });
        return;
      }
    }

    const thresholdTrimmed = draft.low_stock_threshold.trim();
    const thresholdNum = thresholdTrimmed ? Number(thresholdTrimmed) : NaN;
    const lowStockThresholdMilli = (!isNaN(thresholdNum) && thresholdNum >= 0)
      ? Math.round(thresholdNum * 1000)
      : 5000;
    const productUnit = draft.unit.trim() || 'pcs';

    const commitProductSave = async () => {
      const wasEditing = Boolean(editingProductId);
      setSaving(true);
      try {
        if (editingProductId) {
          await db.products.update(editingProductId, {
            name: primaryName,
            name_en: nameEn || null,
            name_si: nameSi || null,
            category_id: draft.category_id || null,
            sku: trimmedSku || null,
            barcode: trimmedBarcode || null,
            unit: productUnit,
            price_cents: moneyCents(draft.price),
            cost_cents: moneyCents(draft.cost),
            low_stock_threshold_milli: lowStockThresholdMilli,
          });
        } else {
          await db.createProduct({
            name: primaryName,
            name_en: nameEn || null,
            name_si: nameSi || null,
            category_id: draft.category_id || null,
            sku: trimmedSku || null,
            barcode: trimmedBarcode || null,
            unit: productUnit,
            price_cents: moneyCents(draft.price),
            cost_cents: moneyCents(draft.cost),
            opening_quantity_milli: Math.round(Number(draft.stock) * 1000),
            low_stock_threshold_milli: lowStockThresholdMilli,
          });
        }
        setDraft(emptyDraft);
        setEditingProductId(null);
        setFormOpen(false);
        await load();
        showToast({
          type: 'success',
          title: wasEditing ? 'Product Updated' : 'Product Registered',
          message: `${primaryName} has been saved successfully.`,
        });
      } catch (e) {
        const errMsg = e instanceof Error ? e.message : String(e);
        if (errMsg.includes('UNIQUE constraint failed: products.sku')) {
          showDialog({
            type: 'warning',
            title: 'SKU in Use',
            message: 'A product with this SKU already exists. Please choose a different SKU.',
          });
        } else if (errMsg.includes('UNIQUE constraint failed: products.barcode')) {
          showDialog({
            type: 'warning',
            title: 'Barcode in Use',
            message: 'A product with this barcode already exists. Please choose a different barcode.',
          });
        } else {
          showDialog({ type: 'error', title: 'Could Not Save Product', message: errMsg });
        }
      } finally {
        setSaving(false);
      }
    };

    const priceNum = Number(draft.price);
    const costNum = Number(draft.cost);
    if (priceNum < costNum) {
      showDialog({
        type: 'warning',
        title: 'Selling Price Lower than Cost',
        message: `The selling price (LKR ${priceNum.toFixed(2)}) is lower than the unit cost (LKR ${costNum.toFixed(2)}). You will make a loss on this item. Do you want to proceed?`,
        buttons: [
          { text: 'Review', style: 'cancel' },
          {
            text: 'Proceed Anyway',
            style: 'destructive',
            onPress: () => {
              void commitProductSave();
            },
          },
        ],
      });
      return;
    }

    await commitProductSave();
  };

  const editProduct = (product: Product) => {
    setEditingProductId(product.id);
    setDraft({
      name: product.name,
      name_en: product.name_en ?? '',
      name_si: product.name_si ?? '',
      category_id: product.category_id ?? '',
      sku: product.sku ?? '',
      barcode: product.barcode ?? '',
      unit: product.unit || 'pcs',
      price: (product.price_cents / 100).toFixed(2),
      cost: (product.cost_cents / 100).toFixed(2),
      stock: '0',
      low_stock_threshold: product.low_stock_threshold_milli != null ? String(product.low_stock_threshold_milli / 1000) : '5',
    });
    setFormOpen(true);
  };

  const openAdjustment = (productId?: string) => {
    const trackedProducts = products.filter((product) => product.track_stock);
    if (!trackedProducts.length) {
      showToast({
        type: 'warning',
        title: 'No Tracked Products',
        message: 'Add a product with stock tracking enabled before making an adjustment.',
      });
      return;
    }
    setAdjustmentProductId(productId ?? trackedProducts[0].id);
    setAdjustmentDirection('add');
    setAdjustmentQuantity('');
    setAdjustmentNote('');
    setAdjustmentOpen(true);
  };

  const executeAdjustment = async () => {
    const quantityValid = /^\d+(\.\d{1,3})?$/.test(adjustmentQuantity);
    const quantityMilli = quantityValid ? Math.round(Number(adjustmentQuantity) * 1000) : 0;
    const selected = products.find((product) => product.id === adjustmentProductId);
    if (!selected || !quantityMilli) {
      showDialog({
        type: 'warning',
        title: 'Check Adjustment Details',
        message: 'Choose a product and enter a quantity greater than zero with up to three decimal places.',
      });
      return;
    }
    setAdjustmentSaving(true);
    try {
      await db.adjustStock(selected.id, adjustmentDirection, quantityMilli, adjustmentNote);
      setAdjustmentOpen(false);
      await load();
      showToast({
        type: 'success',
        title: 'Stock Updated',
        message: `${selected.name}: ${adjustmentDirection === 'add' ? '+' : '−'}${quantityMilli / 1000} ${selected.unit}`,
      });
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Adjustment Failed',
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setAdjustmentSaving(false);
    }
  };

  const saveAdjustment = async () => {
    const quantityValid = /^\d+(\.\d{1,3})?$/.test(adjustmentQuantity);
    const quantityMilli = quantityValid ? Math.round(Number(adjustmentQuantity) * 1000) : 0;
    const selected = products.find((product) => product.id === adjustmentProductId);
    if (!selected || !quantityMilli) {
      showDialog({
        type: 'warning',
        title: 'Check Adjustment Details',
        message: 'Choose a product and enter a quantity greater than zero with up to three decimal places.',
      });
      return;
    }

    if (managerPin) {
      setEnteredPin('');
      setPinModalVisible(true);
      return;
    }
    await executeAdjustment();
  };

  const verifyAndProceedAdjustment = async () => {
    if (enteredPin.trim() !== managerPin.trim()) {
      showDialog({
        type: 'error',
        title: 'Authorization Failed',
        message: 'Incorrect Manager PIN. Stock adjustment not authorized.',
      });
      return;
    }
    setPinModalVisible(false);
    await executeAdjustment();
  };

  const openPurchase = () => {
    const first = products[0];
    setPurchaseSupplierId(suppliers[0]?.id ?? null);
    setPurchaseReference('');
    setPurchaseNote('');
    setPurchaseLines([]);
    setPurchaseProductId(first?.id ?? '');
    setPurchaseQuantity('1');
    setPurchaseUnitCost(first ? (first.cost_cents / 100).toFixed(2) : '0.00');
    setPurchaseOpen(true);
  };

  const addPurchaseLine = () => {
    const qtyOk = /^\d+(\.\d{1,3})?$/.test(purchaseQuantity) && Number(purchaseQuantity) > 0;
    const costOk = /^\d+(\.\d{1,2})?$/.test(purchaseUnitCost);
    if (!purchaseProductId || !qtyOk || !costOk) {
      showDialog({
        type: 'warning',
        title: 'Check Delivery Item',
        message: 'Choose a product and enter a valid quantity and unit cost.',
      });
      return;
    }
    setPurchaseLines((lines) => [...lines, { product_id: purchaseProductId, quantity: purchaseQuantity, unit_cost: purchaseUnitCost }]);
  };

  const saveSupplier = async () => {
    const trimmedName = supplierName.trim();
    if (!trimmedName) {
      showDialog({ type: 'warning', title: 'Supplier Name Required', message: 'Enter a supplier name.' });
      return;
    }
    try {
      await db.createSupplier({ name: trimmedName, phone: supplierPhone, email: supplierEmail });
      setSupplierOpen(false);
      setSupplierName('');
      setSupplierPhone('');
      setSupplierEmail('');
      await load();
      showToast({
        type: 'success',
        title: 'Supplier Added',
        message: `"${trimmedName}" has been saved.`,
      });
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Could Not Save Supplier',
        message: e instanceof Error ? e.message : String(e),
      });
    }
  };

  const saveCategory = async () => {
    const name = newCatName.trim();
    if (!name) {
      showDialog({ type: 'warning', title: 'Name Required', message: 'Enter a category name.' });
      return;
    }
    try {
      await db.createCategory(name);
      setNewCatName('');
      setCategoryOpen(false);
      await load();
      showToast({
        type: 'success',
        title: 'Category Created',
        message: `Category "${name}" added.`,
      });
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Could Not Save Category',
        message: e instanceof Error ? e.message : String(e),
      });
    }
  };

  const saveQuickCategory = async () => {
    const name = quickCatName.trim();
    if (!name) {
      showDialog({ type: 'warning', title: 'Name Required', message: 'Enter a category name.' });
      return;
    }

    // Check if category already exists (case-insensitive)
    const existing = categories.find((c) => c.name.trim().toLowerCase() === name.toLowerCase());
    if (existing) {
      showDialog({
        type: 'info',
        title: 'Category Already Exists',
        message: `Category "${existing.name}" already exists. Do you want to select it for this product?`,
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Select Existing',
            style: 'default',
            onPress: () => {
              setDraft((prev) => ({ ...prev, category_id: existing.id }));
              setQuickCatName('');
              setQuickCatOpen(false);
            },
          },
        ],
      });
      return;
    }

    setQuickCatSaving(true);
    try {
      const newId = await db.createCategory(name);
      await load();
      setDraft((prev) => ({ ...prev, category_id: newId }));
      setQuickCatName('');
      setQuickCatOpen(false);
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Could Not Save Category',
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setQuickCatSaving(false);
    }
  };

  const receivePurchase = async () => {
    if (!purchaseLines.length) {
      showDialog({
        type: 'warning',
        title: 'Delivery is Empty',
        message: 'Add at least one product line before receiving.',
      });
      return;
    }
    setPurchaseSaving(true);
    try {
      await db.receivePurchase({
        supplier_id: purchaseSupplierId,
        reference_no: purchaseReference,
        note: purchaseNote,
        lines: purchaseLines.map((line) => ({
          product_id: line.product_id,
          quantity_milli: Math.round(Number(line.quantity) * 1000),
          unit_cost_cents: moneyCents(line.unit_cost),
        })),
      });
      setPurchaseOpen(false);
      await load();
      showToast({
        type: 'success',
        title: 'Delivery Received',
        message: 'Purchase recorded and tracked stock updated.',
      });
    } catch (e) {
      showDialog({
        type: 'error',
        title: 'Could Not Receive Delivery',
        message: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setPurchaseSaving(false);
    }
  };

  const tabs: { id: InventoryTab; label: string }[] = [
    { id: 'products', label: 'Products' },
    { id: 'movements', label: 'Movements' },
    { id: 'lowStock', label: 'Low Stock' },
    { id: 'suppliers', label: 'Suppliers & Purchases' },
  ];

  return (
    <SafeAreaView edges={['top']} style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <Header
        title="Product Catalog"
        subtitle="Inventory & Stock"
        rightAction={
          <TouchableOpacity
            style={styles.addBtn}
            onPress={() => {
              setEditingProductId(null);
              setDraft(emptyDraft);
              setFormOpen(true);
            }}
            accessibilityLabel="Add product"
            accessibilityRole="button"
          >
            <Ionicons name="add" size={18} color={colors.white} />
            <Text style={styles.addBtnText}>Product</Text>
          </TouchableOpacity>
        }
      />

      <View style={[styles.segmentsWrapper, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.segments}>
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <TouchableOpacity
                key={tab.id}
                style={[
                  styles.segment,
                  {
                    backgroundColor: isActive ? colors.accent : colors.backgroundSecondary,
                    borderColor: isActive ? colors.accent : colors.border,
                  },
                ]}
                onPress={() => setActiveTab(tab.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: isActive ? colors.white : colors.textSecondary },
                  ]}
                >
                  {tab.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      {/* Category selector on products tab */}
      {(activeTab === 'products' || activeTab === 'lowStock') && (
        <View style={styles.categoryFilterRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryChips}>
            <TouchableOpacity
              style={[styles.addCatChip, { backgroundColor: colors.surface, borderColor: colors.border }]}
              onPress={() => setCategoryOpen(true)}
              accessibilityLabel="Add category"
            >
              <Ionicons name="add" size={14} color={colors.accent} />
              <Text style={[styles.addCatChipText, { color: colors.accent }]}>Category</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.catFilterChip,
                {
                  backgroundColor: selectedCategory === null ? colors.accent : colors.surface,
                  borderColor: selectedCategory === null ? colors.accent : colors.border,
                },
              ]}
              onPress={() => setSelectedCategory(null)}
            >
              <Text
                style={[
                  styles.catFilterChipText,
                  { color: selectedCategory === null ? colors.white : colors.textSecondary },
                ]}
              >
                All Categories ({products.length})
              </Text>
            </TouchableOpacity>
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  style={[
                    styles.catFilterChip,
                    {
                      backgroundColor: isSelected ? colors.accent : colors.surface,
                      borderColor: isSelected ? colors.accent : colors.border,
                    },
                  ]}
                  onPress={() => setSelectedCategory(isSelected ? null : cat.id)}
                >
                  <Text
                    style={[
                      styles.catFilterChipText,
                      { color: isSelected ? colors.white : colors.textSecondary },
                    ]}
                  >
                    {cat.name} ({products.filter((p) => p.category_id === cat.id).length})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      )}

      {activeTab !== 'suppliers' && (
        <View style={styles.searchRow}>
          <View style={[styles.searchContainer, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="search" size={18} color={colors.textMuted} style={styles.searchIcon} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search name, SKU or barcode"
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
              accessibilityLabel="Search products"
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.searchScannerBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setSearchScannerOpen(true)}
            accessibilityLabel="Scan barcode to search product"
          >
            <Ionicons name="barcode-outline" size={20} color={colors.primary} />
          </TouchableOpacity>
        </View>
      )}

      {activeTab === 'products' || activeTab === 'lowStock' ? (
        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          contentContainerStyle={visible.length ? styles.list : styles.emptyList}
          onRefresh={() => { load().catch((e) => showToast({ type: 'error', title: 'Refresh Failed', message: String(e) })); }}
          refreshing={false}
          ListEmptyComponent={
            <EmptyState
              title={activeTab === 'lowStock' ? 'No Low-Stock Products' : 'No Products Yet'}
              description={activeTab === 'lowStock' ? 'Products below their stock threshold will appear here.' : 'Add products to build your catalog and record opening stock.'}
              actionTitle={activeTab === 'products' ? 'Add Product' : undefined}
              onAction={activeTab === 'products' ? () => { setEditingProductId(null); setDraft(emptyDraft); setFormOpen(true); } : undefined}
            />
          }
          renderItem={({ item }) => {
            const cat = categories.find((c) => c.id === item.category_id);
            const onHand = (quantities[item.id] ?? 0) / 1000;
            const isLow = item.track_stock && onHand <= item.low_stock_threshold_milli / 1000 && onHand > 0;
            const isOut = item.track_stock && onHand <= 0;
            const displayName = getProductName(item, language);
            const initial = displayName.charAt(0).toUpperCase();

            return (
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setSelectedProduct(item)}
                style={[styles.productCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={`View details for ${displayName}`}
              >
                <View style={styles.productTop}>
                  <View style={[styles.productAvatarCircle, { backgroundColor: colors.primaryTint }]}>
                    <Text style={[styles.productAvatarText, { color: colors.accent }]}>{initial}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.productName, { color: colors.text }]} numberOfLines={1}>
                      {displayName}
                    </Text>
                    {cat && (
                      <View style={{ flexDirection: 'row', marginTop: 2 }}>
                        <Text style={[styles.categoryBadge, { backgroundColor: colors.backgroundSecondary, color: colors.textSecondary }]}>
                          {cat.name}
                        </Text>
                      </View>
                    )}
                  </View>
                  <Text style={[styles.productPrice, { color: colors.accent }]}>{moneyText(item.price_cents)}</Text>
                </View>

                <View style={styles.productBottomRow}>
                  <View style={[
                    styles.stockStatusBadge,
                    isOut ? styles.stockOutBadge : isLow ? styles.stockLowBadge : styles.stockOkBadge
                  ]}>
                    <Text style={[
                      styles.stockStatusText,
                      isOut ? styles.stockOutText : isLow ? styles.stockLowText : styles.stockOkText
                    ]}>
                      {item.track_stock ? (isOut ? 'Out of Stock' : `${onHand} ${item.unit} on hand`) : 'Tracking Off'}
                    </Text>
                  </View>

                  <View style={styles.cardActionsRow}>
                    {item.track_stock && (
                      <TouchableOpacity
                        style={[styles.cardActionBtn, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}
                        onPress={() => openAdjustment(item.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Adjust stock for ${item.name}`}
                      >
                        <Ionicons name="swap-vertical" size={14} color={colors.accent} />
                        <Text style={[styles.cardActionBtnText, { color: colors.text }]}>Adjust</Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={[styles.cardActionBtn, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}
                      onPress={() => editProduct(item)}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${item.name}`}
                    >
                      <Ionicons name="create-outline" size={14} color={colors.accent} />
                      <Text style={[styles.cardActionBtnText, { color: colors.text }]}>Edit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      ) : activeTab === 'movements' ? (
        <View style={styles.movementPane}>
          <Button title="New stock adjustment" onPress={() => openAdjustment()} style={styles.newAdjustment} />
          <FlatList
            data={visibleMovements}
            keyExtractor={(item) => item.id}
            contentContainerStyle={visibleMovements.length ? styles.list : styles.emptyList}
            onRefresh={() => { load().catch((e) => showToast({ type: 'error', title: 'Refresh Failed', message: String(e) })); }}
            refreshing={false}
            ListEmptyComponent={
              <EmptyState
                title={movements.length ? 'No Matching Movements' : 'No Stock Movements Yet'}
                description={movements.length ? 'Try another product name, movement type, or reason.' : 'Opening stock, sales, and manual adjustments will appear here as an audit trail.'}
              />
            }
            renderItem={({ item }) => (
              <View style={[styles.movementCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.movementTop}>
                  <Text style={[styles.productName, { color: colors.text }]}>{item.product_name}</Text>
                  <Text style={[styles.movementQuantity, item.quantity_delta_milli < 0 && styles.movementNegative]}>
                    {item.quantity_delta_milli > 0 ? '+' : ''}
                    {item.quantity_delta_milli / 1000} {item.unit}
                  </Text>
                </View>
                <Text style={[styles.productMeta, { color: colors.textSecondary }]}>
                  {movementTitle(item.movement_type)} · {new Date(item.created_at).toLocaleString()}
                </Text>
                {item.note ? <Text style={[styles.movementNote, { color: colors.textMuted }]}>{item.note}</Text> : null}
              </View>
            )}
          />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.list}>
          <View style={styles.purchaseActions}>
            <Button title="Add supplier" variant="outline" onPress={() => setSupplierOpen(true)} style={styles.purchaseAction} />
            <Button title="Receive delivery" onPress={openPurchase} disabled={!products.length} style={styles.purchaseAction} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Suppliers · {suppliers.length}</Text>
          {suppliers.length ? (
            suppliers.map((supplier) => (
              <View key={supplier.id} style={[styles.purchaseCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.productName, { color: colors.text }]}>{supplier.name}</Text>
                {supplier.phone ? <Text style={[styles.productMeta, { color: colors.textSecondary }]}>{supplier.phone}</Text> : null}
                {supplier.email ? <Text style={[styles.productMeta, { color: colors.textSecondary }]}>{supplier.email}</Text> : null}
              </View>
            ))
          ) : (
            <Text style={[styles.sectionHint, { color: colors.textMuted }]}>No suppliers yet. Add one or receive an unassigned delivery.</Text>
          )}
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>Recent deliveries</Text>
          {purchases.length ? (
            purchases.map((purchase) => (
              <PurchaseCard
                key={purchase.id}
                purchase={purchase}
                onPress={async () => {
                  const items = await db.purchases.findItems(purchase.id);
                  showDialog({
                    type: 'info',
                    title: 'Purchase Details',
                    message:
                      items.map((item) => `${item.product_name}: ${item.quantity_milli / 1000} × ${moneyText(item.unit_cost_cents)}`).join('\n') ||
                      'No items recorded.',
                  });
                }}
              />
            ))
          ) : (
            <Text style={[styles.sectionHint, { color: colors.textMuted }]}>Received deliveries will appear here.</Text>
          )}
        </ScrollView>
      )}

      {/* Product Form Modal */}
      <Modal
        visible={formOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          setFormOpen(false);
          setDraft(emptyDraft);
          setEditingProductId(null);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalShade}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{editingProductId ? 'Edit product' : 'Add product'}</Text>
            <Text style={[styles.modalHint, { color: colors.textSecondary }]}>
              {editingProductId ? 'Update the product details. Use Movements to change stock.' : 'Price and cost are entered in LKR. Opening stock is optional.'}
            </Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets={true}
              contentContainerStyle={{ paddingBottom: 60 }}
              style={{ flexShrink: 1 }}
              showsVerticalScrollIndicator={false}
            >
              <Field
                label="Product Name (English)"
                value={draft.name_en}
                onChangeText={(name_en) => setDraft({ ...draft, name_en, name: name_en || draft.name_si })}
                placeholder="e.g. Rice, Sugar, Milk Powder"
              />
              <Field
                label="Product Name (Sinhala) / නිෂ්පාදන නම"
                value={draft.name_si}
                onChangeText={(name_si) => setDraft({ ...draft, name_si, name: draft.name_en || name_si })}
                placeholder="උදා: සහල්, සීනි, කිරිපිටි"
              />

              {/* Category Picker in Product Form with Quick Add */}
              <View style={styles.field}>
                <View style={styles.fieldHeaderRow}>
                  <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Category (optional)</Text>
                  <TouchableOpacity
                    style={[styles.quickAddCategoryBtn, { borderColor: colors.accent, backgroundColor: colors.accent + '15' }]}
                    onPress={() => setQuickCatOpen(true)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel="Add new category"
                  >
                    <Ionicons name="add" size={15} color={colors.accent} />
                    <Text style={[styles.quickAddCategoryBtnText, { color: colors.accent }]}>New</Text>
                  </TouchableOpacity>
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                  <TouchableOpacity
                    style={[
                      styles.catFormChip,
                      { backgroundColor: !draft.category_id ? colors.accent : colors.backgroundSecondary, borderColor: !draft.category_id ? colors.accent : colors.border },
                    ]}
                    onPress={() => setDraft({ ...draft, category_id: '' })}
                  >
                    <Text style={[styles.catFormChipText, { color: !draft.category_id ? colors.white : colors.textSecondary }]}>None</Text>
                  </TouchableOpacity>

                  {categories.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[
                        styles.catFormChip,
                        { backgroundColor: draft.category_id === c.id ? colors.accent : colors.backgroundSecondary, borderColor: draft.category_id === c.id ? colors.accent : colors.border },
                      ]}
                      onPress={() => setDraft({ ...draft, category_id: c.id })}
                    >
                      <Text style={[styles.catFormChipText, { color: draft.category_id === c.id ? colors.white : colors.textSecondary }]}>
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* Unit of Measurement Selector */}
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Unit of Measurement</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: 4 }}>
                  {COMMON_UNITS.map((u) => {
                    const isSelected = (draft.unit || 'pcs') === u;
                    return (
                      <TouchableOpacity
                        key={u}
                        style={[
                          styles.catFormChip,
                          {
                            backgroundColor: isSelected ? colors.accent : colors.backgroundSecondary,
                            borderColor: isSelected ? colors.accent : colors.border,
                          },
                        ]}
                        onPress={() => setDraft({ ...draft, unit: u })}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                      >
                        <Text
                          style={[
                            styles.catFormChipText,
                            { color: isSelected ? colors.white : colors.textSecondary },
                          ]}
                        >
                          {u}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              <Field label="SKU (optional)" value={draft.sku} onChangeText={(sku) => setDraft({ ...draft, sku })} placeholder="e.g. TEA-100" />
              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Barcode (optional)</Text>
                <View style={styles.barcodeInputRow}>
                  <TextInput
                    value={draft.barcode}
                    onChangeText={(barcode) => setDraft({ ...draft, barcode })}
                    placeholder="Scan or type barcode"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="default"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    style={[
                      styles.input,
                      styles.barcodeTextInput,
                      { backgroundColor: colors.background, borderColor: colors.border, color: colors.text },
                    ]}
                  />
                  <TouchableOpacity
                    style={[styles.barcodeScanBtn, { backgroundColor: colors.accent }]}
                    onPress={() => setBarcodeScannerOpen(true)}
                    accessibilityLabel="Scan barcode with camera"
                  >
                    <Ionicons name="camera-outline" size={18} color={colors.white} />
                    <Text style={styles.barcodeScanBtnText}>Scan</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <Field label="Selling price (LKR)" value={draft.price} onChangeText={(price) => setDraft({ ...draft, price })} placeholder="0.00" keyboardType="decimal-pad" />
              <Field label="Unit cost (LKR)" value={draft.cost} onChangeText={(cost) => setDraft({ ...draft, cost })} placeholder="0.00" keyboardType="decimal-pad" />
              <Field
                label="Low stock alert threshold"
                value={draft.low_stock_threshold}
                onChangeText={(threshold) => setDraft({ ...draft, low_stock_threshold: threshold })}
                placeholder="5"
                keyboardType="decimal-pad"
              />
              {!editingProductId ? (
                <Field label="Opening quantity" value={draft.stock} onChangeText={(stock) => setDraft({ ...draft, stock })} placeholder="0" keyboardType="decimal-pad" />
              ) : null}
            </ScrollView>
            <View style={styles.actions}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => {
                  setFormOpen(false);
                  setDraft(emptyDraft);
                  setEditingProductId(null);
                }}
                style={styles.actionButton}
              />
              <Button
                title={saving ? 'Saving…' : editingProductId ? 'Save Changes' : 'Save Product'}
                onPress={saveProduct}
                disabled={saving}
                style={styles.actionButton}
              />
            </View>

            {/* Quick In-line Category Popup Overlay inside Product Form */}
            {quickCatOpen && (
              <View style={[StyleSheet.absoluteFill, styles.quickCatOverlay]}>
                <View style={[styles.quickCatCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <View style={styles.quickCatHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[styles.quickCatIconBadge, { backgroundColor: colors.accent + '20' }]}>
                        <Ionicons name="folder-outline" size={18} color={colors.accent} />
                      </View>
                      <Text style={[styles.quickCatTitle, { color: colors.text }]}>Add Category</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => {
                        setQuickCatOpen(false);
                        setQuickCatName('');
                      }}
                      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                      <Ionicons name="close" size={22} color={colors.textSecondary} />
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.quickCatHint, { color: colors.textSecondary }]}>
                    Enter category name. It will be assigned to this product immediately.
                  </Text>

                  <Field
                    label="Category Name"
                    value={quickCatName}
                    onChangeText={setQuickCatName}
                    placeholder="e.g. Beverages, Bakery, Snacks"
                  />

                  <View style={styles.quickCatActionRow}>
                    <Button
                      title="Cancel"
                      variant="outline"
                      onPress={() => {
                        setQuickCatOpen(false);
                        setQuickCatName('');
                      }}
                      style={{ flex: 1 }}
                    />
                    <Button
                      title={quickCatSaving ? 'Saving…' : 'Save & Select'}
                      variant="primary"
                      onPress={saveQuickCategory}
                      disabled={quickCatSaving}
                      style={{ flex: 1.3 }}
                    />
                  </View>
                </View>
              </View>
            )}
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Category Creation Modal */}
      <Modal visible={categoryOpen} animationType="fade" transparent onRequestClose={() => setCategoryOpen(false)}>
        <KeyboardAvoidingView style={styles.modalShade} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Category</Text>
            <Text style={styles.modalHint}>Organize products for faster billing at the POS.</Text>
            <Field label="Category Name" value={newCatName} onChangeText={setNewCatName} placeholder="e.g. Beverages, Bakery, Dairy" />
            <View style={styles.actions}>
              <Button title="Cancel" variant="outline" onPress={() => setCategoryOpen(false)} style={styles.actionButton} />
              <Button title="Save Category" variant="primary" onPress={saveCategory} style={styles.actionButton} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Stock Adjustment Modal */}
      <Modal visible={adjustmentOpen} animationType="slide" transparent onRequestClose={() => setAdjustmentOpen(false)}>
        <KeyboardAvoidingView style={styles.modalShade} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Adjust stock</Text>
            <Text style={styles.modalHint}>Each change is recorded in the stock movement history.</Text>
            <Text style={styles.fieldLabel}>Product</Text>
            <ScrollView style={styles.productPicker} keyboardShouldPersistTaps="handled">
              {products
                .filter((product) => product.track_stock)
                .map((product) => (
                  <TouchableOpacity
                    key={product.id}
                    style={[styles.productOption, product.id === adjustmentProductId && styles.productOptionActive]}
                    onPress={() => setAdjustmentProductId(product.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: product.id === adjustmentProductId }}
                  >
                    <Text style={styles.productOptionName}>{product.name}</Text>
                    <Text style={styles.productMeta}>On hand: {(quantities[product.id] ?? 0) / 1000} {product.unit}</Text>
                  </TouchableOpacity>
                ))}
            </ScrollView>
            <Text style={styles.fieldLabel}>Adjustment</Text>
            <View style={styles.directionRow}>
              <TouchableOpacity
                style={[styles.directionButton, adjustmentDirection === 'add' && styles.directionButtonActive]}
                onPress={() => setAdjustmentDirection('add')}
                accessibilityRole="button"
                accessibilityState={{ selected: adjustmentDirection === 'add' }}
              >
                <Text style={[styles.directionText, adjustmentDirection === 'add' && styles.directionTextActive]}>Add stock</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.directionButton, adjustmentDirection === 'remove' && styles.directionButtonActive]}
                onPress={() => setAdjustmentDirection('remove')}
                accessibilityRole="button"
                accessibilityState={{ selected: adjustmentDirection === 'remove' }}
              >
                <Text style={[styles.directionText, adjustmentDirection === 'remove' && styles.directionTextActive]}>Remove stock</Text>
              </TouchableOpacity>
            </View>
            <Field label="Quantity" value={adjustmentQuantity} onChangeText={setAdjustmentQuantity} placeholder="0.000" keyboardType="decimal-pad" />
            <Field label="Reason (optional)" value={adjustmentNote} onChangeText={setAdjustmentNote} placeholder="e.g. Count correction" />
            <View style={styles.actions}>
              <Button title="Cancel" variant="outline" onPress={() => setAdjustmentOpen(false)} style={styles.actionButton} />
              <Button title={adjustmentSaving ? 'Saving…' : 'Save adjustment'} onPress={saveAdjustment} disabled={adjustmentSaving} style={styles.actionButton} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Supplier Modal */}
      <Modal visible={supplierOpen} animationType="slide" transparent onRequestClose={() => setSupplierOpen(false)}>
        <KeyboardAvoidingView style={styles.modalShade} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add supplier</Text>
            <Field label="Supplier name" value={supplierName} onChangeText={setSupplierName} placeholder="Business name" />
            <Field label="Phone (optional)" value={supplierPhone} onChangeText={setSupplierPhone} placeholder="Phone number" />
            <Field label="Email (optional)" value={supplierEmail} onChangeText={setSupplierEmail} placeholder="Email address" />
            <View style={styles.actions}>
              <Button title="Cancel" variant="outline" onPress={() => setSupplierOpen(false)} style={styles.actionButton} />
              <Button title="Save supplier" onPress={saveSupplier} style={styles.actionButton} />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Purchase Modal */}
      <Modal visible={purchaseOpen} animationType="slide" transparent onRequestClose={() => setPurchaseOpen(false)}>
        <KeyboardAvoidingView style={styles.modalShade} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Receive delivery</Text>
            <Text style={styles.modalHint}>Receiving adds to tracked stock and stores item cost snapshots.</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              automaticallyAdjustKeyboardInsets={true}
              contentContainerStyle={{ paddingBottom: 60 }}
              style={{ flexShrink: 1 }}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.fieldLabel}>Supplier (optional)</Text>
              <View style={styles.productPicker}>
                <TouchableOpacity style={[styles.productOption, !purchaseSupplierId && styles.productOptionActive]} onPress={() => setPurchaseSupplierId(null)}>
                  <Text style={styles.productOptionName}>No supplier</Text>
                </TouchableOpacity>
                {suppliers.map((supplier) => (
                  <TouchableOpacity
                    key={supplier.id}
                    style={[styles.productOption, purchaseSupplierId === supplier.id && styles.productOptionActive]}
                    onPress={() => setPurchaseSupplierId(supplier.id)}
                  >
                    <Text style={styles.productOptionName}>{supplier.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Field label="Supplier reference (optional)" value={purchaseReference} onChangeText={setPurchaseReference} placeholder="Invoice or delivery note" />
              <Text style={styles.fieldLabel}>Product</Text>
              <View style={styles.productPicker}>
                {products.map((product) => (
                  <TouchableOpacity
                    key={product.id}
                    style={[styles.productOption, purchaseProductId === product.id && styles.productOptionActive]}
                    onPress={() => {
                      setPurchaseProductId(product.id);
                      setPurchaseUnitCost((product.cost_cents / 100).toFixed(2));
                    }}
                  >
                    <Text style={styles.productOptionName}>{product.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Field label="Quantity" value={purchaseQuantity} onChangeText={setPurchaseQuantity} placeholder="1" keyboardType="decimal-pad" />
              <Field label="Unit cost (LKR)" value={purchaseUnitCost} onChangeText={setPurchaseUnitCost} placeholder="0.00" keyboardType="decimal-pad" />
              <Button title="Add item to delivery" variant="outline" onPress={addPurchaseLine} style={styles.addLineButton} />
              {purchaseLines.map((line, index) => {
                const product = products.find((item) => item.id === line.product_id);
                return (
                  <View key={`${line.product_id}-${index}`} style={styles.lineRow}>
                    <Text style={styles.lineText}>
                      {product?.name ?? 'Product'} · {line.quantity} × LKR {line.unit_cost}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setPurchaseLines((items) => items.filter((_, row) => row !== index))}
                      style={styles.removeLine}
                      accessibilityRole="button"
                      accessibilityLabel="Remove delivery item"
                    >
                      <Text style={styles.removeLineText}>Remove</Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
              <Field label="Note (optional)" value={purchaseNote} onChangeText={setPurchaseNote} placeholder="Delivery notes" />
            </ScrollView>
            <View style={styles.actions}>
              <Button title="Cancel" variant="outline" onPress={() => setPurchaseOpen(false)} style={styles.actionButton} />
              <Button
                title={purchaseSaving ? 'Receiving…' : 'Receive & update stock'}
                onPress={receivePurchase}
                disabled={purchaseSaving || !purchaseLines.length}
                style={styles.actionButton}
              />
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Manager PIN Authorization Modal */}
      <Modal visible={pinModalVisible} transparent animationType="fade" onRequestClose={() => setPinModalVisible(false)}>
        <View style={styles.modalShade}>
          <View style={[styles.modalCard, { paddingBottom: spacing.xxl }]}>
            <Text style={styles.modalTitle}>Manager Authorization</Text>
            <Text style={styles.modalHint}>Enter manager PIN to authorize this stock adjustment</Text>
            <TextInput
              value={enteredPin}
              onChangeText={setEnteredPin}
              placeholder="Enter PIN"
              placeholderTextColor={colors.textMuted}
              keyboardType="numeric"
              secureTextEntry
              maxLength={8}
              autoFocus
              style={styles.input}
              accessibilityLabel="Manager PIN"
            />
            <View style={styles.actions}>
              <Button title="Cancel" variant="outline" onPress={() => setPinModalVisible(false)} style={styles.actionButton} />
              <Button title="Authorize" onPress={verifyAndProceedAdjustment} style={styles.actionButton} />
            </View>
          </View>
        </View>
      </Modal>
      {/* Product Barcode Scanner Modal (Camera Scan for Add/Edit Form) */}
      <BarcodeScannerModal
        visible={barcodeScannerOpen}
        mode="capture"
        title="Scan Product Barcode"
        onClose={() => setBarcodeScannerOpen(false)}
        onScan={(scannedCode) => {
          setDraft((prev) => ({ ...prev, barcode: scannedCode }));
        }}
      />

      {/* Inventory Search Barcode Scanner Modal */}
      <BarcodeScannerModal
        visible={searchScannerOpen}
        mode="capture"
        title="Find Product by Barcode"
        onClose={() => setSearchScannerOpen(false)}
        onScan={(scannedCode) => {
          setSearch(scannedCode);
        }}
      />

      {/* Product Details Bottom Sheet Modal */}
      <Modal
        visible={selectedProduct !== null}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedProduct(null)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setSelectedProduct(null)}
          />
          {selectedProduct && (() => {
            const prod = selectedProduct;
            const cat = categories.find((c) => c.id === prod.category_id);
            const onHand = (quantities[prod.id] ?? 0) / 1000;
            const isLow = prod.track_stock && onHand <= prod.low_stock_threshold_milli / 1000 && onHand > 0;
            const isOut = prod.track_stock && onHand <= 0;
            const primaryName = getProductName(prod, language);
            const secondaryName = language === 'si' ? prod.name_en : prod.name_si;
            const profitCents = prod.price_cents - prod.cost_cents;
            const marginPct = prod.price_cents > 0
              ? Math.round((profitCents / prod.price_cents) * 100)
              : 0;
            const initial = primaryName.charAt(0).toUpperCase();

            return (
              <View style={[styles.detailsSheetContainer, { backgroundColor: colors.surface }]}>
                {/* Drag Handle Bar */}
                <View style={[styles.sheetDragHandle, { backgroundColor: colors.border }]} />

                {/* Sheet Header */}
                <View style={styles.detailsHeaderRow}>
                  <View style={[styles.detailsAvatar, { backgroundColor: colors.primaryTint }]}>
                    <Text style={[styles.detailsAvatarText, { color: colors.accent }]}>{initial}</Text>
                  </View>
                  <View style={{ flex: 1, paddingRight: spacing.sm }}>
                    <Text style={[styles.detailsTitle, { color: colors.text }]} numberOfLines={2}>
                      {primaryName}
                    </Text>
                    {Boolean(secondaryName && secondaryName !== primaryName) && (
                      <Text style={[styles.detailsSubtitle, { color: colors.textSecondary }]}>
                        {secondaryName}
                      </Text>
                    )}
                    {cat && (
                      <View style={{ flexDirection: 'row', marginTop: 4 }}>
                        <Text style={[styles.categoryBadge, { backgroundColor: colors.backgroundSecondary, color: colors.textSecondary }]}>
                          {cat.name}
                        </Text>
                      </View>
                    )}
                  </View>
                  <TouchableOpacity
                    onPress={() => setSelectedProduct(null)}
                    style={[styles.detailsCloseBtn, { backgroundColor: colors.backgroundSecondary }]}
                    accessibilityLabel="Close product details"
                    accessibilityRole="button"
                  >
                    <Ionicons name="close" size={20} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.detailsScrollContent}>
                  {/* Pricing & Profitability Card */}
                  <View style={[styles.detailsSectionCard, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}>
                    <Text style={[styles.detailsSectionTitle, { color: colors.textSecondary }]}>
                      Pricing & Profitability
                    </Text>
                    <View style={styles.detailsPricingRow}>
                      <View style={styles.pricingItem}>
                        <Text style={[styles.pricingItemLabel, { color: colors.textSecondary }]}>Selling Price</Text>
                        <Text style={[styles.pricingItemValue, { color: colors.accent }]}>
                          {moneyText(prod.price_cents)}
                        </Text>
                      </View>
                      <View style={[styles.pricingDivider, { backgroundColor: colors.border }]} />
                      <View style={styles.pricingItem}>
                        <Text style={[styles.pricingItemLabel, { color: colors.textSecondary }]}>Unit Cost</Text>
                        <Text style={[styles.pricingItemValue, { color: colors.text }]}>
                          {moneyText(prod.cost_cents)}
                        </Text>
                      </View>
                      <View style={[styles.pricingDivider, { backgroundColor: colors.border }]} />
                      <View style={styles.pricingItem}>
                        <Text style={[styles.pricingItemLabel, { color: colors.textSecondary }]}>Margin / Profit</Text>
                        <Text
                          style={[
                            styles.pricingItemValue,
                            { color: profitCents >= 0 ? colors.successDark : colors.dangerDark },
                          ]}
                        >
                          {marginPct}% ({profitCents >= 0 ? '+' : ''}{(profitCents / 100).toFixed(0)})
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Stock & Inventory Card */}
                  <View style={[styles.detailsSectionCard, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}>
                    <Text style={[styles.detailsSectionTitle, { color: colors.textSecondary }]}>
                      Inventory & Stock Status
                    </Text>
                    <View style={styles.detailsInfoRow}>
                      <View style={styles.detailsInfoItem}>
                        <Ionicons name="cube-outline" size={16} color={colors.textSecondary} style={{ marginRight: 6 }} />
                        <Text style={[styles.detailsInfoLabel, { color: colors.textSecondary }]}>Stock on Hand:</Text>
                      </View>
                      <View style={[
                        styles.stockStatusBadge,
                        isOut ? styles.stockOutBadge : isLow ? styles.stockLowBadge : styles.stockOkBadge
                      ]}>
                        <Text style={[
                          styles.stockStatusText,
                          isOut ? styles.stockOutText : isLow ? styles.stockLowText : styles.stockOkText
                        ]}>
                          {prod.track_stock ? (isOut ? 'Out of Stock (0)' : `${onHand} ${prod.unit}`) : 'Tracking Disabled'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.detailsInfoRow}>
                      <View style={styles.detailsInfoItem}>
                        <Ionicons name="alert-circle-outline" size={16} color={colors.textSecondary} style={{ marginRight: 6 }} />
                        <Text style={[styles.detailsInfoLabel, { color: colors.textSecondary }]}>Low Stock Alert:</Text>
                      </View>
                      <Text style={[styles.detailsInfoValue, { color: colors.text }]}>
                        {prod.track_stock ? `Alert when ≤ ${prod.low_stock_threshold_milli / 1000} ${prod.unit}` : 'Disabled'}
                      </Text>
                    </View>

                    <View style={styles.detailsInfoRow}>
                      <View style={styles.detailsInfoItem}>
                        <Ionicons name="scale-outline" size={16} color={colors.textSecondary} style={{ marginRight: 6 }} />
                        <Text style={[styles.detailsInfoLabel, { color: colors.textSecondary }]}>Unit of Measurement:</Text>
                      </View>
                      <Text style={[styles.detailsInfoValue, { color: colors.text, textTransform: 'uppercase' }]}>
                        {prod.unit}
                      </Text>
                    </View>
                  </View>

                  {/* Codes & Identifiers Card */}
                  <View style={[styles.detailsSectionCard, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}>
                    <Text style={[styles.detailsSectionTitle, { color: colors.textSecondary }]}>
                      Codes & Identifiers
                    </Text>
                    <View style={styles.detailsInfoRow}>
                      <View style={styles.detailsInfoItem}>
                        <Ionicons name="barcode-outline" size={16} color={colors.textSecondary} style={{ marginRight: 6 }} />
                        <Text style={[styles.detailsInfoLabel, { color: colors.textSecondary }]}>Barcode:</Text>
                      </View>
                      <Text style={[styles.detailsInfoValue, { color: prod.barcode ? colors.text : colors.textMuted }]}>
                        {prod.barcode || 'Not assigned'}
                      </Text>
                    </View>

                    <View style={styles.detailsInfoRow}>
                      <View style={styles.detailsInfoItem}>
                        <Ionicons name="pricetag-outline" size={16} color={colors.textSecondary} style={{ marginRight: 6 }} />
                        <Text style={[styles.detailsInfoLabel, { color: colors.textSecondary }]}>SKU Code:</Text>
                      </View>
                      <Text style={[styles.detailsInfoValue, { color: prod.sku ? colors.text : colors.textMuted }]}>
                        {prod.sku || 'Not assigned'}
                      </Text>
                    </View>
                  </View>
                </ScrollView>

                {/* Bottom Action Buttons */}
                <View style={[styles.detailsActionsRow, { borderTopColor: colors.border }]}>
                  {prod.track_stock ? (
                    <TouchableOpacity
                      style={[styles.detailsActionBtn, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}
                      onPress={() => {
                        const id = prod.id;
                        setSelectedProduct(null);
                        openAdjustment(id);
                      }}
                      accessibilityRole="button"
                    >
                      <Ionicons name="swap-vertical" size={18} color={colors.accent} />
                      <Text style={[styles.detailsActionBtnText, { color: colors.text }]}>Adjust Stock</Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    style={[styles.detailsActionBtn, styles.detailsActionBtnPrimary, { backgroundColor: colors.accent }]}
                    onPress={() => {
                      const item = prod;
                      setSelectedProduct(null);
                      editProduct(item);
                    }}
                    accessibilityRole="button"
                  >
                    <Ionicons name="create-outline" size={18} color={colors.white} />
                    <Text style={[styles.detailsActionBtnText, { color: colors.white }]}>Edit Product</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })()}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad';
}) {
  const { colors } = useTheme();
  return (
    <View style={helperStyles.field}>
      <Text style={[helperStyles.fieldLabel, { color: colors.textSecondary }]}>{props.label}</Text>
      <TextInput
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={props.keyboardType ?? 'default'}
        style={[helperStyles.input, { backgroundColor: colors.background, borderColor: colors.border, color: colors.text }]}
        autoCapitalize={props.keyboardType ? 'none' : 'sentences'}
      />
    </View>
  );
}

function PurchaseCard(props: { purchase: PurchaseRow; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      style={[helperStyles.purchaseCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
      onPress={props.onPress}
      accessibilityRole="button"
      accessibilityLabel="View received purchase details"
    >
      <View style={helperStyles.purchaseTop}>
        <Text style={[helperStyles.purchaseTitle, { color: colors.text }]}>{props.purchase.reference_no || 'Received delivery'}</Text>
        <Text style={[helperStyles.purchasePrice, { color: colors.accent }]}>{moneyText(props.purchase.total_cents)}</Text>
      </View>
      <Text style={[helperStyles.purchaseMeta, { color: colors.textSecondary }]}>
        {props.purchase.supplier_name || 'No supplier'} ·{' '}
        {props.purchase.received_at ? new Date(props.purchase.received_at).toLocaleDateString() : 'Date unavailable'}
      </Text>
    </TouchableOpacity>
  );
}

const helperStyles = StyleSheet.create({
  field: { marginBottom: spacing.md, gap: spacing.xs },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  input: {
    minHeight: spacing.touchTarget,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    fontSize: 16,
  },
  purchaseCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: spacing.lg,
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  purchaseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  purchaseTitle: { fontSize: 15, fontWeight: '700', flex: 1 },
  purchasePrice: { fontSize: 16, fontWeight: '800' },
  purchaseMeta: { fontSize: 12, marginTop: 2 },
});

const createStyles = (colors: ThemeColors, isDark: boolean) =>
  StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    addBtn: {
      minHeight: spacing.touchTarget,
      paddingHorizontal: 14,
      backgroundColor: colors.accent,
      borderRadius: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      ...shadows.sm,
    },
    addBtnText: { fontSize: 13, fontWeight: '700', color: colors.white },
    segmentsWrapper: {
      paddingTop: 10,
      paddingBottom: 8,
      backgroundColor: colors.surface,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    segments: {
      flexDirection: 'row',
      gap: 8,
      paddingHorizontal: spacing.lg,
    },
    segment: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 10,
      backgroundColor: colors.backgroundSecondary,
      borderWidth: 1,
      borderColor: 'transparent',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: spacing.touchTarget,
    },
    segmentActive: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    segmentText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    segmentTextActive: { color: colors.white, fontWeight: '700' },
    categoryFilterRow: {
      paddingHorizontal: spacing.lg,
      paddingTop: 12,
      paddingBottom: 8,
    },
    categoryChips: { gap: 8 },
    addCatChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 20,
      backgroundColor: colors.primaryTint,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : '#BFDBFE',
      minHeight: 42,
    },
    addCatChipText: { fontSize: 12, fontWeight: '700', color: colors.accent },
    catFilterChip: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      minHeight: 42,
      justifyContent: 'center',
      alignItems: 'center',
    },
    catFilterChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    catFilterChipText: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
    catFilterChipTextActive: { color: colors.white, fontWeight: '700' },
    catFormChip: {
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
      borderRadius: 8,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      marginRight: spacing.xs,
    },
    catFormChipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
    catFormChipText: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    catFormChipTextActive: { color: colors.white },
    searchRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginHorizontal: spacing.lg,
      marginBottom: spacing.sm,
      gap: spacing.sm,
    },
    searchContainer: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      minHeight: 44,
      paddingHorizontal: spacing.md,
    },
    searchIcon: {
      marginRight: 6,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.text,
    },
    searchScannerBtn: {
      width: 44,
      height: 44,
      borderRadius: 8,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    barcodeInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    barcodeTextInput: {
      flex: 1,
    },
    barcodeScanBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: spacing.touchTarget,
      paddingHorizontal: 16,
      borderRadius: 8,
      justifyContent: 'center',
    },
    barcodeScanBtnText: {
      color: colors.white,
      fontWeight: '700',
      fontSize: 13,
    },
    list: { paddingHorizontal: spacing.lg, paddingBottom: 100, gap: spacing.sm },
    emptyList: { flexGrow: 1 },
    productCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 16,
      padding: spacing.md,
      gap: spacing.sm,
      ...shadows.card,
    },
    productTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    productAvatarCircle: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.primaryTint,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : '#BFDBFE',
      alignItems: 'center',
      justifyContent: 'center',
    },
    productAvatarText: { fontSize: 18, fontWeight: '800', color: colors.accent },
    productName: { fontSize: 15, fontWeight: '700', color: colors.text },
    categoryBadge: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 6,
      overflow: 'hidden',
      marginTop: 2,
    },
    productPrice: { fontSize: 16, fontWeight: '800', color: colors.accent },
    productMeta: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    productBottomRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      borderTopWidth: 1,
      borderTopColor: colors.border,
      paddingTop: spacing.xs,
    },
    stockStatusBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
    },
    stockOkBadge: { backgroundColor: colors.successLight },
    stockLowBadge: { backgroundColor: colors.warningLight },
    stockOutBadge: { backgroundColor: colors.dangerLight },
    stockStatusText: { fontSize: 11, fontWeight: '700' },
    stockOkText: { color: colors.successDark },
    stockLowText: { color: colors.warningDark },
    stockOutText: { color: colors.dangerDark },
    cardActionsRow: { flexDirection: 'row', gap: spacing.xs },
    cardActionBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.backgroundSecondary,
    },
    cardActionBtnText: { fontSize: 12, fontWeight: '700', color: colors.text },
    movementPane: { flex: 1 },
    newAdjustment: { marginHorizontal: spacing.lg, marginBottom: spacing.sm },
    movementCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: spacing.lg,
      gap: spacing.xs,
    },
    movementTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    movementQuantity: { color: isDark ? colors.successDark : colors.primary, fontSize: 15, fontWeight: '700' },
    movementNegative: { color: isDark ? colors.dangerDark : colors.danger },
    movementNote: { color: colors.textSecondary, fontSize: 13 },
    purchaseActions: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
    purchaseAction: { flex: 1 },
    sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginTop: spacing.md, marginBottom: spacing.sm },
    sectionHint: { color: colors.textSecondary, fontSize: 13, paddingVertical: spacing.sm },
    purchaseCard: {
      backgroundColor: colors.surface,
      borderColor: colors.border,
      borderWidth: 1,
      borderRadius: 12,
      padding: spacing.lg,
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    addLineButton: { marginBottom: spacing.md },
    lineRow: {
      minHeight: spacing.touchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      borderBottomWidth: 1,
      borderColor: colors.border,
    },
    lineText: { flex: 1, color: colors.text, fontSize: 13 },
    removeLine: { minHeight: spacing.touchTarget, justifyContent: 'center', paddingHorizontal: spacing.sm },
    removeLineText: { color: isDark ? colors.dangerDark : colors.danger, fontWeight: '600' },
    productPicker: {
      maxHeight: 160,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      backgroundColor: colors.background,
    },
    productOption: {
      minHeight: spacing.touchTarget,
      padding: spacing.sm,
      borderBottomWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
    },
    productOptionActive: { backgroundColor: colors.primaryTint },
    productOptionName: { color: colors.text, fontSize: 14, fontWeight: '600' },
    directionRow: { flexDirection: 'row', gap: spacing.sm },
    directionButton: {
      minHeight: spacing.touchTarget,
      flex: 1,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.backgroundSecondary,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    directionButtonActive: {
      backgroundColor: isDark ? colors.accent : colors.primary,
      borderColor: isDark ? colors.accent : colors.primary,
    },
    directionText: { color: colors.textSecondary, fontWeight: '600' },
    directionTextActive: { color: colors.white },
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
    modalTitle: { fontSize: 22, fontWeight: '700', color: colors.text },
    modalHint: { fontSize: 13, color: colors.textSecondary, marginBottom: spacing.sm },
    field: { marginBottom: spacing.md, gap: spacing.xs },
    fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.textSecondary },
    input: {
      minHeight: spacing.touchTarget,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: spacing.md,
      fontSize: 16,
      color: colors.text,
      backgroundColor: colors.background,
    },
    actions: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.sm },
    actionButton: { flex: 1 },
    fieldHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    quickAddCategoryBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      borderWidth: 1,
      gap: 3,
    },
    quickAddCategoryBtnText: {
      fontSize: 12,
      fontWeight: '700',
    },
    quickCatOverlay: {
      zIndex: 999,
      elevation: 20,
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.75)' : 'rgba(0, 0, 0, 0.65)',
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.lg,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
    },
    quickCatCard: {
      width: '100%',
      borderRadius: 16,
      borderWidth: 1,
      padding: spacing.lg,
      gap: spacing.sm,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 6 },
      shadowOpacity: 0.25,
      shadowRadius: 10,
      elevation: 10,
    },
    quickCatHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    quickCatIconBadge: {
      width: 32,
      height: 32,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    quickCatTitle: {
      fontSize: 17,
      fontWeight: '700',
    },
    quickCatHint: {
      fontSize: 12,
      marginBottom: spacing.xs,
    },
    quickCatActionRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },

    // Product Details Bottom Sheet Modal
    sheetOverlay: {
      flex: 1,
      backgroundColor: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(0, 0, 0, 0.45)',
      justifyContent: 'flex-end',
    },
    sheetBackdrop: {
      ...StyleSheet.absoluteFill,
    },
    detailsSheetContainer: {
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      borderTopWidth: isDark ? 1 : 0,
      borderColor: colors.border,
      paddingTop: 10,
      paddingHorizontal: spacing.lg,
      paddingBottom: Platform.OS === 'ios' ? 36 : 24,
      maxHeight: '85%',
    },
    sheetDragHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      alignSelf: 'center',
      marginBottom: 12,
    },
    detailsHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    detailsAvatar: {
      width: 48,
      height: 48,
      borderRadius: 24,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.md,
      borderWidth: 1,
      borderColor: isDark ? 'rgba(59, 130, 246, 0.4)' : '#BFDBFE',
    },
    detailsAvatarText: {
      fontSize: 20,
      fontWeight: '800',
    },
    detailsTitle: {
      fontSize: 17,
      fontWeight: '700',
    },
    detailsSubtitle: {
      fontSize: 13,
      marginTop: 2,
    },
    detailsCloseBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    detailsScrollContent: {
      gap: spacing.sm,
      paddingBottom: spacing.sm,
    },
    detailsSectionCard: {
      borderRadius: 14,
      padding: spacing.md,
      borderWidth: 1,
      gap: spacing.xs,
    },
    detailsSectionTitle: {
      fontSize: 11,
      fontWeight: '700',
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: 4,
    },
    detailsPricingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-around',
      paddingVertical: 4,
    },
    pricingItem: {
      alignItems: 'center',
      flex: 1,
    },
    pricingItemLabel: {
      fontSize: 11,
      fontWeight: '600',
      marginBottom: 2,
    },
    pricingItemValue: {
      fontSize: 14,
      fontWeight: '800',
    },
    pricingDivider: {
      width: 1,
      height: 28,
    },
    detailsInfoRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: 5,
    },
    detailsInfoItem: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    detailsInfoLabel: {
      fontSize: 13,
      fontWeight: '600',
    },
    detailsInfoValue: {
      fontSize: 13,
      fontWeight: '700',
    },
    detailsActionsRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      marginTop: spacing.xs,
    },
    detailsActionBtn: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 46,
      borderRadius: 12,
      borderWidth: 1,
    },
    detailsActionBtnPrimary: {
      borderWidth: 0,
    },
    detailsActionBtnText: {
      fontSize: 14,
      fontWeight: '700',
    },
  });
