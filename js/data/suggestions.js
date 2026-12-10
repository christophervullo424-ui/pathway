/*
  Courses PATHWAY suggests when a plan needs to fill a requirement that any of
  many courses can meet. All are real Kent State courses from the 2026–2027
  catalog. Kent Core lists are a selection, not the full approved list.
*/

/** Kent Core suggestions by category, in the order the route planner tries them. */
export const KENT_CORE_PICKS = {
  KHUM: ['HIST 11051', 'PHIL 21001', 'HIST 11050', 'PHIL 11001', 'ENG 22071', 'CLAS 21404', 'REL 11020', 'ENG 21054'],
  KFA: ['MUS 22121', 'ARTH 12001', 'THEA 11000', 'ARTH 22007', 'MUS 22111', 'DAN 27076', 'ARCH 10001'],
  KSS: ['PSYC 11762', 'SOC 12050', 'GEOG 22061', 'ANTH 18210', 'MDJ 20001'],
  /** Lecture first, then its matching lab. */
  KBS: ['BSCI 10001', 'BSCI 10003', 'ESCI 11040', 'ESCI 11041', 'CHEM 10030', 'CHEM 10031', 'PHY 21430', 'PHY 21431', 'GEOG 21062', 'GEOG 21063', 'BSCI 10002', 'NUTR 23511'],
  KADL: ['PHIL 11009', 'MCLS 20001'],
};

/** The American Civic Literacy courses: HIST 12061 also counts as Kent Core Humanities, POL 10101 as Social Sciences. */
export const CIVIC_PICKS = ['HIST 12061', 'POL 10101'];

/** Upper-division ECON electives for the Economics major, ones with straightforward prerequisites. */
export const ECON_ELECTIVE_PICKS = ['ECON 42075', 'ECON 42076', 'ECON 42070', 'ECON 32084', 'ECON 42085', 'ECON 42086', 'ECON 42081', 'ECON 42072', 'ECON 32051'];

/** General elective suggestions, upper-division first, from business minors open to any B.B.A. student. */
export const GENERAL_ELECTIVE_PICKS = [
  'MGMT 34165',
  'MGMT 34185',
  'BUS 30234',
  'FIN 36063',
  'ECON 32025',
  'HRM 34180',
  'MKTG 35035',
  'MKTG 35056',
  'CIS 34054',
  'MGMT 34157',
  'ECON 42085',
  'ECON 32084',
  'ENTR 27056',
  'PSYC 21211',
  'GEOG 17063',
];
