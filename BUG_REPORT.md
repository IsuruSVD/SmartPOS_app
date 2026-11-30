# 🐛 SmartPOS Mobile App - Bug Tracking & Fix Report

මෙම ලේඛනය SmartPOS App එකෙහි හමුවන සියලුම දෝෂ (bugs), ඒවායේ මූලික හේතු (Root Cause), සහ ලබාදුන් විසඳුම් (Fixes) අනුපිළිවෙළින් වාර්තා කර තබාගැනීම සඳහා සකස් කරන ලද්දකි.

---

## 📊 Summary & Statistics

| Status | Count |
| :--- | :---: |
| 🔴 **Open / Reported** | 0 |
| 🟡 **In Progress** | 0 |
| 🟢 **Resolved / Verified** | 5 |
| **Total Logged** | **5** |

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
