import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  Vibration,
  View,
} from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../src/ui/ThemeContext';
import { useLanguage } from '../../src/i18n/LanguageContext';
import type { ThemeColors } from '../../src/ui/theme';

interface TabButtonProps {
  route: { key: string; name: string };
  isFocused: boolean;
  options: any;
  onPress: () => void;
  onLongPress: () => void;
  colors: ThemeColors;
  isDark: boolean;
}

function AnimatedTabButton({
  isFocused,
  options,
  onPress,
  onLongPress,
  colors,
  isDark,
}: TabButtonProps) {
  const scaleAnim = useRef(new Animated.Value(isFocused ? 1.05 : 1)).current;
  const translateYAnim = useRef(new Animated.Value(isFocused ? -5 : 0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, {
        toValue: isFocused ? 1.05 : 1,
        friction: 6,
        tension: 90,
        useNativeDriver: true,
      }),
      Animated.spring(translateYAnim, {
        toValue: isFocused ? -5 : 0,
        friction: 6,
        tension: 90,
        useNativeDriver: true,
      }),
    ]).start();
  }, [isFocused, scaleAnim, translateYAnim]);

  const label =
    options.tabBarLabel !== undefined
      ? options.tabBarLabel
      : options.title !== undefined
      ? options.title
      : '';

  const activeColor = colors.white;
  const inactiveColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      accessibilityLabel={options.tabBarAccessibilityLabel}
      testID={options.tabBarTestID}
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.8}
      style={styles.tabButton}
    >
      <Animated.View
        style={[
          styles.tabContentContainer,
          {
            transform: [
              { translateY: translateYAnim },
              { scale: scaleAnim },
            ],
          },
        ]}
      >
        {isFocused ? (
          <View style={styles.activeGlowWrapper}>
            <View
              style={[
                styles.glowBubble,
                {
                  backgroundColor: colors.accent,
                  shadowColor: colors.accent,
                  borderColor: isDark
                    ? 'rgba(255, 255, 255, 0.25)'
                    : 'rgba(255, 255, 255, 0.5)',
                },
              ]}
            >
              {options.tabBarIcon?.({
                focused: true,
                color: activeColor,
                size: 22,
              })}
            </View>
            <View style={[styles.glowDot, { backgroundColor: colors.accent }]} />
          </View>
        ) : (
          <View style={styles.inactiveItemWrapper}>
            {options.tabBarIcon?.({
              focused: false,
              color: inactiveColor,
              size: 20,
            })}
            <Text
              numberOfLines={1}
              style={[
                styles.inactiveLabel,
                { color: inactiveColor },
              ]}
            >
              {typeof label === 'string' ? label : ''}
            </Text>
          </View>
        )}
      </Animated.View>
    </TouchableOpacity>
  );
}

function CustomFloatingTabBar(props: any) {
  const { state, descriptors, emitter, navigation, navigateToTab, insets } = props;
  const router = useRouter();
  const { colors, isDark } = useTheme();

  return (
    <View
      style={[
        styles.tabBarWrapper,
        {
          paddingBottom: Math.max(insets?.bottom ?? 0, 10),
          backgroundColor: colors.background,
        },
      ]}
    >
      <View
        style={[
          styles.floatingBar,
          {
            backgroundColor: colors.surface,
            borderColor: isDark
              ? 'rgba(255, 255, 255, 0.1)'
              : 'rgba(0, 0, 0, 0.06)',
            shadowColor: isDark ? '#000000' : colors.accent,
          },
        ]}
      >
        {state.routes.map((route: any, index: number) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;

          const onPress = () => {
            if (!isFocused) {
              try {
                if (Platform.OS === 'android') {
                  Vibration.vibrate(12);
                }
              } catch {
                // Ignore if device vibration is disabled
              }
            }

            const event =
              emitter?.emit?.({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              }) ??
              navigation?.emit?.({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

            if (!isFocused && !event?.defaultPrevented) {
              if (typeof navigateToTab === 'function') {
                navigateToTab(route.key);
              } else if (navigation?.navigate) {
                navigation.navigate(route.name, route.params);
              } else {
                router.navigate(`/(tabs)/${route.name}` as any);
              }
            }
          };

          const onLongPress = () => {
            emitter?.emit?.({
              type: 'tabLongPress',
              target: route.key,
            }) ??
            navigation?.emit?.({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <AnimatedTabButton
              key={route.key}
              route={route}
              isFocused={isFocused}
              options={options}
              onPress={onPress}
              onLongPress={onLongPress}
              colors={colors}
              isDark={isDark}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabLayout() {
  const { t } = useLanguage();

  return (
    <Tabs
      // @ts-expect-error Expo Router SDK 58 type definition omits initialRouteName in JSX
      initialRouteName="pos"
      tabBar={(props) => <CustomFloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'shift',
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t('nav_dashboard'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'grid' : 'grid-outline'} size={22} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: t('nav_products'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'cube' : 'cube-outline'} size={22} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="pos"
        options={{
          title: t('nav_pos'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'calculator' : 'calculator-outline'} size={22} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="sales"
        options={{
          title: t('nav_sales'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'receipt' : 'receipt-outline'} size={22} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('nav_settings'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'settings' : 'settings-outline'} size={22} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarWrapper: {
    paddingTop: 4,
  },
  floatingBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    height: 64,
    marginHorizontal: 16,
    borderRadius: 32,
    borderWidth: 1,
    paddingHorizontal: 4,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.16,
        shadowRadius: 14,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  tabButton: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabContentContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeGlowWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowBubble: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    ...Platform.select({
      ios: {
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.5,
        shadowRadius: 10,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  glowDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 3,
  },
  inactiveItemWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 3,
  },
  inactiveLabel: {
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
    textAlign: 'center',
  },
});
