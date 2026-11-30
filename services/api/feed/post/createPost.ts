import { privateApi } from '../../base';

export type PostVisibility = 'public' | 'followers' | 'private';
export type CommentPermission = 'everyone' | 'followers' | 'verified' | 'mutuals' | 'nobody';

export type CreatePostInput = {
  text: string;
  visibility: PostVisibility;
  commentPermission: CommentPermission;
};

export async function createPost({ text, visibility, commentPermission }: CreatePostInput) {
  const response = await privateApi.post('/api/p/v1/makepost', {
    postblocks: [{ block_type: 'text', content: text.trim(), display_order: 1 }],
    privacy_level: visibility,
    comment_permission: commentPermission,
    layout_mode: 'inline',
  });
  return response.data;
}
