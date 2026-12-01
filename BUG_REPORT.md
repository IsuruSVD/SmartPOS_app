# 🐛 SmartPOS Mobile App - Bug Tracking & Fix Report

මෙම ලේඛනය SmartPOS App එකෙහි හමුවන සියලුම දෝෂ (bugs), ඒවායේ මූලික හේතු (Root Cause), සහ ලබාදුන් විසඳුම් (Fixes) අනුපිළිවෙළින් වාර්තා කර තබාගැනීම සඳහා සකස් කරන ලද්දකි.

---

## 📊 Summary & Statistics

| Status | Count |
| :--- | :---: |
| 🔴 **Open / Reported** | 0 |
| 🟡 **In Progress** | 0 |
| 🟢 **Resolved / Verified** | 9 |
| **Total Logged** | **9** |

---

## 📝 Bug Entries

---

### [BUG-001] Native Gesture Handler Crash on Startup
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🔴 Critical (Fatal Startup Crash)
* **Module / Screen:** `Root Layout` ([_layout.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/_layout.tsx))
* **Date Reported:** 2026-11-29
* **Date Resolved:** 2026-11-29

#### 1. Description
App එක launch වන අවස්ථාවේදීම කිසිදු UI එකක් display නොවී ක්ෂණිකව auto-close වී crash විය.

#### 2. Root Cause Analysis (RCA)
`app/_layout.tsx` ගොනුවේ Root Component එක ලෙස `<GestureHandlerRootView>` යොදා තිබුණි. `react-native-gesture-handler` (v3.5.0) හි TurboModule එක මඟින් `RNGestureHandlerModule.getModuleId()` call කිරීමට උත්සාහ කළද native runtime එකේ එය undefined වූ බැවින්:
`TypeError: undefined is not a function` යන JavaScript fatal exception එක throw වී app එක terminate විය.

#### 3. Resolution
* අපගේ app එකේ Stacked Cards සහ gestures සඳහා භාවිත කරන්නේ React Native built-in `PanResponder` සහ `Animated` API බැවින් `react-native-gesture-handler` අවශ්‍ය නොවේ.
* `mobile-app/app/_layout.tsx` ගොනුවෙන් `<GestureHandlerRootView>` wrapper එක සම්පූර්ණයෙන්ම ඉවත් කර standard `<SafeAreaProvider>` පමණක් තබා පිරිසිදු කරන ලදී.

#### 4. Affected Files
* [mobile-app/app/_layout.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/_layout.tsx)

---

### [BUG-002] Missing Native Module `ExpoAsset` on Standalone Release APK
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🔴 Critical (Fatal Startup Crash on Standalone APK)
* **Module / Screen:** `Native Bundler / Icons & Assets`
* **Date Reported:** 2026-11-29
* **Date Resolved:** 2026-11-30

#### 1. Description
Standalone Release APK එක install කළ පසු open කරන විට app එක ක්ෂණිකව crash විය.

#### 2. Root Cause Analysis (RCA)
Samsung Galaxy A52 දුරකථනය ADB හරහා සම්බන්ධ කර Android Crash buffer (`logcat -b crash`) පරීක්ෂා කිරීමේදී පහත දෝෂය හඳුනාගන්නා ලදී:
`Abort message: 'terminating due to uncaught exception of type facebook::jni::JniException: com.facebook.react.common.JavascriptException: [runtime not ready]: Error: Cannot find native module 'ExpoAsset''`
`@expo/vector-icons` මඟින් `expo-asset` සහ `expo-font` load කළද, ඒවා `package.json` හි direct dependencies ලෙස නොතිබූ බැවින් Android autolinking මඟින් `ExpoAsset` native module එක APK එකට link කර නොතිබුණි.

#### 3. Resolution
* `mobile-app` තුළ `expo-asset` සහ `expo-font` direct dependencies ලෙස install කරන ලදී (`npx expo install expo-asset expo-font`).
* Android Autolinking හරහා `AssetModule`, `FontLoaderModule`, සහ `FontUtilsModule` සාර්ථකව link විය.
* Release APK එක නැවත build කර ADB හරහා Samsung Galaxy A52 දුරකථනයට install කර live verify කරන ලදී (`Running "main"` with 0 crashes).

#### 4. Affected Files
* [mobile-app/package.json](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/package.json)
* [mobile-app/android/app/build.gradle](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/android/app/build.gradle)

---

