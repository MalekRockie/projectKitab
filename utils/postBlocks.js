import { resolveMediaUrl } from '../services/api/media';

// Blocks arrive with either camelCase or snake_case keys depending on the
// source (API vs. local store), so every consumer should read the type here.
export const getBlockType = (block) => block.blockType || block.block_type;

export const isMediaBlock = (block) => {
    const type = getBlockType(block);
    return type === 'image' || type === 'video';
};

export const getMediaBlocks = (blocks) => blocks?.filter(isMediaBlock) ?? [];

export const getTextBlocks = (blocks) => blocks?.filter(b => getBlockType(b) === 'text') ?? [];

// Videos carry their thumbnail on block.media (feed API) or flattened onto the
// block; null or missing means "no thumbnail".
export const getBlockThumbnailUrl = (block) =>
    block.thumbnailUrl || block.thumbnail_url || block.media?.thumbnail_url || null;

export const resolvePostBlocks = (blocks, media = []) => (blocks ?? []).map(block => {
    if (!isMediaBlock(block)) {return block;}
    const asset = block.media ?? (Array.isArray(media) ? media.find(item => item.id === (block.mediaId ?? block.media_id)) : undefined);
    const thumbnail = getBlockThumbnailUrl(block) || asset?.thumbnail_url;
    return {
        ...block,
        content: resolveMediaUrl(block.content),
        ...(asset ? { media: asset } : {}),
        ...(thumbnail ? { thumbnailUrl: resolveMediaUrl(thumbnail) } : {}),
    };
});

// Width / height of a media block's asset, or null when the API didn't send both.
export const getBlockAspectRatio = (block) => {
    const width = block.media?.width ?? block.width;
    const height = block.media?.height ?? block.height;
    return width > 0 && height > 0 ? width / height : null;
};
