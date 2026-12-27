import { apiDelete, apiGet, apiPatch, apiPost } from '../../shared/api/client'
import type { Payment, PaymentListResponse } from '../../shared/types'

export interface PaymentsQuery {
  limit?: number
  offset?: number
}

export interface PaymentInput {
  amount_cents: number
  paid_on: string
  description: string | null
  category_id: string | null
}

export type PaymentUpdateInput = Partial<PaymentInput>

export function fetchPayments(options: PaymentsQuery = {}): Promise<PaymentListResponse> {
  const limit = options.limit ?? 20
  const offset = options.offset ?? 0
  const params = new URLSearchParams({
    limit: String(limit),
    offset: String(offset),
  })
  return apiGet<PaymentListResponse>(`/payments?${params.toString()}`)
}

export function createPayment(input: PaymentInput): Promise<Payment> {
  return apiPost<Payment>('/payments', input)
}

export function updatePayment(id: string, input: PaymentUpdateInput): Promise<Payment> {
  return apiPatch<Payment>(`/payments/${id}`, input)
}

export function deletePayment(id: string): Promise<void> {
  return apiDelete<void>(`/payments/${id}`)
}
