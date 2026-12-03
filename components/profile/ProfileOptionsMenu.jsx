import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useUserModeration } from '../../hooks/useUserModeration';
import { useTheme } from '../../theme/useTheme';
import BottomSheet, { SheetActionList } from '../common/BottomSheet';
import ReportContentSheet from '../posts/ReportContentSheet';

const ProfileOptionsMenu = ({ userId, username, isBlocked, isMuted }) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [visible, setVisible] = useState(false);
    const [reporting, setReporting] = useState(false);
    const { blocked, muted, toggleBlock, toggleMute } = useUserModeration(
        userId,
        { blocked: isBlocked, muted: isMuted },
        username,
    );

    const actions = [
        { label: muted ? 'Unmute user' : 'Mute user', icon: muted ? 'volume-up' : 'volume-off', onPress: toggleMute },
        { label: blocked ? 'Unblock user' : 'Block user', icon: 'block', onPress: toggleBlock },
        { label: 'Report user', icon: 'outlined-flag', onPress: () => setReporting(true), destructive: true },
    ];

    return (
        <>
            <Pressable
                onPress={() => setVisible(true)}
                style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
                accessibilityRole="button"
                accessibilityLabel="Profile options"
            >
                <Icon name="more-horiz" size={22} color={colors.text} />
            </Pressable>
            <BottomSheet visible={visible} onClose={() => setVisible(false)} label="profile options">
                {dismiss => <SheetActionList actions={actions} dismiss={dismiss} />}
            </BottomSheet>
            <ReportContentSheet
                visible={reporting}
                targetType="USER"
                targetId={userId}
                onClose={() => setReporting(false)}
            />
        </>
    );
};

const createStyles = colors => StyleSheet.create({
    trigger: {
        width: 36,
        height: 36,
        marginLeft: 'auto',
        marginTop: 12,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.iconBg,
    },
    pressed: { opacity: 0.7 },
});

export default ProfileOptionsMenu;
