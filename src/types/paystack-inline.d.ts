declare module '@paystack/inline-js' {
  export interface PaystackTransactionCallbackPayload {
    id?: number | string;
    reference?: string;
    message?: string;
    status?: string;
    trans?: string;
    trxref?: string;
  }

  export interface PaystackResumeCallbacks {
    onLoad?: (payload: { id?: number | string; accessCode?: string }) => void;
    onSuccess?: (payload: PaystackTransactionCallbackPayload) => void;
    onCancel?: () => void;
    onError?: (error: { message?: string }) => void;
  }

  export interface PaystackNewTransactionOptions extends PaystackResumeCallbacks {
    key: string;
    email: string;
    amount: number;
    currency?: string;
    reference?: string;
    channels?: string[];
    metadata?: Record<string, unknown>;
  }

  export default class PaystackPop {
    resumeTransaction(accessCode: string, callbacks?: PaystackResumeCallbacks): unknown;
    newTransaction(options: PaystackNewTransactionOptions): unknown;
    cancelTransaction(transactionOrId: unknown): void;
  }
}
