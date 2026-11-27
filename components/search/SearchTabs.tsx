import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

type SearchTabsProps<T extends string> = {
    tabs: ReadonlyArray<{ key: T; label: string }>;
    active: T;
    onChange: (key: T) => void;
};

export default function SearchTabs<T extends string>({ tabs, active, onChange }: SearchTabsProps<T>) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <View style={styles.row} accessibilityRole="tablist">
            {tabs.map(tab => {
                const selected = tab.key === active;
                return (
                    <Pressable
                        key={tab.key}
                        style={styles.tab}
                        onPress={() => onChange(tab.key)}
                        accessibilityRole="tab"
                        accessibilityState={{ selected }}
                    >
                        <Text style={[styles.label, selected && styles.selectedLabel]}>{tab.label}</Text>
                        <View style={[styles.indicator, selected && styles.selectedIndicator]} />
                    </Pressable>
                );
            })}
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    row: { flexDirection: 'row', backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.divider },
    tab: { flex: 1, alignItems: 'center', paddingTop: 12 },
    label: { fontSize: 15, fontWeight: '500', color: colors.textSecondary, paddingBottom: 10 },
    selectedLabel: { color: colors.text, fontWeight: '700' },
    indicator: { height: 3, width: '60%', borderRadius: 2, backgroundColor: 'transparent' },
    selectedIndicator: { backgroundColor: colors.text },
});