### [BUG-003] Missing Duplicate Category Name Validation (Data Integrity)
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🟠 Medium (Data Duplication / Validation Defect)
* **Module / Screen:** `Products & Categories` ([products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx), [CategoryRepository.ts](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/db/repositories/CategoryRepository.ts), [DatabaseService.ts](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/db/services/DatabaseService.ts))
* **Date Reported:** 2026-11-30
* **Date Resolved:** 2026-11-30

#### 1. Description
Database එකේ හෝ UI එකේ එකම Category Name එක දෙවරක් (උදා: "Beverages" සහ "beverages") ඇතුළත් කිරීම වැළැක්වීමේ කිසිදු Unique validation එකක් නොතිබුණි. එකම නමින් duplicate categories සෑදීමට හැකිව තිබුණි.

#### 2. Root Cause Analysis (RCA)
SQLite `categories` table schema එකේ `name` column එක සඳහා `UNIQUE` constraint එකක් නොතිබූ අතර, `CategoryRepository` හෝ `DatabaseService.createCategory` තුළද case-insensitive duplication check එකක් ක්‍රියාත්මක කර නොතිබුණි.

#### 3. Resolution
* `CategoryRepository` තුළ `findByName(name)` method එකක් (`LOWER(TRIM(name)) = LOWER(TRIM(?))` query එක සහිතව) එක් කරන ලදී.
* `DatabaseService.createCategory` තුළ duplicate category එකක් ඇත්නම් `Error('Category "<name>" already exists.')` throw කරන පරිදි service-level validation එකතු කරන ලදී.
* `products.tsx` හි In-line Quick Add Modal එක තුළ user දැනටමත් පවතින නමක් type කළහොත්, `"Category already exists. Do you want to select it for this product?"` ලෙස විමසා, එකවරම එම පවතින category එක auto-select කරගැනීමේ user-friendly option එකක් ලබා දෙන ලදී.

#### 4. Affected Files
* [mobile-app/src/db/repositories/CategoryRepository.ts](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/db/repositories/CategoryRepository.ts)
* [mobile-app/src/db/services/DatabaseService.ts](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/db/services/DatabaseService.ts)
* [mobile-app/app/(tabs)/products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx)

---

### [BUG-004] Barcode Input Restricted to Numeric-Only (Alphanumeric Barcode Defect)
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🟠 Medium (Retail Standard / Functional Defect)
* **Module / Screen:** `Product Catalog / Barcode Entry` ([products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx), [ProductRepository.ts](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/db/repositories/ProductRepository.ts))
* **Date Reported:** 2026-11-30
* **Date Resolved:** 2026-11-30

#### 1. Description
Product registration form එකේ Barcode field එක `keyboardType="number-pad"` ලෙස සීමා කර තිබූ බැවින්, Code-128, Code-39, සහ අකුරු සහිත Custom Retail Barcodes (උදා: `SHIRT-01`, `MED-A12`) manual type කිරීමට හෝ edit කිරීමට පරිශීලකයාට නොහැකි වී තිබුණි.

#### 2. Root Cause Analysis (RCA)
`products.tsx` හි Barcode `TextInput` component එක සඳහා `keyboardType="number-pad"` ලබා දී තිබීම නිසා Virtual Keyboard එකේ අකුරු (letters) හෝ hyphen (`-`) සංකේත නොපෙන්වා ඉලක්කම් පමණක් සීමා විය. එසේම `ProductRepository.findByBarcode` හිදී case-insensitive matching සිදු නොවීය.

#### 3. Resolution
* `products.tsx` හි Barcode `TextInput` එක `keyboardType="default"` සහ `autoCapitalize="characters"`, `autoCorrect={false}` ලෙස යාවත්කාලීන කරන ලදී. දැන් පරිශීලකයාට අකුරු, ඉලක්කම්, සහ සංකේත සහිත ඕනෑම Barcode එකක් ටයිප් කළ හැක.
* Barcode uniqueness පරීක්ෂාව case-insensitive (`p.barcode.trim().toLowerCase() === trimmedBarcode.toLowerCase()`) කරන ලදී.
* `ProductRepository.findByBarcode` method එක තුළ `(barcode = ? OR LOWER(barcode) = LOWER(?))` මඟින් case-insensitive Barcode lookup සහතික කරන ලදී.

#### 4. Affected Files
* [mobile-app/app/(tabs)/products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx)
* [mobile-app/src/db/repositories/ProductRepository.ts](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/db/repositories/ProductRepository.ts)

