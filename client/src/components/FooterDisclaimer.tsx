import React from 'react';
import { ShieldCheck, Scale } from 'lucide-react';

export const FooterDisclaimer: React.FC = () => (
  <footer className="mt-10 border-t border-slate-800/80 bg-obsidian-950/70 px-4 py-6 text-xs text-slate-400">
    <div className="mx-auto flex max-w-7xl flex-col gap-3 md:flex-row md:items-center md:justify-between">
      <div className="flex items-start gap-2.5 max-w-3xl">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
        <div className="space-y-1">
          <p>
            <strong className="text-slate-200">Aviso Legal (Fan Content Policy):</strong> Este material
            não é oficial e não é endossado pela Supercell. Para mais informações, consulte a{' '}
            <a
              href="https://supercell.com/en/fan-content-policy/"
              target="_blank"
              rel="noreferrer"
              className="text-amber-400 underline hover:text-amber-300"
            >
              Política de Conteúdo de Fãs da Supercell
            </a>
            .
          </p>
          <p className="text-[11px] text-slate-500">
            This material is unofficial and is not endorsed by Supercell. For more information see
            Supercell&apos;s Fan Content Policy:{' '}
            <a
              href="https://www.supercell.com/fan-content-policy"
              target="_blank"
              rel="noreferrer"
              className="underline hover:text-slate-300"
            >
              www.supercell.com/fan-content-policy
            </a>
            .
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0 text-slate-300">
        <Scale className="h-4 w-4 text-fuchsia-400" />
        <span>Código-fonte sob licença GNU GPLv3</span>
      </div>
    </div>
  </footer>
);
