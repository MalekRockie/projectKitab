import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Image, Pressable } from 'react-native';
import CommentItem from '../components/posts/CommentItem';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('../services/api/base', () => ({ privateApi: {} }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('../components/Media/CustomSocialVideoPlayer', () => 'Video');
jest.mock('../components/posts/ReportContentSheet', () => 'ReportContentSheet');
jest.mock('../services/api/feed/post/post', () => ({ getCommentReplies: jest.fn() }));
jest.mock('../components/common/UserAvatar', () => ({ avatarImageSource: (_url, fallback) => fallback }));

const comment = {
    id: 'comment',
    created_at: '2026-12-10T12:05:00Z',
    user: { username: 'author' },
    blocks: [{ id: 'block', block_type: 'text', content: 'Reply content' }],
};

it('shows unique reply context usernames above the comment', async () => {
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<CommentItem
            comment={{ ...comment, thread_context: { parent_username: 'alice', grandparent_username: '@bob', post_author_username: 'carol' } }}
            showReplyContext
        />);
    });
    expect(renderer.root.findAllByProps({ children: '@alice, @bob, @carol' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: 'Reply content' }).length).toBeGreaterThan(0);
    await act(() => {
        renderer.update(<CommentItem comment={{ ...comment, thread_context: { parent_username: 'alice', post_author_username: 'Alice' } }} showReplyContext />);
    });
    expect(renderer.root.findAllByProps({ children: '@alice' }).length).toBeGreaterThan(0);
    await act(() => {
        renderer.update(<CommentItem comment={{ ...comment, parent_comment: { user: { username: 'bob' } } }} showReplyContext />);
    });
    expect(renderer.root.findAllByProps({ children: '@bob' }).length).toBeGreaterThan(0);
    await act(() => { renderer.unmount(); });
});

it('omits empty context and keeps the header hidden in other comment views', async () => {
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<CommentItem comment={{ ...comment, thread_context: { parent_username: ' ', post_author_username: null } }} showReplyContext />);
    });
    expect(renderer.root.findAllByProps({ children: 'Replied to ' })).toHaveLength(0);
    await act(() => {
        renderer.update(<CommentItem comment={{ ...comment, thread_context: { parent_username: 'alice' } }} />);
    });
    expect(renderer.root.findAllByProps({ children: '@alice' })).toHaveLength(0);
    await act(() => { renderer.unmount(); });
});

it('opens a reply with its parent when the root post is not cached', async () => {
    const parent = { id: 'parent' };
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<CommentItem comment={comment} showReplyContext allowThreadWithoutPost ancestors={[parent]} />);
    });
    await act(() => { renderer.root.findAllByType(Pressable)[0].props.onPress(); });
    expect(mockNavigate).toHaveBeenCalledWith('MainApp', {
        screen: 'CommentScreen',
        params: { comment, post: undefined, ancestors: [parent] },
    });
    await act(() => { renderer.unmount(); });
});

it('shows the comment display name while keeping reply context as usernames', async () => {
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<CommentItem
            comment={{ ...comment, user: { username: 'author', display_name: 'Author Name' }, thread_context: { parent_username: 'bob' } }}
            showReplyContext
        />);
    });
    expect(renderer.root.findAllByProps({ children: 'Author Name' }).length).toBeGreaterThan(0);
    expect(renderer.root.findAllByProps({ children: '@bob' }).length).toBeGreaterThan(0);
    await act(() => {
        renderer.update(<CommentItem comment={{ ...comment, user: { username: 'author', display_name: '' } }} />);
    });
    expect(renderer.root.findAllByProps({ children: 'author' }).length).toBeGreaterThan(0);
    await act(() => {
        renderer.update(<CommentItem comment={{ ...comment, display_name: 'Top-level Name' }} />);
    });
    expect(renderer.root.findAllByProps({ children: 'Top-level Name' }).length).toBeGreaterThan(0);
    await act(() => { renderer.unmount(); });
});

it('passes the comment author to the video player rather than the post author', async () => {
    const videoComment = { ...comment, user: { username: 'author', display_name: 'Comment Author' }, blocks: [{ id: 'video', block_type: 'video', content: '/video' }] };
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<CommentItem comment={videoComment} post={{ user: { display_name: 'Post Author' } }} />);
    });
    expect(renderer.root.findByType('Video').props.author).toBe(videoComment);
    expect(renderer.root.findByType('Video').props.block.content).toBe('http://api.test/video');
    await act(() => { renderer.unmount(); });
});

it('resolves relative media paths in comment cards', async () => {
    let renderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<CommentItem comment={{ ...comment, blocks: [{ id: 'image', block_type: 'image', content: '/local-media/image' }] }} />);
    });
    expect(renderer.root.findAllByType(Image).some(image => image.props.source?.uri === 'http://api.test/local-media/image')).toBe(true);
    await act(() => { renderer.unmount(); });
});
