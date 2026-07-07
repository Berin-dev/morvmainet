import Link from 'next/link';
import { MorvNav, MorvFooter } from '@/components/MorvNav';
import { ProjectScrollBelt } from '@/components/landing/ProjectScrollBelt';
import { AgentFlowDiagram } from '@/components/landing/AgentFlowDiagram';
import { HeroTerminal } from '@/components/landing/HeroTerminal';
import { WorkflowGrid } from '@/components/landing/WorkflowGrid';
import { LandingSection } from '@/components/landing/LandingSection';
import { MorvTokenBar } from '@/components/MorvTokenBar';
import { PlatformStack } from '@/components/landing/PlatformStack';

export default function HomePage() {
  return (
    <div className="flex min-h-dvh flex-col overflow-x-hidden bg-morv-bg text-white">
      <MorvNav />

      <div className="flex-1">
      <section className="relative overflow-x-hidden border-b border-[#222] px-5 pb-12 pt-[72px] md:px-12 lg:pb-16">
        <div className="pointer-events-none absolute left-1/2 top-[20%] h-[320px] w-[480px] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(255,176,32,0.07)_0%,transparent_70%)]" />
        <div className="relative mx-auto grid max-w-[1200px] items-start gap-10 lg:grid-cols-2 lg:gap-14">
          <div className="lg:pt-4">
            <p className="mb-5 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--morv-accent)]">
              Production agent infrastructure on Base
            </p>
            <h1 className="font-sans text-[clamp(32px,5vw,56px)] font-black uppercase leading-[1.02] tracking-tight text-white">
              Code agents
              <br />
              that move money.
            </h1>
            <p className="mt-5 max-w-md font-mono text-sm leading-relaxed text-[#888]">
              One Morv Agent chat on Base — intent routing, parallel free tools, and onchain execution via Base MCP
              plugins. Swap, mint, pay x402 APIs, and deploy tokens under AgentGuard; onchain writes need your approval
              in Agent Wallet.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="morv-btn-fill px-7 py-3">
                Launch console
              </Link>
              <Link href="/mcp" className="morv-btn-ghost px-6 py-3">
                MCP Hub
              </Link>
              <Link href="/agents" className="morv-btn-ghost px-6 py-3">
                Morv Agent
              </Link>
              <Link href="/b20" className="morv-btn-ghost px-6 py-3">
                B20 terminal
              </Link>
            </div>
            <p className="mt-4 font-mono text-[11px] text-[#666]">
              Free platform access · SDK + CLI · onchain via Agent Wallet
            </p>
          </div>
          <div className="w-full min-w-0 lg:justify-self-end">
            <MorvTokenBar />
            <div className="mt-3">
              <HeroTerminal />
            </div>
          </div>
        </div>
        <div className="relative mx-auto max-w-[1200px]">
          <ProjectScrollBelt />
        </div>
      </section>

      <LandingSection
        id="how-it-works"
        className="mx-auto max-w-[1200px] px-5 py-14 md:px-12"
      >
        <p className="morv-section-tag">How it works</p>
        <h2 className="mb-3 font-sans text-[clamp(26px,3.5vw,40px)] font-black uppercase tracking-tight text-white">
          Three lines.
          <br />
          Agent live.
        </h2>
        <p className="max-w-[480px] font-mono text-sm text-[#888]">
          Wallet, payments, guards, tool calls — Morv handles infra. You write the logic.
        </p>

        <div className="mt-10 grid gap-px border border-[#222] bg-[#222] md:grid-cols-3">
          {[
            {
              num: '01 — INSTALL',
              title: 'Add Morv',
              desc: 'One package — AgentGuard, MCP gateway, x402 on Base.',
              code: (
                <>
                  <span className="text-[var(--morv-accent)]">$</span> npm i @morv-labs/morv
                  <br />
                  <span className="text-[var(--morv-accent)]">$</span> npx morv init
                </>
              ),
            },
            {
              num: '02 — CONFIGURE',
              title: 'Policy + credentials',
              desc: 'Spend limits enforced on every path. Model keys optional — stay in your env.',
              code: (
                <>
                  policy: {'{'}
                  <br />
                  &nbsp;&nbsp;dailyLimitUsd: <span className="text-white">50</span>,
                  <br />
                  &nbsp;&nbsp;perTxLimitUsd: <span className="text-white">5</span>,
                  <br />
                  &nbsp;&nbsp;autoPause: <span className="text-[var(--morv-accent)]">true</span>
                  <br />
                  {'}'}
                  <br />
                  <span className="text-[#555]"># GROQ_API_KEY / OPENAI_API_KEY — optional, local</span>
                </>
              ),
            },
            {
              num: '03 — SHIP',
              title: 'agent.run()',
              desc: 'Tools, payments, onchain — pauses at limits.',
              code: (
                <>
                  <span className="text-[var(--morv-accent)]">await</span> agent.run(
                  <br />
                  &nbsp;&quot;Scan Base yield&quot;
                  <br />
                  )
                </>
              ),
            },
          ].map((s) => (
            <div key={s.num} className="bg-[#0d0d0d] p-6">
              <p className="mb-3 font-mono text-[10px] tracking-[0.14em] text-[#666]">{s.num}</p>
              <p className="mb-2 font-sans text-lg font-bold uppercase text-white">{s.title}</p>
              <p className="text-sm text-[#888]">{s.desc}</p>
              <pre className="mt-4 overflow-x-auto border border-[#222] bg-black p-3 font-mono text-xs text-[#ccc]">
                {s.code}
              </pre>
            </div>
          ))}
        </div>
      </LandingSection>

      <LandingSection
        id="runtime-flow"
        className="border-t border-[#222] bg-[#050505] px-5 py-14 md:px-12 scroll-mt-20"
      >
        <div className="mx-auto max-w-[1200px]">
          <p className="morv-section-tag">Runtime</p>
          <h2 className="mb-3 font-sans text-[clamp(26px,3.5vw,40px)] font-black uppercase tracking-tight text-white">
            Request to chain.
            <br />
            One orchestrator.
          </h2>
          <p className="max-w-[560px] font-mono text-sm text-[#888]">
            Every message hits intent routing first — plugin flows go through Base MCP and Agent Wallet approval;
            paid APIs settle x402 after AgentGuard; reads and chat skip onchain writes.
          </p>
          <div className="mt-8">
            <AgentFlowDiagram />
          </div>
        </div>
      </LandingSection>

      <LandingSection
        id="workflows"
        className="border-t border-[#222] bg-[#080808] px-5 py-14 md:px-12 scroll-mt-20"
      >
        <div className="mx-auto max-w-[1200px]">
          <p className="morv-section-tag">Workflows</p>
          <h2 className="mb-3 font-sans text-[clamp(26px,3.5vw,40px)] font-black uppercase text-white">
            What you can run today
          </h2>
          <p className="max-w-[520px] font-mono text-sm text-[#888]">
            Chat on Morv Agent — free agents run immediately in parallel. Paid APIs, remote tools, and scraper only
            charge when you confirm Run.
          </p>
          <WorkflowGrid />
        </div>
      </LandingSection>

      <LandingSection
        id="agents"
        className="border-t border-[#222] bg-[#080808] px-5 py-14 md:px-12 scroll-mt-20"
      >
        <div className="mx-auto max-w-[1200px]">
          <p className="morv-section-tag">Morv Agent</p>
          <h2 className="mb-3 font-sans text-[clamp(26px,3.5vw,40px)] font-black uppercase text-white">
            One gate.
            <br />
            You chat — I orchestrate.
          </h2>
          <p className="mb-8 max-w-[560px] font-mono text-sm text-[#888]">
            Integrity Guard, Collective Memory, registry search, paid APIs, and remote tools — one conversation. Free
            agents run in parallel automatically; paid options ask for Run confirmation first.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="morv-card p-6">
              <p className="font-mono text-[10px] uppercase text-[var(--morv-accent)]">Integrity Guard</p>
              <p className="mt-2 text-sm text-[#ccc]">
                Devil&apos;s advocate for agent claims — flags manipulation, fake guarantees, and weak evidence. Runs
                free when relevant.
              </p>
            </div>
            <div className="morv-card p-6">
              <p className="font-mono text-[10px] uppercase text-[var(--morv-accent)]">Collective Memory</p>
              <p className="mt-2 text-sm text-[#ccc]">
                Store and recall decision history so other agents can look up context later. Free, parallel with every
                search.
              </p>
            </div>
          </div>
          <Link href="/agents" className="morv-btn-fill mt-8 inline-flex px-7 py-3">
            Explore Morv Agent
          </Link>
        </div>
      </LandingSection>

      <LandingSection id="b20" className="border-t border-[#222] px-5 py-14 md:px-12 scroll-mt-20">
        <div className="mx-auto max-w-[1200px]">
          <p className="morv-section-tag">B20 · Base native tokens</p>
          <h2 className="mb-3 font-sans text-[clamp(26px,3.5vw,40px)] font-black uppercase text-white">
            Morv-B20 shell
          </h2>
          <p className="mb-6 max-w-[520px] font-mono text-sm text-[#888]">
            Beryl live on Sepolia · mainnet soon. Tap commands in the terminal — no typing required.
          </p>
          <Link href="/b20" className="morv-btn-fill inline-flex px-7 py-3">
            Explore B20
          </Link>
        </div>
      </LandingSection>

      <LandingSection
        id="platform"
        className="border-t border-[#222] px-5 py-14 md:px-12 scroll-mt-20"
      >
        <div className="mx-auto max-w-[1200px]">
          <p className="morv-section-tag">Platform</p>
          <h2 className="mb-3 font-sans text-[clamp(26px,3.5vw,40px)] font-black uppercase tracking-tight text-white">
            Guarded by default.
            <br />
            Full stack, one surface.
          </h2>
          <p className="max-w-[560px] font-mono text-sm text-[#888]">
            AgentGuard, x402, MCP, B20 compliance, and auth — one SDK and one console. No duplicate module lists.
          </p>
          <div className="mt-10">
            <PlatformStack />
          </div>
        </div>
      </LandingSection>
      </div>

      <MorvFooter />
    </div>
  );
}
