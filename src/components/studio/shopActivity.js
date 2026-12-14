export const orderLabels = { Pending: 'pending', Shipped: 'shipped', Delivered: 'delivered' };
export const day = 86400000;

export function totalSales(orders) {
  return orders.reduce((sum, order) => sum + order.amount, 0);
}
