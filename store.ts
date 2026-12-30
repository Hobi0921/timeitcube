import AsyncStorage from '@react-native-async-storage/async-storage';
import type { BackgroundFile } from './Background';
import type { Cross } from './solver';
import type { Ink } from './Clock';
import type { Solve } from './core';
import type { ThemeName } from './ui';

export type Settings = {
  inspection: boolean;
  hideTime: boolean;
  theme: ThemeName;
  cases: string[]; // chosen to practise
  short: boolean; // only F2L algorithms of 8 moves or less
  stuck: 'All cases' | 'Corner' | 'Edge' | 'Both'; // which advanced F2L cases
  rotation: 'Auto' | 'Portrait' | 'Landscape';
  background: BackgroundFile | null;
  dim: number; // how much the theme colour covers the background, 0 to 1
  recent: boolean; // show the list of recent solves
  ink: Ink; // colour of the clock and scramble
  cross: Cross; // cross colour for CFOP practice
  fill: boolean; // fill the screen with colour while holding
};
export const DEFAULTS: Settings = {
  inspection: false, hideTime: false, theme: 'Dark', cases: [], short: false, stuck: 'All cases', rotation: 'Auto', background: null, dim: 0.5, recent: false,
  ink: 'Rainbow', cross: 'White', fill: true,
};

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
