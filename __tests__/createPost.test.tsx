import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { CreatePostScreen } from '../screens/CreatePostScreen';
import OptionDropdown from '../components/composer/OptionDropdown';
import { createPost } from '../services/api/feed/post/createPost';

const mockGoBack = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: mockGoBack }) }));
jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn() }));
jest.mock('../services/api/media', () => ({ getMediaKind: jest.fn(), normalizeMimeType: (type: string) => type, resolveMediaUrl: (url: string) => url, uploadMedia: jest.fn() }));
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
