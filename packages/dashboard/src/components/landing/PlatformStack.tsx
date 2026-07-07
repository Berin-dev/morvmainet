import { ArrowUpRight } from 'lucide-react';
import { PLATFORM_LAYERS, PLATFORM_MODULES, type PlatformLayerId } from '@/lib/landing-data';

const LAYER_ORDER: PlatformLayerId[] = ['guard', 'commerce', 'compliance', 'trust'];

const GITHUB = 'https://github.com/Morv-Labs/morv';

export function PlatformStack() {
  return (
    <div className="space-y-12">
      {LAYER_ORDER.map((layerId) => {
        const layer = PLATFORM_LAYERS[layerId];
        const modules = PLATFORM_MODULES.filter((m) => m.layer === layerId);
        return (
          <div key={layerId}>
            <div className="mb-4 flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-[#222] pb-3">
              <h3 className="font-sans text-sm font-bold uppercase tracking-wide text-white">{layer.title}</h3>
              <p className="font-mono text-[11px] text-[#666]">{layer.subtitle}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {modules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <div key={mod.label} className="morv-card p-4">
                    <div className="mb-2 flex items-center gap-2 font-mono text-xs font-bold uppercase text-white">
                      <Icon className="h-4 w-4 shrink-0 text-[var(--morv-accent)]" strokeWidth={1.75} />
                      {mod.label}
                    </div>
                    <p className="text-[12px] leading-relaxed text-[#888]">{mod.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      <a
        href={GITHUB}
        target="_blank"
        rel="noopener noreferrer"
        className="morv-btn-ghost inline-flex px-6 py-3"
      >
        SDK on GitHub
        <ArrowUpRight className="h-4 w-4" />
      </a>
    </div>
  );
}