---

### [BUG-005] Form Fields & Action Buttons Obscured by Soft Keyboard in Modals
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🟠 Medium (UI / Usability Defect)
* **Module / Screen:** `Product Catalog / Form Modals` ([products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx))
* **Date Reported:** 2026-11-30
* **Date Resolved:** 2026-11-30

#### 1. Description
"Add Product", "Purchase", සහ අනෙකුත් form modals වලදී virtual on-screen keyboard එක open වූ විට, පහළින් ඇති fields ("Unit cost", "Low stock threshold", "Opening quantity") සහ footer action buttons ("Cancel", "Save Product") keyboard එකට යටින් වැසී (obscured වී) පරිශීලකයාට ඒවා scroll කර බැලීමට නොහැකි විය.

#### 2. Root Cause Analysis (RCA)
`KeyboardAvoidingView` හි `behavior` එක Android සඳහා `undefined` ලෙස සකසා තිබූ අතර, Modal `ScrollView` එකෙහි `automaticallyAdjustKeyboardInsets` සක්‍රීය කර නොතිබුණි. තවද `contentContainerStyle` තුළ bottom padding එකක් නොතිබූ බැවින් keyboard එක විවෘත වූ පසු පහළ fields උඩට scroll කිරීමට scroll room නොතිබුණි.

#### 3. Resolution
* සියලුම Modals හි `KeyboardAvoidingView` සඳහා Android සහ iOS දෙකටම ගැළපෙන පරිදි `behavior={Platform.OS === 'ios' ? 'padding' : 'height'}` ලබා දෙන ලදී.
* Form `ScrollView` එක සඳහා `automaticallyAdjustKeyboardInsets={true}`, `keyboardDismissMode="on-drag"`, `style={{ flexShrink: 1 }}`, සහ ප්‍රමාණවත් `contentContainerStyle={{ paddingBottom: 60 }}` ලබා දෙන ලදී.
* දැන් keyboard එක open වී තිබියදීත් ඕනෑම field එකක් පහසුවෙන් keyboard එකට ඉහළින් scroll කර බැලිය හැකි අතර, screen එක drag කරද්දී keyboard එක dismiss වේ.

#### 4. Affected Files
* [mobile-app/app/(tabs)/products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx)

---

### [BUG-006] Dark Mode Unreadable Text, Harsh White Dividers & Invisible Status Bar on Settings Screen
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🟠 Medium (UI / Accessibility Contrast Defect)
* **Module / Screen:** `Settings & Global Theme` ([settings.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/settings.tsx), [ThemeContext.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/ui/ThemeContext.tsx), [Badge.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/ui/components/Badge.tsx))
* **Date Reported:** 2026-12-01
* **Date Resolved:** 2026-12-01

#### 1. Description
Dark Mode සක්‍රීය කළ විට Settings පිටුවේ "Store Configuration" සිට පහළට ඇති සියලුම Titles (Business Profile, Tax / VAT Settings, Manager Security PIN ආදී) තද අඳුරු පැහැයෙන් පෙන්වූ නිසා dark cards මත කියවීමට නොහැකි විය. තවද කාඩ්පත් ඇතුළත dividers තද සුදු පැහැයෙන් දිස්වූ අතර, ඉහළ system status bar icons (clock/battery) අඳුරු පසුබිම මත කළු පැහැයෙන් නොපෙනී ගොස් තිබුණි.

#### 2. Root Cause Analysis (RCA)
`settings.tsx` හි `StyleSheet.create` තුළ `theme.ts` වෙතින් import කළ static Light Mode `colors` object (`lightColors`) භාවිතා කර තිබුණි. ඉහළ sections 3ට පමණක් `useTheme()` මඟින් inline overrides ලබා දී තිබූ අතර, අනෙක් sections සහ Reports modal footer එක static light colors මත රැඳී තිබුණි. තවද `ThemeContext.tsx` හි global `<StatusBar barStyle />` පාලනයක් නොතිබුණි.

#### 3. Resolution
* `settings.tsx` වෙතින් static `colors` import එක ඉවත් කර, `useMemo(() => createStyles(colors, isDark), [colors, isDark])` pattern එකට යාවත්කාලීන කරන ලදී. Light Mode වර්ණ 100% පෙර පරිදිම සුරැකෙන අතර Dark Mode හිදී සියලු text, dividers, modals, සහ footer පැහැදිලි contrast සහිතව දිස්වේ.
* `ThemeContext.tsx` තුළ `<StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />` එක් කර Dark Mode හිදී status bar icons සුදු පැහැයට හැරෙන ලෙස සකස් කරන ලදී.
* `Badge.tsx` හි semantic badges සඳහා `successDark` / `warningDark` / `dangerDark` සහ Dark Mode neutral badge සඳහා high-contrast text color යොදන ලදී.

