// Shedshare demo data. Everything here is made up.
window.SHED_CATEGORIES = [
  { id: 'power', name: 'Power tools' },
  { id: 'garden', name: 'Garden' },
  { id: 'decorating', name: 'Decorating' },
  { id: 'cleaning', name: 'Cleaning' },
  { id: 'craft', name: 'Craft' }
];

window.SHED_SLOTS = ['08:00–10:00', '10:00–12:00', '12:00–14:00', '17:00–19:00', '19:00–21:00'];

window.SHED_TOOLS = [
  {
    id: 1, name: 'Cordless drill', cat: 'power', owner: 'Priya', street: '12 Alder Row',
    blurb: '18 V drill with two batteries and a box of bits.',
    description: 'An 18 V combi drill that goes through wood, plasterboard and brick. Comes with two charged batteries, a charger and a mixed box of drill and screwdriver bits.',
    deposit: 'No deposit', pickup: 'Front door. Ring the bell.', popular: true
  },
  {
    id: 2, name: 'Extension ladder', cat: 'garden', owner: 'Kofi', street: '7 Quarry Lane',
    blurb: 'Reaches first-floor gutters. Needs two people to carry.',
    description: 'A two-section aluminium ladder that extends to about five metres. Good for gutters and upstairs windows. It is 3 m long when closed, so bring a roof rack or a friend.',
    deposit: '£20 deposit, cash at pickup', pickup: 'Side gate, it is leaning against the shed.', popular: true
  },
  {
    id: 3, name: 'Pressure washer', cat: 'cleaning', owner: 'Ines', street: '3 Mill Court',
    blurb: 'Patios, bikes and bins. Hose and patio head included.',
    description: 'A compact pressure washer with a 6 m hose, a lance and a rotating patio head. Needs an outdoor tap and a socket within reach.',
    deposit: '£10 deposit, cash at pickup', pickup: 'Garage round the back.', popular: true
  },
  {
    id: 4, name: 'Hedge trimmer', cat: 'garden', owner: 'Tom', street: '21 Alder Row',
    blurb: 'Battery powered, about 40 minutes per charge.',
    description: 'A light battery hedge trimmer with a 50 cm blade. Fine for privet and beech, not for thick branches. Battery and charger included.',
    deposit: 'No deposit', pickup: 'Front porch.', popular: false
  },
  {
    id: 5, name: 'Jigsaw', cat: 'power', owner: 'Priya', street: '12 Alder Row',
    blurb: 'For curves in wood and laminate. Blades included.',
    description: 'A corded jigsaw with a tilting base. Comes with wood and laminate blades. Wear the safety glasses that are in the case.',
    deposit: 'No deposit', pickup: 'Front door. Ring the bell.', popular: false
  },
  {
    id: 6, name: 'Wallpaper steamer', cat: 'decorating', owner: 'Ines', street: '3 Mill Court',
    blurb: 'Takes old paper off in strips. Heats up in ten minutes.',
    description: 'A 4 litre wallpaper steamer with a large and a small plate. One fill lasts about an hour. Let it cool before you pack it away.',
    deposit: 'No deposit', pickup: 'Garage round the back.', popular: true
  },
  {
    id: 7, name: 'Wheelbarrow', cat: 'garden', owner: 'Tom', street: '21 Alder Row',
    blurb: 'Sturdy, with a tyre that does not go flat.',
    description: 'A builder-size wheelbarrow with a solid tyre. Has carried soil, gravel and one very large pumpkin.',
    deposit: 'No deposit', pickup: 'Front porch.', popular: false
  },
  {
    id: 8, name: 'Tile cutter', cat: 'decorating', owner: 'Kofi', street: '7 Quarry Lane',
    blurb: 'Manual cutter for wall and floor tiles up to 60 cm.',
    description: 'A manual score-and-snap tile cutter for ceramic tiles up to 60 cm. Spare scoring wheel in the bag.',
    deposit: '£10 deposit, cash at pickup', pickup: 'Side gate, ask at the house.', popular: false
  },
  {
    id: 9, name: 'Sewing machine', cat: 'craft', owner: 'Ines', street: '3 Mill Court',
    blurb: 'Simple and forgiving. Threaded and ready to go.',
    description: 'A straightforward sewing machine with straight, zigzag and buttonhole stitches. Comes threaded, with spare bobbins and needles.',
    deposit: 'No deposit', pickup: 'Garage round the back.', popular: false
  },
  {
    id: 10, name: 'Carpet cleaner', cat: 'cleaning', owner: 'Tom', street: '21 Alder Row',
    blurb: 'Upright carpet washer. Bring your own detergent.',
    description: 'An upright carpet washer with separate clean and dirty tanks. Carpets take about four hours to dry afterwards.',
    deposit: '£20 deposit, cash at pickup', pickup: 'Front porch.', popular: false,
    onLoanUntil: 'Friday'
  }
];
