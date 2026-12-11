import React, { useMemo, useRef, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import CommentItem from '../posts/CommentItem';
import EmbeddedPost from '../posts/EmbeddedPost';
import PostDetailActions from '../posts/PostDetailActions';
import { normalizePostForDetail } from '../posts/postSharing';
import { bookmarkTarget, togglePostLike } from '../../services/api/feed/post/post';
import { usePStore } from '../../services/storage/store/postStore';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';
import { getUnavailableThreadText, normalizeParentCommentId } from '../../utils/replyContext';
import { getAuthorAvatar } from '../../utils/authorAvatar';

type Ancestor = {
    type: 'comment' | 'post';
    id: string | number;
    username?: string | null;
    status: string;
};

type AvatarContent = {
    user_id?: string | number | null;
    user_avatar?: string | null;
    avatar_url?: string | null;
    user?: { id?: string | number | null; user_id?: string | number | null; username?: string; display_name?: string | null; user_avatar?: string | null; avatar_url?: string | null; avatar?: string | null } | null;
};

export type ProfileThreadComment = AvatarContent & {
    id: string | number;
    post_id?: string | number;
    parent_comment_id?: string | number | null;
    parent_comment?: ProfileThreadComment | null;
    parent_post?: (AvatarContent & { id: string | number }) | null;
    parent_unavailable_reason?: string | null;
    ancestor_chain_incomplete_reason?: string | null;
    ancestors?: Ancestor[];
    is_deleted?: boolean;
};

type ThreadContext = Ancestor & { contextOnly: true };
type ThreadAncestor = ProfileThreadComment | ThreadContext;
type PostUpdates = { isLiked?: boolean; likesCount?: number; isBookmarked?: boolean };

function authorId(content?: AvatarContent | null) {
    return content?.user_id ?? content?.user?.user_id ?? content?.user?.id;
}

function withAuthorAvatar<T extends AvatarContent>(content: T, cached?: string | null, fallback?: string | null): T {
    const avatar = getAuthorAvatar(content) || cached || fallback;
    return avatar && content.user_avatar !== avatar ? { ...content, user_avatar: avatar } : content;
}

function ProfileParentPost({ post, onUpdate }: {
    post: ReturnType<typeof normalizePostForDetail>;
    onUpdate: (updates: PostUpdates) => void;
}) {
    const navigation = useNavigation();
    const pending = useRef({ like: false, bookmark: false });
    const [busy, setBusy] = useState({ like: false, bookmark: false });

    const like = async () => {
        if (pending.current.like) {return;}
        pending.current.like = true;
        setBusy(value => ({ ...value, like: true }));
        try {
            const result = await togglePostLike(post.id, post.likesCount, (_id: string, updates: PostUpdates) => {
                onUpdate({ ...updates, likesCount: Math.max(0, updates.likesCount ?? 0) });
            });
            if (!result) {Alert.alert('Could not update your like. Please try again.');}
        } catch (error) {
            console.warn('Could not update post like', error);
            Alert.alert('Could not update your like. Please try again.');
        } finally {
            pending.current.like = false;
            setBusy(value => ({ ...value, like: false }));
        }
    };

    const bookmark = async () => {
        if (pending.current.bookmark) {return;}
        pending.current.bookmark = true;
        setBusy(value => ({ ...value, bookmark: true }));
        try {
            const ok = await bookmarkTarget('post', post.id);
            if (ok) {onUpdate({ isBookmarked: !post.isBookmarked });}
            else {Alert.alert('Could not update your bookmark. Please try again.');}
        } catch (error) {
            console.warn('Could not update post bookmark', error);
            Alert.alert('Could not update your bookmark. Please try again.');
        } finally {
            pending.current.bookmark = false;
            setBusy(value => ({ ...value, bookmark: false }));
        }
    };

    return (
        <EmbeddedPost
            post={post}
            threadParent
            accessibilityLabel="Open parent post"
            onPress={() => navigation.navigate('MainApp' as never, {
                screen: 'PostScreen',
                params: { post },
            } as never)}
            footer={(
                <PostDetailActions
                    compact
                    post={post}
                    commentCount={post.commentCount}
                    likesCount={post.likesCount}
                    isLiked={post.isLiked}
                    isBookmarked={post.isBookmarked}
                    likeDisabled={busy.like}
                    bookmarkDisabled={busy.bookmark}
                    onReply={() => navigation.navigate('MainApp' as never, {
                        screen: 'CommentComposerScreen',
                        params: { post },
                    } as never)}
                    onLike={like}
                    onBookmark={bookmark}
                />
            )}
        />
    );
}

const TypedCommentItem = CommentItem as React.ComponentType<{
    comment: ProfileThreadComment;
    post?: unknown;
    ancestors?: ThreadAncestor[];
    ancestorChainIncompleteReason?: string | null;
    showReplyContext?: boolean;
    allowThreadWithoutPost: boolean;
    threadPosition?: 'parent' | 'reply';
    threadContinuesAbove?: boolean;
    actionBar?: React.ReactNode;
}>;

const commentActions = (
    <PostDetailActions
        compact
        targetType="comment"
        post={undefined}
        commentCount={0}
        likesCount={0}
        isLiked={false}
        isBookmarked={false}
        onReply={undefined}
        onLike={undefined}
        onBookmark={undefined}
    />
);

export default function ProfileCommentThread({ comment, profileUserId, profileAvatar }: {
    comment: ProfileThreadComment;
    profileUserId?: string | number;
    profileAvatar?: string | null;
}) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [postUpdates, setPostUpdates] = useState<{ id: string | number; fields: PostUpdates } | null>(null);
    const commentAuthorId = authorId(comment) ?? profileUserId;
    const parentAuthorId = authorId(comment.parent_comment);
    const postAuthorId = authorId(comment.parent_post);
    const commentCachedAvatar = usePStore(state => commentAuthorId != null ? state.entities.users[commentAuthorId]?.avatar : undefined);
    const parentCachedAvatar = usePStore(state => parentAuthorId != null ? state.entities.users[parentAuthorId]?.avatar : undefined);
    const postCachedAvatar = usePStore(state => postAuthorId != null ? state.entities.users[postAuthorId]?.avatar : undefined);
    const profileFallback = (id?: string | number | null) =>
        id != null && profileUserId != null && String(id) === String(profileUserId) ? profileAvatar : undefined;
    const displayedComment = withAuthorAvatar(comment, commentCachedAvatar, profileFallback(commentAuthorId));
    const path = Array.isArray(comment.ancestors) ? comment.ancestors : [];
    const parentId = normalizeParentCommentId(comment.parent_comment_id) ?? comment.parent_comment?.id;
    const hasCommentParent = parentId != null || Boolean(comment.parent_unavailable_reason);
    const parentMeta = path.find(ancestor => ancestor.type === 'comment' && ancestor.id === parentId);
    const parentReason = comment.parent_unavailable_reason
        || (parentMeta && parentMeta.status !== 'available' ? parentMeta.status : null)
        || (comment.parent_comment?.is_deleted ? 'deleted' : null);
    const parent = !parentReason && comment.parent_comment
        ? withAuthorAvatar(comment.parent_comment, parentCachedAvatar, profileFallback(parentAuthorId))
        : null;
    const rootMeta = path.find(ancestor => ancestor.type === 'post');
    const rootAvailable = !rootMeta || rootMeta.status === 'available';
    const responsePost = rootAvailable && comment.parent_post
        && (comment.post_id == null || comment.parent_post.id === comment.post_id)
        ? normalizePostForDetail(withAuthorAvatar(comment.parent_post, postCachedAvatar, profileFallback(postAuthorId)))
        : undefined;
    const originalPost = responsePost ?? (comment.post_id != null && rootAvailable
        ? usePStore.getState().getPost(comment.post_id)
        : undefined);
    const post = originalPost && postUpdates && postUpdates.id === originalPost.id
        ? { ...originalPost, ...postUpdates.fields }
        : originalPost;
    const updateParentPost = (fields: PostUpdates) => {
        if (!post) {return;}
        setPostUpdates(previous => ({
            id: post.id,
            fields: { ...(previous && previous.id === post.id ? previous.fields : {}), ...fields },
        }));
        const store = usePStore.getState();
        if (store.getPost(post.id)) {store.updatePost(post.id, fields);}
    };
    const hasParentPost = !hasCommentParent && Boolean(responsePost);
    const hasParent = hasCommentParent || hasParentPost;
    const parentPathIndex = path.findIndex(ancestor => ancestor.type === 'comment' && ancestor.id === parentId);
    const hasEarlier = hasCommentParent && (
        (parentPathIndex >= 0 ? parentPathIndex < path.length - 1 : path.length > 0)
        || normalizeParentCommentId(comment.parent_comment?.parent_comment_id) != null
    );

    const ancestors: ThreadAncestor[] = path.slice().reverse()
        .filter(ancestor => !(ancestor.type === 'post' && post))
        .map(ancestor => {
            if (ancestor.type === 'comment' && ancestor.id === parentId) {
                if (parent) {return parent;}
                return { ...ancestor, username: null, status: parentReason || 'unavailable', contextOnly: true };
            }
            return { ...ancestor, contextOnly: true };
        });
    const parentIndex = ancestors.findIndex(ancestor => ancestor.id === parentId && !('contextOnly' in ancestor));
    if (parent && parentIndex < 0) {ancestors.push(parent);}
    if (hasCommentParent && !parent && !parentMeta && parentId != null) {
        ancestors.push({ type: 'comment', id: parentId, status: parentReason || 'unavailable', contextOnly: true });
    }
    const directIndex = ancestors.findIndex(ancestor => ancestor.id === parentId && !('contextOnly' in ancestor));
    const parentAncestors = directIndex >= 0 ? ancestors.slice(0, directIndex) : ancestors;

    return (
        <View style={styles.container}>
            {hasEarlier ? (
                <View style={styles.threadBar}>
                    <View testID="thread-line-bar" style={styles.barLine} />
                    <Text style={styles.threadBarText}>More in this thread</Text>
                </View>
            ) : null}
            {hasParentPost ? (
                <ProfileParentPost
                    post={post}
                    onUpdate={updateParentPost}
                />
            ) : hasCommentParent ? parent ? (
                <TypedCommentItem
                    comment={parent}
                    post={post}
                    ancestors={parentAncestors}
                    ancestorChainIncompleteReason={comment.ancestor_chain_incomplete_reason}
                    allowThreadWithoutPost
                    threadPosition="parent"
                    threadContinuesAbove={hasEarlier}
                    actionBar={commentActions}
                />
            ) : (
                <View style={styles.unavailableParent}>
                    <View style={styles.avatarColumn}>
                        <View testID="thread-line-parent" style={[styles.parentLine, hasEarlier && styles.parentLineAbove]} />
                        <View style={styles.unavailableAvatar} />
                    </View>
                    <Text style={styles.unavailableText}>{getUnavailableThreadText(parentReason || 'unavailable')}</Text>
                </View>
            ) : null}
            <TypedCommentItem
                comment={displayedComment}
                post={post}
                ancestors={ancestors}
                ancestorChainIncompleteReason={comment.ancestor_chain_incomplete_reason}
                showReplyContext
                allowThreadWithoutPost
                threadPosition={hasParent ? 'reply' : undefined}
                actionBar={commentActions}
            />
        </View>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    container: { backgroundColor: colors.surface },
    threadBar: { height: 32, justifyContent: 'center', paddingLeft: 68 },
    barLine: { position: 'absolute', left: 33, top: 0, bottom: 0, width: 2, backgroundColor: colors.divider },
    threadBarText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
    unavailableParent: { flexDirection: 'row', padding: 12, alignItems: 'center', backgroundColor: colors.surface },
    avatarColumn: { width: 44, marginRight: 12, alignSelf: 'stretch', minHeight: 44, justifyContent: 'center' },
    parentLine: { position: 'absolute', left: 21, top: 22, bottom: -12, width: 2, backgroundColor: colors.divider },
    parentLineAbove: { top: -12 },
    unavailableAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.iconBg },
    unavailableText: { flex: 1, color: colors.textSecondary, fontSize: 14 },
});
