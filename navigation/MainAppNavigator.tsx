import React, { useCallback, useEffect, useRef, useState } from "react";
import { ProfileScreen } from "../screens/profileScreen";
import { HomeScreen } from "../screens/HomeScreen";
import { PostScreen } from "../screens/PostScreen";
import SettingsScreen from "../screens/SettingsScreen"
import AccountSettingsScreen from "../screens/AccountSettingsScreen";
import ThemeSettingsScreen from "../screens/ThemeSettingsScreen";
import BlockedMutedScreen from "../screens/BlockedMutedScreen";
import BookmarksScreen from "../screens/BookmarksScreen";
import BookmarkFolderScreen from "../screens/BookmarkFolderScreen";
import { View, Dimensions, Keyboard, Platform } from "react-native";
import { createStackNavigator } from "@react-navigation/stack";
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useNavigation, useNavigationState, useRoute } from '@react-navigation/native';
import { Sidebar } from "../components/sidebar/Sidebar";
import BottomNavigationBar from '../components/common/BottomNavigationBar';
import { CommentComposer } from "../screens/CommentComposerScreen";
import { CommentFocusScreen } from "../screens/CommentFocusScreen";
import SearchScreen from "../screens/SearchScreen";
import { SearchResultsScreen } from "../screens/SearchResultsScreen";
import { CreatePostScreen } from "../screens/CreatePostScreen";
import MessagesScreen from "../screens/MessagesScreen";
import { useSharedValue } from "react-native-reanimated";
import { useSettingsSync } from "../services/sync/useSettingsSync";
import { getMainTabActions, MainTab } from './mainTabNavigation';
import { useTheme } from "../theme/useTheme";
import { MessagesConnectionProvider } from '../services/messages/MessagesConnection';

const Stack = createStackNavigator();
const Tabs = createBottomTabNavigator();
const ignoreNavigationBarVisibility = () => {};

