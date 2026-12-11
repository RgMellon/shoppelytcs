import { RunDueFlashSalesUseCase } from './run-due-flash-sales.use-case';

describe('RunDueFlashSalesUseCase', () => {
  it('goes on to the next account when one fails', async () => {
    const ran: string[] = [];
    const useCase = new RunDueFlashSalesUseCase(
      { enabledUsers: () => Promise.resolve(['ana', 'bia']) },
      {
        execute: (userId) => {
          ran.push(userId);
          return userId === 'ana'
            ? Promise.reject(new Error('boom'))
            : Promise.resolve(null);
        },
      },
    );

    await useCase.execute();

    expect(ran).toEqual(['ana', 'bia']);
  });
});
