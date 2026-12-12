import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { FlatList, Image, Pressable, StyleSheet } from 'react-native';
import { CommentFocusScreen } from '../screens/CommentFocusScreen';
import { getCommentReplies } from '../services/api/feed/post/post';

const mockPush = jest.fn();
const mockGoBack = jest.fn();
let mockTopInset = 0;
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: mockGoBack, push: mockPush }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: mockTopInset }) }));
jest.mock('../services/api/base', () => ({ privateApi: {} }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('react-native-gesture-handler', () => ({
    FlatList: require('react-native').FlatList,
    RefreshControl: require('react-native').RefreshControl,
}));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('../components/posts/ActionBar/ActionBar', () => 'ActionBar');
jest.mock('../services/api/feed/post/post', () => ({ getCommentReplies: jest.fn() }));

beforeEach(() => {
    mockTopInset = 0;
    mockGoBack.mockClear();
});

it('keeps the header below the status bar and preserves back navigation', async () => {
    jest.mocked(getCommentReplies).mockResolvedValue({ comments: [] });
    const comment = { id: 'reply', user: { username: 'alice' }, blocks: [], created_at: '2026-12-10T12:05:00Z' };
    const route = { params: { comment, ancestors: [] } };
    mockTopInset = 54;
    let renderer;
    await act(async () => { renderer = ReactTestRenderer.create(<CommentFocusScreen route={route} />); });
    expect(StyleSheet.flatten(renderer.root.findByProps({ testID: 'comment-screen' }).props.style).paddingTop).toBe(54);
    expect(renderer.root.findAllByProps({ children: 'Comment thread' }).length).toBeGreaterThan(0);
    const back = renderer.root.findAllByType(Pressable).find(node => node.props.accessibilityLabel === 'Go back');
    await act(() => { back.props.onPress(); });
    expect(mockGoBack).toHaveBeenCalledTimes(1);
    mockTopInset = 0;
    await act(() => { renderer.update(<CommentFocusScreen route={route} />); });
    expect(StyleSheet.flatten(renderer.root.findByProps({ testID: 'comment-screen' }).props.style).paddingTop).toBe(0);
    await act(() => { renderer.unmount(); });
});

it('opens a reply and its parent without inventing a missing root post', async () => {
    jest.mocked(getCommentReplies).mockResolvedValue({ comments: [] });
    const parent = { id: 'parent', user: { username: 'bob', display_name: 'Bob Name' }, blocks: [], created_at: '2026-12-10T12:00:00Z' };
    const comment = { id: 'reply', user: { username: 'alice', display_name: 'Alice Name' }, blocks: [], parent_comment_id: 'parent', created_at: '2026-12-10T12:05:00Z', thread_context: { post_author_username: 'carol' } };
    let renderer;
    await act(async () => {
        renderer = ReactTestRenderer.create(<CommentFocusScreen route={{ params: { comment, ancestors: [parent] } }} />);
    });

    expect(renderer.root.findAllByProps({ children: "carol's thread" }).length).toBeGreaterThan(0);
    const list = renderer.root.findByType(FlatList);
    expect(list.props.data.map(item => item.type)).toEqual(['ancestor', 'focused', 'divider']);
    let parentRenderer;
    await act(() => { parentRenderer = ReactTestRenderer.create(list.props.renderItem({ item: list.props.data[0] })); });
    expect(parentRenderer.root.findAllByProps({ children: 'Bob Name' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'Alice Name' }).length).toBeGreaterThan(0);
    await act(() => { parentRenderer.unmount(); });
    await act(() => { renderer.unmount(); });
});

it('shows supplied comment and parent avatars in the thread view', async () => {
    jest.mocked(getCommentReplies).mockResolvedValue({ comments: [] });
    const parent = { id: 'parent', user_avatar: '/local-media/parent', user: { username: 'bob' }, blocks: [], created_at: '2026-12-10T12:00:00Z' };
    const comment = { id: 'reply', user: { username: 'alice', avatar_url: '/local-media/reply' }, blocks: [], parent_comment_id: 'parent', created_at: '2026-12-10T12:05:00Z' };
    let renderer;
    await act(async () => { renderer = ReactTestRenderer.create(<CommentFocusScreen route={{ params: { comment, ancestors: [parent] } }} />); });
    expect(renderer.root.findAllByType(Image).some(image => image.props.source?.uri === 'http://api.test/local-media/reply')).toBe(true);
    const list = renderer.root.findByType(FlatList);
    let parentRenderer;
    await act(() => { parentRenderer = ReactTestRenderer.create(list.props.renderItem({ item: list.props.data[0] })); });
    expect(parentRenderer.root.findAllByType(Image).some(image => image.props.source?.uri === 'http://api.test/local-media/parent')).toBe(true);
    await act(() => { parentRenderer.unmount(); renderer.unmount(); });
});

it('shows missing ancestor placeholders and preserves the full path when opening a reply', async () => {
    const ancestors = [
        { id: 'post', type: 'post', username: 'talia', status: 'available', contextOnly: true },
        { id: 'old', type: 'comment', username: null, status: 'not_found', contextOnly: true },
        { id: 'deleted', type: 'comment', username: null, status: 'deleted', contextOnly: true },
        { id: 'parent', user: { username: 'bob' }, blocks: [], created_at: '2026-12-10T12:00:00Z' },
    ];
    const comment = { id: 'reply', user: { username: 'alice' }, blocks: [], parent_comment_id: 'parent', created_at: '2026-12-10T12:05:00Z' };
    const child = { id: 'child', user: { username: 'child' }, blocks: [], created_at: '2026-12-10T12:06:00Z' };
    jest.mocked(getCommentReplies).mockResolvedValue({ comments: [child] });
    let renderer;
    await act(async () => {
        renderer = ReactTestRenderer.create(<CommentFocusScreen route={{ params: { comment, ancestors, ancestorChainIncompleteReason: 'not_found' } }} />);
    });
    expect(renderer.root.findAllByProps({ children: 'Some earlier parts of this thread are unavailable.' }).length).toBeGreaterThan(0);
    const list = renderer.root.findByType(FlatList);
    const deleted = list.props.data.find(item => item.id === 'deleted');
    let contextRenderer;
    await act(() => { contextRenderer = ReactTestRenderer.create(list.props.renderItem({ item: deleted })); });
    expect(contextRenderer.root.findAllByProps({ children: 'This comment was deleted.' }).length).toBeGreaterThan(0);
    await act(() => { contextRenderer.unmount(); });
    const replyItem = list.props.data.find(item => item.id === 'child');
    let replyRenderer;
    await act(() => { replyRenderer = ReactTestRenderer.create(list.props.renderItem({ item: replyItem })); });
    await act(() => { replyRenderer.root.findAllByType(require('react-native').Pressable)[0].props.onPress(); });
    expect(mockPush).toHaveBeenLastCalledWith('CommentScreen', expect.objectContaining({
        comment: child, ancestors: [...ancestors, comment], ancestorChainIncompleteReason: 'not_found',
    }));
    await act(() => { replyRenderer.unmount(); renderer.unmount(); });
});

it('opens an empty-parent-ID comment with its real post and resolved media', async () => {
    jest.mocked(getCommentReplies).mockResolvedValue({ comments: [] });
    const comment = { id: 'reply', parent_comment_id: '', user: { username: 'alice' }, blocks: [], created_at: '2026-12-10T12:05:00Z' };
    const post = {
        id: 'post', user: { username: 'talia', display_name: 'Talia Name' }, createdAt: '2026-12-10T12:00:00Z',
        postblocks: [{ id: 'image', block_type: 'image', content: '/local-media/image' }],
    };
    let renderer;
    await act(async () => { renderer = ReactTestRenderer.create(<CommentFocusScreen route={{ params: { comment, post, ancestors: [] } }} />); });
    const list = renderer.root.findByType(FlatList);
    expect(list.props.data.map(item => item.type)).toEqual(['post', 'focused', 'divider']);
    let postRenderer;
    await act(() => { postRenderer = ReactTestRenderer.create(list.props.renderItem({ item: list.props.data[0] })); });
    expect(postRenderer.root.findAllByType(Image).some(image => image.props.source?.uri === 'http://api.test/local-media/image')).toBe(true);
    await act(() => { postRenderer.unmount(); renderer.unmount(); });
});
