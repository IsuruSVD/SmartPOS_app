import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from './ThemeContext';
import { shadows, spacing, type ThemeColors } from './theme';

export type NotificationTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  type?: NotificationTone;
  title: string;
  message?: string;
  duration?: number;
}

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void | Promise<void>;
}

export interface DialogOptions {
  type?: NotificationTone;
  title: string;
  message?: string;
  buttons?: DialogButton[];
  dismissable?: boolean;
}

export interface NotificationContextValue {
  showToast: (options: ToastOptions) => void;
  hideToast: () => void;
  showDialog: (options: DialogOptions) => void;
  hideDialog: () => void;
}

const NotificationContext = createContext<NotificationContextValue>({
  showToast: () => {},
  hideToast: () => {},
  showDialog: () => {},
  hideDialog: () => {},
});

function getToneVisuals(tone: NotificationTone, colors: ThemeColors, isDark: boolean) {
  switch (tone) {
    case 'success':
      return {
        icon: 'checkmark-circle' as const,
        accent: isDark ? colors.successDark : colors.success,
        tint: colors.successLight,
        border: isDark ? 'rgba(52, 211, 153, 0.35)' : 'rgba(16, 185, 129, 0.28)',
      };
    case 'error':
      return {
        icon: 'close-circle' as const,
        accent: isDark ? colors.dangerDark : colors.danger,
        tint: colors.dangerLight,
        border: isDark ? 'rgba(248, 113, 113, 0.35)' : 'rgba(239, 68, 68, 0.28)',
      };
    case 'warning':
      return {
        icon: 'warning' as const,
        accent: isDark ? colors.warningDark : colors.warning,
        tint: colors.warningLight,
        border: isDark ? 'rgba(251, 191, 36, 0.35)' : 'rgba(245, 158, 11, 0.3)',
      };
    case 'info':
    default:
      return {
        icon: 'information-circle' as const,
        accent: colors.accent,
        tint: colors.primaryTint,
        border: isDark ? 'rgba(59, 130, 246, 0.38)' : 'rgba(37, 99, 235, 0.25)',
      };
  }
}

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  // Toast state & animations (native driver for 60fps)
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const toastY = useRef(new Animated.Value(-100)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Dialog state & animations (native driver for 60fps)
  const [dialog, setDialog] = useState<DialogOptions | null>(null);
  const dialogScale = useRef(new Animated.Value(0.92)).current;
  const dialogOpacity = useRef(new Animated.Value(0)).current;

  const hideToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    Animated.parallel([
      Animated.timing(toastY, {
        toValue: -100,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(toastOpacity, {
        toValue: 0,
        duration: 160,
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        setToast(null);
      }
    });
  }, [toastOpacity, toastY]);

  const showToast = useCallback(
    (options: ToastOptions) => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
      setToast({ ...options, id: Date.now() });
      toastY.setValue(-90);
      toastOpacity.setValue(0);

      Animated.parallel([
        Animated.spring(toastY, {
          toValue: 0,
          tension: 75,
          friction: 11,
          useNativeDriver: true,
        }),
        Animated.timing(toastOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]).start();

      const duration = options.duration ?? (options.type === 'error' ? 3600 : 2700);
      toastTimerRef.current = setTimeout(() => {
        hideToast();
      }, duration);
    },
    [hideToast, toastOpacity, toastY]
  );

  const hideDialog = useCallback(() => {
    Animated.parallel([
      Animated.timing(dialogScale, {
        toValue: 0.94,
        duration: 130,
        useNativeDriver: true,
      }),
      Animated.timing(dialogOpacity, {
        toValue: 0,
        duration: 130,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setDialog(null);
    });
  }, [dialogOpacity, dialogScale]);

  const showDialog = useCallback(
    (options: DialogOptions) => {
      setDialog(options);
      dialogScale.setValue(0.92);
      dialogOpacity.setValue(0);

      Animated.parallel([
        Animated.spring(dialogScale, {
          toValue: 1,
          tension: 90,
          friction: 11,
          useNativeDriver: true,
        }),
        Animated.timing(dialogOpacity, {
          toValue: 1,
          duration: 160,
          useNativeDriver: true,
        }),
      ]).start();
    },
    [dialogOpacity, dialogScale]
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Stable API object so consumers never re-render when toast/dialog opens or closes
  const api = useMemo<NotificationContextValue>(
    () => ({ showToast, hideToast, showDialog, hideDialog }),
    [showToast, hideToast, showDialog, hideDialog]
  );

  const toastTone = toast ? getToneVisuals(toast.type ?? 'info', colors, isDark) : null;
  const dialogTone = dialog ? getToneVisuals(dialog.type ?? 'info', colors, isDark) : null;
  const dialogButtons: DialogButton[] =
    dialog?.buttons && dialog.buttons.length > 0 ? dialog.buttons : [{ text: 'OK', style: 'default' }];

  const handleDialogButtonPress = (btn: DialogButton) => {
    setDialog(null);
    if (btn.onPress) {
      void btn.onPress();
    }
  };

  return (
    <NotificationContext.Provider value={api}>
      {children}

      {/* Floating Top Animated Toast Banner */}
      {toast && toastTone && (
        <View
          pointerEvents="box-none"
          style={[styles.toastWrapper, { top: Math.max(insets.top, 12) + 8 }]}
        >
          <Animated.View
            style={[
              styles.toastCard,
              {
                backgroundColor: colors.surface,
                borderColor: toastTone.border,
                opacity: toastOpacity,
                transform: [{ translateY: toastY }],
              },
            ]}
          >
            <TouchableOpacity
              activeOpacity={0.92}
              onPress={hideToast}
              style={styles.toastTouchable}
              accessibilityRole="alert"
            >
              <View style={[styles.toastAccentBar, { backgroundColor: toastTone.accent }]} />
              <View style={[styles.toastIconBadge, { backgroundColor: toastTone.tint }]}>
                <Ionicons name={toastTone.icon} size={20} color={toastTone.accent} />
              </View>
              <View style={styles.toastContent}>
                <Text style={[styles.toastTitle, { color: colors.text }]} numberOfLines={1}>
                  {toast.title}
                </Text>
                {Boolean(toast.message) && (
                  <Text style={[styles.toastMessage, { color: colors.textSecondary }]} numberOfLines={2}>
                    {toast.message}
                  </Text>
                )}
              </View>
              <Ionicons name="close" size={16} color={colors.textMuted} style={styles.toastCloseIcon} />
            </TouchableOpacity>
          </Animated.View>
        </View>
      )}

      {/* Custom Themed Dialog Modal */}
      <Modal
        visible={Boolean(dialog)}
        transparent
        statusBarTranslucent
        animationType="none"
        onRequestClose={() => {
          if (dialog?.dismissable !== false) {
            hideDialog();
          }
        }}
      >
        {dialog && dialogTone && (
          <Animated.View
            style={[
              styles.dialogOverlay,
              {
                backgroundColor: isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(15, 23, 42, 0.5)',
                opacity: dialogOpacity,
              },
            ]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => {
                if (dialog.dismissable !== false) {
                  hideDialog();
                }
              }}
            />
            <Animated.View
              style={[
                styles.dialogCard,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  transform: [{ scale: dialogScale }],
                },
              ]}
            >
              <View style={[styles.dialogIconCircle, { backgroundColor: dialogTone.tint, borderColor: dialogTone.border }]}>
                <Ionicons name={dialogTone.icon} size={28} color={dialogTone.accent} />
              </View>

              <Text style={[styles.dialogTitle, { color: colors.text }]}>{dialog.title}</Text>

              {Boolean(dialog.message) && (
                <Text style={[styles.dialogMessage, { color: colors.textSecondary }]}>
                  {dialog.message}
                </Text>
              )}

              <View
                style={[
                  styles.dialogActions,
                  dialogButtons.length > 2 && styles.dialogActionsVertical,
                ]}
              >
                {dialogButtons.map((btn, idx) => {
                  const isCancel = btn.style === 'cancel';
                  const isDestructive = btn.style === 'destructive';
                  const isPrimary = !isCancel && !isDestructive;

                  return (
                    <TouchableOpacity
                      key={`${btn.text}-${idx}`}
                      activeOpacity={0.82}
                      onPress={() => handleDialogButtonPress(btn)}
                      style={[
                        styles.dialogBtn,
                        dialogButtons.length <= 2 && styles.dialogBtnFlex,
                        isCancel && {
                          backgroundColor: colors.backgroundSecondary,
                          borderWidth: 1,
                          borderColor: colors.border,
                        },
                        isPrimary && {
                          backgroundColor: colors.accent,
                        },
                        isDestructive && {
                          backgroundColor: colors.danger,
                        },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text
                        style={[
                          styles.dialogBtnText,
                          isCancel ? { color: colors.text } : { color: colors.white },
                        ]}
                        numberOfLines={1}
                      >
                        {btn.text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Animated.View>
          </Animated.View>
        )}
      </Modal>
    </NotificationContext.Provider>
  );
};

export function useNotification(): NotificationContextValue {
  return useContext(NotificationContext);
}

const styles = StyleSheet.create({
  // Floating Toast
  toastWrapper: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 9999,
    elevation: 24,
    alignItems: 'center',
  },
  toastCard: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    ...shadows.floating,
  },
  toastTouchable: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 0,
  },
  toastAccentBar: {
    width: 4,
    alignSelf: 'stretch',
    marginRight: 12,
  },
  toastIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  toastContent: {
    flex: 1,
    paddingRight: 6,
  },
  toastTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  toastMessage: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  toastCloseIcon: {
    padding: 4,
  },

  // Custom Dialog Modal
  dialogOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 22,
    borderWidth: 1,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
      },
      android: {
        elevation: 16,
      },
    }),
  },
  dialogIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  dialogTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  dialogMessage: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    width: '100%',
    marginTop: spacing.xl,
  },
  dialogActionsVertical: {
    flexDirection: 'column',
  },
  dialogBtn: {
    minHeight: 46,
    paddingHorizontal: spacing.md,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogBtnFlex: {
    flex: 1,
  },
  dialogBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
