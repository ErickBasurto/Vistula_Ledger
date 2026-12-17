import { ScrollText } from 'lucide-react';

import { useLedgerStore } from '../../store/useLedgerStore';

export function FooterBar() {
  const openChangelog = useLedgerStore((s) => s.openChangelog);

  return (
    <footer className="mt-auto shrink-0 border-t border-[#b6a78d]/15 bg-[#0d0c0b]/95 px-4 py-2.5 text-center">
      <button
        type="button"
        onClick={openChangelog}
        title="Abrir registro de cambios y notas de versión"
        className="inline-flex items-center gap-1.5 rounded-sm border border-transparent px-2.5 py-1 font-mono text-[11px] tracking-wide text-[#b6a78d]/80 transition hover:border-[#c99348]/40 hover:bg-[#151311] hover:text-[#c99348]"
      >
        <ScrollText className="h-3.5 w-3.5 shrink-0 text-[#c99348]/80" />
        <span>Vistula Ledger · v{__APP_VERSION__}</span>
      </button>
    </footer>
  );
}
