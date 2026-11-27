import React, { useMemo } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

type SearchBarProps = {
    value: string;
    onChangeText: (text: string) => void;
    onSubmit: () => void;
    autoFocus?: boolean;
};

export default function SearchBar({ value, onChangeText, onSubmit, autoFocus }: SearchBarProps) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    return (
        <View style={styles.bar}>
            <Icon name="search" size={22} color={colors.textSecondary} />
            <TextInput
                style={styles.input}
                value={value}
                onChangeText={onChangeText}
                onSubmitEditing={onSubmit}
                placeholder="Search"
                placeholderTextColor={colors.textSecondary}
                returnKeyType="search"
                enablesReturnKeyAutomatically
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus={autoFocus}
                accessibilityLabel="Search"
            />
            {value.length > 0 && (
                <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
                    <Icon name="cancel" size={20} color={colors.textSecondary} />
                </Pressable>
            )}
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    bar: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        height: 40,
        paddingHorizontal: 12,
        gap: 8,
        borderRadius: 20,
        backgroundColor: colors.iconBg,
    },
    input: { flex: 1, color: colors.text, fontSize: 16, paddingVertical: 0 },
});
