export interface PagBankCheckoutRequest {
  referenceId: string;
  customer: {
    name: string;
    email?: string;
    taxId: string;
  };
  item: {
    name: string;
    amount: number;
    feeAmount: number;
  };
}

export interface PagBankCheckoutResponse {
  id: string;
  status?: string;
  createdAt?: string;
  links?: { rel?: string; href?: string }[];
  paymentUrl?: string;
}

const API_URL = import.meta.env.VITE_PAGBANK_SERVER_URL || 'http://localhost:4177';

export const createPagBankCheckout = async (payload: PagBankCheckoutRequest) => {
  const res = await fetch(`${API_URL}/api/pagbank/checkout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Erro ao criar checkout');
  return data as PagBankCheckoutResponse;
};

export interface PagBankOrderCardRequest {
  referenceId: string;
  customer: {
    name: string;
    email?: string;
    taxId: string;
  };
  item: {
    name: string;
    amount: number;
    feeAmount: number;
  };
  card: {
    number: string;
    expMonth: string;
    expYear: string;
    cvv: string;
  };
  paymentType: 'CREDIT' | 'DEBIT';
  saveCard: boolean;
}

export interface PagBankOrderTokenRequest {
  referenceId: string;
  customer: {
    name: string;
    email?: string;
    taxId: string;
  };
  item: {
    name: string;
    amount: number;
    feeAmount: number;
  };
  cardToken: string;
  paymentType: 'CREDIT' | 'DEBIT';
  securityCode?: string;
}

export interface PagBankOrderResponse {
  id: string;
  status?: string;
  cardToken?: string;
  brand?: string;
  lastDigits?: string;
}

export const createPagBankOrderCard = async (payload: PagBankOrderCardRequest) => {
  const res = await fetch(`${API_URL}/api/pagbank/order-card`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Erro ao pagar com cartao');
  return data as PagBankOrderResponse;
};

export const createPagBankOrderToken = async (payload: PagBankOrderTokenRequest) => {
  const res = await fetch(`${API_URL}/api/pagbank/order-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Erro ao pagar com cartao salvo');
  return data as PagBankOrderResponse;
};

export const listPagBankCards = async (userId: string) => {
  const res = await fetch(`${API_URL}/api/pagbank/cards/${userId}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Erro ao listar cartoes');
  return data?.cards || [];
};

export interface PagBankPixRequest {
  referenceId: string;
  customer: {
    name: string;
    email?: string;
    taxId: string;
  };
  item: {
    name: string;
    amount: number;
    feeAmount: number;
  };
}

export interface PagBankPixResponse {
  id: string;
  status?: string;
  text?: string;
  base64?: string;
  expirationDate?: string;
}

export const createPagBankPix = async (payload: PagBankPixRequest) => {
  const res = await fetch(`${API_URL}/api/pagbank/pix`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Erro ao gerar PIX');
  return data as PagBankPixResponse;
};
