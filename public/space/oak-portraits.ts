// Order is the tile index in plates.webp. The wall coordinate distinguishes
// corridors from rooms with the same id. Distances are in metres.
export const atlas = {
  base: '/assets/old-oak-trees-v1/',
  surfaces: {trees: {file: 'plates.webp', size: 2048, height: 3072, clamp: true, v: '1'}},
};

const LC = 'Least Concern', VU = 'Vulnerable', EN = 'Endangered';
function portrait(name: string, species: string, region: string, fact: string, status: string, credit: string, room: string, edge: string, wall: number, along: number, source = 'IUCN') {
  return {name, species, region, fact, status, credit, room, edge, wall, along, source};
}

export const portraits = [
  portrait('English oak', 'Quercus robur', 'Europe to Iran',
    'Acorns hang from long stalks.', LC, 'Otto Wilhelm Thomé', '04', 'south', -9.3, -2.75),
  portrait('Ceylon cinnamon', 'Cinnamomum verum', 'Sri Lanka',
    'Its inner bark gives us cinnamon.', VU, 'Köhler’s Medizinal-Pflanzen', '03', 'east', -7, -6.75),
  portrait('Arabica coffee', 'Coffea arabica', 'Ethiopia, South Sudan and Kenya',
    'The red fruits hold coffee beans.', EN, 'Köhler’s Medizinal-Pflanzen', '04', 'north', -7.5, -13),
  portrait('Scots pine', 'Pinus sylvestris', 'Europe to the Russian Far East',
    'Twisted needles grow in pairs.', LC, 'Köhler’s Medizinal-Pflanzen', '05', 'west', 9, 1.875),
  portrait('Sugar maple', 'Acer saccharum', 'Eastern North America',
    'Its sap is boiled down to make syrup.', LC, 'Kevinlyfellow', '07', 'north', 3, 16.667),
  portrait('Silver birch', 'Betula pendula', 'Eurasia, NW Africa and N America',
    'White bark peels in papery strips.', LC, 'Otto Wilhelm Thomé', '09', 'west', 11, -8.586),
  portrait('Tasmanian blue gum', 'Eucalyptus globulus', 'Southeastern Australia',
    'Young leaves are blue-grey.', LC, 'Köhler’s Medizinal-Pflanzen', '09', 'north', -4.5, 14.4375),
  portrait('African baobab', 'Adansonia digitata', 'Africa and southern Arabia',
    'Its swollen trunk stores water.', LC, 'Élisée Reclus, Africa, vol. III', '11', 'north', -16.5, 6.05, 'Kew'),
  portrait('European beech', 'Fagus sylvatica', 'Europe',
    'Prickly husks hold triangular nuts.', LC, 'Köhler’s Medizinal-Pflanzen', '13', 'south', -2.5, -9.375),
  portrait('Brazil nut', 'Bertholletia excelsa', 'Amazon Basin',
    'Seeds grow inside a hard, woody fruit.', VU, 'Project Gutenberg, book 11662', '17', 'east', 3.5, 6.25),
  portrait('Giant sequoia', 'Sequoiadendron giganteum', 'Sierra Nevada, California',
    'Thick, spongy bark resists fire.', EN, 'US National Park Service', '12', 'west', 2.25, -8.9375),
  portrait('Ginkgo', 'Ginkgo biloba', 'Zhejiang, China',
    'Its leaves spread like fans.', EN, 'Siebold & Zuccarini, Flora Japonica', '13b', 'south', -2.5, -9.375),
  portrait('Indian banyan', 'Ficus benghalensis', 'Indian subcontinent',
    'Aerial roots become supporting trunks.', LC, 'Marion Schneider & Christoph Aistleitner', '19', 'south', 7, -6),
  portrait('Monkey puzzle', 'Araucaria araucana', 'Chile and Argentina',
    'Sharp leaves wrap around each branch.', EN, 'A. J. Wendel, Flora', '20', 'north', 9.75, 4.375),
  portrait('Tulip tree', 'Liriodendron tulipifera', 'Eastern North America',
    'Orange bands mark the tulip-like flowers.', LC, 'A. J. Wendel, Flora', '22', 'west', 8, 0.8),
  portrait('Canary Island dragon tree', 'Dracaena draco', 'Canary Islands',
    'The tree bears orange fruit.', EN, 'C. A. Lemaire, Le Jardin fleuriste', '27', 'south', -5.5, -11.75),
];
