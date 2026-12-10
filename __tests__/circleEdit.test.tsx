import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Alert, Image, Modal, Switch } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import CircleEditDialog from '../components/messages/CircleEditDialog';
import CircleHeader from '../components/messages/CircleHeader';
import { privateApi } from '../services/api/base';
import { CircleDetails, getCircle, updateCircle } from '../services/api/messages/circles';
import { uploadMedia } from '../services/api/media';

jest.mock('react-native-image-picker', () => ({ launchImageLibrary: jest.fn() }));
jest.mock('react-native-safe-area-context', () => {
    const ReactModule = require('react');
    return {
        SafeAreaProvider: ({ children }: { children: React.ReactNode }) => ReactModule.createElement('ModalSafeAreaProvider', null, children),
        SafeAreaView: ({ children, ...props }: { children: React.ReactNode }) => ReactModule.createElement('ModalSafeAreaView', props, children),
    };
});
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../config/env', () => ({ API_BASE_URL: 'http://api.test' }));
jest.mock('../services/api/base', () => ({ privateApi: { get: jest.fn(), patch: jest.fn() } }));
jest.mock('../services/api/media', () => ({
    ...jest.requireActual('../services/api/media'),
    uploadMedia: jest.fn(),
}));
jest.mock('../components/messages/CircleRail', () => ({ getCircleColor: () => '#123456' }));

const details: CircleDetails = {
    id: 'circle', owner_id: 'owner', name: 'My circle', is_owner: true, member_count: 2,
    is_animated_icon: false, icon_url: '/local-media/old-icon', banner_url: '/local-media/old-banner',
    icon_media_id: 'old-icon', banner_media_id: 'old-banner',
};
const makeUpload = (id: string) => ({
    media_id: id, url: `/local-media/${id}`, mime_type: 'image/jpeg',
    file_size_bytes: 10, width: 800, height: 800,
});

beforeEach(() => jest.clearAllMocks());

it('opens full screen and labels future moderation tools as unavailable', async () => {
    const onClose = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CircleEditDialog visible details={details} onClose={onClose} onSubmit={jest.fn()} onDelete={jest.fn()} />); });
    const modal = renderer!.root.findByType(Modal);
    expect(modal.props.presentationStyle).toBe('fullScreen');
    const modalProvider = modal.findByType(SafeAreaProvider);
    expect(modalProvider.findByType(SafeAreaView).props.edges).toEqual(['top', 'bottom']);
    for (const label of [
        'Roles & permissions. Manage administrator and moderator roles. Coming soon.',
        'Moderation queue. Review reports and flagged content. Coming soon.',
        'Audit log. Review moderation and administrative actions. Coming soon.',
    ]) {
        const row = renderer!.root.findByProps({ accessibilityLabel: label });
        expect(row.props.onPress).toBeUndefined();
    }
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Close' }).props.onPress(); });
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(() => { renderer!.unmount(); });
});

it('preserves animated icon editing and delete confirmation', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onDelete = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CircleEditDialog visible details={details} onClose={onClose} onSubmit={onSubmit} onDelete={onDelete} />); });
    await act(() => { renderer!.root.findByType(Switch).props.onValueChange(true); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.onPress(); });
    expect(onSubmit).toHaveBeenCalledWith({ is_animated_icon: true });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Delete circle' }).props.onPress(); });
    expect(alert).toHaveBeenCalledTimes(1);
    expect(onDelete).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2];
    await act(async () => { await buttons?.find(button => button.text === 'Delete')?.onPress?.(); });
    expect(onDelete).toHaveBeenCalledTimes(1);
    alert.mockRestore();
    await act(() => { renderer!.unmount(); });
});

it('uploads icon and banner images, previews them, and saves their media IDs', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    const onClose = jest.fn();
    jest.mocked(launchImageLibrary)
        .mockResolvedValueOnce({ assets: [{ uri: 'file:///icon.jpg', fileName: 'icon.jpg', type: 'image/jpg' }] })
        .mockResolvedValueOnce({ assets: [{ uri: 'file:///banner.jpg', fileName: 'banner.jpg', type: 'image/jpeg' }] });
    jest.mocked(uploadMedia).mockResolvedValueOnce(makeUpload('icon-id')).mockResolvedValueOnce(makeUpload('banner-id'));
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CircleEditDialog visible details={details} onClose={onClose} onSubmit={onSubmit} onDelete={jest.fn()} />); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Choose circle icon' }).props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Choose circle banner' }).props.onPress(); });

    expect(launchImageLibrary).toHaveBeenCalledWith({ mediaType: 'photo', selectionLimit: 1, assetRepresentationMode: 'compatible' });
    expect(uploadMedia).toHaveBeenNthCalledWith(1, { uri: 'file:///icon.jpg', name: 'icon.jpg', type: 'image/jpeg' });
    expect(uploadMedia).toHaveBeenNthCalledWith(2, { uri: 'file:///banner.jpg', name: 'banner.jpg', type: 'image/jpeg' });
    const previews = renderer!.root.findAllByType(Image);
    expect(previews.map(image => image.props.source.uri)).toEqual(['http://api.test/local-media/icon-id', 'http://api.test/local-media/banner-id']);
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.onPress(); });
    expect(onSubmit).toHaveBeenCalledWith({ icon_media_id: 'icon-id', banner_media_id: 'banner-id' });
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(() => { renderer!.unmount(); });
});

