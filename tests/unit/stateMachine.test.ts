import { PaymentStateMachine } from '../../src/services/stateMachine';
import { PaymentStatus } from '../../src/utils/enum';

describe('Transaction State Machine Tests', () => {
  it('should allow valid transitions', () => {
    expect(() =>
      PaymentStateMachine.assertTransition(
        PaymentStatus.INITIATED,
        PaymentStatus.PROCESSING
      )
    ).not.toThrow();

    expect(() =>
      PaymentStateMachine.assertTransition(
        PaymentStatus.PROCESSING,
        PaymentStatus.AUTHORIZED
      )
    ).not.toThrow();

    expect(() =>
      PaymentStateMachine.assertTransition(
        PaymentStatus.PROCESSING,
        PaymentStatus.RETRYING
      )
    ).not.toThrow();
  });

  it('should reject invalid transitions', () => {
    expect(() =>
      PaymentStateMachine.assertTransition(
        PaymentStatus.INITIATED,
        PaymentStatus.AUTHORIZED
      )
    ).toThrow();

    expect(() =>
      PaymentStateMachine.assertTransition(
        PaymentStatus.AUTHORIZED,
        PaymentStatus.RETRYING
      )
    ).toThrow();
  });
});
