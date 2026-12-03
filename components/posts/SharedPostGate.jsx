import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';

// Hides shared post content from a muted or blocked author until the viewer opts in.
const SharedPostGate = ({ restriction, children }) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [revealed, setRevealed] = useState(false);

    if (!restriction || revealed) return children;

    const blocked = restriction === 'blocked';
    return (
        <View style={styles.container}>
            <Icon name={blocked ? 'block' : 'volume-off'} size={20} color={colors.textSecondary} />
            <Text style={styles.text}>
                {blocked ? 'This post is from a user you blocked.' : 'This post is from a user you muted.'}
            </Text>
            <Pressable
                onPress={event => {
                    event.stopPropagation();
                    setRevealed(true);
                }}
                style={({ pressed }) => [styles.button, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="View hidden post"
            >
                <Text style={styles.buttonText}>View post</Text>
            </Pressable>
        </View>
    );
};

const createStyles = colors => StyleSheet.create({
    container: {
        alignItems: 'center',
        gap: 8,
        marginTop: 8,
        padding: 16,
        borderWidth: 1,
        borderColor: colors.divider,
        borderRadius: 14,
    },
    text: { color: colors.textSecondary, fontSize: 14, textAlign: 'center' },
    button: {
        paddingHorizontal: 16,
        paddingVertical: 7,
        borderRadius: 999,
        backgroundColor: colors.iconBg,
    },
    pressed: { opacity: 0.7 },
    buttonText: { color: colors.text, fontWeight: '600', fontSize: 14 },
});

export default SharedPostGate;
