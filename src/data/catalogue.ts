import type { CustomerProfile } from '../types/atelier';

export const EMPTY_PROFILE: CustomerProfile = {
  name: '',
  email: '',
  phone: '',
  address: '',
  tier: 'Private Client',
};

export function formatGHC(num: number): string {
  return 'GH\u20B5 ' + num.toLocaleString('en-US');
}
