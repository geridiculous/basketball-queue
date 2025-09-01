import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import {
  Alert,
  FlatList,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Pressable,
  useWindowDimensions,
} from 'react-native';

const LS_PLAYERS = 'ls_players_v1';
const LS_POINTER = 'ls_pointer_v1';
const LS_GAME = 'ls_game_v1';
const LS_HISTORY = 'gamesHistory';

const defaultPlayers = [];

export default function App() {
  const [players, setPlayers] = useState([]);
  const [pointer, setPointer] = useState(0);
  const [gameNumber, setGameNumber] = useState(1);
  const [playerNameInput, setPlayerNameInput] = useState('');
  const [slots, setSlots] = useState([]);
  const [gamesHistory, setGamesHistory] = useState([]);

  const { width } = useWindowDimensions();
  const isNarrow = width < 980;

  const numNonX = useMemo(
    () => players.filter((p) => p.status !== 'x').length,
    [players]
  );

  const loadAll = useCallback(async () => {
    try {
      const entries = await AsyncStorage.multiGet([
        LS_PLAYERS,
        LS_POINTER,
        LS_GAME,
        LS_HISTORY,
      ]);
      const map = Object.fromEntries(entries);

      const loadedPlayers = map[LS_PLAYERS]
        ? JSON.parse(map[LS_PLAYERS])
        : defaultPlayers.map((name) => ({ name, status: '', main: 0 }));
      const loadedPointer = Number.isInteger(parseInt(map[LS_POINTER]))
        ? parseInt(map[LS_POINTER])
        : 0;
      const loadedGameNumber = map[LS_GAME] ? parseInt(map[LS_GAME]) : 1;
      const loadedHistory = map[LS_HISTORY] ? JSON.parse(map[LS_HISTORY]) : [];

      setPlayers(loadedPlayers);
      setPointer(loadedPointer);
      setGameNumber(loadedGameNumber);
      setGamesHistory(loadedHistory);
      setSlots([]);
    } catch (err) {
      console.warn('Failed loading data', err);
      setPlayers([]);
      setPointer(0);
      setGameNumber(1);
      setGamesHistory([]);
      setSlots([]);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const persistPlayers = useCallback(async (next) => {
    setPlayers(next);
    try {
      await AsyncStorage.setItem(LS_PLAYERS, JSON.stringify(next));
    } catch {}
  }, []);

  const persistPointer = useCallback(async (next) => {
    setPointer(next);
    try {
      await AsyncStorage.setItem(LS_POINTER, String(next));
    } catch {}
  }, []);

  const persistGameNumber = useCallback(async (next) => {
    setGameNumber(next);
    try {
      await AsyncStorage.setItem(LS_GAME, String(next));
    } catch {}
  }, []);

  const persistHistory = useCallback(async (next) => {
    setGamesHistory(next);
    try {
      await AsyncStorage.setItem(LS_HISTORY, JSON.stringify(next));
    } catch {}
  }, []);

  const addPlayerFromInput = useCallback(() => {
    const name = playerNameInput.trim();
    if (!name) {
      Alert.alert('Validasi', 'Nama pemain tidak boleh kosong.');
      return;
    }
    const next = [...players, { name, status: '', main: 0 }];
    persistPlayers(next);
    setPlayerNameInput('');
  }, [playerNameInput, players, persistPlayers]);

  const deletePlayer = useCallback(
    (index) => {
      const target = players[index];
      Alert.alert(
        'Hapus Pemain',
        `Hapus pemain "${target?.name}"?`,
        [
          { text: 'Batal', style: 'cancel' },
          {
            text: 'Hapus',
            style: 'destructive',
            onPress: () => {
              const next = players.slice();
              next.splice(index, 1);
              persistPlayers(next);
            },
          },
        ]
      );
    },
    [players, persistPlayers]
  );

  const setPlayerStatus = useCallback(
    (index, status) => {
      const next = players.slice();
      next[index] = { ...next[index], status };
      persistPlayers(next);
    },
    [players, persistPlayers]
  );

  const incrementMainFor = useCallback(
    (indices) => {
      const next = players.slice();
      indices.forEach((idx) => {
        const current = next[idx]?.main || 0;
        next[idx] = { ...next[idx], main: current + 1 };
      });
      return next;
    },
    [players]
  );

  const generateGame = useCallback(() => {
    if (!players || players.length === 0) {
      Alert.alert('Info', 'Belum ada data pemain!');
      return;
    }

    const baseIndices = [];
    for (let i = 0; i < players.length; i++) {
      if (players[i].status !== 'x') baseIndices.push(i);
    }
    const m = baseIndices.length;
    if (m === 0) {
      Alert.alert('Info', 'Tidak ada pemain eligible (semua x atau belum ada pemain).');
      return;
    }

    const availableIndices = baseIndices.filter((ii) => players[ii].status === '');
    const availableCount = availableIndices.length;
    if (availableCount === 0) {
      Alert.alert('Info', 'Tidak ada pemain tersedia untuk game ini (semua skip (!) atau x).');
      return;
    }
    if (availableCount < 10) {
      Alert.alert('Info', 'Jumlah pemain aktif kurang dari 10. Tambahkan pemain atau ubah status menjadi ready.');
      return;
    }

    const normalizedPointer = m === 0 ? 0 : pointer % m;

    availableIndices.sort((i, j) => {
      const aMain = players[i].main || 0;
      const bMain = players[j].main || 0;
      if (aMain !== bMain) return aMain - bMain;
      return i - j;
    });

    const selected = availableIndices.slice(0, 10);

    const updatedPlayers = incrementMainFor(selected);

    persistPlayers(updatedPlayers);

    const names = selected.map((i) => updatedPlayers[i].name);
    setSlots(names);

    const nextHistory = [...gamesHistory, { game: gamesHistory.length + 1, players: names }];
    persistHistory(nextHistory);

    const nextPointer = (normalizedPointer + 1) % m;
    persistPointer(nextPointer);

    const currentGameNum = gameNumber;
    const nextGameNum = currentGameNum + 1;
    persistGameNumber(nextGameNum);
  }, [players, pointer, gamesHistory, gameNumber, incrementMainFor, persistPlayers, persistHistory, persistPointer, persistGameNumber]);

  const resetAll = useCallback(() => {
    Alert.alert(
      'Reset Semua Data',
      'Reset semua data (kembalikan pemain default)?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.multiRemove([
                LS_PLAYERS,
                LS_POINTER,
                LS_GAME,
                LS_HISTORY,
              ]);
            } catch {}
            loadAll();
          },
        },
      ]
    );
  }, [loadAll]);

  const renderPlayerItem = ({ item, index }) => {
    return (
      <View style={styles.playerRow}>
        <Text style={[styles.cell, styles.cellNo]}>{index + 1}</Text>
        <Text style={[styles.cell, styles.cellName]} numberOfLines={1}>
          {item.name}
        </Text>
        <View style={[styles.cell, styles.cellStatus]}>
          <View style={styles.statusGroup}>
            <Pressable
              onPress={() => setPlayerStatus(index, '')}
              style={[styles.statusBtn, item.status === '' && styles.statusBtnActive]}
            >
              <Text style={[styles.statusBtnText, item.status === '' && styles.statusBtnTextActive]}>ready</Text>
            </Pressable>
            <Pressable
              onPress={() => setPlayerStatus(index, '!')}
              style={[styles.statusBtn, item.status === '!' && styles.statusBtnActive]}
            >
              <Text style={[styles.statusBtnText, item.status === '!' && styles.statusBtnTextActive]}>!</Text>
            </Pressable>
            <Pressable
              onPress={() => setPlayerStatus(index, 'x')}
              style={[styles.statusBtn, item.status === 'x' && styles.statusBtnActive]}
            >
              <Text style={[styles.statusBtnText, item.status === 'x' && styles.statusBtnTextActive]}>x</Text>
            </Pressable>
          </View>
        </View>
        <Text style={[styles.cell, styles.cellMain]}>{item.main || 0}</Text>
        <View style={[styles.cell, styles.cellActions]}>
          <Pressable onPress={() => deletePlayer(index)} style={styles.deleteBtn}>
            <Text style={styles.deleteBtnText}>Hapus</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerWrap}>
          <Text style={styles.title}>Sistem Absensi & Rotasi Pemain</Text>
          <Text style={styles.muted}>
            Tambah pemain di kiri → generate lineup di kanan (maks 10 per game). Status: kosong = ready, ! = skip sementara, x = keluar.
          </Text>
        </View>

        <View style={[styles.contentWrap, isNarrow && styles.contentWrapNarrow]}>
          <View style={styles.leftCol}>
            <View style={styles.card}>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.input}
                  placeholder="Masukkan nama pemain (Enter untuk tambah)"
                  value={playerNameInput}
                  onChangeText={setPlayerNameInput}
                  onSubmitEditing={addPlayerFromInput}
                  returnKeyType="done"
                />
                <Pressable onPress={addPlayerFromInput} style={[styles.btn, styles.btnPrimary]}>
                  <Text style={styles.btnText}>Tambah</Text>
                </Pressable>
                <Pressable onPress={resetAll} style={[styles.btn, styles.btnAlt]}>
                  <Text style={styles.btnText}>Reset</Text>
                </Pressable>
              </View>

              <View style={styles.tableHeader}>
                <Text style={[styles.th, styles.cellNo]}>No</Text>
                <Text style={[styles.th, styles.cellName]}>Nama</Text>
                <Text style={[styles.th, styles.cellStatus]}>Status</Text>
                <Text style={[styles.th, styles.cellMain]}>Main</Text>
                <Text style={[styles.th, styles.cellActions]}>Aksi</Text>
              </View>

              <FlatList
                data={players}
                keyExtractor={(_, idx) => String(idx)}
                renderItem={renderPlayerItem}
                ItemSeparatorComponent={() => <View style={styles.separator} />}
                scrollEnabled={false}
              />

              <Text style={styles.note}>
                Status: kosong = aktif, ! = tidak ikut game sekarang (skip sementara), x = tidak mau main lagi.
              </Text>
            </View>
          </View>

          <View style={[styles.rightCol, isNarrow && styles.rightColNarrow]}>
            <View style={styles.card}>
              <View style={styles.gameHeader}>
                <View>
                  <Text style={styles.small}>Game Saat Ini</Text>
                  <Text style={styles.h2}>Game {gameNumber}</Text>
                </View>
                <Pressable onPress={generateGame} style={[styles.btn, styles.btnPrimary]}>
                  <Text style={styles.btnText}>Generate Pemain (max 10)</Text>
                </Pressable>
              </View>

              <View style={styles.controlsRow}>
                <Text style={styles.small}>Pointer: {pointer}</Text>
                <Text style={styles.small}>Total pemain (non-x): {numNonX}</Text>
              </View>

              <View style={styles.slotsWrap}>
                <Text style={[styles.small, { marginBottom: 8 }]}>Hasil Lineup (P1..P10)</Text>
                <View style={styles.slotsGrid}>
                  {Array.from({ length: 10 }).map((_, i) => {
                    const name = slots[i] || '—';
                    return (
                      <View key={i} style={styles.slot}>
                        <Text style={styles.slotLabel}>P{i + 1}</Text>
                        <Text style={styles.slotName}>{name}</Text>
                      </View>
                    );
                  })}
                </View>
              </View>

              <View style={styles.divider} />

              <Text style={styles.h3}>History Games</Text>
              <View>
                {gamesHistory.map((g, idx) => (
                  <View key={idx} style={styles.historyCard}>
                    <Text style={styles.h4}>Game {g.game}</Text>
                    <Text style={styles.muted}>{g.players.join(', ')}</Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#f4f6f9',
  },
  container: {
    padding: 16,
  },
  headerWrap: {
    marginBottom: 12,
    maxWidth: 1100,
    alignSelf: 'center',
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
    color: '#111',
    marginBottom: 6,
  },
  muted: {
    color: '#666',
    fontSize: 13,
  },
  contentWrap: {
    maxWidth: 1100,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 24,
  },
  contentWrapNarrow: {
    flexDirection: 'column',
  },
  leftCol: {
    flex: 1,
  },
  rightCol: {
    width: 420,
  },
  rightColNarrow: {
    width: '100%',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
    marginBottom: 16,
  },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#fff',
  },
  btn: {
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  btnPrimary: {
    backgroundColor: '#2563eb',
  },
  btnAlt: {
    backgroundColor: '#10b981',
  },
  btnText: {
    color: '#fff',
    fontWeight: '600',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#f0f7ff',
    borderRadius: 6,
    paddingVertical: 8,
    paddingHorizontal: 6,
    marginTop: 12,
  },
  th: {
    color: '#666',
    fontSize: 12,
    fontWeight: '600',
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
  },
  cell: {
    paddingHorizontal: 6,
  },
  cellNo: {
    width: 36,
  },
  cellName: {
    flex: 1,
  },
  cellStatus: {
    width: 140,
  },
  cellMain: {
    width: 60,
    textAlign: 'center',
    fontWeight: '700',
  },
  cellActions: {
    width: 80,
    alignItems: 'flex-end',
  },
  statusGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  statusBtn: {
    borderWidth: 1,
    borderColor: '#ddd',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#fff',
  },
  statusBtnActive: {
    backgroundColor: '#2563eb',
    borderColor: '#2563eb',
  },
  statusBtnText: {
    color: '#333',
    fontSize: 12,
    fontWeight: '600',
  },
  statusBtnTextActive: {
    color: '#fff',
  },
  deleteBtn: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  deleteBtnText: {
    color: '#fff',
    fontWeight: '600',
  },
  separator: {
    height: 1,
    backgroundColor: '#eee',
  },
  note: {
    fontSize: 13,
    color: '#666',
    marginTop: 8,
  },
  gameHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  small: {
    fontSize: 13,
    color: '#444',
  },
  h2: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111',
  },
  h3: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111',
    marginBottom: 8,
  },
  h4: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111',
    marginBottom: 4,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  slotsWrap: {
    marginTop: 12,
  },
  slotsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  slot: {
    backgroundColor: '#f8fafc',
    borderRadius: 8,
    padding: 10,
    width: '48%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  slotLabel: {
    fontWeight: '700',
  },
  slotName: {
    color: '#666',
  },
  divider: {
    height: 1,
    backgroundColor: '#eee',
    marginVertical: 12,
  },
  historyCard: {
    backgroundColor: '#eaebea',
    padding: 8,
    borderRadius: 6,
    marginTop: 8,
  },
});
