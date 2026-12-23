import {useMemo, useState} from 'react';
import {Check, Copy, Download, FileCode2, FolderArchive} from 'lucide-react';
import {generateSwiftProject} from '../generators/swiftProject';
import type {EdgeControlConfig} from '../types/config';
import {downloadSingleFile, downloadSwiftProjectZip} from '../utils/exportZip';

interface SwiftExportPanelProps {
  config: EdgeControlConfig;
}

export function SwiftExportPanel({config}: SwiftExportPanelProps) {
  const files = useMemo(() => generateSwiftProject(config), [config]);
  const [selectedPath, setSelectedPath] = useState(files[1]?.path ?? files[0].path);
  const [copied, setCopied] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const activeFile = files.find((f) => f.path === selectedPath) ?? files[0];

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API nicht verfügbar
    }
  };

  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      await downloadSwiftProjectZip(files, config);
    } catch (err) {
      console.error('Export fehlgeschlagen:', err);
    } finally {
      setDownloadingZip(false);
    }
  };

  return (
    <section id="swift-export" className="scroll-mt-24 space-y-6">
      {/* Ruhiger Kopfbereich */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h2 className="font-display text-[26px] sm:text-[30px] font-semibold tracking-tight text-[var(--text-primary)] [text-wrap:balance]">
            Nativer Swift-Code, direkt auf deine Werte abgestimmt
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[var(--text-secondary)]">
            Jede Änderung im Konfigurator fließt live in <span className="font-mono text-[13px]">Configuration.swift</span> und <span className="font-mono text-[13px]">Info.plist</span> ein. Keine Electron-Engine, keine Fremd-Abhängigkeiten — typischer Hintergrundverbrauch ca. 18–35 MB RAM auf Apple Silicon.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadZip}
          disabled={downloadingZip}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap"
        >
          <FolderArchive className="h-4 w-4" />
          {downloadingZip ? 'Erstelle ZIP…' : 'Swift-Projekt laden (.zip)'}
        </button>
      </div>

      {/* Ein-Ebenen-Code-Inspector */}
      <div className="mac-surface grid overflow-hidden rounded-[22px] lg:grid-cols-[270px_1fr]">
        {/* Modul-Liste */}
        <aside className="border-b border-[var(--border-hairline)] p-3 lg:border-b-0 lg:border-r">
          <p className="px-2.5 pb-2 pt-1 text-[12px] font-medium text-[var(--text-muted)]">
            Projektmodule ({files.length})
          </p>
          <div className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {files.map((file) => {
              const active = file.path === activeFile.path;
              const shortName = file.path.split('/').pop() ?? file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => {
                    setSelectedPath(file.path);
                    setCopied(false);
                  }}
                  className={`flex items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors whitespace-nowrap lg:whitespace-normal shrink-0 ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-black/[0.04] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <FileCode2
                    className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                      active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                    }`}
                  />
                  <div className="min-w-0">
                    <p className="truncate font-mono text-[12px] font-medium">{shortName}</p>
                    <p className="hidden truncate text-[11px] text-[var(--text-muted)] lg:block">
                      {file.title}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Code-Ansicht */}
        <div className="flex min-w-0 flex-col">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="truncate font-mono text-[12px] font-medium text-[var(--text-primary)]">
                {activeFile.path}
              </p>
              <p className="truncate text-[12px] text-[var(--text-muted)]">{activeFile.summary}</p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Kopiert' : 'Kopieren'}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadSingleFile(activeFile.path.split('/').pop() ?? 'file.swift', activeFile.code)
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-[12px] font-medium text-[var(--text-primary)] transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Datei
              </button>
            </div>
          </div>

          <div className="max-h-[460px] overflow-auto bg-[#0f131a] p-4 sm:p-5 text-slate-200">
            <pre className="font-mono text-[12px] leading-[1.65] whitespace-pre">
              <code>{activeFile.code}</code>
            </pre>
          </div>
        </div>
      </div>

      {/* Kompakte 3-Schritt-Einrichtung für MacBook Air M5 */}
      <div className="grid gap-6 pt-2 md:grid-cols-3">
        <div className="border-t border-[var(--border-hairline)] pt-4">
          <p className="font-mono text-[12px] text-[var(--text-muted)]">01</p>
          <h3 className="mt-1 text-[15px] font-semibold text-[var(--text-primary)]">
            Lokal für Apple Silicon bauen
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            ZIP entpacken, im Terminal in den Ordner wechseln und <span className="font-mono text-[12px]">./build.sh</span> ausführen. Es wird nur Xcode Command Line Tools benötigt — kein kostenpflichtiges Developer-Konto.
          </p>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-4">
          <p className="font-mono text-[12px] text-[var(--text-muted)]">02</p>
          <h3 className="mt-1 text-[15px] font-semibold text-[var(--text-primary)]">
            Berechtigungen freigeben
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            Einmalig unter Systemeinstellungen → Datenschutz &amp; Sicherheit die Einträge <span className="font-medium text-[var(--text-primary)]">Bedienungshilfen</span> und <span className="font-medium text-[var(--text-primary)]">Eingabeüberwachung</span> erlauben.
          </p>
        </div>

        <div className="border-t border-[var(--border-hairline)] pt-4">
          <p className="font-mono text-[12px] text-[var(--text-muted)]">03</p>
          <h3 className="mt-1 text-[15px] font-semibold text-[var(--text-primary)]">
            Modular erweitern
          </h3>
          <p className="mt-1.5 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            Die Hardware-Abfrage steckt allein in <span className="font-mono text-[12px]">TrackpadInputEngine.swift</span>. Neue Aktionen und Zonen dockst du sauber über <span className="font-mono text-[12px]">ActionExecutable</span> an.
          </p>
        </div>
      </div>
    </section>
  );
}
