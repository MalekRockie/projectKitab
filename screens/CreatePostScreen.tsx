import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Avatar, { AVATAR_TINTS } from '../components/messages/Avatar';
import OptionDropdown from '../components/composer/OptionDropdown';
import ComposerToolbar from '../components/composer/ComposerToolbar';
import { COMMENT_OPTIONS, VISIBILITY_OPTIONS } from '../components/composer/composerOptions';
import { CommentPermission, PostVisibility, createPost } from '../services/api/feed/post/createPost';
import { UploadedMedia, getMediaKind, getUploadErrorMessage, normalizeMimeType, resolveMediaUrl, uploadMedia } from '../services/api/media';
import { useCUserStore } from '../services/storage/store/cUserStore';
import { useTheme } from '../theme/useTheme';
import { ThemeColors } from '../theme/colors';

const CHAR_LIMIT = 1000;
const MAX_ATTACHMENTS = 4;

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
    const [attachments, setAttachments] = useState<UploadedMedia[]>([]);
    const [uploading, setUploading] = useState(0);
    const submitting = useRef(false);

    const remaining = CHAR_LIMIT - text.length;
    const canPost = (text.trim().length > 0 || attachments.length > 0) && remaining >= 0 && !posting && uploading === 0;

    const close = () => {
        if (!text.trim() && attachments.length === 0) {
            navigation.goBack();
            return;
        }
        Alert.alert('Discard post?', 'Your post will be lost.', [
            { text: 'Keep editing', style: 'cancel' },
            { text: 'Discard', style: 'destructive', onPress: () => navigation.goBack() },
        ]);
    };

    const pickMedia = async (mediaType: 'photo' | 'video') => {
        if (uploading > 0 || attachments.length >= MAX_ATTACHMENTS) {
            return;
        }
        let result;
        try {
            result = await launchImageLibrary({
                mediaType,
                selectionLimit: MAX_ATTACHMENTS - attachments.length,
                assetRepresentationMode: 'compatible',
            });
        } catch {
            Alert.alert('Media picker unavailable', 'Rebuild the app (npx react-native run-android) so the new picker module is included.');
            return;
        }
        const assets = (result.assets ?? []).filter(asset => asset.uri).slice(0, MAX_ATTACHMENTS - attachments.length);
        if (assets.length === 0) {
            if (result.errorMessage) {
                Alert.alert('Could not open the library', result.errorMessage);
            }
            return;
        }
        setUploading(assets.length);
        const failures: string[] = [];
        // Sequential so attachments keep the order they were selected in.
        for (const asset of assets) {
            const type = normalizeMimeType(asset.type);
            if (!getMediaKind(type)) {
                failures.push(`Unsupported file (${type || 'unknown type'}). Use JPEG, PNG or WebP images, or MP4 videos.`);
            } else {
                try {
                    const uploaded = await uploadMedia({ uri: asset.uri!, name: asset.fileName ?? `upload.${type.split('/')[1]}`, type });
                    setAttachments(current => [...current, uploaded]);
                } catch (error: any) {
                    console.log('Media upload failed:', error?.response?.status, error?.response?.data ?? error?.message);
                    failures.push(getUploadErrorMessage(error));
                }
            }
            setUploading(count => count - 1);
        }
        if (failures.length > 0) {
            Alert.alert(failures.length === assets.length ? 'Upload failed' : 'Some files were not added', [...new Set(failures)].join("\n"));
        }
    };

    const handleToolbarAction = (label: string) => {
        if (label === 'Add photo') {
            pickMedia('photo');
        } else if (label === 'Add video') {
            pickMedia('video');
        }
    };

    const single = attachments.length + uploading === 1;

    const submit = async () => {
        if (!canPost || submitting.current) {
            return;
        }
        submitting.current = true;
        setPosting(true);
        try {
            await createPost({ text, visibility, commentPermission, media: attachments });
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
                        {(attachments.length > 0 || uploading > 0) && (
                            <View style={styles.attachments}>
                                {attachments.map(item => (
                                    <View key={item.media_id} style={[styles.attachment, single && styles.attachmentSingle]}>
                                        {getMediaKind(item.mime_type) === 'image'
                                            ? <Image source={{ uri: resolveMediaUrl(item.url) }} style={styles.attachmentImage} />
                                            : <Icon name="videocam" size={28} color={colors.textSecondary} />}
                                        <Pressable
                                            style={styles.removeAttachment}
                                            onPress={() => setAttachments(current => current.filter(entry => entry.media_id !== item.media_id))}
                                            accessibilityRole="button"
                                            accessibilityLabel="Remove attachment"
                                        >
                                            <Icon name="close" size={14} color="#fff" />
                                        </Pressable>
                                    </View>
                                ))}
                                {Array.from({ length: uploading }, (_, index) => (
                                    <View key={`uploading-${index}`} style={[styles.attachment, single && styles.attachmentSingle]}>
                                        <ActivityIndicator color={colors.accent} />
                                    </View>
                                ))}
                            </View>
                        )}
                    </View>
                </View>
            </ScrollView>

            <View style={{ paddingBottom: insets.bottom }}>
                <ComposerToolbar remaining={remaining} showCounter={text.length > 0} onAction={handleToolbarAction} />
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
    attachments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
    attachment: { width: '48.5%', aspectRatio: 1, borderRadius: 12, backgroundColor: colors.iconBg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
    attachmentSingle: { width: '100%', aspectRatio: 4 / 3 },
    attachmentImage: { width: '100%', height: '100%' },
    removeAttachment: { position: 'absolute', top: 4, right: 4, width: 20, height: 20, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' },
    input: { minHeight: 120, padding: 0, fontSize: 18, lineHeight: 26, color: colors.text },
});
