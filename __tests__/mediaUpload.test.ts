import { privateApi } from '../services/api/base';
import { createPost } from '../services/api/feed/post/createPost';
import { createThumbnail } from 'react-native-create-thumbnail';
import { getMediaKind, getVideoPreviewFrame, normalizeMimeType, resolveMediaUrl, uploadAttachments, uploadMedia } from '../services/api/media';

jest.mock('../services/api/base', () => ({ privateApi: { post: jest.fn() } }));
jest.mock('react-native-create-thumbnail', () => ({ createThumbnail: jest.fn() }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test:8080' }));

const uploaded = { media_id: 'm1', url: '/local-media/m1', mime_type: 'image/png', file_size_bytes: 1, width: 1, height: 1 };

it('uploads a supported file as the multipart "file" field', async () => {
    jest.mocked(privateApi.post).mockResolvedValueOnce({ data: uploaded });
    const append = jest.spyOn(FormData.prototype, 'append');
    await expect(uploadMedia({ uri: 'file:///a.png', name: 'a.png', type: 'image/png' })).resolves.toEqual(uploaded);
    const [url] = jest.mocked(privateApi.post).mock.calls[0];
    expect(url).toBe('/api/p/v1/media');
    expect(append).toHaveBeenCalledWith('file', { uri: 'file:///a.png', name: 'a.png', type: 'image/png' });
    append.mockRestore();
});

it('rejects unsupported types without calling the API', async () => {
    jest.mocked(privateApi.post).mockClear();
    await expect(uploadMedia({ uri: 'file:///a.gif', name: 'a.gif', type: 'image/gif' })).rejects.toThrow('Unsupported');
    expect(privateApi.post).not.toHaveBeenCalled();
});

it('turns relative media paths into absolute URLs', () => {
    expect(resolveMediaUrl('/local-media/m1')).toBe('http://api.test:8080/local-media/m1');
    expect(resolveMediaUrl('https://cdn.test/a.jpg')).toBe('https://cdn.test/a.jpg');
});

it('sends uploaded media as image/video blocks after the text block', async () => {
    jest.mocked(privateApi.post).mockResolvedValueOnce({ data: {} });
    await createPost({
        text: 'hi',
        visibility: 'public',
        commentPermission: 'everyone',
        media: [uploaded, { ...uploaded, media_id: 'm2', url: '/local-media/m2', mime_type: 'video/mp4' }],
    });
    expect(jest.mocked(privateApi.post).mock.calls.at(-1)![1]).toMatchObject({
        layout_mode: 'gallery',
        postblocks: [
            { block_type: 'text', content: 'hi', display_order: 1 },
            { block_type: 'image', media_id: 'm1', content: '/local-media/m1', display_order: 2 },
            { block_type: 'video', media_id: 'm2', content: '/local-media/m2', display_order: 3 },
        ],
    });
});

it('treats the picker\'s image/jpg as JPEG', () => {
    expect(getMediaKind(normalizeMimeType('image/jpg'))).toBe('image');
});

it('takes the preview frame at 750ms, or the first frame for shorter videos', async () => {
    jest.mocked(createThumbnail).mockResolvedValue({ path: 'file:///t.jpg' } as any);
    await expect(getVideoPreviewFrame('file:///v.mp4', 5)).resolves.toBe('file:///t.jpg');
    expect(createThumbnail).toHaveBeenLastCalledWith({ url: '/v.mp4', timeStamp: 750 });
    await getVideoPreviewFrame('file:///v.mp4', 0.5);
    expect(createThumbnail).toHaveBeenLastCalledWith({ url: '/v.mp4', timeStamp: 0 });
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.mocked(createThumbnail).mockRejectedValueOnce(new Error('x'));
    await expect(getVideoPreviewFrame('file:///v.mp4', 5)).resolves.toBeNull();
});

it('uploads message attachments in order and returns their media ids', async () => {
    jest.mocked(privateApi.post).mockReset();
    jest.mocked(privateApi.post)
        .mockResolvedValueOnce({ data: { ...uploaded, media_id: 'first' } })
        .mockResolvedValueOnce({ data: { ...uploaded, media_id: 'second' } });
    const item = (id: string) => ({ id, uri: `file:///${id}.png`, name: `${id}.png`, type: 'image/png', kind: 'image' as const, previewUri: '' });
    await expect(uploadAttachments([item('a'), item('b')])).resolves.toEqual(['first', 'second']);
    expect(privateApi.post).toHaveBeenCalledTimes(2);
});
