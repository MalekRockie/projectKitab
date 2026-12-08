import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { CreatePostScreen } from '../screens/CreatePostScreen';
import ComposerToolbar from '../components/composer/ComposerToolbar';
import OptionDropdown from '../components/composer/OptionDropdown';
import { createPost } from '../services/api/feed/post/createPost';
import { getMediaKind, getVideoPreviewFrame, uploadMedia } from '../services/api/media';

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: mockGoBack }) }));
jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn() }));
jest.mock('../services/api/media', () => ({ getMediaKind: jest.fn(), normalizeMimeType: (type: string) => type, resolveMediaUrl: (url: string) => url, uploadMedia: jest.fn(), getVideoPreviewFrame: jest.fn() }));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../services/storage/store/cUserStore', () => ({
    useCUserStore: (selector: (state: object) => unknown) => selector({ username: 'malek', displayName: 'Malick', profilePic: '' }),
}));
jest.mock('../services/api/feed/post/createPost', () => ({ createPost: jest.fn().mockResolvedValue({}) }));

it('posts with the chosen visibility and reply permission, then closes', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CreatePostScreen />); });
    const post = () => renderer!.root.findByProps({ accessibilityLabel: 'Post' });
    expect(post().props.disabled).toBe(true);

    const [visibility, replies] = renderer!.root.findAllByType(OptionDropdown);
    await act(() => { visibility.props.onSelect('followers'); });
    await act(() => { replies.props.onSelect('mutuals'); });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Post text' }).props.onChangeText('  hello world '); });
    await act(() => { post().props.onPress(); });

    expect(createPost).toHaveBeenCalledWith({ text: '  hello world ', visibility: 'followers', commentPermission: 'mutuals', media: [] });
    expect(mockGoBack).toHaveBeenCalled();
    await act(() => { renderer!.unmount(); });
});

it.each([
    [1920, 1080, 1920 / 1080],
    [1080, 1920, 1080 / 1920],
    [0, 0, 4 / 3],
])('centers a video preview with dimensions %i x %i', async (width, height, expectedRatio) => {
    jest.mocked(launchImageLibrary).mockResolvedValueOnce({
        assets: [{ uri: 'file:///video.mp4', type: 'video/mp4' }],
    });
    jest.mocked(getMediaKind).mockImplementation(type => type === 'video/mp4' ? 'video' : null);
    jest.mocked(uploadMedia).mockResolvedValueOnce({
        media_id: 'video', url: '/video', mime_type: 'video/mp4',
        file_size_bytes: 1, width, height,
    });
    jest.mocked(getVideoPreviewFrame).mockResolvedValueOnce('file:///preview.jpg');

    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CreatePostScreen />); });
    await act(async () => { renderer!.root.findByType(ComposerToolbar).props.onAction('Add video'); });

    const tile = renderer!.root.findByProps({ accessibilityLabel: 'Remove attachment' }).parent!;
    expect(StyleSheet.flatten(tile.props.style).aspectRatio).toBeCloseTo(expectedRatio);
    const group = renderer!.root.findAll(node => {
        const style = StyleSheet.flatten(node.props.style);
        return style?.flexWrap === 'wrap' && typeof style.marginRight === 'number';
    })[0];
    const groupStyle = StyleSheet.flatten(group.props.style);
    expect(groupStyle.marginLeft).toBe(-groupStyle.marginRight);
    await act(() => { renderer!.unmount(); });
});
