import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useCUserStore } from '../../services/storage/store/cUserStore';
import { useTheme } from '../../theme/useTheme';
import { useUserModeration } from '../../hooks/useUserModeration';
import BottomSheet, { SheetActionList } from '../common/BottomSheet';
import ReportContentSheet from './ReportContentSheet';

const PostOptionsMenu = ({ post, style, onMuted }) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const currentUserId = useCUserStore(state => state.userId);
    const [visible, setVisible] = useState(false);
    const [reportVisible, setReportVisible] = useState(false);

    const authorId = post?.userId ?? post?.user_id ?? post?.user?.id ?? post?.user?.user_id;
    const isOwnPost = Boolean(currentUserId && authorId && String(currentUserId) === String(authorId));
    const { blocked, muted, toggleBlock, toggleMute } = useUserModeration(
        authorId,
        { blocked: post?.is_blocked, muted: post?.is_muted },
        post?.username ?? post?.user?.username,
    );
    const handleMute = async () => {
        const succeeded = await toggleMute();
        if (succeeded && !muted) {
            onMuted?.({ userId: String(authorId), username: post?.username ?? post?.user?.username });
        }
    };
    const actions = isOwnPost
        ? [
            { label: 'Edit post', icon: 'edit' },
            { label: 'Pin to profile', icon: 'push-pin' },
            { label: 'Copy link', icon: 'link' },
            { label: 'Delete post', icon: 'delete', destructive: true },
        ]
        : [
            { label: 'Save post', icon: 'bookmark-border' },
            { label: 'Copy link', icon: 'link' },
            { label: 'Not interested', icon: 'visibility-off' },
            { label: blocked ? 'Unblock user' : 'Block user', icon: 'block', onPress: toggleBlock },
            { label: muted ? 'Unmute user' : 'Mute user', icon: muted ? 'volume-up' : 'volume-off', onPress: handleMute },
            {
                label: 'Report post',
                icon: 'outlined-flag',
                destructive: true,
                onPress: () => setReportVisible(true),
            },
        ];

    return (
        <>
            <Pressable
                onPress={event => {
                    event.stopPropagation();
                    setVisible(true);
                }}
                style={({ pressed }) => [styles.trigger, style, pressed && styles.triggerPressed]}
                accessibilityRole="button"
                accessibilityLabel="Post options"
                hitSlop={6}
            >
                <Icon name="more-vert" size={22} color={colors.textSecondary} />
            </Pressable>
            <BottomSheet visible={visible} onClose={() => setVisible(false)} label="post options">
                {dismiss => <SheetActionList actions={actions} dismiss={dismiss} />}
            </BottomSheet>
            <ReportContentSheet
                visible={reportVisible}
                targetType="POST"
                targetId={post?.id}
                onClose={() => setReportVisible(false)}
            />
        </>
    );
};

const createStyles = colors => StyleSheet.create({
    trigger: {
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: 'auto',
    },
    triggerPressed: {
        backgroundColor: colors.iconBg,
    },
});

export default PostOptionsMenu;
