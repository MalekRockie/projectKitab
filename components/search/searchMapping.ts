import { PostCard } from '../../services/api/search/search';

// Converts a search card to the feed-shaped post PostScreen/CommentScreen expect.
export function toFeedPost(card: PostCard) {
    return {
        id: card.id,
        user_id: card.author.id,
        username: card.author.handle,
        user_avatar: card.author.avatar_url,
        likes_count: card.likes_count,
        comments_count: card.comments_count,
        can_comment: card.can_comment,
        created_at: card.created_at,
        layout_mode: 'inline',
        postblocks: card.blocks.map(block => ({
            id: block.id,
            block_type: block.kind,
            content: block.content,
            display_order: block.display_order,
        })),
    };
}

export function toFeedComment(card: PostCard) {
    return {
        id: card.id,
        post_id: card.root_post_id ?? card.parent_id,
        user_id: card.author.id,
        user: { id: card.author.id, username: card.author.handle },
        created_at: card.created_at,
        blocks: card.blocks.map(block => ({
            id: block.id,
            block_type: block.kind,
            content: block.content,
            display_order: block.display_order,
        })),
    };
}

export const isReplyToComment = (card: PostCard) => card.kind === 'reply' || card.parent_kind === 'comment';
