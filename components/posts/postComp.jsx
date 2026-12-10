import React, { memo, useEffect, useRef, useState, useMemo } from 'react';
import { View, Text, StyleSheet, Image, Dimensions, Pressable, Modal, StatusBar } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { usePStore } from '../../services/storage/store/postStore';
import { shallow } from 'zustand/shallow';
import { bookmarkTarget, togglePostLike } from '../../services/api/feed/post/post';
import { useNavigation } from '@react-navigation/native';
import GalleryViewer from '../Media/GalleryViewer';
import MediaGrid from '../Media/MediaGrid';
import { useTheme } from '../../theme/useTheme';
import { darkColors } from '../../theme/colors';
import { openUserProfile } from '../../utils/profileNavigation';
import EmbeddedPost from './EmbeddedPost';
import SharedPostGate from './SharedPostGate';
import { useSharedRestriction } from '../../hooks/useUserModeration';
import { getPostShareInfo, normalizePostForDetail } from './postSharing';
import RepostAction from './RepostAction';
import CommentRestrictionSheet from './CommentRestrictionSheet';
import PostOptionsMenu from './PostOptionsMenu';
import { getBlockThumbnailUrl, getBlockType } from '../../utils/postBlocks';
import { resolveMediaUrl } from '../../services/api/media';
import { avatarImageSource } from '../../components/common/UserAvatar';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const MAX_CONTENT_LENGTH = 250;
const INLINE_MEDIA_PREVIEW_HEIGHT = 90;

