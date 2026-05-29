import { PaymentStatus } from '../utils/enum';
import { throwError } from '../utils/helpers';

const allowed: Record<PaymentStatus, PaymentStatus[]> = {
  [PaymentStatus.INITIATED]: [PaymentStatus.PROCESSING],
  [PaymentStatus.PROCESSING]: [
    PaymentStatus.AUTHORIZED,
    PaymentStatus.FAILED,
    PaymentStatus.RETRYING,
  ],
  [PaymentStatus.RETRYING]: [
    PaymentStatus.PROCESSING,
    PaymentStatus.FAILED,
  ],
  [PaymentStatus.AUTHORIZED]: [
    PaymentStatus.CAPTURED,
    PaymentStatus.FAILED,
  ],
  [PaymentStatus.CAPTURED]: [],
  [PaymentStatus.FAILED]: [],
};

export class PaymentStateMachine {
  static assertTransition(from: PaymentStatus, to: PaymentStatus): void {
    if (from === to) return; // Self transition is a no-op

    const next = allowed[from];
    if (!next?.includes(to)) {
      throwError(`Invalid state transition ${from} -> ${to}`, 400);
    }
  }

  static canTransition(from: PaymentStatus, to: PaymentStatus): boolean {
    if (from === to) return true;
    return allowed[from]?.includes(to) ?? false;
  }
}
