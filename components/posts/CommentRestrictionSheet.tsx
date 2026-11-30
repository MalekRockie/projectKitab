import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import { getCommentRestrictionMessage } from './commentRestriction';

type Props = { visible: boolean; permission?: string | null; onClose: () => void };

const CommentRestrictionSheet = ({ visible, permission, onClose }: Props) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
            <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss" />
            <View style={styles.sheet}>
                <View style={styles.handle} />
                <View style={styles.row}>
                    <Icon name="lock-outline" size={22} color={colors.textSecondary} />
                    <Text style={styles.message}>{getCommentRestrictionMessage(permission)}</Text>
                </View>
                <Pressable style={styles.button} onPress={onClose} accessibilityRole="button">
                    <Text style={styles.buttonText}>Got it</Text>
                </Pressable>
            </View>
        </Modal>
    );
};

const createStyles = (colors: any) => StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 32,
    },
    handle: {
        alignSelf: 'center',
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.divider,
        marginBottom: 18,
    },
    row: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
    message: { flex: 1, fontSize: 16, color: colors.text },
    button: { alignItems: 'center', paddingVertical: 12, borderRadius: 999, backgroundColor: colors.text },
    buttonText: { color: colors.background, fontWeight: '600', fontSize: 15 },
});

export default CommentRestrictionSheet;
