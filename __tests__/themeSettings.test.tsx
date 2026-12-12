import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Pressable } from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import ThemeSettingsScreen from '../screens/ThemeSettingsScreen';
import { patchUserSettings } from '../services/api/user/settings';
import type { ThemePreference } from '../services/storage/store/useSettingsStore';

const mockUpdateSettings = jest.fn();
let mockTheme: ThemePreference = 'system';
jest.mock('react-native-vector-icons/MaterialIcons', () => 'MaterialIcons');
jest.mock('../components/common/ScreenHeader', () => 'ScreenHeader');
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../services/api/user/settings', () => ({ patchUserSettings: jest.fn() }));
jest.mock('../services/storage/store/useSettingsStore', () => ({
    useUserSettingsStore: (selector: (value: object) => unknown) => selector({ theme: mockTheme, updateSettings: mockUpdateSettings }),
}));

it('renders theme icons from the bundled MaterialIcons set and preserves theme selection', async () => {
    const glyphs: Record<string, number> = require('react-native-vector-icons/glyphmaps/MaterialIcons.json');
    mockTheme = 'system';
    mockUpdateSettings.mockClear();
    jest.mocked(patchUserSettings).mockResolvedValueOnce(undefined);
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => { renderer = ReactTestRenderer.create(<ThemeSettingsScreen />); });
    const icons = renderer!.root.findAllByType(Icon);
    expect(icons.map(icon => icon.props.name)).toEqual([
        'phone-iphone', 'radio-button-checked',
        'light-mode', 'radio-button-unchecked',
        'dark-mode', 'radio-button-unchecked',
    ]);
    expect(icons.every(icon => typeof glyphs[icon.props.name] === 'number')).toBe(true);
    const rows = renderer!.root.findAllByType(Pressable).filter(row => row.props.accessibilityRole === 'radio');
    expect(rows.map(row => row.props.accessibilityState.checked)).toEqual([true, false, false]);
    await act(async () => { await rows[2].props.onPress(); });
    expect(mockUpdateSettings).toHaveBeenCalledWith({ theme: 'dark' });
    expect(patchUserSettings).toHaveBeenCalledWith({ theme: 'dark' });
    mockTheme = 'dark';
    await act(() => renderer!.update(<ThemeSettingsScreen />));
    const updatedRows = renderer!.root.findAllByType(Pressable).filter(row => row.props.accessibilityRole === 'radio');
    expect(updatedRows.map(row => row.props.accessibilityState.checked)).toEqual([false, false, true]);
    expect(renderer!.root.findAllByType(Icon).map(icon => icon.props.name)).toEqual([
        'phone-iphone', 'radio-button-unchecked',
        'light-mode', 'radio-button-unchecked',
        'dark-mode', 'radio-button-checked',
    ]);
    await act(() => renderer!.unmount());
});
