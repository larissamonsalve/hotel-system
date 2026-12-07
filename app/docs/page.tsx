'use client';

import { useEffect, useState } from 'react';

interface SwaggerWindow extends Window {
  SwaggerUIBundle?: (config: Record<string, unknown>) => unknown;
}

export default function ApiDocsPage() {
  const [erroCarregamento, setErroCarregamento] = useState(false);

  useEffect(() => {
    const cssId = 'swagger-ui-stylesheet';
    if (!document.getElementById(cssId)) {
      const link = document.createElement('link');
      link.id = cssId;
      link.rel = 'stylesheet';
      link.href = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui.css';
      document.head.appendChild(link);
    }

    const inicializarSwagger = () => {
      const win = window as unknown as SwaggerWindow;
      if (win.SwaggerUIBundle) {
        win.SwaggerUIBundle({
          url: '/api/docs',
          dom_id: '#swagger-ui',
          deepLinking: true,
          defaultModelsExpandDepth: 1,
          displayRequestDuration: true,
        });
      }
    };

    const scriptId = 'swagger-ui-bundle-script';
    const scriptExistente = document.getElementById(scriptId) as HTMLScriptElement | null;

    if (scriptExistente) {
      inicializarSwagger();
      return;
    }

    const script = document.createElement('script');
    script.id = scriptId;
    script.src = 'https://cdn.jsdelivr.net/npm/swagger-ui-dist@5/swagger-ui-bundle.js';
    script.async = true;
    script.onload = inicializarSwagger;
    script.onerror = () => setErroCarregamento(true);
    document.body.appendChild(script);
  }, []);

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <header className="border-b border-slate-200 bg-slate-900 px-6 py-4 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-semibold">
              Hotel System SaaS — Documentação da API (OpenAPI 3.0 / Swagger)
            </h1>
            <p className="text-xs text-slate-300">
              Isolamento Multi-Tenant via x-tenant-slug • Autenticação JWT HttpOnly • Webhooks HMAC-SHA256
            </p>
          </div>
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="rounded-md bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
          >
            Abrir JSON OpenAPI (/api/docs)
          </a>
        </div>
      </header>

      {erroCarregamento ? (
        <div className="mx-auto max-w-3xl p-8 text-center text-sm text-red-600">
          Não foi possível carregar a interface visual do Swagger UI. O documento OpenAPI continua disponível em{' '}
          <a href="/api/docs" className="underline">
            /api/docs
          </a>
          .
        </div>
      ) : (
        <div id="swagger-ui" className="mx-auto max-w-7xl pb-16" />
      )}
    </main>
  );
}