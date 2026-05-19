import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import './index.css';
import React from 'react';
import type { UUID } from '@elizaos/core';

const queryClient = new QueryClient();

interface ElizaConfig {
  agentId: string;
  apiBase: string;
}

declare global {
  interface Window {
    ELIZA_CONFIG?: ElizaConfig;
  }
}

/** Standalone dev; en ElizaOS UI usa la pestaña del plugin (ruta /api/approval/ui). */
function ExampleRoute() {
  const config = window.ELIZA_CONFIG;
  const agentId = config?.agentId;

  React.useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  if (!agentId) {
    return (
      <div className="p-4 text-center text-muted-foreground">
        Abre la pestaña <strong>Cola de aprobación</strong> en el agente Peranto Growth.
      </div>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <iframe
        title="Cola de aprobación"
        className="w-full h-screen border-0"
        src={`/api/agents/${agentId}/plugins/peranto-growth/approval/ui?agentId=${agentId}`}
      />
    </QueryClientProvider>
  );
}

const rootElement = document.getElementById('root');
if (rootElement) {
  createRoot(rootElement).render(<ExampleRoute />);
}

export interface AgentPanel {
  name: string;
  path: string;
  component: React.ComponentType<{ agentId: string }>;
  icon?: string;
  public?: boolean;
  shortLabel?: string;
}

export * from './utils';
