import { privateApi } from '../base';

export type SearchType = 'top' | 'relevant' | 'users' | 'media';

export type SearchAuthor = {
  id: string;
  handle: string;
  display_name?: string;
  bio?: string;
  avatar_media_id?: string | null;
  avatar_url?: string | null;
};

export type SearchBlock = {
  id: string;
  kind: 'text' | 'image' | 'video' | string;
  content: string;
  display_order: number;
  media_id?: string;
};

export type SearchMedia = { id: string; author_id: string; url: string; thumbnail_url?: string | null };

type CardBase = { id: string; restriction: string; author: SearchAuthor };

export type UserCard = CardBase & { kind: 'user' };

export type PostCard = CardBase & {
  kind: 'post' | 'comment' | 'reply';
  blocks: SearchBlock[];
  media?: SearchMedia[];
  created_at: string;
  likes_count: number;
  comments_count: number;
  can_comment?: boolean;
  // Only present on replies; the parent is the immediate parent, the root is the post being discussed.
  parent_id?: string;
  parent_kind?: 'post' | 'comment';
  parent_author_id?: string;
  parent_author_handle?: string;
  parent_author_display_name?: string;
  parent_body_preview?: string;
  root_post_id?: string;
  root_author_handle?: string;
};

export type SearchCard = UserCard | PostCard;

export type SearchPage = { cards: SearchCard[]; cursor: string | null; exhausted: boolean };

export async function searchContent(query: string, type: SearchType, cursor?: string | null, signal?: AbortSignal): Promise<SearchPage> {
  const params: Record<string, string> = { q: query, type };
  if (cursor) {
    params.cursor = cursor;
  }
  const response = await privateApi.get('/search', { params, signal });
  const data = response.data ?? {};
  return { cards: data.cards ?? [], cursor: data.cursor ?? null, exhausted: data.exhausted ?? !data.cursor };
}

export const isUserCard = (card: SearchCard): card is UserCard => card.kind === 'user';
