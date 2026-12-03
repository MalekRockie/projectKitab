import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { FlatList } from 'react-native';
import { TimelineScreen } from '../screens/TimelineScreen';

jest.mock('../services/api/feed/useFeed', () => ({
    useFeed: () => ({ feedKey: 'foryou', refresh: jest.fn(), loadMore: jest.fn(), hasNext: false }),
}));
jest.mock('../services/storage/store/postStore', () => ({
    usePStore: (selector: (state: object) => unknown) => selector({ feeds: { foryou: [] } }),
}));
jest.mock('../components/posts/postComp', () => () => null);
jest.mock('../components/posts/MutedPostNotice', () => () => null);
jest.mock('../theme/useTheme', () => ({ useTheme: () => require('../theme/colors').lightColors }));

it('passes the scrollable range to the home screen, including for short feeds', async () => {
    const onTimelineScroll = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
        renderer = ReactTestRenderer.create(<TimelineScreen tabType="foryou" isActive onTimelineScroll={onTimelineScroll} />);
    });
    const list = renderer!.root.findByType(FlatList);
    await act(() => {
        list.props.onScrollBeginDrag();
        list.props.onScroll({ nativeEvent: { contentOffset: { y: 540 }, contentSize: { height: 1000 }, layoutMeasurement: { height: 500 } } });
    });
    expect(onTimelineScroll).toHaveBeenLastCalledWith(540, 'foryou', true, true, 500);
    await act(() => {
        list.props.onScroll({ nativeEvent: { contentOffset: { y: 20 }, contentSize: { height: 200 }, layoutMeasurement: { height: 500 } } });
    });
    expect(onTimelineScroll).toHaveBeenLastCalledWith(20, 'foryou', true, true, 0);
    await act(() => { renderer!.unmount(); });
});
