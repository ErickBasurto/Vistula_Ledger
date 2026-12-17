import { useEffect, useMemo, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { BookMarked, Calendar, ScrollText, X } from 'lucide-react';

import { cn } from '../../lib/cn';
import { useLedgerStore } from '../../store/useLedgerStore';

interface ChangelogSubsection {
  title: string;
  items: string[];
}

interface ChangelogRelease {
  version: string;
  date: string | null;
  subsections: ChangelogSubsection[];
  notes: string[];
}

function parseChangelogMarkdown(markdown: string): ChangelogRelease[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const releases: ChangelogRelease[] = [];

  let currentRelease: ChangelogRelease | null = null;
  let currentSubsection: ChangelogSubsection | null = null;

  const ensureDefaultSubsection = (release: ChangelogRelease): ChangelogSubsection => {
    if (currentSubsection) {
      return currentSubsection;
    }
    const fallbackSub: ChangelogSubsection = { title: 'Cambios', items: [] };
    release.subsections.push(fallbackSub);
    currentSubsection = fallbackSub;
    return fallbackSub;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('# ')) {
      continue;
    }

    if (line.startsWith('## ')) {
      const heading = line.slice(3).trim();
      const bracketMatch = heading.match(/^\[?v?([^\]]+)\]?(?:\s*[-–—]\s*(.+))?$/);
      const version = bracketMatch ? bracketMatch[1].trim() : heading;
      const date = bracketMatch?.[2]?.trim() || null;

      currentRelease = {
        version,
        date,
        subsections: [],
        notes: [],
      };
      currentSubsection = null;
      releases.push(currentRelease);
      continue;
    }

    if (!currentRelease) {
      continue;
    }

    if (line.startsWith('### ')) {
      currentSubsection = {
        title: line.slice(4).trim(),
        items: [],
      };
      currentRelease.subsections.push(currentSubsection);
      continue;
    }

    if (line.startsWith('- ') || line.startsWith('* ')) {
      const bulletText = line.slice(2).trim();
      if (bulletText) {
        ensureDefaultSubsection(currentRelease).items.push(bulletText);
      }
      continue;
    }

    if (currentSubsection && currentSubsection.items.length > 0) {
      const lastIndex = currentSubsection.items.length - 1;
      currentSubsection.items[lastIndex] = `${currentSubsection.items[lastIndex]} ${line}`;
    } else {
      currentRelease.notes.push(line);
    }
  }

  return releases;
}

