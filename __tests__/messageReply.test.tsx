import React from 'react';
import ReactTestRenderer, {act} from 'react-test-renderer';
import {Platform, Pressable, StyleSheet} from 'react-native';
import ChatView from '../components/messages/ChatView';
import {Message} from '../services/messages/messageMapping';

const mockFocus = jest.fn();

jest.mock('../theme/useTheme', () => ({
  useTheme: () => require('../theme/colors').lightColors,
}));
jest.mock('react-native-vector-icons/MaterialIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({useSafeAreaInsets: () => ({top: 0, bottom: 0})}));
jest.mock('../services/api/base', () => ({privateApi: {post: jest.fn().mockResolvedValue({data: {}})}}));
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: {View: require('react-native').View},
  Easing: {in: () => ({}), out: () => ({}), cubic: {}},
  interpolate: () => 1,
  runOnJS: (callback: unknown) => callback,
  useAnimatedStyle: (callback: () => unknown) => callback(),
  useSharedValue: (value: number) => require('react').useRef({value}).current,
  withSpring: (value: number) => value,
  withTiming: (value: number, _: unknown, callback?: (finished: boolean) => void) => {
    callback?.(true);
    return value;
  },
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: 'GestureDetector',
  Gesture: {
    Pan: () => {
      const gesture: Record<string, any> = {};
      ['enabled', 'onStart', 'onTouchesDown', 'activeOffsetX', 'failOffsetX', 'failOffsetY', 'onUpdate', 'onEnd', 'onFinalize'].forEach(name => {
        gesture[name] = (value: unknown) => {
          gesture[`${name}Value`] = value;
          return gesture;
        };
      });
      return gesture;
    },
  },
}));
jest.mock('react-native', () => {
  const actual = jest.requireActual('react-native');
  const ReactModule = require('react');
  const mocked = Object.create(actual);
  Object.defineProperty(mocked, 'FlatList', {
    value: ({
      data,
      renderItem,
      ...props
    }: {
      data: Message[];
      renderItem: (args: {item: Message}) => React.ReactNode;
    }) =>
      ReactModule.createElement(
        actual.View,
        {testID: 'message-list', ...props},
        data.map(item =>
          ReactModule.createElement(
            ReactModule.Fragment,
            {key: item.id},
            renderItem({item}),
          ),
        ),
      ),
  });
  Object.defineProperty(mocked, 'useWindowDimensions', {
    value: () => ({width: 375, height: 812, scale: 1, fontScale: 1}),
  });
  Object.defineProperty(mocked, 'TextInput', {
    value: ReactModule.forwardRef((props: object, ref: React.Ref<unknown>) => {
      ReactModule.useImperativeHandle(ref, () => ({focus: mockFocus}));
      return ReactModule.createElement('TextInput', props);
    }),
  });
  Object.defineProperty(mocked, 'Platform', {
    value: Object.assign(Object.create(actual.Platform), {OS: 'ios'}),
  });
  return mocked;
});

