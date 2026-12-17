import { type ReactNode, useMemo } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MaterialIcon from '@react-native-vector-icons/material-design-icons';
import { type NavigationProp, useNavigation } from '@react-navigation/native';
import type { GroupedChapterRow } from '@modules/nitro-chapter-list';

import type { DownloadedChapter, NovelInfo } from '@database/types';
import useDownload from '@hooks/persisted/useDownload';
import { getString } from '@i18n/translations';
import type { RootStackParamList } from '@navigators/types';
import type { ThemeColors } from '@theme/types';
import { parseChapterNumber } from '@utils/parseChapterNumber';
import { isMissingNovelCover } from '@components/NovelCoverImage';

export interface ChapterGroup {
  key: string;
  novel: NovelInfo;
  count: number;
  chapters?: readonly DownloadedChapter[];
}

export interface ChapterGroupSection {
  key: string;
  title?: string;
  groups: ChapterGroup[];
}

export const toggleChapterGroup = (
  expanded: ReadonlySet<string>,
  key: string,
): ReadonlySet<string> => {
  const next = new Set(expanded);
  if (!next.delete(key)) {
    next.add(key);
  }
  return next;
};

interface Props {
  sections: ChapterGroupSection[];
  expanded: ReadonlySet<string>;
  onToggleGroup: (key: string) => void;
  onDeleteChapter: (chapter: DownloadedChapter) => void;
  onRefresh?: () => void;
  theme: ThemeColors;
  countLabel: string;
  header?: ReactNode;
  empty?: ReactNode;
}

type RowAction =
  | { novel: NovelInfo; chapter: DownloadedChapter }
  | { novel: NovelInfo; groupKey: string };

const chapterKey = (id: number) => `chapter-${id}`;

const GroupedChapterList = ({
  sections,
  expanded,
  onToggleGroup,
  onDeleteChapter,
  onRefresh,
  theme,
  countLabel,
  header,
  empty,
}: Props) => {
  const { navigate } = useNavigation<NavigationProp<RootStackParamList>>();
  const { downloadChapter, downloadingChapterIds } = useDownload();

  const { rows, actions } = useMemo(() => {
    const nativeRows: GroupedChapterRow[] = [];
    const rowActions = new Map<string, RowAction>();
    for (const section of sections) {
      if (section.title) {
        nativeRows.push({
          key: `date-${section.key}`,
          kind: 'label',
          title: section.title,
        });
      }
      for (const group of section.groups) {
        const { novel } = group;
        const cover = isMissingNovelCover(novel.cover)
          ? undefined
          : novel.cover?.trim();
        if (group.count > 1) {
          const key = `group-${group.key}`;
          const open = expanded.has(group.key);
          nativeRows.push({
            key,
            kind: 'group',
            title: novel.name,
            subtitle: `${group.count} ${countLabel}`,
            cover,
            expanded: open,
          });
          rowActions.set(key, { novel, groupKey: group.key });
          if (!open) {
            continue;
          }
        }
        if (!group.chapters) {
          nativeRows.push({
            key: `loading-${group.key}`,
            kind: 'loading',
            title: '',
          });
          continue;
        }
        for (const chapter of group.chapters) {
          const key = chapterKey(chapter.id);
          const chapterNumber =
            chapter.chapterNumber ||
            parseChapterNumber(novel.name, chapter.name);
          nativeRows.push({
            key,
            kind: 'chapter',
            title: novel.name,
            subtitle: String(chapterNumber),
            cover,
            unread: !!chapter.unread,
            bookmarked: !!chapter.bookmark,
            downloaded: !!chapter.isDownloaded,
          });
          rowActions.set(key, {
            novel,
            chapter:
              chapter.chapterNumber === chapterNumber
                ? chapter
                : { ...chapter, chapterNumber },
          });
        }
      }
    }
    return { rows: nativeRows, actions: rowActions };
  }, [countLabel, expanded, sections]);

  const onRowPress = (key: string) => {
    const action = actions.get(key);
    if (!action) {
      return;
    }
    if ('groupKey' in action) {
      onToggleGroup(action.groupKey);
    } else {
      navigate('ReaderStack', {
        screen: 'Chapter',
        params: { novel: action.novel, chapter: action.chapter },
      });
    }
  };

  const onCoverPress = (key: string) => {
    const novel = actions.get(key)?.novel;
    if (novel) {
      navigate('ReaderStack', {
        screen: 'Novel',
        params: {
          pluginId: novel.pluginId,
          path: novel.path,
          cover: novel.cover,
          name: novel.name,
          inLibrary: novel.inLibrary,
        },
      });
    }
  };

  return (
    <View style={styles.list}>
      <FlatList
        style={styles.list}
        data={rows}
        keyExtractor={row => row.key}
        ListHeaderComponent={header ? <>{header}</> : undefined}
        refreshing={false}
        onRefresh={onRefresh}
        renderItem={({ item: row }) => {
          const action = actions.get(row.key);
          const chapterAction =
            action && 'chapter' in action ? action : undefined;
          if (row.kind === 'loading') {
            return <ActivityIndicator color={theme.primary} />;
          }
          if (row.kind === 'label') {
            return (
              <Text style={{ color: theme.primary, padding: 12 }}>
                {row.title}
              </Text>
            );
          }
          const downloading =
            chapterAction &&
            downloadingChapterIds.has(chapterAction.chapter.id);
          return (
            <View style={styles.row}>
              <Pressable
                style={styles.action}
                onPress={() => onCoverPress(row.key)}
                accessibilityRole="button"
              >
                <MaterialIcon
                  name="book-open-variant"
                  color={theme.primary}
                  size={24}
                />
              </Pressable>
              <Pressable
                style={styles.text}
                onPress={() => onRowPress(row.key)}
                accessibilityRole="button"
              >
                <Text style={{ color: theme.onSurface }}>{row.title}</Text>
                <Text style={{ color: theme.onSurfaceVariant, fontSize: 13 }}>
                  {chapterAction
                    ? getString('novelScreen.chapterChapnum', {
                        num: row.subtitle ?? '',
                      })
                    : row.subtitle}
                </Text>
              </Pressable>
              {chapterAction ? (
                <Pressable
                  style={styles.action}
                  disabled={downloading}
                  accessibilityLabel={getString(
                    row.downloaded
                      ? 'novelScreen.chapterDeleteA11y'
                      : 'novelScreen.chapterDownloadA11y',
                  )}
                  onPress={() =>
                    row.downloaded
                      ? onDeleteChapter(chapterAction.chapter)
                      : downloadChapter(
                          chapterAction.novel,
                          chapterAction.chapter,
                        )
                  }
                >
                  {downloading ? (
                    <ActivityIndicator color={theme.primary} />
                  ) : (
                    <MaterialIcon
                      name={
                        row.downloaded ? 'delete-outline' : 'download-outline'
                      }
                      color={theme.primary}
                      size={24}
                    />
                  )}
                </Pressable>
              ) : (
                <MaterialIcon
                  name={row.expanded ? 'chevron-up' : 'chevron-down'}
                  color={theme.onSurfaceVariant}
                  size={24}
                />
              )}
            </View>
          );
        }}
      />
      {empty && rows.length === 0 ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {empty}
        </View>
      ) : null}
    </View>
  );
};

export default GroupedChapterList;

const styles = StyleSheet.create({
  list: { flex: 1 },
  row: {
    minHeight: 60,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
  },
  action: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: { flex: 1, padding: 8 },
});