#### 4. Affected Files
* [mobile-app/app/(tabs)/settings.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/settings.tsx)
* [mobile-app/src/ui/ThemeContext.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/ui/ThemeContext.tsx)
* [mobile-app/src/ui/components/Badge.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/ui/components/Badge.tsx)

---

### [BUG-007] Dark Mode Color Mismatches on Sales History Screen & Analytics Carousel
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🟠 Medium (UI / Contrast Defect)
* **Module / Screen:** `Sales History & Analytics` ([sales.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/sales.tsx), [SalesAnalyticsCarousel.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/ui/components/SalesAnalyticsCarousel.tsx))
* **Date Reported:** 2026-12-01
* **Date Resolved:** 2026-12-01

#### 1. Description
Dark Mode හිදී Sales පිටුවේ invoice cards වල මැද divider ඉරි තද සුදු පැහැයෙන්ද, `COMPLETED` / `REFUNDED` / `PARTIALLY REFUNDED` status badges සුදු-පැහැති pastel pills ලෙසද දිස්විය. තවද Receipt සහ Partial Return modals ඇතුළත dividers, `Print Preview` button border, සහ `+/−` quantity buttons static Light Mode borders භාවිතා කර තිබුණි. Analytics Carousel හි stepper label (`Top Best Sellers`) සහ `Next` button එකේ contrast අඩු වී තිබුණි.

#### 2. Root Cause Analysis (RCA)
`sales.tsx` හි `StyleSheet.create` තුළ static `lightColors` import කර භාවිතා කර තිබූ බැවින් inline overrides නොලැබූ borders, badges, සහ modal dividers Dark Mode වලට අනුව update නොවීය. `SalesAnalyticsCarousel.tsx` හි stepper label වර්ණ Light Mode සඳහා පමණක් hardcoded කර තිබුණි.

#### 3. Resolution
* `sales.tsx` වෙතින් static `colors` import එක ඉවත් කර `useMemo(() => createStyles(colors, isDark), [colors, isDark])` pattern එකට යාවත්කාලීන කරන ලදී. Sale cards, status badges, Receipt Detail modal, සහ Partial Return modal සියල්ල Light Mode වෙනස් නොවී Dark Mode වලට පරිපූර්ණව ගැලපෙන ලෙස සකස් කරන ලදී.
* `SalesAnalyticsCarousel.tsx` හි Dark Mode සඳහා high-contrast stepper accent වර්ණ (`#60A5FA`, `#2DD4BF`, `#818CF8`) සහ පැහැදිලි `Next` button surface/border එක් කරන ලදී.

#### 4. Affected Files
* [mobile-app/app/(tabs)/sales.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/sales.tsx)
* [mobile-app/src/ui/components/SalesAnalyticsCarousel.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/src/ui/components/SalesAnalyticsCarousel.tsx)

---

### [BUG-008] Dark Mode Stale Category Avatars & Modal Contrast Defects on Billing (POS) Screen
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🟠 Medium (UI / State & Theme Defect)
* **Module / Screen:** `Billing / POS Register` ([pos.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/pos.tsx))
* **Date Reported:** 2026-12-01
* **Date Resolved:** 2026-12-01

#### 1. Description
Dark Mode සක්‍රීය කළ පසු Billing පිටුවේ product cards වල category avatar රවුම් Light Mode සුදු-pastel වර්ණ වලම හිර වී පෙන්විය. තවද Header එකේ Clear Cart button එක, Checkout/Discount/Thermal modals වල Close (`✕`) buttons, `Amount Due` divider ඉර, `Change Due` border, සහ Post-Sale Success Modal එකේ checkmark රවුම හා `Change Given` text static Light Mode වර්ණ වලින් දිස්විය.

#### 2. Root Cause Analysis (RCA)
`pos.tsx` හි `getCategoryTheme` callback එකේ dependency array එක `[]` ලෙස හිස්ව තිබූ බැවින් theme මාරු වන විට `colors.categoryColors` යාවත්කාලීන නොවීය. එමෙන්ම `StyleSheet.create` තුළ static Light Mode `colors` object එක භාවිතා කර තිබුණි.