function MainAppNavigator() {
    useSettingsSync();
    const colors = useTheme();
    const [sidebarVisible, setSidebarVisible] = useState(false);
    const [barVisible, setBarVisible] = useState(true);
    const [keyboardVisible, setKeyboardVisible] = useState(false);
    const [pendingTab, setPendingTab] = useState<MainTab | null>(null);
    const [sidebarTab, setSidebarTab] = useState<MainTab | null>(null);
    const navigation = useNavigation();
    const route = useRoute();
    const mainState = useNavigationState(state => state.routes.find(item => item.key === route.key)?.state);
    const activeRoute = mainState?.routes[mainState.index ?? 0];
    const tabsRoute = mainState?.routes[0]?.name === 'MainTabs' ? mainState.routes[0] : undefined;
    const tabsState = tabsRoute?.state;
    const activeScreen = tabsState?.routes[tabsState.index ?? 0]?.name ?? 'Home';
    const windowWidth = Dimensions.get('window').width;

    const sidebarOffset = useSharedValue(windowWidth);
    const openSidebar = useCallback(() => setSidebarVisible(true), []);

    useEffect(() => {
        setBarVisible(true);
    }, [activeScreen]);

    useEffect(() => {
        const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
        const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
        return () => { show.remove(); hide.remove(); };
    }, []);

    const switchTab = (screen: MainTab) => {
        getMainTabActions(screen, mainState?.key, tabsState?.key, activeRoute?.name)
            .forEach(action => navigation.dispatch(action));
    };
    const switchTabRef = useRef(switchTab);
    switchTabRef.current = switchTab;

    useEffect(() => {
        if (!pendingTab) return;
        switchTabRef.current(pendingTab);
        const frame = requestAnimationFrame(() => setPendingTab(null));
        return () => cancelAnimationFrame(frame);
    }, [pendingTab]);

    useEffect(() => {
        if (!sidebarTab) return;
        switchTabRef.current(sidebarTab);
        const timer = setTimeout(() => setSidebarTab(null), 500);
        return () => clearTimeout(timer);
    }, [sidebarTab]);

    return (
        <MessagesConnectionProvider>
        <View style={{ flex: 1 }}>
            <Stack.Navigator
                screenOptions={{
                    headerShown: false,
                    animation: pendingTab ? 'none' : 'slide_from_right',
                    gestureEnabled: false,
                }}
            >
                <Stack.Screen name="MainTabs">
                    {() => (
                        <View style={{ flex: 1, backgroundColor: colors.background }}>
                            <Tabs.Navigator screenOptions={{ headerShown: false, animation: sidebarTab ? 'shift' : 'none', freezeOnBlur: false, sceneStyle: { backgroundColor: colors.background } }} detachInactiveScreens tabBar={() => null}>
                                <Tabs.Screen name="Home">
                                    {props => <HomeScreen {...props} onOpenSidebar={openSidebar} sidebarOffset={sidebarOffset} onNavigationBarVisibilityChange={setBarVisible} />}
                                </Tabs.Screen>
                                <Tabs.Screen name="Search">
                                    {() => <SearchScreen />}
                                </Tabs.Screen>
                                <Tabs.Screen name="Messages">
                                    {props => <MessagesScreen {...props} onOpenSidebar={openSidebar} onNavigationBarVisibilityChange={setBarVisible} bottomBarVisible={barVisible && !keyboardVisible} />}
                                </Tabs.Screen>
                            </Tabs.Navigator>
                            <BottomNavigationBar
                                activeScreen={activeScreen}
                                visible={barVisible && !keyboardVisible}
                                onCreatePost={() => navigation.navigate('MainApp' as never, { screen: 'CreatePost' } as never)}
                                onNavigate={screen => {
                                    setSidebarTab(null);
                                    setPendingTab(screen);
                                }}
                            />
                        </View>
                    )}
                </Stack.Screen>
                <Stack.Screen name={"Profile"} component={ProfileScreen}/>
                <Stack.Screen name="ProfileDirectChat">
                    {props => <MessagesScreen {...props} onOpenSidebar={openSidebar} onNavigationBarVisibilityChange={ignoreNavigationBarVisibility} bottomBarVisible={false} onBackToOrigin={() => props.navigation.goBack()} />}
                </Stack.Screen>
                <Stack.Screen name={"PostScreen"} component={PostScreen} />
                <Stack.Screen
                    name={"CommentScreen"} component={CommentFocusScreen}
                    options={{ animation: pendingTab ? 'none' : 'slide_from_right' }}/>
                <Stack.Screen
                    name={"CommentComposerScreen"}
                    options={{ animation: pendingTab ? 'none' : 'slide_from_bottom' }}
                    component={CommentComposer}/>
                <Stack.Screen
                    name="CreatePost"
                    component={CreatePostScreen}
                    options={{ animation: 'slide_from_bottom' }} />
                <Stack.Screen name="SearchResults" component={SearchResultsScreen} />
                <Stack.Screen name="Settings" component={SettingsScreen} />
                <Stack.Screen name="AccountSettings" component={AccountSettingsScreen} />
                <Stack.Screen name="Theme" component={ThemeSettingsScreen} />
                <Stack.Screen name="BlockedMuted" component={BlockedMutedScreen} />
                <Stack.Screen name="Bookmarks" component={BookmarksScreen} />
                <Stack.Screen name="BookmarkFolder" component={BookmarkFolderScreen} />
            </Stack.Navigator>

            <Sidebar
                visible={sidebarVisible}
                onClose={() => setSidebarVisible(false)}
                onOpen={() => setSidebarVisible(true)}
                sidebarOffset={sidebarOffset}
                onNavigateTab={(screen: MainTab) => {
                    if (screen === activeScreen && activeRoute?.name === 'MainTabs') return;
                    setPendingTab(null);
                    setSidebarTab(screen);
                }}
            />

        </View>
        </MessagesConnectionProvider>
    );
}

export default MainAppNavigator;