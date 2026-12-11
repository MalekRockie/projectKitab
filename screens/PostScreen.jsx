import React, { useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Image, RefreshControl, Modal } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { GestureHandlerRootView, FlatList } from 'react-native-gesture-handler';
import { usePStore } from '../services/storage/store/postStore';
import GalleryViewer from '../components/Media/GalleryViewer';
import MediaGrid from '../components/Media/MediaGrid';
import CommentItem from '../components/posts/CommentItem';
import PostBlock from '../components/posts/PostBlock';
import PostDetailActions from '../components/posts/PostDetailActions';
import EmbeddedPost from '../components/posts/EmbeddedPost';
import SharedPostGate from '../components/posts/SharedPostGate';
import { useSharedRestriction } from '../hooks/useUserModeration';
import PostOptionsMenu from '../components/posts/PostOptionsMenu';
import { getPostShareInfo, normalizePostForDetail } from '../components/posts/postSharing';
import ScreenHeader from '../components/common/ScreenHeader';
import SortDropdown from '../components/common/SortDropdown';
import useGalleryViewer from '../hooks/useGalleryViewer';
import usePostActions from '../hooks/usePostActions';
import usePostComments, { COMMENT_SORT_OPTIONS } from '../hooks/usePostComments';
import { useTheme } from '../theme/useTheme';
import { formatPostTimestamp } from '../utils/date';
import { getMediaBlocks, getTextBlocks, resolvePostBlocks } from '../utils/postBlocks';
import { avatarImageSource } from '../components/common/UserAvatar';
import { getAuthorDisplayName } from '../utils/authorName';

