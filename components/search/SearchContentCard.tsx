import React, { useMemo } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { PostCard } from '../../services/api/search/search';
import { UserAvatar } from './UserResultRow';
import { isReplyToComment, toFeedComment, toFeedPost } from './searchMapping';
import { openUserProfile } from '../../utils/profileNavigation';
import { formatRelativeTime } from '../../utils/date';
import { useTheme } from '../../theme/useTheme';
import { ThemeColors } from '../../theme/colors';

const formatCount = (count = 0) => (count < 1000 ? `${count}` : `${(count / 1000).toFixed(1).replace(/\.0$/, '')}K`);

function SearchContentCard({ card }: { card: PostCard }) {
    const colors = useTheme();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const navigation = useNavigation();
    const { author } = card;
    const blocks = [...card.blocks].sort((a, b) => a.display_order - b.display_order);
    const repliedTo = isReplyToComment(card) ? card.parent_author_handle : undefined;

    const openCard = () => {
        if (card.kind === 'post') {
            navigation.navigate('MainApp' as never, { screen: 'PostScreen', params: { post: toFeedPost(card) } } as never);
        } else if (card.root_post_id) {
            // The thread screen needs the root post; only its id is known here.
            navigation.navigate('MainApp' as never, {
                screen: 'CommentScreen',
                params: { comment: toFeedComment(card), post: { id: card.root_post_id, username: card.root_author_handle, postblocks: [] } },
            } as never);
        }
    };

    return (
        <Pressable
            android_disableSound
            style={({ pressed }) => [styles.card, pressed && { backgroundColor: colors.iconBg }]}
            onPress={openCard}
            accessibilityRole="button"
        >
            <Pressable onPress={() => openUserProfile(navigation, author.id)} accessibilityRole="button" accessibilityLabel="Open profile">
                <UserAvatar user={author} size={44} />
            </Pressable>
            <View style={styles.body}>
                <View style={styles.header}>
                    <Text style={styles.name} numberOfLines={1}>{author.display_name || author.handle}</Text>
                    <Text style={styles.meta} numberOfLines={1}> @{author.handle} • {formatRelativeTime(card.created_at)}</Text>
                </View>
                {!!repliedTo && (
                    <Text style={styles.replyLabel}>
                        Replied to <Text style={styles.replyHandle}>@{repliedTo}</Text>
                    </Text>
                )}
                {blocks.map(block => {
                    if (block.kind === 'text') {
                        return <Text key={block.id} style={styles.text}>{block.content}</Text>;
                    }
                    if (block.kind === 'image') {
                        return <Image key={block.id} source={{ uri: block.content }} style={styles.image} resizeMode="cover" />;
                    }
                    return null;
                })}
                <View style={styles.stats}>
                    <View style={styles.stat}>
                        <Icon name="chat-bubble-outline" size={17} color={colors.textSecondary} />
                        <Text style={styles.statText}>{formatCount(card.comments_count)}</Text>
                    </View>
                    <View style={styles.stat}>
                        <Icon name="favorite-border" size={17} color={colors.textSecondary} />
                        <Text style={styles.statText}>{formatCount(card.likes_count)}</Text>
                    </View>
                </View>
            </View>
        </Pressable>
    );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
    card: {
        flexDirection: 'row',
        padding: 12,
        gap: 12,
        backgroundColor: colors.surface,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.divider,
    },
    body: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'baseline' },
    name: { fontSize: 15, fontWeight: '700', color: colors.text, flexShrink: 0, maxWidth: '55%' },
    meta: { fontSize: 13, color: colors.textSecondary, flexShrink: 1 },
    replyLabel: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
    replyHandle: { color: colors.accent },
    text: { fontSize: 15, lineHeight: 21, color: colors.text, marginTop: 6 },
    image: { width: '100%', height: 200, borderRadius: 10, marginTop: 8, backgroundColor: colors.iconBg },
    stats: { flexDirection: 'row', gap: 20, marginTop: 10 },
    stat: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    statText: { fontSize: 13, color: colors.textSecondary },
});

export default React.memo(SearchContentCard);
