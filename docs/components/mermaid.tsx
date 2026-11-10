'use client';

import { useEffect, useId, useState } from 'react';

export function Mermaid({
  chart: chartProp,
  children,
}: {
  chart?: string;
  children?: any;
}) {
  const [svg, setSvg] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(false);
  const rawId = useId();
  const id = `mermaid-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  const chart = (chartProp || (typeof children === 'string' ? children : '')).trim();

  // Watch for theme changes (dark / light mode)
  useEffect(() => {
    const updateTheme = () => {
      const dark =
        typeof document !== 'undefined' &&
        document.documentElement.classList.contains('dark');
      setIsDark(dark);
    };

    updateTheme();

    const observer = new MutationObserver(() => {
      updateTheme();
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!chart) return;
    let isMounted = true;

    import('mermaid')
      .then((m) => {
        const mermaid = m.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'loose',
          fontFamily: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          theme: isDark ? 'dark' : 'neutral',
          fontSize: 15,
          flowchart: {
            nodeSpacing: 50,
            rankSpacing: 60,
            curve: 'basis',
            useMaxWidth: false,
            htmlLabels: true,
          },
          sequence: {
            actorFontSize: 15,
            messageFontSize: 14,
            noteFontSize: 13,
            actorMargin: 50,
            messageMargin: 40,
            boxMargin: 12,
            boxTextMargin: 8,
            noteMargin: 14,
            useMaxWidth: false,
          },
          themeVariables: isDark
            ? {
                darkMode: true,
                background: 'transparent',
                primaryColor: '#1e293b',
                primaryTextColor: '#f8fafc',
                primaryBorderColor: '#38bdf8',
                lineColor: '#94a3b8',
                secondaryColor: '#0f172a',
                tertiaryColor: '#1e293b',
                mainBkg: '#1e293b',
                nodeBorder: '#38bdf8',
                nodeTextColor: '#f8fafc',
                actorBkg: '#1e293b',
                actorBorder: '#38bdf8',
                actorTextColor: '#f8fafc',
                actorLineColor: '#94a3b8',
                signalColor: '#cbd5e1',
                signalTextColor: '#f8fafc',
                labelBoxBkgColor: '#1e293b',
                labelBoxBorderColor: '#475569',
                labelTextColor: '#f8fafc',
                loopTextColor: '#f8fafc',
                noteBorderColor: '#38bdf8',
                noteBkgColor: '#1e293b',
                noteTextColor: '#f8fafc',
                clusterBkg: 'transparent',
                clusterBorder: 'transparent',
              }
            : {
                darkMode: false,
                background: 'transparent',
                primaryColor: '#ffffff',
                primaryTextColor: '#0f172a',
                primaryBorderColor: '#0284c7',
                lineColor: '#64748b',
                secondaryColor: '#f8fafc',
                tertiaryColor: '#f1f5f9',
                mainBkg: '#ffffff',
                nodeBorder: '#0284c7',
                nodeTextColor: '#0f172a',
                actorBkg: '#ffffff',
                actorBorder: '#0284c7',
                actorTextColor: '#0f172a',
                actorLineColor: '#64748b',
                signalColor: '#0f172a',
                signalTextColor: '#0f172a',
                labelBoxBkgColor: '#ffffff',
                labelBoxBorderColor: '#cbd5e1',
                labelTextColor: '#0f172a',
                loopTextColor: '#0f172a',
                noteBorderColor: '#0284c7',
                noteBkgColor: '#f0f9ff',
                noteTextColor: '#0f172a',
                clusterBkg: 'transparent',
                clusterBorder: 'transparent',
              },
        });

        return mermaid.render(id, chart);
      })
      .then((res) => {
        if (isMounted) {
          setSvg(res.svg);
          setError(null);
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.error('Mermaid render error:', err);
          setError(err?.message || 'Failed to render diagram');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [chart, id, isDark]);

  if (!chart) return null;

  if (error) {
    return (
      <div className="p-4 my-4 rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
        Failed to render diagram: {error}
      </div>
    );
  }

  if (!svg) {
    return (
      <div className="flex items-center justify-center p-8 my-4 rounded-lg bg-fd-muted/30 text-fd-muted-foreground text-sm animate-pulse">
        Rendering diagram...
      </div>
    );
  }

  return (
    <div
      className="mermaid-wrapper my-8 p-6 rounded-2xl border border-fd-border bg-fd-card/40 flex justify-center overflow-x-auto shadow-sm [&_svg]:max-w-none"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
