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

  const isMobile = /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent);

  if (isMobile) {
    const mobileUrl = mensagem?.trim()
      ? `https://wa.me/${fone}?text=${encodeURIComponent(mensagem.trim())}`
      : `https://wa.me/${fone}`;
    window.location.href = mobileUrl;
    return true;
  }

  const webDirectUrl = montarUrlWhatsAppWebDireto(telefone, mensagem);
  if (!webDirectUrl) return false;

  window.open(webDirectUrl, '_blank', 'noopener,noreferrer');
  return true;
}