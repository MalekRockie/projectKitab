import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, Pressable, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useTheme } from '../../theme/useTheme';
import RepostAction from './RepostAction';
import CommentRestrictionSheet from './CommentRestrictionSheet';

const PostDetailActions = ({
    commentCount,
    likesCount,
    isLiked,
    isBookmarked,
    post,
    onReply,
    onLike,
    onBookmark,
    compact = false,
    likeDisabled = false,
    bookmarkDisabled = false,
    targetType = 'post',
}) => {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const isComment = targetType === 'comment';
    const canComment = isComment || post?.canComment !== false;
    const [restrictionVisible, setRestrictionVisible] = useState(false);
    const unavailable = () => Alert.alert('Comment interactions are not available yet.');

    return (
        <View style={[styles.actionBar, compact && styles.compactActionBar]}>
            {!isComment ? (
                <CommentRestrictionSheet
                    visible={restrictionVisible}
                    permission={post?.commentPermission}
                    onClose={() => setRestrictionVisible(false)}
                />
            ) : null}
            <Pressable
                android_disableSound={true}
                style={[styles.actionButton, compact && styles.compactActionButton, !canComment && styles.actionDisabled]}
                onPress={event => {
                    if (compact) {event.stopPropagation();}
                    if (!canComment) {setRestrictionVisible(true);}
                    else if (onReply) {onReply();}
                    else if (isComment) {unavailable();}
                }}
                accessibilityRole="button"
                accessibilityLabel={canComment ? `Reply to ${targetType}` : 'Replies are restricted'}
            >
                <Icon name="chat-bubble-outline" size={compact ? 18 : 20} color={colors.textSecondary} />
                <Text style={styles.actionText}>{commentCount}</Text>
            </Pressable>
            {isComment ? (
                <Pressable
                    android_disableSound
                    style={[styles.actionButton, compact && styles.compactActionButton]}
                    onPress={event => {
                        event.stopPropagation();
                        unavailable();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel="Repost"
                >
                    <Icon name="repeat" size={compact ? 18 : 20} color={colors.textSecondary} />
                    <Text style={styles.actionText}>0</Text>
                </Pressable>
            ) : (
                <RepostAction post={post} iconSize={compact ? 18 : 20} actionStyle={[styles.actionButton, compact && styles.compactActionButton]} textStyle={styles.actionText} count={compact ? post?.SharesCount ?? post?.shares_count ?? 0 : 0} />
            )}
            <TouchableOpacity
                style={[styles.actionButton, compact && styles.compactActionButton]}
                onPress={event => {
                    if (compact) {event.stopPropagation();}
                    if (onLike) {onLike();} else if (isComment) {unavailable();}
                }}
                disabled={likeDisabled}
                accessibilityRole="button"
                accessibilityLabel={`${isLiked ? 'Unlike' : 'Like'} ${targetType}`}
            >
                <Icon
                    name={isLiked ? 'favorite' : 'favorite-border'}
                    size={compact ? 18 : 20}
                    color={isLiked ? colors.danger : colors.textSecondary}
                />
                <Text style={styles.actionText}>{likesCount}</Text>
            </TouchableOpacity>
            <TouchableOpacity
                style={[styles.actionButton, compact && styles.compactActionButton]}
                onPress={event => {
                    if (compact) {event.stopPropagation();}
                    if (onBookmark) {onBookmark();} else if (isComment) {unavailable();}
                }}
                disabled={bookmarkDisabled}
                accessibilityRole="button"
                accessibilityLabel={isBookmarked ? 'Remove bookmark' : `Bookmark ${targetType}`}
            >
                <Icon
                    name={isBookmarked ? 'bookmark' : 'bookmark-border'}
                    size={compact ? 18 : 20}
                    color={isBookmarked ? colors.accent : colors.textSecondary}
                />
            </TouchableOpacity>
            <TouchableOpacity
                style={[styles.actionButton, compact && styles.compactActionButton]}
                onPress={compact ? event => {
                    event.stopPropagation();
                    Alert.alert('Sharing is not available yet.');
                } : undefined}
                accessibilityRole="button"
                accessibilityLabel={`Share ${targetType}`}
            >
                <Icon name="share" size={compact ? 18 : 20} color={colors.textSecondary} />
            </TouchableOpacity>
        </View>
    );
};

const createStyles = (colors) => StyleSheet.create({
    actionBar: {
        flexDirection: 'row',
        borderBottomWidth: 1,
        borderBottomColor: colors.divider,
        paddingTop: 10,
        paddingBottom: 10,
        gap: 56,
        width: '100%',
        alignItems: 'center',
        marginBottom: 0,
    },
    actionDisabled: {
        opacity: 0.35,
    },
    compactActionBar: {
        borderBottomWidth: 0,
        paddingTop: 0,
        paddingBottom: 0,
        marginTop: 8,
        gap: 0,
        justifyContent: 'space-between',
    },
    compactActionButton: {
        marginTop: 0,
        paddingVertical: 6,
        paddingHorizontal: 3,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 5,
    },
    actionText: {
        marginLeft: 4,
        color: colors.textSecondary,
    },
});

export default PostDetailActions;