function renderInlineMarkdown(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-[#f3e7d1]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={index}
          className="rounded-sm border border-[#b6a78d]/20 bg-[#0d0c0b] px-1 py-0.5 font-mono text-[11px] text-[#c99348]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

export function ChangelogModal() {
  const changelogOpen = useLedgerStore((s) => s.changelogOpen);
  const closeChangelog = useLedgerStore((s) => s.closeChangelog);

  const releases = useMemo(() => parseChangelogMarkdown(__APP_CHANGELOG_MD__), []);

  useEffect(() => {
    if (!changelogOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeChangelog();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [changelogOpen, closeChangelog]);

  return (
    <AnimatePresence>
      {changelogOpen && (
        <motion.div
          key="changelog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <button
            type="button"
            aria-label="Cerrar registro de cambios"
            onClick={closeChangelog}
            className="absolute inset-0 h-full w-full cursor-default bg-black/75 backdrop-blur-sm"
          />

          <motion.div
            key="changelog-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="changelog-modal-title"
            initial={{ opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 10 }}
            transition={{ duration: 0.18, ease: 'easeOut' }}
            className="archival-modal relative z-10 flex max-h-[min(82vh,700px)] w-full max-w-2xl flex-col overflow-hidden rounded-sm shadow-[0_28px_72px_rgba(0,0,0,0.92)]"
          >
            {/* Cabecera archivística */}
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#b6a78d]/20 bg-[#161310] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[#c99348]/45 bg-[#1c1916] text-[#c99348]">
                  <ScrollText className="h-4.5 w-4.5" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="changelog-modal-title"
                      className="font-serif text-2xl font-bold tracking-tight text-[#f0e5d1]"
                    >
                      Registro de Versiones
                    </h2>
                    <span className="rounded-sm border border-[#c99348]/55 bg-[#c99348]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#e7be7e]">
                      v{__APP_VERSION__}
                    </span>
                  </div>
                  <p className="text-xs text-[#b6a78d]">
                    Historial archivístico de mejoras y cambios en Vistula Ledger
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeChangelog}
                aria-label="Cerrar registro de cambios"
                title="Cerrar (Esc)"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-[#b6a78d]/25 bg-[#1c1916] text-[#b6a78d] transition hover:border-[#c99348]/60 hover:text-[#e7dcc6]"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {/* Cuerpo scrollable */}
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
              {releases.length === 0 ? (
                <div className="archival-card rounded-sm p-5 text-center">
                  <BookMarked className="mx-auto h-6 w-6 text-[#c99348]/80" />
                  <p className="mt-2 font-serif text-lg font-semibold text-[#e7dcc6]">
                    Vistula Ledger · v{__APP_VERSION__}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#b6a78d]">
                    Edición estable del simulador narrativo multi-agente con Ollama local.
                  </p>
                </div>
              ) : (
                releases.map((release) => {
                  const isCurrent = release.version === __APP_VERSION__;
                  return (
                    <section
                      key={`${release.version}-${release.date ?? 'undated'}`}
                      className={cn(
                        'archival-card rounded-sm p-4 sm:p-5',
                        isCurrent && 'border-[#c99348]/45 bg-[#1a1612]/95',
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#b6a78d]/15 pb-3">
                        <div className="flex items-center gap-2">
                          <span className="font-serif text-xl font-bold text-[#e7dcc6]">
                            v{release.version}
                          </span>
                          {isCurrent && (
                            <span className="rounded-sm border border-[#c99348]/50 bg-[#c99348]/15 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#e7be7e]">
                              Versión actual
                            </span>
                          )}
                        </div>

                        {release.date && (
                          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#b6a78d]">
                            <Calendar className="h-3 w-3 text-[#c99348]/80" />
                            <span>{release.date}</span>
                          </span>
                        )}
                      </div>

                      {release.notes.length > 0 && (
                        <div className="mt-3 space-y-1.5 text-xs leading-relaxed text-[#d4c7af]">
                          {release.notes.map((note, idx) => (
                            <p key={idx}>{renderInlineMarkdown(note)}</p>
                          ))}
                        </div>
                      )}

                      <div className="mt-3.5 space-y-3.5">
                        {release.subsections.map((sub) => (
                          <div key={sub.title}>
                            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[#c99348]">
                              {sub.title}
                            </h3>
                            <ul className="mt-2 space-y-1.5">
                              {sub.items.map((item, idx) => (
                                <li
                                  key={idx}
                                  className="flex items-start gap-2 text-xs leading-relaxed text-[#e7dcc6]/90"
                                >
                                  <span
                                    aria-hidden="true"
                                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c99348]/75"
                                  />
                                  <span>{renderInlineMarkdown(item)}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </div>
                    </section>
                  );
                })
              )}
            </div>

            {/* Pie del modal */}
            <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[#b6a78d]/15 bg-[#14110f] px-5 py-3">
              <span className="font-mono text-[11px] text-[#b6a78d]/80">
                Vistula Ledger · v{__APP_VERSION__}
              </span>
              <button
                type="button"
                onClick={closeChangelog}
                className="rounded-sm border border-[#c99348]/50 bg-[#1c1916] px-3.5 py-1.5 text-xs font-medium text-[#e7dcc6] transition hover:border-[#c99348] hover:text-[#c99348]"
              >
                Cerrar
              </button>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