export const PostScreen = ({ route }) => {
    const post = route.params?.post;
    const navigation = useNavigation();
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const updatePost = usePStore(state => state.updatePost);

    const { originalPost, isQuotePost, isPlainRepost, reposter } = getPostShareInfo(post);
    const sharedRestriction = useSharedRestriction(post, originalPost);
    const displayPost = isPlainRepost && originalPost ? normalizePostForDetail(originalPost) : post;
    // 'gallery' → caption + grid layout. Anything else ('inline', missing,
    // etc.) → blocks render in original authored order, text/media interleaved.
    const isGalleryMode = displayPost?.layout_mode === 'gallery';

    // Guarded against post being undefined — hooks run before the early
    // return below since they can't be called conditionally.
    const blocks = useMemo(() => resolvePostBlocks(displayPost?.postblocks, displayPost?.media), [displayPost]);
    const mediaBlocks = useMemo(() => getMediaBlocks(blocks), [blocks]);
    const textBlocks = useMemo(() => getTextBlocks(blocks), [blocks]);

    const gallery = useGalleryViewer(mediaBlocks);
    const { comments, sort, setSort, refreshing, refresh } = usePostComments(post, updatePost);
    const { isLiked, isBookmarked, toggleLike, toggleBookmark } = usePostActions(post, updatePost);
    const openOriginalPost = useCallback(original => {
        navigation.navigate('MainApp', {
            screen: 'PostScreen',
            params: { post: normalizePostForDetail(original) },
        });
    }, [navigation]);

    const renderBlock = useCallback((block) => (
        <PostBlock
            key={block.id}
            block={block}
            post={displayPost}
            mediaBlocks={mediaBlocks}
            onOpenMedia={gallery.open}
        />
    ), [displayPost, mediaBlocks, gallery.open]);

    const renderItem = useCallback(({ item }) => (
        <CommentItem comment={item} post={post} />
    ), [post]);

    if (!post) {return null;}

    return (
        <View style={styles.container}>
            <ScreenHeader title={`${getAuthorDisplayName(displayPost)}'s post`} titleInBackButton />

            <FlatList
                style={styles.list}
                data={comments}
                keyExtractor={(item) => item.id}
                renderItem={renderItem}
                bounces={true}
                overScrollMode="always"
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={refresh}
                        colors={[colors.accent]}
                        tintColor={colors.accent}
                    />
                }
                ListHeaderComponent={
                    <>
                        <View style={styles.postContainer}>
                            {isPlainRepost ? (
                                <View style={styles.repostAttribution}>
                                    <Icon name="repeat" size={16} color={colors.textSecondary} />
                                    <Text style={styles.repostAttributionText}>{reposter} reposted</Text>
                                </View>
                            ) : null}

                            <SharedPostGate restriction={isPlainRepost ? sharedRestriction : null}>
                            <View style={styles.postHeader}>
                                <Image
                                    source={avatarImageSource(displayPost.user_avatar, require('../icons/avatar.png'))}
                                    style={styles.avatar}
                                />
                                <Text style={styles.username}>{getAuthorDisplayName(displayPost)}</Text>
                                <PostOptionsMenu post={displayPost} />
                            </View>

                            {isGalleryMode ? (
                                <>
                                    <View style={styles.blocksContainer}>
                                        {textBlocks.map(renderBlock)}
                                    </View>
                                    {mediaBlocks.length > 0 && (
                                        <MediaGrid media={mediaBlocks} onPressItem={gallery.open} />
                                    )}
                                </>
                            ) : (
                                <View style={styles.blocksContainer}>
                                    {blocks.map(renderBlock)}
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

                            <View style={styles.timestampContainer}>
                                <Text style={styles.timestamp}>{formatPostTimestamp(displayPost.createdAt)}</Text>
                            </View>

                            <PostDetailActions
                                post={post}
                                commentCount={post.commentCount}
                                likesCount={post.likesCount}
                                isLiked={isLiked}
                                isBookmarked={isBookmarked}
                                onReply={() => navigation.navigate('MainApp', {
                                    screen: 'CommentComposerScreen',
                                    params: { post },
                                })}
                                onLike={toggleLike}
                                onBookmark={toggleBookmark}
                            />
                        </View>
                        <SortDropdown options={COMMENT_SORT_OPTIONS} selected={sort} onSelect={setSort} />
                    </>
                }
                ListEmptyComponent={
                    comments && comments.length === 0 ? (
                        <Text style={styles.emptyText}>No comments yet</Text>
                    ) : null
                }
                ListFooterComponent={<Text style={styles.footerDot}>•</Text>}
            />

            {gallery.visible && (
                <Modal
                    visible={gallery.visible}
                    animationType="none"
                    transparent={true}
                    statusBarTranslucent={true}
                    onRequestClose={gallery.close}
                >
                    <GestureHandlerRootView style={styles.flex}>
                        <GalleryViewer
                            mediaBlocks={mediaBlocks}
                            initialIndex={gallery.initialIndex}
                            post={displayPost}
                            onClose={gallery.close}
                        />
                    </GestureHandlerRootView>
                </Modal>
            )}
        </View>
    );
};

const createStyles = (colors) => StyleSheet.create({
    flex: {
        flex: 1,
    },
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    list: {
        flex: 1,
    },
    postContainer: {
        backgroundColor: colors.surface,
        padding: 15,
        paddingBottom: 0,
        width: '100%',
    },
    postHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 12,
    },
    repostAttribution: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
        marginBottom: 4,
    },
    repostAttributionText: {
        color: colors.textSecondary,
        fontSize: 13,
        fontWeight: '600',
    },
    avatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        marginRight: 10,
        borderWidth: 1,
        borderColor: colors.divider,
        backgroundColor: colors.avatarBg,
    },
    username: {
        fontWeight: 'bold',
        fontSize: 16,
        color: colors.text,
    },
    blocksContainer: {
        marginBottom: 4,
    },
    timestampContainer: {
        borderBottomWidth: 1,
        borderBottomColor: colors.divider,
        paddingBottom: 10,
    },
    timestamp: {
        color: colors.textSecondary,
        fontSize: 14,
    },
    emptyText: {
        textAlign: 'center',
        color: colors.textSecondary,
        fontSize: 14,
        marginTop: 24,
        marginBottom: 12,
    },
    footerDot: {
        margin: 'auto',
        fontSize: 28,
        color: colors.textSecondary,
    },
});
