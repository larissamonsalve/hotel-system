export function normalizarTelefoneWhatsApp(telefone: string): string | null {
  const digitos = telefone.replace(/\D/g, '');
  if (!digitos) return null;

  if ((digitos.length === 12 || digitos.length === 13) && digitos.startsWith('55')) {
    return digitos;
  }

  if (digitos.length === 10 || digitos.length === 11) {
    return `55${digitos}`;
  }

  if (digitos.length >= 8 && digitos.length <= 15) {
    return digitos;
  }

  return null;
}

export function montarUrlWhatsAppWebDireto(
  telefone: string,
  mensagem?: string
): string | null {
  const fone = normalizarTelefoneWhatsApp(telefone);
  if (!fone) return null;

  const params = new URLSearchParams({ phone: fone });
  if (mensagem?.trim()) {
    params.set('text', mensagem.trim());
  }

  return `https://web.whatsapp.com/send?${params.toString()}`;
}

export function abrirConversaWhatsAppDireta(
  telefone: string,
  mensagem?: string
): boolean {
  const fone = normalizarTelefoneWhatsApp(telefone);
  if (!fone || typeof window === 'undefined') return false;

  const params = new URLSearchParams({ phone: fone });
  if (mensagem?.trim()) {
    params.set('text', mensagem.trim());
  }

  const query = params.toString();
  const appUri = `whatsapp://send?${query}`;
  const isMobile = /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent);

  if (isMobile) {
    window.location.href = appUri;
    return true;
  }

  const webDirectUrl = `https://web.whatsapp.com/send?${query}`;
  let appAbriu = false;

  const marcarComoAberto = () => {
    appAbriu = true;
  };

  window.addEventListener('blur', marcarComoAberto, { once: true });
  window.location.href = appUri;

  window.setTimeout(() => {
    window.removeEventListener('blur', marcarComoAberto);
    if (!appAbriu && !document.hidden) {
      window.open(webDirectUrl, '_blank', 'noopener,noreferrer');
    }
  }, 1100);

  return true;
}