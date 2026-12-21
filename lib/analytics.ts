export interface HotelAnalyticsEventMap {
  visualizou_acomodacao: {
    hotel_slug: string;
    quarto_tipo: string;
    quarto_id?: string;
    valor_diaria?: number;
  };
  clicou_whatsapp: {
    hotel_slug: string;
    local: 'vitrine' | 'checkout' | 'confirmacao';
    quarto_tipo?: string;
  };
  cadastrou_lead: {
    hotel_slug: string;
    quarto_id?: string;
    check_in?: string;
    check_out?: string;
  };
  email_verificado: {
    hotel_slug: string;
  };
  iniciou_pagamento_reserva: {
    hotel_slug: string;
    quarto_id?: string;
    metodo?: 'PIX' | 'CARTAO_CREDITO';
    valor_taxa_reserva?: number;
  };
  reserva_confirmada: {
    hotel_slug: string;
    codigo_localizador: string;
    valor_pago?: number;
    metodo?: string;
    currency?: 'BRL';
  };
  baixou_voucher_pdf: {
    hotel_slug: string;
    codigo_localizador: string;
  };
}

export type HotelAnalyticsEventName = keyof HotelAnalyticsEventMap;

interface GtagWindow extends Window {
  gtag?: (
    command: 'event' | 'config' | 'js',
    targetOrAction: string | Date,
    params?: Record<string, unknown>
  ) => void;
}

export const GA_MEASUREMENT_ID =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() || '';

export function trackHotelEvent<K extends HotelAnalyticsEventName>(
  eventName: K,
  params: HotelAnalyticsEventMap[K]
): void {
  if (typeof window === 'undefined') return;

  const win = window as unknown as GtagWindow;

  if (typeof win.gtag === 'function' && GA_MEASUREMENT_ID) {
    win.gtag('event', eventName, params as Record<string, unknown>);
    return;
  }

  if (process.env.NODE_ENV === 'development') {
    console.info(`[Analytics Hotel] ${eventName}`, params);
  }
}