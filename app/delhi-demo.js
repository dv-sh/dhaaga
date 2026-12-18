const locations = {
  campus: "IIT Delhi Collection Desk",
  library: "Green Park Library Drop-off",
  west: "Hauz Khas Collection Desk",
  sports: "Jangpura Collection Desk",
  depot: "Lajpat Nagar Collection Depot",
  saket: "Saket Collection Centre",
  crPark: "CR Park Collection Desk",
};

// Fictional travel times, in minutes, for the demo. The area stays in the browser.
const startingAreas = [
  {
    name: "Hauz Khas",
    times: { [locations.campus]: 4, [locations.library]: 8, [locations.west]: 3,
      [locations.sports]: 20, [locations.depot]: 15, [locations.saket]: 13, [locations.crPark]: 20 },
  },
  {
    name: "Lajpat Nagar",
    times: { [locations.campus]: 19, [locations.library]: 15, [locations.west]: 17,
      [locations.sports]: 9, [locations.depot]: 3, [locations.saket]: 24, [locations.crPark]: 14 },
  },
  {
    name: "Saket",
    times: { [locations.campus]: 18, [locations.library]: 14, [locations.west]: 17,
      [locations.sports]: 27, [locations.depot]: 22, [locations.saket]: 3, [locations.crPark]: 14 },
  },
];

module.exports = { locations, startingAreas };
