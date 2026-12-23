import JSZip from 'jszip';
import type {GeneratedSwiftFile} from '../generators/swiftProject';
import type {EdgeControlConfig} from '../types/config';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadSwiftProjectZip(files: GeneratedSwiftFile[], config: EdgeControlConfig) {
  const zip = new JSZip();
  const root = zip.folder('EdgeControl');
  if (!root) return;

  for (const file of files) {
    root.file(file.path, file.code);
  }
  root.file('edgecontrol-config.json', JSON.stringify(config, null, 2));

  const blob = await zip.generateAsync({type: 'blob'});
  triggerDownload(blob, 'EdgeControl-macOS-Swift.zip');
}

export function downloadSingleFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], {type: mime});
  triggerDownload(blob, filename);
}

export function downloadConfigJson(config: EdgeControlConfig) {
  downloadSingleFile(
    'edgecontrol-config.json',
    JSON.stringify(config, null, 2),
    'application/json;charset=utf-8'
  );
}