const formatCount = (count = 0) => {
    if (count < 1000) return `${count}`;
    if (count < 1000000) return `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K`;
    return `${(count / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
};

const formatRelativeTime = (dateString) => {
    const then = new Date(dateString).getTime();
    const diffSeconds = Math.max(0, Math.floor((Date.now() - then) / 1000));

    if (diffSeconds < 60) return 'now';
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d`;
    return new Date(dateString).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

// Passed `styles` down as a prop so the dynamically created styles are accessible
const MediaGallery = ({ media, style, onPressItem, styles }) => {
    const count = media.length;
    if (count === 0) return null;

    const renderCell = (item, cellStyle) => {
        if (!onPressItem) {
            return <Image source={{ uri: item.content }} style={cellStyle} resizeMode="cover" />;
        }
        return (
            <Pressable
                android_disableSound={true}
                onPress={() => onPressItem(item.id)}
                style={cellStyle}
                accessibilityRole="button"
                accessibilityLabel="View image"
            >
                <Image source={{ uri: item.content }} style={StyleSheet.absoluteFillObject} resizeMode="cover" />
            </Pressable>
        );
    };

    if (count === 1) {
        return (
            <View style={[styles.galleryContainer, style]}>
                {renderCell(media[0], styles.gallerySingle)}
            </View>
        );
    }

    if (count === 2) {
        return (
            <View style={[styles.galleryContainer, styles.galleryRow, style]}>
                {renderCell(media[0], [styles.galleryCell, styles.galleryGapRight])}
                {renderCell(media[1], styles.galleryCell)}
            </View>
        );
    }

    if (count === 3) {
        return (
            <View style={[styles.galleryContainer, styles.galleryRow, style]}>
                {renderCell(media[0], [styles.galleryCell, styles.galleryGapRight])}
                <View style={styles.galleryCell}>
                    {renderCell(media[1], styles.galleryHalf)}
                    {renderCell(media[2], [styles.galleryHalf, { marginTop: 3 }])}
                </View>
            </View>
        );
    }

    const visible = media.slice(0, 4);
    const extraCount = count - 4;
    return (
        <View style={[styles.galleryContainer, styles.galleryGrid, style]}>
            {visible.map((item, i) => {
                const isLastCell = i === 3 && extraCount > 0;
                const overlay = isLastCell && (
                    <View style={styles.galleryOverlay}>
                        <Text style={styles.galleryOverlayText}>+{extraCount}</Text>
                    </View>
                );

                if (!onPressItem) {
                    return (
                        <View key={item.id} style={styles.galleryGridCell}>
                            <Image source={{ uri: item.content }} style={styles.galleryGridImage} resizeMode="cover" />
                            {overlay}
                        </View>
                    );
                }

                return (
                    <Pressable
                        key={item.id}
                        android_disableSound={true}
                        onPress={() => onPressItem(item.id)}
                        style={styles.galleryGridCell}
                        accessibilityRole="button"
                        accessibilityLabel="View image"
                    >
                        <Image source={{ uri: item.content }} style={styles.galleryGridImage} resizeMode="cover" />
                        {overlay}
                    </Pressable>
                );
            })}
        </View>
    );
};

const PostComponent = memo(({ postId, onRemoveBookmark, onMuted }) => {
    const colors = useTheme();
    const isDark = colors === darkColors;

    // Derived post-specific colors replacing the old hardcoded COLORS object
    const postColors = useMemo(() => ({
        background: colors.surface,
        backgroundPressed: isDark ? '#1c1c1e' : '#f0f0f0',
        divider: colors.divider,
        textPrimary: colors.text,
        textSecondary: colors.textSecondary,
        border: isDark ? '#232323' : 'transparent',
        accent: colors.danger, // Mapped to danger as planned in your UPCOMING_COLORS
        likeActive: colors.danger,
        likeInactive: colors.textSecondary,
        likePressed: colors.dangerBg,
        bookmarkActive: colors.accent,
        pillPressed: isDark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.06)',
    }), [colors, isDark]);

    const styles = useMemo(() => createStyles(postColors), [postColors]);

    const post = usePStore(
        state => state.getPost(postId),
        shallow
    );
    const canComment = post?.canComment !== false;
    const [restrictionVisible, setRestrictionVisible] = useState(false);

    const [isLiked, setIsLiked] = useState(false);
    const updatePost = usePStore(state => state.updatePost);
    const [expanded, setExpanded] = useState(false);
    const navigation = useNavigation();
    const [isPressed, setIsPressed] = useState(false);
    const pressTimer = useRef(null);

    const [galleryViewerVisible, setGalleryViewerVisible] = useState(false);
    const [galleryInitialIndex, setGalleryInitialIndex] = useState(0);

    useEffect(() => {
        if (post?.isLiked !== undefined) {
            setIsLiked(post.isLiked);
        }
    }, [post?.isLiked]);

    useEffect(() => {
        return () => clearTimeout(pressTimer.current);
    }, []);

    const handleLikePress = async () => {
        const previousLiked = isLiked;
        setIsLiked(!previousLiked); 
        try {
            await togglePostLike(post.id, post.likesCount, updatePost);
        } catch (err) {
            console.log(err);
            setIsLiked(previousLiked);
        }
    };

    const toggleExpand = () => setExpanded(!expanded);
    const handleOpenDisplayProfile = (event, displayPost) => {
        event.stopPropagation();
        openUserProfile(navigation, displayPost.user?.id ?? displayPost.user?.user_id ?? displayPost.user_id);
    };
    const handleBookmarkPress = async (event) => {
        if (onRemoveBookmark) {
            event.stopPropagation();
            const removed = await onRemoveBookmark(post.id);
            if (removed) {
                updatePost(post.id, { isBookmarked: false });
            }
            return;
        }
        const next = !post.isBookmarked;
        updatePost(post.id, { isBookmarked: next });
        const ok = await bookmarkTarget('post', post.id);
        if (!ok) {
            updatePost(post.id, { isBookmarked: !next });
        }
    };
    const goToPost = () => navigation.navigate('MainApp', { screen: 'PostScreen', params: { post } });

    const shareInfo = getPostShareInfo(post);
    const sharedRestriction = useSharedRestriction(post, shareInfo.originalPost);

    if (!post) return null;

    const { originalPost, isQuotePost, isPlainRepost, reposter } = getPostShareInfo(post);
    const displayPost = isPlainRepost && originalPost ? normalizePostForDetail(originalPost) : post;
    const displayBlocks = (displayPost.postblocks ?? []).map(block => {
        const type = block.blockType ?? block.block_type;
        if (type === 'video') {
            const mediaItem = (displayPost.media ?? []).find(item => item.id === (block.mediaId ?? block.media_id));
            const thumbnail = getBlockThumbnailUrl(block) || mediaItem?.thumbnail_url || null;
            return { ...block, content: resolveMediaUrl(block.content), thumbnailUrl: thumbnail ? resolveMediaUrl(thumbnail) : null };
        }
        return type === 'image' ? { ...block, content: resolveMediaUrl(block.content) } : block;
    });
    const textBlocks = displayBlocks.filter(b => getBlockType(b) === 'text');
    const mediaBlocks = displayBlocks.filter(b => getBlockType(b) === 'image' || getBlockType(b) === 'video');
    const imageBlocks = mediaBlocks.filter(b => getBlockType(b) === 'image');
    const videoBlocks = displayBlocks.filter(b => (b.blockType ?? b.block_type) === 'video');
    const layoutMode = String(displayPost.layout_mode ?? 'inline').trim().toLowerCase() === 'gallery' ? 'gallery' : 'inline';
    const openOriginalPost = original => {
        navigation.navigate('MainApp', {
            screen: 'PostScreen',
            params: { post: normalizePostForDetail(original) },
        });
    };

    const openGallery = (blockId) => {
        const correctIndex = mediaBlocks.findIndex(b => b.id === blockId);
        setGalleryInitialIndex(correctIndex >= 0 ? correctIndex : 0);
        setGalleryViewerVisible(true);
    };

    const closeGallery = () => {
        setGalleryViewerVisible(false);
    };

    const renderTextBlock = (block) => {
        const isLong = block.content.length > MAX_CONTENT_LENGTH;
        return (
            <View style={styles.content} key={block.id}>
                <Text style={styles.textBlock}>
                    {isLong && !expanded ? `${block.content.substring(0, MAX_CONTENT_LENGTH)}...` : block.content}
                    {isLong && (
                        <Text onPress={toggleExpand} style={styles.readMore}>
                            {expanded ? '  Show less' : '  Show more'}
                        </Text>
                    )}
                </Text>
            </View>
        );
    };

    return (
        <>
            <Pressable
                android_disableSound={true}
                onPressIn={() => {
                    pressTimer.current = setTimeout(() => setIsPressed(true), 115);
                }}
                onPressOut={() => {
                    clearTimeout(pressTimer.current);
                    setIsPressed(false);
                }}
                style={[styles.container, { backgroundColor: isPressed ? postColors.backgroundPressed : postColors.background }]}
                onPress={goToPost}
            >
                <Pressable
                    onPress={event => handleOpenDisplayProfile(event, displayPost)}
                    accessibilityRole="button"
                    accessibilityLabel="Open post author's profile"
                    style={{ alignSelf: 'flex-start' }}
                >
                    <Image
                        source={avatarImageSource(displayPost.user_avatar, require('../../icons/avatar.png'))}
                        style={styles.avatar}
                    />
                </Pressable>

                <View style={styles.body}>
                    {isPlainRepost ? (
                        <View style={styles.repostAttribution}>
                            <Icon name="repeat" size={15} color={postColors.textSecondary} />
                            <Text style={styles.repostAttributionText}>{reposter || 'Someone'} reposted</Text>
                        </View>
                    ) : null}

                    <SharedPostGate restriction={isPlainRepost ? sharedRestriction : null}>
                    <View style={styles.postHeader}>
                        <View style={styles.postHeaderInfo}>
                            <Pressable onPress={event => handleOpenDisplayProfile(event, displayPost)} accessibilityRole="button">
                                <Text style={styles.username}>{displayPost.user?.username}</Text>
                            </Pressable>
                            <Text style={styles.timestamp}> · {formatRelativeTime(displayPost.createdAt)}</Text>
                        </View>
                        <PostOptionsMenu post={displayPost} onMuted={onMuted} />
                    </View>

                    <View>
                        {textBlocks.map(renderTextBlock)}
                    </View>

                    {mediaBlocks.length > 0 && layoutMode === 'gallery' && (
                        <MediaGrid media={mediaBlocks} onPressItem={openGallery} />
                    )}

                    {imageBlocks.length > 0 && layoutMode === 'inline' && (
                        <>
                            <View style={styles.inlineMediaCap}>
                                <MediaGallery media={imageBlocks} styles={styles} />
                            </View>
                            <Pressable
                                android_disableSound={true}
                                style={({ pressed }) => [styles.viewPostButton, { backgroundColor: pressed ? postColors.pillPressed : 'transparent' }]}
                                onPress={goToPost}
                                accessibilityRole="button"
                                accessibilityLabel="View full post"
                            >
                                <Text style={styles.viewPostText}>View post</Text>
                                <Icon name="chevron-right" size={16} color={postColors.accent} />
                            </Pressable>
                        </>
                    )}

                    {videoBlocks.length > 0 && layoutMode === 'inline' && (
                        <View style={styles.videoPreview}>
                            <Icon name="play-circle-filled" size={42} color="#fff" />
                            <Text style={styles.videoPreviewText}>
                                {videoBlocks.length > 1 ? `${videoBlocks.length} videos` : 'Video'} · Tap to view
                            </Text>
                        </View>
                    )}
                    </SharedPostGate>

                    {isQuotePost ? (
                        <SharedPostGate restriction={sharedRestriction}>
                            <EmbeddedPost
                                post={originalPost}
                                onPress={openOriginalPost}
                                accessibilityLabel="Open quoted post"
                            />
                        </SharedPostGate>
                    ) : null}
                    <CommentRestrictionSheet
                        visible={restrictionVisible}
                        permission={post.commentPermission}
                        onClose={() => setRestrictionVisible(false)}
                    />
                    <View style={styles.actionBar}>
                        <Pressable
                            android_disableSound={true}
                            style={({ pressed }) => [styles.actionButton, !canComment && styles.actionDisabled, { backgroundColor: pressed ? postColors.pillPressed : 'transparent' }]}
                            onPress={() => (canComment
                                ? navigation.navigate('MainApp', { screen: 'CommentComposerScreen', params: { post } })
                                : setRestrictionVisible(true))}
                            accessibilityRole="button"
                            accessibilityLabel={canComment ? 'Reply to post' : 'Replies are restricted'}
                        >
                            <Icon name="chat-bubble-outline" size={18} color={postColors.textSecondary} />
                            <Text style={styles.actionText}>{formatCount(post.commentCount)}</Text>
                        </Pressable>

                        <RepostAction
                            post={post}
                            actionStyle={({ pressed }) => [styles.actionButton, { backgroundColor: pressed ? postColors.pillPressed : 'transparent' }]}
                            textStyle={styles.actionText}
                        />

                        <Pressable
                            android_disableSound={true}
                            style={({ pressed }) => [
                                styles.actionButton,
                                // { backgroundColor: isLiked || pressed ? postColors.likePressed : 'transparent' },
                            ]}
                            onPress={handleLikePress}
                            accessibilityRole="button"
                            accessibilityLabel={isLiked ? 'Unlike post' : 'Like post'}
                        >
                            <Icon
                                name={isLiked ? 'favorite' : 'favorite-border'}
                                size={18}
                                color={isLiked ? postColors.likeActive : postColors.likeInactive}
                            />
                            <Text style={[styles.actionText, isLiked && { color: postColors.likeActive }]}>
                                {formatCount(post.likesCount)}
                            </Text>
                        </Pressable>

                        <Pressable
                            android_disableSound={true}
                            style={({ pressed }) => [styles.actionButton, { backgroundColor: pressed ? postColors.pillPressed : 'transparent' }]}
                            onPress={handleBookmarkPress}
                            accessibilityRole="button"
                            accessibilityLabel={post.isBookmarked ? 'Remove bookmark' : 'Bookmark post'}
                        >
                            <Icon
                                name={post.isBookmarked ? 'bookmark' : 'bookmark-border'}
                                size={18}
                                color={post.isBookmarked ? postColors.bookmarkActive : postColors.textSecondary}
                            />
                        </Pressable>

                        <Pressable
                            android_disableSound={true}
                            style={({ pressed }) => [styles.actionButton, styles.shareActionButton, { backgroundColor: pressed ? postColors.pillPressed : 'transparent' }]}
                            accessibilityRole="button"
                            accessibilityLabel="Share post"
                        >
                            <Icon name="share" size={18} color={postColors.textSecondary} />
                        </Pressable>
                    </View>
                </View>
            </Pressable>

            {galleryViewerVisible && (
                <Modal
                    visible={galleryViewerVisible}
                    animationType="none"
                    transparent={true}
                    statusBarTranslucent={true}
                    onRequestClose={closeGallery}
                >
                    <GestureHandlerRootView style={{ flex: 1 }}>
                        <GalleryViewer
                            mediaBlocks={mediaBlocks}
                            initialIndex={galleryInitialIndex}
                            post={displayPost}
                            onClose={closeGallery}
                        />
                    </GestureHandlerRootView>
                </Modal>
            )}
        </>
    );
});

