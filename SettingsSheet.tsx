import { Directory, File } from 'expo-file-system';
import { useRef, useState, type ReactNode } from 'react';
import { Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INKS } from './Clock';
import { deleteBackground, pickBackground } from './Background';
import { parseBackup, type Solve } from './core';
import type { Settings } from './store';
import { Button, Label, THEMES, themed, useTheme, type ThemeName } from './ui';

type Props = {
  open: boolean;
  onClose: () => void;
  solves: Solve[];
  settings: Settings;
  onChange: (s: Settings) => void;
  onImport: (s: Solve[]) => Promise<number>;
};
const DIMS = [['Light', 0.25], ['Medium', 0.5], ['Strong', 0.75]] as const;

export function SettingsSheet({ open, onClose, solves, settings, onChange, onImport }: Props) {
  const C = useTheme();
  const s = styles(C);
  const insets = useSafeAreaInsets();
  const [message, setMessage] = useState('');
  const [bgMessage, setBgMessage] = useState('');
  const [copying, setCopying] = useState(false);
  const latest = useRef(settings); // settings can change while a big video is being copied
  latest.current = settings;
  const close = useRef(onClose);
  close.current = onClose;
  // Pull the top of the sheet down to close it.
  const pull = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 8,
    onPanResponderRelease: (_, g) => { if (g.dy > 50) close.current(); },
  })).current;

  const chooseBackground = async () => {
    if (copying) return;
    setCopying(true);
    setBgMessage('Copying…');
    try {
      const next = await pickBackground();
      if (next) {
        const old = latest.current.background;
        onChange({ ...latest.current, background: next });
        if (old) deleteBackground(old.uri);
      }
      setBgMessage('');
    } catch (e) {
      setBgMessage(`Background not changed: ${(e as Error).message}`);
    }
    setCopying(false);
  };
  const removeBackground = () => {
    const old = settings.background!;
    onChange({ ...settings, background: null });
    deleteBackground(old.uri);
  };

  const backup = async () => {
    let dir: Directory;
    try {
      dir = await Directory.pickDirectoryAsync();
    } catch {
      return setMessage('No folder chosen, so no backup was made.');
    }
    try {
      const file = dir.createFile(`cube-timer-${Date.now()}.json`, 'application/json');
      await file.write(JSON.stringify({ version: 1, solves }));
      setMessage(`Saved ${solves.length} solves to ${file.name}`);
    } catch (e) {
      setMessage(`Backup failed: ${(e as Error).message}`);
    }
  };
  const restore = async () => {
    try {
      const pick = await File.pickFileAsync();
      if (pick.canceled) return;
      const added = await onImport(parseBackup(await pick.result.text()));
      setMessage(`Added ${added} solves. Solves you already had were left alone.`);
    } catch (e) {
      setMessage(`Nothing was restored: ${e instanceof SyntaxError ? 'that file is not a Cube Timer backup' : (e as Error).message}`);
    }
  };

  const section = (title: string, body: ReactNode) => (
    <View style={s.section}>
      <Label>{title}</Label>
      {body}
    </View>
  );
  const choices = (buttons: ReactNode) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{buttons}</View>;

  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent navigationBarTranslucent>
      <View style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close settings" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={s.sheet}>
          <View style={s.top} {...pull.panHandlers}>
            <View style={s.grabber} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text accessibilityRole="header" style={{ color: C.text, fontSize: 18, fontWeight: '800', letterSpacing: 1.6 }}>SETTINGS</Text>
              <Button label="DONE" onPress={onClose} />
            </View>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 16 + insets.bottom, gap: 14 }}>
            {section('TIMER', ([['inspection', '15-second inspection', 'Adds +2 after 15 seconds and DNF after 17'], ['hideTime', 'Hide time while solving', 'The time shows when you stop'], ['fill', 'Fill the screen while holding', 'Turn this off if the flash of colour is too bright']] as const).map(([k, title, sub]) => (
              <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: C.text, fontSize: 16 }}>{title}</Text>
                  <Text style={{ color: C.dim }}>{sub}</Text>
                </View>
                <Switch accessibilityLabel={title} value={settings[k]} onValueChange={(v) => onChange({ ...settings, [k]: v })} trackColor={{ true: C.accent, false: C.line }} thumbColor="#f8fafc" />
              </View>
            )))}
            {section('BACKGROUND', (
              <>
                <Text style={{ color: C.dim }}>Put your own photo or video behind the timer. Videos loop without sound.</Text>
                <Button label={settings.background ? 'Change photo or video' : 'Add a photo or video'} onPress={chooseBackground} />
                {settings.background && (
                  <>
                    <Text style={{ color: C.text, fontSize: 16 }}>Dim the background</Text>
                    {choices(DIMS.map(([name, v]) => <Button key={name} label={name} on={settings.dim === v} onPress={() => onChange({ ...settings, dim: v })} />))}
                    <Button label="Remove background" color={C.red} onPress={removeBackground} />
                  </>
                )}
                {!!bgMessage && <Text accessibilityLiveRegion="polite" style={{ color: C.text }}>{bgMessage}</Text>}
              </>
            ))}
            {section('SCREEN ROTATION', (
              <>
                {choices((['Auto', 'Portrait', 'Landscape'] as const).map((r) => <Button key={r} label={r} on={settings.rotation === r} onPress={() => onChange({ ...settings, rotation: r })} />))}
                <Text style={{ color: C.dim }}>Auto turns with your phone when its auto-rotate is on.</Text>
              </>
            ))}
            {section('CLOCK COLOUR', choices(INKS.map((i) => <Button key={i} label={i} on={settings.ink === i} onPress={() => onChange({ ...settings, ink: i })} />)))}
            {section('THEME', choices((Object.keys(THEMES) as ThemeName[]).map((t) => (
              <Button key={t} label={t} on={THEMES[t] === C} onPress={() => onChange({ ...settings, theme: t })} />
            ))))}
            {section('BACKUP', (
              <>
                <Text style={{ color: C.dim }}>Solves and practice times are kept only on this phone. Save a backup before you uninstall the app or change phones.</Text>
                <Button label="Save a backup file" onPress={backup} />
                <Button label="Restore from a file" onPress={restore} />
                {!!message && <Text accessibilityLiveRegion="polite" style={{ color: C.text }}>{message}</Text>}
              </>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed((C) => StyleSheet.create({
  sheet: { width: '100%', maxWidth: 640, maxHeight: '86%', alignSelf: 'center', backgroundColor: C.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderBottomWidth: 0, borderColor: C.line },
  top: { padding: 16, paddingTop: 10, gap: 10 },
  grabber: { width: 44, height: 5, borderRadius: 3, alignSelf: 'center', backgroundColor: C.line },
  section: { backgroundColor: C.card, borderRadius: 22, padding: 16, gap: 12 },
}));
