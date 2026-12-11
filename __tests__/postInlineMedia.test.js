import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Image, Pressable } from 'react-native';
import MediaGrid from '../components/Media/MediaGrid';
import PostBlock from '../components/posts/PostBlock';
import PostComponent from '../components/posts/postComp';
import { PostScreen } from '../screens/PostScreen';
import { resolvePostBlocks } from '../utils/postBlocks';
import { toFeedComment, toFeedPost } from '../components/search/searchMapping';
import { getAuthorDisplayName } from '../utils/authorName';

jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('../services/api/base', () => ({ privateApi: {} }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-svg', () => ({
    __esModule: true, default: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Rect: 'Rect', Stop: 'Stop',
}));
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('react-native-gesture-handler', () => ({
    GestureHandlerRootView: 'GestureHandlerRootView',
    FlatList: ({ ListHeaderComponent }) => ListHeaderComponent,
}));
let mockPost;
jest.mock('../services/storage/store/postStore', () => ({
    usePStore: selector => selector({ updatePost: jest.fn(), getPost: () => mockPost }),
}));
jest.mock('../hooks/useUserModeration', () => ({ useSharedRestriction: () => null }));
jest.mock('../hooks/usePostComments', () => ({
    __esModule: true,
    default: () => ({ comments: [], sort: {}, setSort: jest.fn(), refreshing: false, refresh: jest.fn() }),
    COMMENT_SORT_OPTIONS: [],
}));
jest.mock('../hooks/usePostActions', () => () => ({}));
jest.mock('../hooks/useGalleryViewer', () => () => ({
    visible: true, initialIndex: 0, open: jest.fn(), close: jest.fn(),
}));
jest.mock('../components/Media/GalleryViewer', () => 'GalleryViewer');
jest.mock('../components/Media/CustomSocialVideoPlayer', () => 'CustomSocialVideoPlayer');
jest.mock('../components/posts/PostDetailActions', () => 'PostDetailActions');
jest.mock('../components/posts/PostOptionsMenu', () => 'PostOptionsMenu');
jest.mock('../components/posts/RepostAction', () => 'RepostAction');
jest.mock('../components/posts/CommentRestrictionSheet', () => 'CommentRestrictionSheet');
jest.mock('../components/posts/EmbeddedPost', () => 'EmbeddedPost');
jest.mock('../components/posts/SharedPostGate', () => ({ children }) => children);
jest.mock('../components/posts/CommentItem', () => 'CommentItem');
jest.mock('../components/common/ScreenHeader', () => 'ScreenHeader');
jest.mock('../components/common/SortDropdown', () => 'SortDropdown');

const blocks = [
    { id: 'text', blockType: 'text', content: 'hello' },
    { id: 'image', blockType: 'image', content: '/local-media/image' },
    { id: 'video', blockType: 'video', content: '/local-media/video', mediaId: 'v1' },
];
const media = [{ id: 'v1', thumbnail_url: '/local-media/thumb', width: 400, height: 800 }];

it('preserves authored inline block order and fades only when the preview overflows', async () => {
    mockPost = { id: 'post', user: { username: 'author' }, createdAt: '2026-01-01', layout_mode: 'inline', postblocks: blocks, media };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<PostComponent postId="post" />); });
    const preview = renderer.root.findByProps({ testID: 'inline-preview-content' });
    expect(preview.findAllByType(PostBlock).map(node => node.props.block.id)).toEqual(['text', 'image', 'video']);
    expect(preview.parent.props.style.maxHeight).toBe(320);
    await act(() => { preview.props.onLayout({ nativeEvent: { layout: { height: 320 } } }); });
    expect(renderer.root.findAllByProps({ testID: 'inline-preview-fade' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ accessibilityLabel: 'View full post' })).toHaveLength(0);
    await act(() => { preview.props.onLayout({ nativeEvent: { layout: { height: 321 } } }); });
    expect(renderer.root.findAllByProps({ testID: 'inline-preview-fade' }).length).toBeGreaterThan(0);
    const viewPost = renderer.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === 'View full post');
    await act(() => { viewPost.props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith('MainApp', { screen: 'PostScreen', params: { post: mockPost } });
    await act(() => { preview.findAllByType(PostBlock)[2].props.onOpenMedia('video'); });
    expect(renderer.root.findByType('GalleryViewer').props.initialIndex).toBe(1);
    await act(() => { preview.props.onLayout({ nativeEvent: { layout: { height: 200 } } }); });
    expect(renderer.root.findAllByProps({ testID: 'inline-preview-fade' })).toHaveLength(0);
    await act(() => { renderer.unmount(); });
});

