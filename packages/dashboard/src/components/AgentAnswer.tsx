'use client';

/** Renders agent output in readable prose (supports simple **bold** from LLM). */
export function AgentAnswer({ text }: { text: string }) {
  const paragraphs = text.split(/\n\n+/).filter(Boolean);

  function renderInline(line: string) {
    const parts = line.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-white">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  }

  return (
    <div className="space-y-4 font-sans text-[15px] leading-relaxed text-[#e8e8e8]">
      {paragraphs.map((block, i) => {
        const lines = block.split('\n');
        const isBulletBlock = lines.every((l) => l.trim().startsWith('•') || l.trim().startsWith('-'));

        if (isBulletBlock) {
          return (
            <ul key={i} className="list-disc space-y-1.5 pl-5 text-[#ccc]">
              {lines.map((line, j) => (
                <li key={j}>{renderInline(line.replace(/^[\s•-]+/, ''))}</li>
              ))}
            </ul>
          );
        }

        if (block.startsWith('```')) {
          const code = block.replace(/^```\w*\n?/, '').replace(/\n?```$/, '');
          return (
            <pre key={i} className="overflow-x-auto rounded border border-[#222] bg-black p-3 font-mono text-xs text-[#aaa]">
              {code}
            </pre>
          );
        }

        return (
          <p key={i} className="whitespace-pre-wrap">
            {lines.map((line, j) => (
              <span key={j}>
                {j > 0 && <br />}
                {renderInline(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
