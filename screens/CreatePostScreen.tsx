import React, { useMemo, useRef, useState } from 'react';
import { Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar, { AVATAR_TINTS } from '../components/messages/Avatar';
import OptionDropdown from '../components/composer/OptionDropdown';
import ComposerToolbar from '../components/composer/ComposerToolbar';
import { COMMENT_OPTIONS, VISIBILITY_OPTIONS } from '../components/composer/composerOptions';
import { CommentPermission, PostVisibility, createPost } from '../services/api/feed/post/createPost';
import { useCUserStore } from '../services/storage/store/cUserStore';
import { useTheme } from '../theme/useTheme';
import { ThemeColors } from '../theme/colors';

const CHAR_LIMIT = 1000;

export function CreatePostScreen() {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const navigation = useNavigation();
    const insets = useSafeAreaInsets();
    const username = useCUserStore(state => state.username);
    const displayName = useCUserStore(state => state.displayName);
    const profilePic = useCUserStore(state => state.profilePic);

    const [text, setText] = useState('');
    const [visibility, setVisibility] = useState<PostVisibility>('public');
    const [commentPermission, setCommentPermission] = useState<CommentPermission>('everyone');
    const [posting, setPosting] = useState(false);
    const submitting = useRef(false);

    const remaining = CHAR_LIMIT - text.length;
    const canPost = text.trim().length > 0 && remaining >= 0 && !posting;

    const close = () => {
        if (!text.trim()) {
            navigation.goBack();
            return;
        }
        Alert.alert('Discard post?', 'Your post will be lost.', [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
        ]);
    };

    const submit = async () => {
        if (!canPost || submitting.current) {
            return;
        }
        submitting.current = true;
        setPosting(true);
        try {
            await createPost({ text, visibility, commentPermission });
            navigation.goBack();
        } catch {
            Alert.alert('Could not post', 'Please check your connection and try again.');
            setPosting(false);
        } finally {
            submitting.current = false;
        }
    };

    return (
        <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
                <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Cancel">
                    <Text style={styles.cancel}>Cancel</Text>
                </Pressable>
                <Pressable
                    style={[styles.postButton, canPost && styles.postButtonActive]}
                    disabled={!canPost}
                    onPress={submit}
                    accessibilityRole="button"
                    accessibilityLabel="Post"
                    accessibilityState={{ disabled: !canPost, busy: posting }}
                >
                    <Text style={[styles.postText, canPost && styles.postTextActive]}>{posting ? 'Posting…' : 'Post'}</Text>
                </Pressable>
            </View>

            <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
                <View style={styles.composeRow}>
                    {profilePic
                        ? <Image source={{ uri: profilePic }} style={styles.avatar} />
                        : <Avatar initials={(displayName || username || '?').slice(0, 2).toUpperCase()} tint={AVATAR_TINTS.own} size={44} />}
                    <View style={styles.composeBody}>
                        <View style={styles.pills}>
                            <OptionDropdown options={VISIBILITY_OPTIONS} selected={visibility} onSelect={setVisibility} accessibilityLabel="Who can see this post" />
                            <OptionDropdown options={COMMENT_OPTIONS} selected={commentPermission} onSelect={setCommentPermission} accessibilityLabel="Who can reply" />
                        </View>
                        <TextInput
                            style={styles.input}
                            value={text}
                            onChangeText={setText}
                            placeholder="What's on your mind?"
                            placeholderTextColor={colors.textSecondary}
                            multiline
                            autoFocus
                            textAlignVertical="top"
                            scrollEnabled={false}
                            accessibilityLabel="Post text"
                        />
                    </View>
                </View>
            </ScrollView>

            <View style={{ paddingBottom: insets.bottom }}>
                <ComposerToolbar remaining={remaining} showCounter={text.length > 0} />
            </View>
        </KeyboardAvoidingView>
    );
}

export default CreatePostScreen;

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingBottom: 10,
        backgroundColor: colors.surface,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
    },
    cancel: { fontSize: 16, color: colors.text },
    postButton: { paddingHorizontal: 18, paddingVertical: 7, borderRadius: 16, backgroundColor: colors.divider },
    postButtonActive: { backgroundColor: colors.text },
    postText: { fontSize: 14, fontWeight: '700', color: colors.textSecondary },
    postTextActive: { color: colors.background },
    scroll: { flex: 1 },
    content: { flexGrow: 1 },
    composeRow: { flexDirection: 'row', gap: 12, padding: 16 },
    avatar: { width: 44, height: 44, borderRadius: 22 },
    composeBody: { flex: 1 },
    pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
    input: { minHeight: 120, padding: 0, fontSize: 18, lineHeight: 26, color: colors.text },
});
