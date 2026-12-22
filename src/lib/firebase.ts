export interface CustomerAuthUser {
  uid: string;
  name: string;
  email: string;
}

let inMemoryCustomerToken: string | null = null;

export function setInMemoryCustomerToken(token: string | null): void {
  inMemoryCustomerToken = token;
}

export function getInMemoryCustomerToken(): string | null {
  return inMemoryCustomerToken;
}

export async function customerAuthFetch(
  input: string,
  init: RequestInit = {},
  explicitToken?: string | null
): Promise<Response> {
  const token = explicitToken ?? inMemoryCustomerToken;
  if (!token) {
    throw new Error('Please sign in to your account.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers });
}
