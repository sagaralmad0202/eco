import { Platform } from 'react-native';

export type ExportDelivery = 'saved' | 'shared' | 'downloaded' | 'cancelled';

const JSON_MIME_TYPE = 'application/json';

/**
 * Hands the customer their data file: Android asks for a folder and saves it,
 * iOS opens the share sheet (Save to Files, Mail…), the web downloads it. The
 * temporary copy is always removed.
 */
export async function saveDataExport(data: unknown): Promise<ExportDelivery> {
  const json = JSON.stringify(data, null, 2);
  const filename = `eco-my-data-${new Date().toISOString().slice(0, 10)}`;

  if (Platform.OS === 'web') {
    const web = globalThis as any;
    const url = web.URL.createObjectURL(new web.Blob([json], { type: JSON_MIME_TYPE }));
    const link = web.document.createElement('a');
    link.href = url;
    link.download = `${filename}.json`;
    link.click();
    web.URL.revokeObjectURL(url);
    return 'downloaded';
  }

  const FS = await import('expo-file-system/legacy');
  if (!FS.cacheDirectory) throw new Error('Saving files is unavailable on this device.');
  const uri = `${FS.cacheDirectory}${filename}.json`;
  await FS.writeAsStringAsync(uri, json);

  try {
    if (Platform.OS === 'android') {
      const storage = FS.StorageAccessFramework;
      const folder = await storage.requestDirectoryPermissionsAsync();
      if (!folder.granted) return 'cancelled';
      const target = await storage.createFileAsync(folder.directoryUri, filename, JSON_MIME_TYPE);
      await storage.writeAsStringAsync(target, json);
      return 'saved';
    }

    const Sharing = await import('expo-sharing');
    if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is unavailable on this device.');
    await Sharing.shareAsync(uri, { mimeType: JSON_MIME_TYPE, UTI: 'public.json' });
    return 'shared';
  } finally {
    await FS.deleteAsync(uri, { idempotent: true }).catch(() => {});
  }
}
