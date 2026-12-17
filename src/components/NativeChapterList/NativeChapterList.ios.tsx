import React, {
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated from 'react-native-reanimated';
import MaterialIcon from '@react-native-vector-icons/material-design-icons';
import type {
  ChapterRow,
  ChapterRowFormat,
  HighlightedVisibilityChangeEvent,
} from '@modules/nitro-chapter-list';
import type { ThemeColors } from '@theme/types';
import { getString } from '@i18n/translations';
import { formatDate, type DateFormat } from '@utils/dateFormat';
import { getIOSChapterStore } from './iosChapterStore';

export interface NativeChapterListRef {
  /** `index` is the chapter position, excluding the header. */
  scrollToIndex: (params: {
    index: number;
    animated?: boolean;
    viewPosition?: number;
  }) => void;
  scrollToOffset: (params: { offset: number; animated?: boolean }) => void;
  scrollToEnd: (params?: { animated?: boolean }) => void;
}

export type HighlightedVisibility = HighlightedVisibilityChangeEvent['state'];

interface NativeChapterListProps {
  ref?: React.Ref<NativeChapterListRef>;
  storeId: string;
  theme: ThemeColors;
  /** How native formats row text; see `buildChapterRowFormat`. */
  rowFormat: ChapterRowFormat;
  /**
   * `novel` (default): the Novel screen's rows below `header`. `drawer`: the
   * reader drawer's rows (name and date, the `highlightedId` chapter of
   * `useChapterListStore` highlighted), no header, no scroll events.
   */
  variant?: 'novel' | 'drawer';
  /** Rendered by React above the rows and scrolled with them. Omit for none. */
  header?: React.ReactNode;
  /** Row placed at the top when the list first shows rows, without a jump. */
  initialPosition?: number;
  isLocal?: boolean;
  refreshing?: boolean;
  refreshOffset?: number;
  contentPaddingTop?: number;
  contentPaddingBottom: number;
  fastScrollEnabled?: boolean;
  fastScrollTopInset: number;
  fastScrollBottomInset: number;
  batchSize: number;
  /**
   * `onScroll` fires on every change only up to this offset; past it, only
   * when crossing one of `scrollEventThresholds`. Leave unset for every change.
   */
  scrollEventMaxOffset?: number;
  scrollEventThresholds?: number[];
  /** A Reanimated `useAnimatedScrollHandler`, run on the UI thread. */
  onScroll?: unknown;
  onRefresh?: () => void;
  /** `position` is the chapter's list position, excluding the header. */
  onChapterPress: (id: number, position: number) => void;
  onChapterLongPress?: (id: number, position: number) => void;
  onDownloadPress?: (id: number, position: number) => void;
  onDeletePress?: (id: number, position: number) => void;
  onRequestRange: (start: number, end: number) => void;
  /** Drawer: the highlighted chapter moved out of (or into) view. */
  onHighlightedVisibilityChange?: (state: HighlightedVisibility) => void;
  style?: StyleProp<ViewStyle>;
}

const NativeChapterList = ({
  ref,
  storeId,
  theme,
  rowFormat,
  variant = 'novel',
  header,
  initialPosition,
  isLocal = false,
  refreshing = false,
  refreshOffset,
  contentPaddingTop = 0,
  contentPaddingBottom,
  batchSize,
  onScroll,
  onRefresh,
  onChapterPress,
  onChapterLongPress,
  onDownloadPress,
  onDeletePress,
  onRequestRange,
  onHighlightedVisibilityChange,
  style,
}: NativeChapterListProps) => {
  const store = useMemo(() => getIOSChapterStore(storeId), [storeId]);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const list = useRef<FlatList<ChapterRow | undefined>>(null);
  const initialDone = useRef(false);
  const callbacks = useRef({
    onRequestRange,
    onHighlightedVisibilityChange,
    batchSize,
  });
  useEffect(() => {
    callbacks.current = {
      onRequestRange,
      onHighlightedVisibilityChange,
      batchSize,
    };
  }, [onRequestRange, onHighlightedVisibilityChange, batchSize]);
  const [onViewableItemsChanged] = useState(
    () =>
      ({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
        if (!viewableItems.length) return;
        const indexes = viewableItems
          .map(item => item.index)
          .filter((i): i is number => typeof i === 'number');
        if (!indexes.length) return;
        const first = Math.min(...indexes);
        const last = Math.max(...indexes);
        const rows = store.getSnapshot().rows;
        const missing = indexes.find(index => !rows[index]);
        if (missing !== undefined) {
          const size = Math.max(1, callbacks.current.batchSize);
          const start = Math.floor(missing / size) * size;
          callbacks.current.onRequestRange(
            start,
            Math.min(rows.length - 1, start + size - 1),
          );
        }
        const highlighted = store.getSnapshot().highlighted;
        const position = rows.findIndex(
          row => row?.id === highlighted && row !== undefined,
        );
        if (position >= 0) {
          callbacks.current.onHighlightedVisibilityChange?.(
            position < first ? 'above' : position > last ? 'below' : 'visible',
          );
        }
      },
  );

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: params => list.current?.scrollToIndex(params),
      scrollToOffset: params => list.current?.scrollToOffset(params),
      scrollToEnd: params => list.current?.scrollToEnd(params),
    }),
    [],
  );

  useEffect(() => {
    if (initialDone.current || !snapshot.rows.length) return;
    initialDone.current = true;
    if (
      initialPosition !== undefined &&
      initialPosition > 0 &&
      initialPosition < snapshot.rows.length
    ) {
      list.current?.scrollToIndex({ index: initialPosition, animated: false });
    }
  }, [initialPosition, snapshot.rows.length]);

  return (
    <Animated.FlatList
      ref={list}
      style={[{ flex: 1 }, style]}
      data={snapshot.rows}
      extraData={snapshot}
      keyExtractor={(row, index) => (row ? String(row.id) : 'pending-' + index)}
      contentContainerStyle={{
        paddingTop: contentPaddingTop,
        paddingBottom: contentPaddingBottom,
      }}
      ListHeaderComponent={header ? <>{header}</> : undefined}
      onRefresh={onRefresh}
      refreshing={refreshing}
      progressViewOffset={refreshOffset}
      onScroll={onScroll as never}
      scrollEventThrottle={16}
      onViewableItemsChanged={onViewableItemsChanged}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({
          offset: index * Math.max(averageItemLength, 58),
          animated: false,
        });
      }}
      renderItem={({ item: row, index }) => {
        if (!row) {
          return (
            <View style={styles.row}>
              <ActivityIndicator color={theme.primary} />
            </View>
          );
        }
        const highlighted = snapshot.highlighted === row.id;
        const selected = snapshot.selected.has(row.id);
        const downloading = snapshot.downloading.has(row.id);
        const title =
          rowFormat.showChapterTitles || !row.numberText
            ? row.name
            : rowFormat.chapterTitleTemplate.replace('%{num}', row.numberText);
        const date =
          row.releaseTime === undefined
            ? row.releaseText
            : formatDate(
                row.releaseTime,
                rowFormat.dateFormat as DateFormat,
                rowFormat.relativeDates,
              );
        const subtitle = [
          date,
          row.scanlator,
          row.unread && row.progress > 0
            ? rowFormat.progressTemplate.replace(
                '%{progress}',
                String(Math.round(row.progress)),
              )
            : '',
        ]
          .filter(Boolean)
          .join(' • ');
        return (
          <View
            style={[
              styles.row,
              {
                backgroundColor: highlighted
                  ? theme.secondaryContainer
                  : selected
                    ? theme.rippleColor
                    : 'transparent',
              },
            ]}
          >
            <Pressable
              style={styles.label}
              onPress={() => onChapterPress(row.id, index)}
              onLongPress={
                onChapterLongPress
                  ? () => onChapterLongPress(row.id, index)
                  : undefined
              }
            >
              <Text
                numberOfLines={2}
                style={{
                  color: row.unread ? theme.onSurface : theme.onSurfaceVariant,
                  fontSize: 15,
                }}
              >
                {row.bookmarked ? '★ ' : ''}
                {title}
              </Text>
              {subtitle ? (
                <Text
                  numberOfLines={1}
                  style={{
                    color: theme.onSurfaceVariant,
                    fontSize: 12,
                    marginTop: 4,
                  }}
                >
                  {subtitle}
                </Text>
              ) : null}
            </Pressable>
            {variant === 'novel' &&
            !isLocal &&
            (row.downloaded ? onDeletePress : onDownloadPress) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={getString(
                  row.downloaded
                    ? 'novelScreen.chapterDeleteA11y'
                    : 'novelScreen.chapterDownloadA11y',
                )}
                disabled={downloading}
                style={styles.action}
                onPress={() =>
                  row.downloaded
                    ? onDeletePress?.(row.id, index)
                    : onDownloadPress?.(row.id, index)
                }
              >
                {downloading ? (
                  <ActivityIndicator color={theme.primary} />
                ) : (
                  <MaterialIcon
                    name={
                      row.downloaded ? 'delete-outline' : 'download-outline'
                    }
                    size={24}
                    color={theme.primary}
                  />
                )}
              </Pressable>
            ) : null}
          </View>
        );
      }}
    />
  );
};

const styles = StyleSheet.create({
  row: {
    minHeight: 58,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  label: { flex: 1, paddingVertical: 10 },
  action: {
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default NativeChapterList;