#### 3. Resolution
* `getCategoryTheme` හි `useCallback` dependency array එකට `[colors]` එක් කර Light/Dark theme මාරු කළ සැණින් avatar වර්ණ update වන ලෙස සකස් කරන ලදී.
* `pos.tsx` වෙතින් static `colors` import එක ඉවත් කර `useMemo(() => createStyles(colors, isDark), [colors, isDark])` pattern එකට යාවත්කාලීන කරන ලදී.
* Header buttons, Close (`✕`) buttons, Checkout Sheet dividers/borders, Discount danger text, සහ Payment Successful celebration modal එක Dark Mode හා Light Mode දෙකටම පරිපූර්ණව ගැලපෙන ලෙස නිවැරදි කරන ලදී.

#### 4. Affected Files
* [mobile-app/app/(tabs)/pos.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/pos.tsx)

---

### [BUG-009] Dark Mode Hardcoded Light-Mode Sub-Modals, Stock Pills, Dividers & Movements Contrast on Products Screen
* **Status:** 🟢 **Resolved & Verified**
* **Priority:** 🟠 Medium (UI / Contrast & Sub-Modal Theme Defect)
* **Module / Screen:** `Product Catalog & Sub-Modals` ([products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx))
* **Date Reported:** 2026-12-01
* **Date Resolved:** 2026-12-01

#### 1. Description
Dark Mode හිදී Products පිටුවේ product cards මැද divider ඉරි තද සුදු පැහැයෙන්ද, Stock Status pills (`21 units on hand` / `Out of Stock`) සුදු pastel pills ලෙසද, Avatar border එක `#BFDBFE` ලෙසද, Category badge එක padding/radius නොමැතිවද දිස්විය. එමෙන්ම `Movements` tab එකේ ධන stock අගයන් තද කළු පැහැයෙන් නොපෙනී ගොස් තිබූ අතර, `Add Category`, `Adjust Stock`, `Add Supplier`, `Receive Delivery`, සහ `Manager PIN` යන sub-modals 5ම සම්පූර්ණයෙන්ම Light Mode (සුදු පසුබිමෙන්) විවෘත විය.

#### 2. Root Cause Analysis (RCA)
`products.tsx` හි `StyleSheet.create` තුළ static `lightColors` භාවිතා කර තිබූ අතර, එම sub-modals 5 සඳහා `useTheme()` මඟින් කිසිදු dynamic color override එකක් යොදා නොතිබුණි.

#### 3. Resolution
* `products.tsx` වෙතින් static `colors` import එක ඉවත් කර `useMemo(() => createStyles(colors, isDark), [colors, isDark])` pattern එකට convert කරන ලදී (theme මාරු වන අවස්ථාවේ පමණක් styles ගණනය වන බැවින් කිසිදු performance බලපෑමක් නැත).
* `Field` සහ `PurchaseCard` සඳහා වෙනම lightweight `helperStyles` වෙන් කරන ලදී.
* Product cards, Stock pills, Avatar borders, Category badge pill padding/radius, `Adjust`/`Edit` borders, List bottom padding (`100`), `Movements` quantity contrast, සහ සියලුම sub-modals 8 Light Mode වෙනස් නොවන පරිදි Dark Mode සඳහා සම්පූර්ණයෙන්ම අනුගත කරන ලදී.

#### 4. Affected Files
* [mobile-app/app/(tabs)/products.tsx](file:///f:/GitHubProjects/SmartPOS_app/mobile-app/app/(tabs)/products.tsx)

---

## 📌 Template for New Bugs (ඉදිරි Bugs සඳහා ආකෘතිය)

```markdown
### [BUG-XXX] Bug Title
* **Status:** 🔴 Open / 🟡 In Progress / 🟢 Resolved
* **Priority:** Critical / High / Medium / Low
* **Module / Screen:** 
* **Date Reported:** 
* **Date Resolved:** 

#### 1. Description
(ගැටලුව පිළිබඳ විස්තරය සහ Reproduce කරගන්නා ආකාරය)

#### 2. Root Cause Analysis (RCA)
(ගැටලුවට හේතු වූ මූලික තාක්ෂණික කාරණය)

#### 3. Resolution
(සිදුකරන ලද විසඳුම)

#### 4. Affected Files
* [path/to/file.tsx](file:///f:/path/to/file.tsx)
```