const createStyles = (c) => StyleSheet.create({
    container: {
        flexDirection: 'row',
        padding: 12,
        width: '100%',
        borderBottomWidth: 1,
        borderBottomColor: c.divider,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        marginRight: 12,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: '#fff'
    },
    body: {
        flex: 1,
    },
    postHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 6,
    },
    postHeaderInfo: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'baseline',
        minWidth: 0,
    },
    repostAttribution: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 4,
    },
    repostAttributionText: {
        color: c.textSecondary,
        fontSize: 12,
        fontWeight: '600',
    },
    username: {
        fontWeight: '700',
        fontSize: 15,
        color: c.textPrimary,
    },
    timestamp: {
        color: c.textSecondary,
        fontSize: 13,
    },
    content: {
        marginBottom: 8,
    },
    textBlock: {
        fontSize: 15,
        lineHeight: 20,
        color: c.textPrimary,
    },
    readMore: {
        color: c.accent,
        fontWeight: '600',
        fontSize: 15,
    },
    galleryContainer: {
        borderRadius: 14,
        overflow: 'hidden',
        marginTop: 4,
        marginBottom: 4,
    },
    galleryRow: {
        flexDirection: 'row',
        height: 120,
    },
    galleryCell: {
        flex: 1,
        height: '100%',
    },
    galleryGapRight: {
        marginRight: 3,
    },
    galleryHalf: {
        flex: 1,
        width: '100%',
    },
    gallerySingle: {
        width: '100%',
        height: 140,
    },
    galleryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        height: 140,
    },
    galleryGridCell: {
        width: '50%',
        height: '50%',
        padding: 1.5,
    },
    galleryGridImage: {
        width: '100%',
        height: '100%',
        borderRadius: 2,
    },
    galleryOverlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.45)',
        alignItems: 'center',
        justifyContent: 'center',
        margin: 1.5,
        borderRadius: 2,
    },
    galleryOverlayText: {
        color: '#fff',
        fontSize: 20,
        fontWeight: '700',
    },
    inlineMediaCap: {
        maxHeight: INLINE_MEDIA_PREVIEW_HEIGHT,
        overflow: 'hidden',
        borderRadius: 14,
        marginTop: 4,
    },
    videoPreview: {
        height: 140,
        marginTop: 4,
        marginBottom: 4,
        borderRadius: 12,
        backgroundColor: '#171717',
        alignItems: 'center',
        justifyContent: 'center',
    },
    videoPreviewText: {
        color: '#fff',
        fontSize: 13,
        marginTop: 4,
    },
    viewPostButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        paddingVertical: 8,
        marginTop: 6,
        marginBottom: 2,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: c.divider,
    },
    viewPostText: {
        color: c.accent,
        fontWeight: '600',
        fontSize: 13,
    },
    actionBar: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        marginTop: 8,
    },
    actionDisabled: {
        opacity: 0.35,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingVertical: 6,
        paddingHorizontal: 10,
        borderRadius: 999,
    },
    shareActionButton: {
        marginLeft: 'auto',
    },
    actionText: {
        fontSize: 13,
        color: c.textSecondary,
    },
});

export default PostComponent;