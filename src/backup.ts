import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { exportAllDataToJson } from './db';
import {
  parseAndValidateBackup,
  toDateString,
  type BackupSummary,
  type StackzBackupPayload,
} from './domain';

export type PickBackupResult =
  | { status: 'canceled' }
  | { status: 'error'; error: string }
  | { status: 'ready'; payload: StackzBackupPayload; summary: BackupSummary; fileName: string };

export async function exportBackupFile(): Promise<{ fileName: string }> {
  if (Platform.OS === 'web') {
    throw new Error('File backup export is only supported on iOS and Android devices.');
  }

  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error('Sharing is not available on this device.');
  }

  const { json } = await exportAllDataToJson();
  const fileName = `stackz-backup-${toDateString()}.json`;
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(json);

  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/json',
    dialogTitle: 'Export STACKZ Backup',
    UTI: 'public.json',
  });

  return { fileName };
}

export async function pickAndParseBackupFile(): Promise<PickBackupResult> {
  if (Platform.OS === 'web') {
    return {
      status: 'error',
      error: 'File restore is only supported on iOS and Android devices.',
    };
  }

  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return { status: 'canceled' };
  }

  const asset = result.assets[0];
  let rawText: string;
  try {
    const pickedFile = new File(asset.uri);
    rawText = await pickedFile.text();
  } catch {
    return {
      status: 'error',
      error: 'Could not read the selected file.',
    };
  }

  const parsed = parseAndValidateBackup(rawText);
  if (!parsed.ok) {
    return { status: 'error', error: parsed.error };
  }

  return {
    status: 'ready',
    payload: parsed.payload,
    summary: parsed.summary,
    fileName: asset.name ?? 'backup.json',
  };
}