it('removes existing images using empty IDs and leaves unchanged images out of a name-only update', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    const render = () => <CircleEditDialog visible details={details} onClose={jest.fn()} onSubmit={onSubmit} onDelete={jest.fn()} />;
    await act(() => { renderer = ReactTestRenderer.create(render()); });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Remove circle icon' }).props.onPress(); });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Remove circle banner' }).props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.onPress(); });
    expect(onSubmit).toHaveBeenCalledWith({ icon_media_id: '', banner_media_id: '' });
    await act(() => { renderer!.unmount(); });

    await act(() => { renderer = ReactTestRenderer.create(render()); });
    await act(() => { renderer!.root.findByProps({ accessibilityLabel: 'Circle name' }).props.onChangeText('New name'); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.onPress(); });
    expect(onSubmit).toHaveBeenLastCalledWith({ name: 'New name' });
    await act(() => { renderer!.unmount(); });
});

it('blocks saving during upload and displays the server error without replacing the existing image', async () => {
    let rejectUpload: (error: unknown) => void = () => {};
    jest.mocked(launchImageLibrary).mockResolvedValueOnce({ assets: [{ uri: 'file:///icon.jpg', type: 'image/jpeg' }] });
    jest.mocked(uploadMedia).mockReturnValueOnce(new Promise((_, reject) => { rejectUpload = reject; }));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const onSubmit = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CircleEditDialog visible details={details} onClose={jest.fn()} onSubmit={onSubmit} onDelete={jest.fn()} />); });
    let pending: Promise<void>;
    await act(async () => {
        pending = renderer!.root.findByProps({ accessibilityLabel: 'Choose circle icon' }).props.onPress();
        await Promise.resolve();
    });
    expect(renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.disabled).toBe(true);
    expect(renderer!.root.findByProps({ children: 'Uploading image…' })).toBeTruthy();
    await act(async () => {
        rejectUpload({ response: { data: { error: 'image resolution too large' } } });
        await pending!;
    });
    expect(renderer!.root.findByProps({ children: 'image resolution too large' })).toBeTruthy();
    expect(renderer!.root.findAllByType(Image)[0].props.source.uri).toBe('http://api.test/local-media/old-icon');
    expect(renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.disabled).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    warn.mockRestore();
    await act(() => { renderer!.unmount(); });
});

it('keeps existing images on picker cancellation and rejects unsupported formats', async () => {
    jest.mocked(launchImageLibrary)
        .mockResolvedValueOnce({ didCancel: true })
        .mockResolvedValueOnce({ assets: [{ uri: 'file:///icon.gif', type: 'image/gif' }] });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CircleEditDialog visible details={details} onClose={jest.fn()} onSubmit={jest.fn()} onDelete={jest.fn()} />); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Choose circle icon' }).props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Choose circle icon' }).props.onPress(); });
    expect(uploadMedia).not.toHaveBeenCalled();
    expect(renderer!.root.findByProps({ children: 'Unsupported image type. Use JPEG, PNG or WebP.' })).toBeTruthy();
    expect(renderer!.root.findAllByType(Image)[0].props.source.uri).toBe('http://api.test/local-media/old-icon');
    warn.mockRestore();
    await act(() => { renderer!.unmount(); });
});

it('retains the uploaded image for retry if saving fails', async () => {
    jest.mocked(launchImageLibrary).mockResolvedValueOnce({ assets: [{ uri: 'file:///icon.jpg', type: 'image/jpeg' }] });
    jest.mocked(uploadMedia).mockResolvedValueOnce(makeUpload('icon-id'));
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const onSubmit = jest.fn().mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(undefined);
    const onClose = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CircleEditDialog visible details={details} onClose={onClose} onSubmit={onSubmit} onDelete={jest.fn()} />); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Choose circle icon' }).props.onPress(); });
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.onPress(); });
    expect(onClose).not.toHaveBeenCalled();
    expect(renderer!.root.findAllByType(Image)[0].props.source.uri).toBe('http://api.test/local-media/icon-id');
    await act(async () => { await renderer!.root.findByProps({ accessibilityLabel: 'Save circle changes' }).props.onPress(); });
    expect(onSubmit).toHaveBeenLastCalledWith({ icon_media_id: 'icon-id' });
    expect(uploadMedia).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    warn.mockRestore();
    await act(() => { renderer!.unmount(); });
});

it('keeps media IDs in circle details, patches IDs and resolves returned image paths', async () => {
    jest.mocked(privateApi.get).mockResolvedValueOnce({ data: { circle: details } });
    jest.mocked(privateApi.patch).mockResolvedValueOnce({ data: {} });
    const loaded = await getCircle('circle');
    expect(loaded.icon_media_id).toBe('old-icon');
    expect(loaded.banner_media_id).toBe('old-banner');
    await updateCircle('circle', { icon_media_id: 'new-icon', banner_media_id: '' });
    expect(privateApi.patch).toHaveBeenCalledWith('/api/p/v1/circles/circle', { icon_media_id: 'new-icon', banner_media_id: '' });
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<CircleHeader circleId="circle" name="My circle" details={loaded} canEdit={false} onEdit={jest.fn()} onOpenMembers={jest.fn()} />); });
    expect(renderer!.root.findAllByType(Image).map(image => image.props.source.uri)).toEqual([
        'http://api.test/local-media/old-banner', 'http://api.test/local-media/old-icon',
    ]);
    await act(() => { renderer!.unmount(); });
});
