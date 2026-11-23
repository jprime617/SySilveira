export const saleToReceipt = (sale) => ({
  id: sale.id,
  date: sale.date,
  clientName: sale.client?.name || sale.client_name || 'Não informado',
  clientAddress: sale.client?.address || sale.client_address || '',
  isPickup: sale.delivery_type === 'PICKUP',
  deliveryPersonName: sale.delivery_person?.name || sale.deliveryPersonName || '',
  items: sale.items || [],
  total: sale.total_price ?? sale.total,
  isTransfer: Boolean(sale.client?.is_internal ?? sale.client_is_internal),
});
