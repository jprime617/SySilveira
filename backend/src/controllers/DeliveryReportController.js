const Sale = require('../models/Sale');
const DeliveryPerson = require('../models/DeliveryPerson');
const { Op } = require('sequelize');

module.exports = {
  async index(req, res) {
    const { startDate, endDate } = req.query;
    const where = { status: 'ACTIVE' };

    if (startDate && endDate) {
      where.date = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    const deliveryPeople = await DeliveryPerson.findAll({
      include: [{
        model: Sale,
        as: 'sales',
        where,
        required: false,
        include: [
          { association: 'client', attributes: ['name', 'address', 'is_internal'] },
          { 
             association: 'items', 
             attributes: ['quantity', 'price_sold', 'selling_unit', 'entered_price', 'is_cold'],
             include: [{ association: 'product', attributes: ['name', 'units_per_bale', 'base_price'] }]
          }
        ]
      }]
    });

    const report = deliveryPeople.map(person => {
      const totalAmount = person.sales.reduce((acc, sale) => acc + Number(sale.total_price), 0);
      return {
        id: person.id,
        name: person.name,
        active: person.active,
        total_deliveries: person.sales.length,
        total_amount: totalAmount,
        sales: person.sales.map(s => ({
          id: s.id,
          total: s.total_price,
          date: s.date,
          client_name: s.client.name,
          client_address: s.client.address,
          client_is_internal: s.client.is_internal,
          items: s.items.map(i => ({
             quantity: i.quantity,
             price: i.price_sold,
             selling_unit: i.selling_unit,
             entered_price: i.entered_price,
             is_cold: i.is_cold,
             product: { name: i.product.name, units_per_bale: i.product.units_per_bale, base_price: i.product.base_price }
          }))
        }))
      };
    });

    const pickupSalesQuery = await Sale.findAll({
      where: { ...where, delivery_type: 'PICKUP' },
      include: [
        { association: 'client', attributes: ['name', 'address', 'is_internal'] },
        { 
           association: 'items', 
           attributes: ['quantity', 'price_sold', 'selling_unit', 'entered_price', 'is_cold'],
           include: [{ association: 'product', attributes: ['name', 'units_per_bale', 'base_price'] }]
        }
      ]
    });

    const pickupTotalAmount = pickupSalesQuery.reduce((acc, sale) => acc + Number(sale.total_price), 0);
    report.push({
      id: 'pickup',
      name: 'Retirada no Local',
      active: true,
      total_deliveries: pickupSalesQuery.length,
      total_amount: pickupTotalAmount,
      sales: pickupSalesQuery.map(s => ({
        id: s.id,
        total: s.total_price,
        date: s.date,
        client_name: s.client.name,
        client_address: s.client.address,
        client_is_internal: s.client.is_internal,
        items: s.items.map(i => ({
           quantity: i.quantity,
           price: i.price_sold,
           selling_unit: i.selling_unit,
           entered_price: i.entered_price,
           is_cold: i.is_cold,
           product: { name: i.product.name, units_per_bale: i.product.units_per_bale, base_price: i.product.base_price }
        }))
      }))
    });

    return res.json(report);
  }
};
