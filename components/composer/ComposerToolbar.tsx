import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

// Only photo and video are wired up so far; the rest are placeholders for upcoming post features.
const ACTIONS = [
    { icon: 'image', label: 'Add photo' },
    { icon: 'videocam', label: 'Add video' },
    { icon: 'gif', label: 'Add GIF' },
    { icon: 'poll', label: 'Add poll' },
    { icon: 'insert-emoticon', label: 'Add emoji' },
    { icon: 'location-on', label: 'Add location' },
    { icon: 'schedule', label: 'Schedule post' },
] as const;

type ComposerToolbarProps = {
    remaining: number;
    showCounter: boolean;
    onAction?: (label: string) => void;
};

export default function ComposerToolbar({ remaining, showCounter, onAction }: ComposerToolbarProps) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <View style={styles.bar}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" style={styles.actions} contentContainerStyle={styles.actionsContent}>
                {ACTIONS.map(action => (
                    <Pressable
                        key={action.icon}
                        onPress={() => onAction?.(action.label)}
                        hitSlop={4}
                        style={({ pressed }) => [styles.action, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel={action.label}
                    >
                        <Icon name={action.icon} size={24} color={colors.accent} />
                    </Pressable>
                ))}
            </ScrollView>
            {showCounter && (
                <Text style={[styles.counter, remaining < 20 && styles.counterWarn, remaining < 0 && styles.counterOver]}>{remaining}</Text>
            )}
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    bar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 8,
        paddingRight: 16,
        backgroundColor: colors.surface,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.divider,
    },
    actions: { flex: 1 },
    actionsContent: { alignItems: 'center', paddingVertical: 6 },
    action: { width: 44, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
    pressed: { backgroundColor: colors.iconBg },
    counter: { marginLeft: 8, fontSize: 13, color: colors.textSecondary, fontVariant: ['tabular-nums'] },
    counterWarn: { color: '#F59E0B' },
    counterOver: { color: colors.danger, fontWeight: '700' },
});
