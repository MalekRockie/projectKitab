import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
    Easing,
    interpolate,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';

/**
 * Slide-up sheet with backdrop, drag-to-dismiss and safe-area spacing.
 * `children` may be a function receiving `dismiss(afterClose?)`, which animates the
 * sheet out, calls `onClose`, then runs `afterClose` (e.g. to open another modal).
 */
const BottomSheet = ({ visible, onClose, children, label = 'sheet' }) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();
    const sheetHeight = useSharedValue(windowHeight);
    const translateY = useSharedValue(windowHeight);
    const dragStart = useSharedValue(0);
    const afterDismiss = useRef(null);
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (visible) {
            translateY.value = withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) });
        }
    }, [translateY, visible]);

    const finishDismiss = useCallback(() => {
        const callback = afterDismiss.current;
        afterDismiss.current = null;
        onCloseRef.current?.();
        callback?.();
    }, []);
    const dismiss = useCallback((callback) => {
        afterDismiss.current = typeof callback === 'function' ? callback : null;
        translateY.value = withTiming(sheetHeight.value, { duration: 220, easing: Easing.in(Easing.cubic) }, finished => {
            if (finished) {
                runOnJS(finishDismiss)();
            }
        });
    }, [finishDismiss, sheetHeight, translateY]);

    const pan = Gesture.Pan()
        .onStart(() => {
            dragStart.value = translateY.value;
        })
        .onUpdate(event => {
            translateY.value = Math.max(0, dragStart.value + event.translationY);
        })
        .onEnd(event => {
            if (translateY.value > sheetHeight.value * 0.22 || event.velocityY > 900) {
                translateY.value = withTiming(sheetHeight.value, { duration: 220 }, finished => {
                    if (finished) {
                        runOnJS(finishDismiss)();
                    }
                });
            } else {
                translateY.value = withTiming(0, { duration: 180 });
            }
        });

    const sheetStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));
    const backdropStyle = useAnimatedStyle(() => ({
        opacity: interpolate(translateY.value, [0, sheetHeight.value], [1, 0]),
    }));

    return (
        <Modal visible={visible} transparent animationType="none" onRequestClose={() => dismiss()} statusBarTranslucent>
            <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
                <Animated.View style={[styles.backdrop, backdropStyle]}>
                    <Pressable
                        style={StyleSheet.absoluteFill}
                        onPress={() => dismiss()}
                        accessibilityRole="button"
                        accessibilityLabel={`Close ${label}`}
                    />
                </Animated.View>
                <Animated.View
                    onLayout={event => {
                        sheetHeight.value = event.nativeEvent.layout.height;
                    }}
                    style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }, sheetStyle]}
                >
                    <GestureDetector gesture={pan}>
                        <View>
                            <Pressable
                                onPress={() => dismiss()}
                                style={styles.handleArea}
                                accessibilityRole="button"
                                accessibilityLabel={`Close ${label}`}
                            >
                                <View style={styles.handle} />
                            </Pressable>
                        </View>
                    </GestureDetector>
                    {typeof children === 'function' ? children(dismiss) : children}
                </Animated.View>
            </View>
        </Modal>
    );
};

export const SheetAction = ({ label, icon, destructive, onPress }) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <Pressable
            onPress={onPress}
            style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
            accessibilityRole="button"
            accessibilityLabel={label}
        >
            <Icon name={icon} size={21} color={destructive ? colors.danger : colors.textSecondary} />
            <Text style={[styles.actionText, destructive && styles.destructiveText]}>{label}</Text>
            <Icon name="chevron-right" size={20} color={colors.textSecondary} />
        </Pressable>
    );
};

export const SheetActionList = ({ actions, dismiss }) => (
    <View style={listStyles.list}>
        {actions.map(action => (
            <SheetAction
                key={action.label}
                {...action}
                onPress={() => dismiss(action.onPress)}
            />
        ))}
    </View>
);

const listStyles = StyleSheet.create({
    list: { paddingHorizontal: 18 },
});

const createStyles = colors => StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    sheet: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        backgroundColor: colors.surface,
        overflow: 'hidden',
        elevation: 24,
    },
    handleArea: {
        height: 34,
        alignItems: 'center',
        justifyContent: 'center',
    },
    handle: {
        width: 42,
        height: 5,
        borderRadius: 3,
        backgroundColor: colors.divider,
    },
    action: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 58,
        gap: 14,
    },
    actionPressed: {
        backgroundColor: colors.iconBg,
    },
    actionText: {
        flex: 1,
        color: colors.text,
        fontSize: 15,
        fontWeight: '600',
    },
    destructiveText: {
        color: colors.danger,
    },
});

export default BottomSheet;
