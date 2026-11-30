import React, { useMemo, useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';
import { ComposerOption } from './composerOptions';

type OptionDropdownProps<T extends string> = {
    options: ComposerOption<T>[];
    selected: T;
    onSelect: (value: T) => void;
    accessibilityLabel: string;
};

// Pill trigger that opens a menu anchored beneath it, with an icon and description per option.
export default function OptionDropdown<T extends string>({ options, selected, onSelect, accessibilityLabel }: OptionDropdownProps<T>) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { width, height } = useWindowDimensions();
    const triggerRef = useRef<View>(null);
    const [anchor, setAnchor] = useState<{ x: number; y: number; height: number } | null>(null);
    const current = options.find(option => option.value === selected) ?? options[0];

    const open = () => triggerRef.current?.measureInWindow((x, y, _width, h) => setAnchor({ x, y, height: h }));
    const close = () => setAnchor(null);

    return (
        <>
            <Pressable
                ref={triggerRef}
                collapsable={false}
                style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
                onPress={open}
                accessibilityRole="button"
                accessibilityLabel={`${accessibilityLabel}: ${current.label}`}
            >
                <Icon name={current.icon} size={16} color={colors.accent} />
                <Text style={styles.triggerText} numberOfLines={1}>{current.label}</Text>
                <Icon name="expand-more" size={18} color={colors.accent} />
            </Pressable>
            <Modal visible={anchor !== null} transparent animationType="fade" statusBarTranslucent onRequestClose={close}>
                <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Close menu" />
                {anchor && (
                    <View
                        style={[
                            styles.menu,
                            {
                                top: anchor.y + anchor.height + 6,
                                left: Math.min(anchor.x, width - MENU_WIDTH - 12),
                                maxHeight: height - anchor.y - anchor.height - 24,
                            },
                        ]}
                    >
                        {options.map((option, index) => {
                            const isSelected = option.value === selected;
                            return (
                                <Pressable
                                    key={option.value}
                                    style={({ pressed }) => [styles.option, index > 0 && styles.divider, pressed && styles.pressedRow]}
                                    onPress={() => { close(); onSelect(option.value); }}
                                    accessibilityRole="menuitem"
                                    accessibilityState={{ selected: isSelected }}
                                >
                                    <View style={styles.optionIcon}>
                                        <Icon name={option.icon} size={20} color={colors.text} />
                                    </View>
                                    <View style={styles.optionBody}>
                                        <Text style={styles.optionLabel}>{option.label}</Text>
                                        <Text style={styles.optionDescription}>{option.description}</Text>
                                    </View>
                                    {isSelected && <Icon name="check" size={20} color={colors.accent} />}
                                </Pressable>
                            );
                        })}
                    </View>
                )}
            </Modal>
        </>
    );
}

const MENU_WIDTH = 290;

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    trigger: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        maxWidth: 200,
        paddingVertical: 6,
        paddingLeft: 10,
        paddingRight: 6,
        borderRadius: 16,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.accent,
    },
    triggerText: { flexShrink: 1, fontSize: 13, fontWeight: '600', color: colors.accent },
    pressed: { opacity: 0.6 },
    menu: {
        position: 'absolute',
        width: MENU_WIDTH,
        borderRadius: 12,
        backgroundColor: colors.surface,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.divider,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 6,
        overflow: 'hidden',
    },
    option: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
    divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    pressedRow: { backgroundColor: colors.iconBg },
    optionIcon: {
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.iconBg,
    },
    optionBody: { flex: 1 },
    optionLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
    optionDescription: { fontSize: 12, color: colors.textSecondary, marginTop: 1 },
});
