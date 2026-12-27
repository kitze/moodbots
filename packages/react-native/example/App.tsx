import { avatars, BotAvatar, EXPRESSION_GROUPS, STATES, type AvatarState } from '@bot-avatar/react-native';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { FlatList, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, useColorScheme, View } from 'react-native';
import { Benchmark } from './Benchmark';

const PAGES = ['states', 'gallery', 'benchmark'] as const;
type Page = (typeof PAGES)[number];
const GROUPS: [string, readonly AvatarState[]][] = [['core', STATES], ...Object.entries(EXPRESSION_GROUPS)];
const title = (text: string) => text[0].toUpperCase() + text.slice(1);

export default function App() {
  const dark = useColorScheme() === 'dark';
  const ink = dark ? '#fff' : '#111', soft = dark ? '#262628' : '#ececef';
  const [page, setPage] = useState<Page>('states');
  const [avatar, setAvatar] = useState('cat');
  const [state, setState] = useState<AvatarState>('idle');
  const [happy, setHappy] = useState(false);

  // exp://localhost:8081/--/?page=gallery&avatar=cat&state=love opens on what a screenshot needs.
  useEffect(() => {
    const open = (url?: string | null) => {
      const query = new Map((url?.split('?')[1] ?? '').split('&').map((pair) => pair.split('=') as [string, string]));
      if (PAGES.includes(query.get('page') as Page)) setPage(query.get('page') as Page);
      if (query.has('avatar')) setAvatar(query.get('avatar') as string);
      if (query.has('state')) setState(query.get('state') as AvatarState);
    };
    Linking.getInitialURL().then(open);
    const listener = Linking.addEventListener('url', ({ url }) => open(url));
    return () => listener.remove();
  }, []);

  const mood = happy ? 'happy' : 'neutral';
  const pill = (key: string, label: string, on: boolean, press: () => void) => (
    <Pressable key={key} onPress={press} style={[styles.pill, { backgroundColor: on ? '#0a84ff' : soft }]}>
      <Text style={{ color: on ? '#fff' : ink }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.app, { backgroundColor: dark ? '#000' : '#fff' }]}>
      <StatusBar style="auto" />
      <View style={styles.row}>{PAGES.map((p) => pill(p, title(p), p === page, () => setPage(p)))}</View>
      {page === 'states' && (
        <>
          <BotAvatar avatar={avatar} state={state} mood={mood} size={190} style={styles.stage} />
          <View style={styles.row}>
            <Text style={{ color: ink }}>Happy</Text>
            <Switch value={happy} onValueChange={setHappy} />
          </View>
          <ScrollView contentContainerStyle={styles.states}>
            {GROUPS.map(([name, states]) => (
              <View key={name}>
                <Text style={[styles.heading, { color: ink }]}>{title(name)}</Text>
                <View style={styles.wrap}>{states.map((s) => pill(s, title(s), s === state, () => setState(s)))}</View>
              </View>
            ))}
          </ScrollView>
        </>
      )}
      {page === 'gallery' && (
        <FlatList
          data={avatars} numColumns={4} keyExtractor={(d) => d.id} initialNumToRender={24} contentContainerStyle={styles.gallery}
          renderItem={({ item }) => (
            <Pressable style={styles.cell} onPress={() => { setAvatar(item.id); setPage('states'); }}>
              <BotAvatar avatar={item} state={state} mood={mood} size={64} label="" />
              <Text numberOfLines={1} style={[styles.name, { color: ink }]}>{item.name}</Text>
            </Pressable>
          )}
        />
      )}
      {page === 'benchmark' && <Benchmark ink={ink} />}
    </View>
  );
}

const styles = StyleSheet.create({
  app: { flex: 1, paddingTop: 64 },
  row: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, padding: 8 },
  pill: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 99 },
  stage: { alignSelf: 'center', marginVertical: 56 },
  states: { paddingHorizontal: 16, paddingBottom: 40 },
  heading: { fontWeight: '600', marginTop: 16, marginBottom: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  gallery: { paddingTop: 24, paddingBottom: 40 },
  cell: { flex: 1 / 4, alignItems: 'center', gap: 6, marginBottom: 24 },
  name: { fontSize: 12 },
});