it('keeps gallery posts in a media grid', async () => {
    mockPost = { id: 'gallery', user: { username: 'author' }, createdAt: '2026-01-01', layout_mode: 'gallery', postblocks: blocks, media };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<PostComponent postId="gallery" />); });
    expect(renderer.root.findAllByType(MediaGrid)).toHaveLength(1);
    expect(renderer.root.findAllByProps({ testID: 'inline-preview-content' })).toHaveLength(0);
    await act(() => { renderer.unmount(); });
});

it('resolves media paths and associated thumbnails without changing text or external URLs', () => {
    const result = resolvePostBlocks([...blocks, { id: 'external', block_type: 'image', content: 'https://cdn.test/a' }], media);
    expect(result[0]).toBe(blocks[0]);
    expect(result[1].content).toBe('http://api.test/local-media/image');
    expect(result[2]).toMatchObject({
        content: 'http://api.test/local-media/video',
        thumbnailUrl: 'http://api.test/local-media/thumb',
        media: media[0],
    });

    expect(result[3].content).toBe('https://cdn.test/a');
    expect(resolvePostBlocks([blocks[2]], null)[0].content).toBe('http://api.test/local-media/video');
});

it('shows a post author’s display name in the feed and detail', async () => {
    mockPost = { id: 'named-post', user: { username: 'handle', display_name: 'Author Name' }, createdAt: '2026-01-01', postblocks: [] };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<PostComponent postId="named-post" />); });
    expect(renderer.root.findAllByProps({ children: 'Author Name' }).length).toBeGreaterThan(0);
    await act(() => { renderer.unmount(); });
    await act(() => { renderer = ReactTestRenderer.create(<PostScreen route={{ params: { post: mockPost } }} />); });
    expect(renderer.root.findAllByProps({ children: 'Author Name' }).length).toBeGreaterThan(0);
    expect(renderer.root.findByType('ScreenHeader').props.title).toBe("Author Name's post");
    await act(() => { renderer.unmount(); });
});

it('retains search author display names when opening posts and comments', () => {
    const card = { id: 'search', author: { id: 'user', handle: 'handle', display_name: 'Search Author' }, blocks: [] };
    expect(getAuthorDisplayName(toFeedPost(card))).toBe('Search Author');
    expect(getAuthorDisplayName(toFeedComment(card))).toBe('Search Author');
});

it('uses resolved media for inline detail blocks and the fullscreen gallery', async () => {
    const post = { id: 'post', user: { username: 'author' }, createdAt: '2026-01-01', layout_mode: 'inline', postblocks: blocks, media };
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<PostScreen route={{ params: { post } }} />); });
    const renderedBlocks = renderer.root.findAllByType(PostBlock);
    expect(renderedBlocks.map(node => node.props.block.id)).toEqual(['text', 'image', 'video']);
    expect(renderedBlocks[1].props.block.content).toBe('http://api.test/local-media/image');
    expect(renderedBlocks[2].props.block.thumbnailUrl).toBe('http://api.test/local-media/thumb');
    expect(renderer.root.findByType('CustomSocialVideoPlayer').props.block.content).toBe('http://api.test/local-media/video');
    expect(renderer.root.findAllByType(Image).some(image => image.props.source?.uri === 'http://api.test/local-media/image')).toBe(true);
    const gallery = renderer.root.findByType('GalleryViewer');
    expect(gallery.props.mediaBlocks.map(block => block.content)).toEqual([
        'http://api.test/local-media/image', 'http://api.test/local-media/video',
    ]);
    await act(() => { renderer.unmount(); });
});

it('renders a mixed media grid with a video thumbnail and preserves media selection', async () => {
    const onPress = jest.fn();
    let renderer;
    await act(() => { renderer = ReactTestRenderer.create(<MediaGrid media={resolvePostBlocks(blocks, media).slice(1)} onPressItem={onPress} />); });
    const images = renderer.root.findAllByType(Image);
    expect(images.map(image => image.props.source.uri)).toEqual([
        'http://api.test/local-media/image', 'http://api.test/local-media/thumb',
    ]);
    await act(() => { renderer.root.findAllByType(Pressable)[1].props.onPress(); });
    expect(onPress).toHaveBeenCalledWith('video');
    await act(() => { renderer.unmount(); });
});
