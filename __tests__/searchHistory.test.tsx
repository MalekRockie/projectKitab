import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import SearchScreen from '../screens/SearchScreen';
import { SearchResultsScreen } from '../screens/SearchResultsScreen';

jest.mock('@react-navigation/stack', () => {
    const ReactModule = require('react');
    const { View } = require('react-native');
    const { createNavigatorFactory, StackRouter, useNavigationBuilder } = require('@react-navigation/native');
    const Navigator = (props: object) => {
        const { state, descriptors, NavigationContent } = useNavigationBuilder(StackRouter, props);
        return ReactModule.createElement(NavigationContent, null, state.routes.map((route: { key: string }, index: number) =>
            ReactModule.createElement(View, { key: route.key, testID: `scene-${index}` }, descriptors[route.key].render()),
        ));
    };
    return { createStackNavigator: createNavigatorFactory(Navigator) };
});
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0 }) }));
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));
jest.mock('../components/common/SwipePager', () => ({ children }: { children: React.ReactNode }) => children);
jest.mock('../components/search/SearchResultsPage', () => () => null);

it('restores each submitted query on back and omits the back button on the default page', async () => {
    const Stack = createStackNavigator();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
        renderer = ReactTestRenderer.create(
            <NavigationContainer>
                <Stack.Navigator>
                    <Stack.Screen name="Search" component={SearchScreen} />
                    <Stack.Screen name="SearchResults" component={SearchResultsScreen} />
                </Stack.Navigator>
            </NavigationContainer>,
        );
    });

    const scene = (index: number) => renderer!.root.findByProps({ testID: `scene-${index}` });
    const input = (index: number) => scene(index).findByProps({ accessibilityLabel: 'Search' });
    expect(scene(0).findAllByProps({ accessibilityLabel: 'Go back' })).toHaveLength(0);
    await act(() => { input(0).props.onChangeText('first'); });
    await act(() => { input(0).props.onSubmitEditing(); });
    expect(input(1).props.value).toBe('first');

    await act(() => { input(1).props.onChangeText('second'); });
    await act(() => { input(1).props.onSubmitEditing(); });
    expect(input(2).props.value).toBe('second');
    await act(() => { input(2).props.onChangeText('unsent'); });
    await act(() => { scene(2).findByProps({ accessibilityLabel: 'Go back' }).props.onPress(); });
    expect(input(1).props.value).toBe('first');
    await act(() => { scene(1).findByProps({ accessibilityLabel: 'Go back' }).props.onPress(); });
    expect(input(0).props.value).toBe('first');
    expect(scene(0).findAllByProps({ accessibilityLabel: 'Go back' })).toHaveLength(0);
    await act(() => { renderer!.unmount(); });
});
