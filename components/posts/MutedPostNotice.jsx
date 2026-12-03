import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useUserModeration } from '../../hooks/useUserModeration';
import { useTheme } from '../../theme/useTheme';

const MutedPostNotice = ({ userId, username, onRestore }) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const { muted, blocked, toggleMute, toggleBlock } = useUserModeration(userId, { muted: true }, username);
    const [undoing, setUndoing] = useState(false);

    useEffect(() => {
        if (!muted && !blocked) onRestore();
    }, [muted, blocked, onRestore]);

    const undoMute = async () => {
        if (undoing) return;
        setUndoing(true);
        await toggleMute();
        setUndoing(false);
    };

    const name = username ? `@${username}` : 'This user';
    const status = muted && blocked ? 'muted and blocked' : blocked ? 'blocked' : 'muted';

    return (
        <View style={styles.container}>
            <Icon name="volume-off" size={20} color={colors.textSecondary} />
            <View style={styles.content}>
                <Text style={styles.message}>{name} is {status}.</Text>
                <View style={styles.actions}>
                    {muted ? (
                        <Pressable onPress={undoMute} disabled={undoing} accessibilityRole="button"
                            accessibilityLabel="Undo mute" accessibilityState={{ disabled: undoing }}>
                            <Text style={styles.action}>Undo mute</Text>
                        </Pressable>
                    ) : null}
                    <Pressable onPress={toggleBlock} accessibilityRole="button"
                        accessibilityLabel={blocked ? 'Unblock user' : 'Block user'}>
                        <Text style={styles.action}>{blocked ? 'Unblock' : 'Block'}</Text>
                    </Pressable>
                </View>
            </View>
        </View>
    );
};

const createStyles = colors => StyleSheet.create({
    container: {
        flexDirection: 'row',
        gap: 12,
        padding: 18,
        backgroundColor: colors.surface,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
    },
    content: { flex: 1 },
    message: { color: colors.textSecondary, fontSize: 14 },
    actions: { flexDirection: 'row', gap: 24, marginTop: 10 },
    action: { color: colors.text, fontSize: 14, fontWeight: '600' },
});

export default MutedPostNotice;
