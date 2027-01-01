// A made-up year, shown on the start screen until someone adds their own trips.
window.SAMPLE = {
  year: 2026, home: 'BER', sample: true, title: 'a sample year',
  places: {
    BER: { name: 'Berlin', at: [13.41, 52.52], country: '276' }, LIS: { name: 'Lisbon', at: [-9.14, 38.72], country: '620' },
    PRG: { name: 'Prague', at: [14.42, 50.09], country: '203' }, VIE: { name: 'Vienna', at: [16.37, 48.21], country: '040' },
    TYO: { name: 'Tokyo', at: [139.69, 35.69], country: '392' }, KYO: { name: 'Kyoto', at: [135.75, 35.02], country: '392' },
    HEL: { name: 'Helsinki', at: [24.94, 60.17], country: '246' }, TLN: { name: 'Tallinn', at: [24.75, 59.44], country: '233' },
    HAM: { name: 'Hamburg', at: [9.99, 53.55], country: '276' },
  },
  compare: { from: [13.41, 52.52], to: [9.99, 53.55], label: 'from Berlin to Hamburg' },
  trips: [
    { journeys: [{ date: '2026-03-10', legs: [['plane', 'BER', 'LIS']] }, { date: '2026-03-15', legs: [['plane', 'LIS', 'BER']] }] },
    { journeys: [{ date: '2026-07-01', legs: [['car', 'BER', 'PRG']] }, { date: '2026-07-04', legs: [['train', 'PRG', 'VIE']] }, { date: '2026-07-08', legs: [['train', 'VIE', 'BER']] }] },
    { journeys: [{ date: '2026-10-01', legs: [['plane', 'BER', 'TYO']] }, { date: '2026-10-06', legs: [['train', 'TYO', 'KYO']] }, { date: '2026-10-10', legs: [['plane', 'KYO', 'BER']] }] },
    { journeys: [{ date: '2026-11-05', legs: [['plane', 'BER', 'HEL']] }, { date: '2026-11-07', legs: [['ferry', 'HEL', 'TLN']] }, { date: '2026-11-09', legs: [['plane', 'TLN', 'BER']] }] },
  ],
};