describe('message reply interaction', () => {
  beforeEach(() => mockFocus.mockClear());
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {value: 'ios', configurable: true});
    jest.restoreAllMocks();
  });
  const message: Message = {
    id: 'original',
    author: 'Sam',
    body: 'Hello',
    time: '10:00',
  };

  it('opens reply actions on long press and allows cancelling the selected reply', async () => {
    const onReply = jest.fn();
    const onCancelReply = jest.fn();
    const props = {
      wide: false,
      listRef: null,
      listKey: 'chat',
      messages: [message],
      title: 'Chat',
      subtitle: '',
      emptyTitle: '',
      emptyCopy: '',
      onReply,
      composer: {
        value: '',
        onChangeText: jest.fn(),
        onSend: jest.fn(),
        placeholder: 'Message',
        replyTo: null as Message | null,
        onCancelReply,
      },
    };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(<ChatView {...props} />);
    });
    await act(() => {
      renderer!.root
        .findByProps({accessibilityLabel: 'Sam: Hello. Message actions'})
        .props.onLongPress();
    });
    await act(() => {
      renderer!.root
        .findByProps({accessibilityLabel: 'Reply'})
        .props.onPress();
    });
    expect(onReply).toHaveBeenCalledWith(message);
    expect(mockFocus).toHaveBeenCalledTimes(1);

    await act(() => {
      renderer!.update(
        <ChatView
          {...props}
          composer={{...props.composer, replyTo: message}}
        />,
      );
    });
    expect(
      renderer!.root.findAll(
        node =>
          Array.isArray(node.props.children) &&
          node.props.children.join('') === 'Replying to Sam',
      ).length,
    ).toBeGreaterThan(0);
    await act(() => {
      renderer!.root
        .findByProps({accessibilityLabel: 'Cancel reply'})
        .props.onPress();
    });
    expect(onCancelReply).toHaveBeenCalled();
  });

  it('does not offer actions on pending messages', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(
        <ChatView
          wide={false}
          listRef={null}
          listKey="chat"
          messages={[{...message, id: 'pending-1', deliveryStatus: 'sending'}]}
          title="Chat"
          subtitle=""
          emptyTitle=""
          emptyCopy=""
          onReply={jest.fn()}
          composer={{
            value: '',
            onChangeText: jest.fn(),
            onSend: jest.fn(),
            placeholder: 'Message',
          }}
        />,
      );
    });

    expect(
      renderer!.root.findAllByProps({
        accessibilityLabel: 'Sam: Hello. Message actions',
      }),
    ).toHaveLength(0);
    expect(renderer!.root.findByType('GestureDetector' as any).props.gesture.enabledValue).toBe(false);
  });

  it('offers retry and discard on failed messages', async () => {
    const onRetryMessage = jest.fn();
    const onDiscardMessage = jest.fn();
    const failed: Message = {...message, id: 'pending-1', own: true, deliveryStatus: 'failed'};
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(
        <ChatView wide={false} listRef={null} listKey="chat" messages={[failed]} title="Chat" subtitle="" emptyTitle="" emptyCopy="" onReply={jest.fn()} onRetryMessage={onRetryMessage} onDiscardMessage={onDiscardMessage} composer={{value: '', onChangeText: jest.fn(), onSend: jest.fn(), placeholder: 'Message'}} />,
      );
    });
    await act(() => { renderer!.root.findByProps({accessibilityLabel: 'Sam: Hello. Message actions'}).props.onLongPress(); });
    expect(renderer!.root.findAllByProps({accessibilityLabel: 'Reply'})).toHaveLength(0);
    await act(() => { renderer!.root.findByProps({accessibilityLabel: 'Retry sending'}).props.onPress(); });
    expect(onRetryMessage).toHaveBeenCalledWith(failed);
  });

  it('dims sending messages and shows only a red failure label when sending fails', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    const renderMessage = (deliveryStatus?: 'sending' | 'failed') => (
      <ChatView wide={false} listRef={null} listKey="chat" messages={[{...message, id: 'local', deliveryStatus}]} title="Chat" subtitle="" emptyTitle="" emptyCopy="" onReply={jest.fn()} composer={{value: '', onChangeText: jest.fn(), onSend: jest.fn(), placeholder: 'Message'}} />
    );
    await act(() => { renderer = ReactTestRenderer.create(renderMessage('sending')); });
    const text = renderer!.root.findByProps({children: 'Hello'});
    expect(StyleSheet.flatten(text.parent!.props.style).opacity).toBe(0.7);
    expect(renderer!.root.findAllByProps({children: 'Failed'})).toHaveLength(0);
    await act(() => { renderer!.update(renderMessage('failed')); });
    expect(StyleSheet.flatten(renderer!.root.findByProps({children: 'Failed'}).props.style).color).toBe('#FF3B30');
    expect(renderer!.root.findAllByProps({accessibilityLabel: 'Sam: Hello. Message actions'})).toHaveLength(0);
    await act(() => { renderer!.update(renderMessage()); });
    expect(renderer!.root.findAllByProps({children: 'Failed'})).toHaveLength(0);
    await act(() => renderer!.unmount());
  });

  it('highlights pressed messages and replies only after a sufficient left swipe', async () => {
    const onReply = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(
        <ChatView wide={false} listRef={null} listKey="chat" messages={[message]} title="Chat" subtitle="" emptyTitle="" emptyCopy="" onReply={onReply} composer={{value: '', onChangeText: jest.fn(), onSend: jest.fn(), placeholder: 'Message'}} />,
      );
    });
    const pressable = renderer!.root.findByProps({accessibilityLabel: 'Sam: Hello. Message actions'});
    await act(() => { pressable.props.onPressIn(); });
    expect(renderer!.root.findAllByProps({testID: 'message-highlight'}).length).toBeGreaterThan(0);
    await act(() => { pressable.props.onPressOut(); });
    expect(renderer!.root.findAllByProps({testID: 'message-highlight'})).toHaveLength(0);
    const gesture = renderer!.root.findByType('GestureDetector' as any).props.gesture;
    expect(gesture.enabledValue).toBe(true);
    const fail = jest.fn();
    gesture.onTouchesDownValue({allTouches: [{absoluteX: 200}]}, {fail});
    expect(fail).not.toHaveBeenCalled();
    gesture.onTouchesDownValue({allTouches: [{absoluteX: 360}]}, {fail});
    expect(fail).toHaveBeenCalledTimes(1);
    expect(gesture.failOffsetYValue).toEqual([-10, 10]);
    await act(() => { gesture.onEndValue({translationX: -40}); });
    expect(onReply).not.toHaveBeenCalled();
    await act(() => { gesture.onEndValue({translationX: -60}); });
    expect(onReply).toHaveBeenCalledWith(message);
    expect(mockFocus).toHaveBeenCalledTimes(1);
  });

  it('does not focus a disabled composer when replying', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(
        <ChatView wide={false} listRef={null} listKey="chat" messages={[message]} title="Chat" subtitle="" emptyTitle="" emptyCopy="" onReply={jest.fn()} composer={{value: '', onChangeText: jest.fn(), onSend: jest.fn(), placeholder: 'Message', disabled: true}} />,
      );
    });
    await act(() => { renderer!.root.findByType('GestureDetector' as any).props.gesture.onEndValue({translationX: -60}); });
    expect(mockFocus).not.toHaveBeenCalled();
  });

  it('shows and hides the bar based on inverted message-list scrolling', async () => {
    const onVisibilityChange = jest.fn();
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(
        <ChatView wide={false} listRef={null} listKey="chat" messages={[message]} title="Chat" subtitle="" emptyTitle="" emptyCopy="" onReply={jest.fn()} onNavigationBarVisibilityChange={onVisibilityChange} composer={{value: '', onChangeText: jest.fn(), onSend: jest.fn(), placeholder: 'Message'}} />,
      );
    });
    onVisibilityChange.mockClear();
    const list = renderer!.root.findByProps({testID: 'message-list'});
    await act(() => {
      list.props.onScrollBeginDrag();
      list.props.onScroll({nativeEvent: {contentOffset: {y: 0}}});
      list.props.onScroll({nativeEvent: {contentOffset: {y: 24}}});
    });
    expect(onVisibilityChange).toHaveBeenLastCalledWith(true);
    await act(() => { list.props.onScroll({nativeEvent: {contentOffset: {y: 4}}}); });
    expect(onVisibilityChange).toHaveBeenLastCalledWith(false);
    await act(() => {
      list.props.onScrollEndDrag();
      onVisibilityChange.mockClear();
      list.props.onScroll({nativeEvent: {contentOffset: {y: 50}}});
    });
    expect(onVisibilityChange).not.toHaveBeenCalled();
  });

  it('offers a message report with the circle as context only when one is given', async () => {
    const {privateApi} = require('../services/api/base');
    const mount = async (reportContextId?: string) => {
      let renderer: ReactTestRenderer.ReactTestRenderer;
      await act(() => {
        renderer = ReactTestRenderer.create(
          <ChatView wide={false} listRef={null} listKey="chat" messages={[message]} title="Chat" subtitle="" emptyTitle="" emptyCopy="" onReply={jest.fn()} reportContextId={reportContextId} composer={{value: '', onChangeText: jest.fn(), onSend: jest.fn(), placeholder: 'Message'}} />,
        );
      });
      await act(() => { renderer!.root.findByProps({accessibilityLabel: 'Sam: Hello. Message actions'}).props.onLongPress(); });
      return renderer!;
    };
    const direct = await mount();
    expect(direct.root.findAllByProps({accessibilityLabel: 'Report message'})).toHaveLength(0);
    await act(() => { direct.unmount(); });

    const circle = await mount('circle-1');
    await act(() => { circle.root.findByProps({accessibilityLabel: 'Report message'}).props.onPress(); });
    await act(() => { circle.root.findAllByType(Pressable).find(node => node.findAllByProps({children: 'Spam or scam'}).length > 0)!.props.onPress(); });
    await act(async () => { await circle.root.findByProps({accessibilityLabel: 'Submit report'}).props.onPress(); });
    expect(privateApi.post).toHaveBeenCalledWith('/api/p/v1/reports', {
      target_type: 'MESSAGE',
      target_id: 'original',
      category: 'SPAM_SCAM',
      context_id: 'circle-1',
    });
    await act(() => { circle.unmount(); });
  });

  it('offers delete instead of report on the current user\'s own messages', async () => {
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(
        <ChatView wide={false} listRef={null} listKey="chat" messages={[{...message, own: true}]} title="Chat" subtitle="" emptyTitle="" emptyCopy="" onReply={jest.fn()} reportContextId="circle-1" composer={{value: '', onChangeText: jest.fn(), onSend: jest.fn(), placeholder: 'Message'}} />,
      );
    });
    await act(() => { renderer!.root.findByProps({accessibilityLabel: 'Sam: Hello. Message actions'}).props.onLongPress(); });
    expect(renderer!.root.findByProps({accessibilityLabel: 'Delete message'})).toBeTruthy();
    expect(renderer!.root.findAllByProps({accessibilityLabel: 'Report message'})).toHaveLength(0);
    await act(() => { renderer!.unmount(); });
  });

  it('dismisses message actions on chat changes and shows reply context', async () => {
    const props = {
      wide: false,
      listRef: null,
      listKey: 'first',
      messages: [
        message,
        {...message, id: 'reply', body: 'Agreed', replyToMessageId: 'original'},
      ],
      title: 'Chat',
      subtitle: '',
      emptyTitle: '',
      emptyCopy: '',
      onReply: jest.fn(),
      composer: {
        value: '',
        onChangeText: jest.fn(),
        onSend: jest.fn(),
        placeholder: 'Message',
      },
    };
    let renderer: ReactTestRenderer.ReactTestRenderer;
    await act(() => {
      renderer = ReactTestRenderer.create(<ChatView {...props} />);
    });
    expect(
      renderer!.root.findAllByProps({children: 'Sam: Hello'}).length,
    ).toBeGreaterThan(0);
    await act(() => {
      renderer!.root
        .findByProps({accessibilityLabel: 'Sam: Hello. Message actions'})
        .props.onLongPress();
    });
    expect(
      renderer!.root.findByProps({accessibilityLabel: 'Reply'}),
    ).toBeTruthy();
    await act(() => {
      renderer!.update(<ChatView {...props} listKey="second" />);
    });
    await act(() => {
      renderer!.update(<ChatView {...props} />);
    });
    expect(
      renderer!.root.findAllByProps({accessibilityLabel: 'Reply'}),
    ).toHaveLength(0);
  });
});
