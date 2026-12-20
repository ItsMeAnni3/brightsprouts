'use strict';
// The fixed vocabularies of the marketplace. The server validates against these and the
// client builds its filters and forms from them (served at /api/meta).
module.exports = {
  categories: ['Necklaces', 'Pendants', 'Bracelets', 'Rings', 'Earrings', 'Anklets', 'Brooches', 'Sets'],
  crystals: [
    'Amethyst', 'Rose Quartz', 'Clear Quartz', 'Citrine', 'Smoky Quartz', 'Labradorite', 'Moonstone',
    'Turquoise', 'Lapis Lazuli', "Tiger's Eye", 'Black Tourmaline', 'Aquamarine', 'Garnet', 'Jade',
    'Malachite', 'Opal', 'Obsidian', 'Fluorite', 'Amber', 'Carnelian', 'Aventurine', 'Peridot', 'Other'
  ],
  metals: ['Sterling Silver', 'Gold', 'Gold Filled', 'Gold Plated', 'Rose Gold', 'Copper', 'Brass',
    'Stainless Steel', 'Cord / Thread', 'None'],
  // Every item is either new or pre-used; the grade after the dash is the finer detail.
  conditions: ['New – with tags', 'New – without tags', 'Pre-used – like new', 'Pre-used – good', 'Pre-used – fair'],
  states: ['New', 'Pre-used'],
  // Dyed, synthetic, lab-grown and glass stones are not allowed, so they are not options.
  treatments: ['Untreated', 'Heat-treated', 'Stabilised', 'Unknown'],
  fee: { percent: 5, fixedCents: 70 },
  minOfferPercent: 50,
  maxImages: 5
};
