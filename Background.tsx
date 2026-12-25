import { File, Paths } from 'expo-file-system';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect } from 'react';
import { AppState, Image, StyleSheet, View } from 'react-native';
import { useTheme } from './ui';

export type BackgroundFile = { uri: string; video: boolean };

/** Lets the user choose a photo or video and copies it into the app, so it keeps working if the original is moved. */
export async function pickBackground(): Promise<BackgroundFile | null> {
  const pick = await File.pickFileAsync({ mimeTypes: ['image/*', 'video/*'] });
  if (pick.canceled) return null;
  const type = pick.result.type ?? '';
  if (!/^(image|video)\//.test(type)) throw new Error('that file is not a photo or video');
  const copy = new File(Paths.document, `background-${Date.now()}`);
  try {
    await pick.result.copy(copy);
  } catch (e) {
    deleteBackground(copy.uri); // half a copy
    throw e;
  }
  return { uri: copy.uri, video: type.startsWith('video/') };
}

export function deleteBackground(uri: string) {
  try {
    new File(uri).delete();
  } catch {
    // Already gone
  }
}

export function Background({ file, dim, onError }: { file: BackgroundFile; dim: number; onError: () => void }) {
  const C = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]} testID="background">
      {file.video ? (
        <Video key={file.uri} uri={file.uri} onError={onError} />
      ) : (
        // "resize" shrinks big camera photos while loading, which Android needs to show them at all
        <Image source={{ uri: file.uri }} resizeMode="cover" resizeMethod="resize" onError={onError} style={{ width: '100%', height: '100%' }} />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: C.bg, opacity: dim }]} />
    </View>
  );
}

function Video({ uri, onError }: { uri: string; onError: () => void }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.audioMixingMode = 'mixWithOthers'; // do not stop the user's music
    p.keepScreenOnWhilePlaying = false; // the phone may still go to sleep between solves
    p.play();
  });
  useEffect(() => {
    const status = player.addListener('statusChange', (e) => { if (e.status === 'error') onError(); });
    const app = AppState.addEventListener('change', (state) => { if (state === 'active') player.play(); });
    return () => { status.remove(); app.remove(); };
  }, [player]);
  return <VideoView player={player} nativeControls={false} contentFit="cover" surfaceType="textureView" style={{ width: '100%', height: '100%' }} />;
}
