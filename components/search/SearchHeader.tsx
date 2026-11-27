import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SearchBar from './SearchBar';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

type SearchHeaderProps = {
    value: string;
    onChangeText: (text: string) => void;
    onSubmit: () => void;
    onBack?: () => void;
};

export default function SearchHeader({ value, onChangeText, onSubmit, onBack }: SearchHeaderProps) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const insets = useSafeAreaInsets();
    return (
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
            {onBack && (
                <Pressable
                    onPress={onBack}
                    hitSlop={8}
                    style={({ pressed }) => [styles.back, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel="Go back"
                >
                    <Icon name="arrow-back" size={24} color={colors.text} />
                </Pressable>
            )}
            <SearchBar value={value} onChangeText={onChangeText} onSubmit={onSubmit} />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 12,
        paddingBottom: 10,
        backgroundColor: colors.surface,
    },
    back: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
    pressed: { opacity: 0.5 },
});
