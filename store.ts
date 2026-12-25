import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Solve } from './core';
import type { ThemeName } from './ui';

export type Settings = { inspection: boolean; hideTime: boolean; theme: ThemeName; cases: string[] }; // cases: chosen to practise
export const DEFAULTS: Settings = { inspection: false, hideTime: false, theme: 'Dark', cases: [] };

// One entry per solve: Android cannot read back a single entry above about 2 MB.
const PREFIX = 'solve:';
const row = (s: Solve): [string, string] => [PREFIX + s.id, JSON.stringify(s)];

export async function load(): Promise<{ solves: Solve[]; settings: Settings }> {
  const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
  const rows = keys.length ? await AsyncStorage.multiGet(keys) : [];
  const saved = await AsyncStorage.getItem('settings');
  return {
    solves: rows.map(([, v]) => JSON.parse(v!) as Solve).sort((a, b) => a.date - b.date),
    settings: { ...DEFAULTS, ...(saved ? JSON.parse(saved) : null) },
  };
}

export const saveSolves = (solves: Solve[]) => AsyncStorage.multiSet(solves.map(row));
export const removeSolve = (id: string) => AsyncStorage.removeItem(PREFIX + id);
export const saveSettings = (s: Settings) => AsyncStorage.setItem('settings', JSON.stringify(s));
