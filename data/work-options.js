// Field form definitions. Names are entered by workers, never fictional suggestions.
const recordKinds = [
  { value: 'school_payment', label: 'School payment', icon: 'cap', hint: 'Fees, uniforms or supplies paid for a student' },
  { value: 'water_station', label: 'Water station work', icon: 'water', hint: 'A tank, toilet, shower or sink at a home' },
  { value: 'home_visit', label: 'Home visit', icon: 'home', hint: 'Visiting a family to see what they need' },
  { value: 'business_update', label: 'Business update', icon: 'briefcase', hint: 'Staff, sales or progress at an SR&C business' },
];
module.exports = {
  recordKinds,
  waterStages: ['Started work', 'Tank installed', 'Finished and working'],
  visitNeeds: ['School fees', 'Water or sanitation', 'Home repair', 'Food or health', 'Work or income'],
  currencies: ['SBD', 'USD'],
};
