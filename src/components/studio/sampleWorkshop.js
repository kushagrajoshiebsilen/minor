const atelierMedia = '/media/atelier/';

export const sampleProfile = {
  shopName: 'CraftsByYou', contactNumber: '+91 98765 43210', location: 'Indore, Madhya Pradesh',
  gstNumber: '27ABCDE1234F1Z5', tagline: 'Tradition in every creation',
};

export const sampleListings = [
  ['Terracotta Pot', 850, 'terracotta', 'Pottery'],
  ['Carved Wooden Elephant', 1200, 'wood-elephant', 'Woodcraft'],
  ['Blue Ceramic Bowls', 1100, 'ceramic-bowls', 'Ceramics'],
  ['Kantha Textile Shawl', 950, 'kantha', 'Textiles'],
].map(([title, price, image, category], index) => ({
  id: 'sample-' + index, title, price, image: atelierMedia + image + '.webp', status: 'Active', category, description: '',
}));

const day = 86400000;
export const sampleOrders = [
  ['KB2457', 0, 2, 1800, 'Pending', 0.1],
  ['KB2456', 1, 1, 1200, 'Shipped', 0.3],
  ['KB2455', 2, 3, 2650, 'Delivered', 2],
  ['KB2454', 3, 1, 950, 'Delivered', 6],
  ['KB2453', 0, 2, 1700, 'Delivered', 11],
  ['KB2452', 1, 2, 2400, 'Delivered', 17],
  ['KB2451', 3, 1, 950, 'Delivered', 23],
].map(([id, index, quantity, amount, status, ago]) => {
  const created = new Date(Date.now() - ago * day).toISOString();
  return {
    id, listing: sampleListings[index].id, image: sampleListings[index].image, title: sampleListings[index].title,
    quantity, amount, status, created, delivered: status === 'Delivered' ? created : null,
  };
});
