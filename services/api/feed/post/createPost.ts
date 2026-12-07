import { privateApi } from '../../base';
import { UploadedMedia, getMediaKind } from '../../media';

export type PostVisibility = 'public' | 'followers' | 'private';
export type CommentPermission = 'everyone' | 'followers' | 'verified' | 'mutuals' | 'nobody';

export type CreatePostInput = {
  text: string;
  visibility: PostVisibility;
  commentPermission: CommentPermission;
  media?: UploadedMedia[];
};

export async function createPost({ text, visibility, commentPermission, media = [] }: CreatePostInput) {
  const postblocks: Array<Record<string, unknown>> = [];
  if (text.trim()) {
    postblocks.push({ block_type: 'text', content: text.trim(), display_order: postblocks.length + 1 });
  }
  media.forEach(item => {
    postblocks.push({
      block_type: getMediaKind(item.mime_type),
      content: item.url,
      media_id: item.media_id,
      display_order: postblocks.length + 1,
    });
  });
  const response = await privateApi.post('/api/p/v1/makepost', {
    postblocks,
    privacy_level: visibility,
    comment_permission: commentPermission,
    layout_mode: 'gallery',
  });
  return response.data;
}
