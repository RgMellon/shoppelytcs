import { TOOLS } from './tools';

describe('TOOLS', () => {
  const accepted = (name: string) => {
    const tool = TOOLS.find((item) => item.name === name)!;
    return Object.keys((tool.parameters as { properties: object }).properties);
  };

  it.each(['sales_and_profit', 'unit_margin', 'selling_prices'])(
    '%s accepts a variant',
    (name) => {
      expect(accepted(name)).toContain('variant');
    },
  );

  it('does not accept a variant for the ads, which belong to the product', () => {
    expect(accepted('ads_performance')).not.toContain('variant');
  });
});
