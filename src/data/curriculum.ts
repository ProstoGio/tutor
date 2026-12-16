/* DRAFT starting curriculum for grades 7–12, loosely following the Georgian national physics programme.
   It only seeds Firestore once (npm run seed); afterwards the admin manages topics in the admin panel.
   The tutor should review it — grade ranges in particular vary between schools and textbooks. */

import type { Grade } from '@/lib/school-year'

export interface CurriculumTopic {
  id: string
  name: string
  grades: Grade[]
  subtopics: { id: string; name: string; grades?: Grade[] }[]
}

export const CURRICULUM: CurriculumTopic[] = [
  {
    id: 'measurement',
    name: 'Physical quantities and measurement',
    grades: [7, 8],
    subtopics: [
      { id: 'si-units', name: 'SI units and prefixes' },
      { id: 'measurement-errors', name: 'Measurement and uncertainty' },
      { id: 'scalars-vectors', name: 'Scalars and vectors' },
      { id: 'density', name: 'Mass, volume and density' },
    ],
  },
  {
    id: 'kinematics',
    name: 'Kinematics',
    grades: [7, 9, 10],
    subtopics: [
      { id: 'uniform-motion', name: 'Uniform straight-line motion' },
      { id: 'relative-motion', name: 'Relative motion' },
      { id: 'accelerated-motion', name: 'Uniformly accelerated motion', grades: [9, 10] },
      { id: 'free-fall', name: 'Free fall', grades: [9, 10] },
      { id: 'projectile-motion', name: 'Projectile motion', grades: [10] },
      { id: 'circular-motion', name: 'Uniform circular motion', grades: [9, 10] },
      { id: 'motion-graphs', name: 'Motion graphs' },
    ],
  },
  {
    id: 'dynamics',
    name: 'Dynamics',
    grades: [8, 9, 10],
    subtopics: [
      { id: 'newtons-laws', name: 'Newton’s laws' },
      { id: 'friction', name: 'Friction' },
      { id: 'elastic-force', name: 'Elastic force and Hooke’s law' },
      { id: 'weight-normal', name: 'Weight and normal force' },
      { id: 'inclined-plane', name: 'Inclined plane', grades: [9, 10] },
      { id: 'connected-bodies', name: 'Connected bodies', grades: [10] },
    ],
  },
  {
    id: 'gravitation',
    name: 'Gravitation',
    grades: [9, 10],
    subtopics: [
      { id: 'universal-gravitation', name: 'Law of universal gravitation' },
      { id: 'orbits', name: 'Satellites and orbital motion' },
      { id: 'weightlessness', name: 'Weightlessness and overload' },
    ],
  },
  {
    id: 'statics',
    name: 'Statics',
    grades: [8, 10],
    subtopics: [
      { id: 'equilibrium', name: 'Equilibrium conditions' },
      { id: 'torque', name: 'Moment of force (torque)' },
      { id: 'levers', name: 'Levers and simple machines' },
      { id: 'centre-of-mass', name: 'Centre of mass' },
    ],
  },
  {
    id: 'conservation-laws',
    name: 'Work, energy and momentum',
    grades: [8, 9, 10],
    subtopics: [
      { id: 'work-power', name: 'Work and power' },
      { id: 'kinetic-potential', name: 'Kinetic and potential energy' },
      { id: 'energy-conservation', name: 'Conservation of mechanical energy' },
      { id: 'momentum', name: 'Momentum and impulse', grades: [9, 10] },
      { id: 'collisions', name: 'Collisions', grades: [10] },
      { id: 'efficiency', name: 'Efficiency' },
    ],
  },
  {
    id: 'fluids',
    name: 'Pressure and fluids',
    grades: [7, 8],
    subtopics: [
      { id: 'pressure', name: 'Pressure of solids' },
      { id: 'hydrostatic-pressure', name: 'Hydrostatic pressure' },
      { id: 'pascals-law', name: 'Pascal’s law' },
      { id: 'archimedes', name: 'Archimedes’ principle' },
      { id: 'atmospheric-pressure', name: 'Atmospheric pressure' },
    ],
  },
  {
    id: 'thermodynamics',
    name: 'Thermodynamics and molecular physics',
    grades: [8, 10, 11],
    subtopics: [
      { id: 'temperature-heat', name: 'Temperature and heat' },
      { id: 'specific-heat', name: 'Specific heat capacity', grades: [8, 10] },
      { id: 'phase-changes', name: 'Melting, boiling and evaporation', grades: [8, 10] },
      { id: 'ideal-gas', name: 'Ideal gas laws', grades: [10, 11] },
      { id: 'first-law', name: 'First law of thermodynamics', grades: [10, 11] },
      { id: 'heat-engines', name: 'Heat engines and efficiency', grades: [10, 11] },
      { id: 'molecular-kinetic', name: 'Molecular-kinetic theory', grades: [10, 11] },
    ],
  },
  {
    id: 'electricity',
    name: 'Electricity',
    grades: [8, 9, 11],
    subtopics: [
      { id: 'electric-charge', name: 'Electric charge' },
      { id: 'coulombs-law', name: 'Coulomb’s law' },
      { id: 'electric-field', name: 'Electric field', grades: [9, 11] },
      { id: 'electric-potential', name: 'Electric potential and voltage', grades: [9, 11] },
      { id: 'capacitance', name: 'Electrical capacitance', grades: [11] },
      { id: 'capacitors', name: 'Capacitors', grades: [11] },
      { id: 'current-resistance', name: 'Current and resistance' },
      { id: 'ohms-law', name: 'Ohm’s law' },
      { id: 'circuits', name: 'Series and parallel circuits' },
      { id: 'electric-power', name: 'Electric work and power' },
      { id: 'emf', name: 'EMF and internal resistance', grades: [11] },
    ],
  },
  {
    id: 'magnetism',
    name: 'Magnetism and electromagnetic induction',
    grades: [8, 11],
    subtopics: [
      { id: 'magnetic-field', name: 'Magnetic field' },
      { id: 'ampere-force', name: 'Ampère force' },
      { id: 'lorentz-force', name: 'Lorentz force', grades: [11] },
      { id: 'induction', name: 'Electromagnetic induction', grades: [11] },
      { id: 'self-induction', name: 'Self-induction and inductance', grades: [11] },
      { id: 'ac-current', name: 'Alternating current', grades: [11] },
    ],
  },
  {
    id: 'oscillations-waves',
    name: 'Oscillations and waves',
    grades: [9, 11],
    subtopics: [
      { id: 'mechanical-oscillations', name: 'Mechanical oscillations' },
      { id: 'pendulum', name: 'Pendulums' },
      { id: 'mechanical-waves', name: 'Mechanical waves' },
      { id: 'sound', name: 'Sound' },
      { id: 'em-oscillations', name: 'Electromagnetic oscillations', grades: [11] },
      { id: 'em-waves', name: 'Electromagnetic waves', grades: [11] },
    ],
  },
  {
    id: 'optics',
    name: 'Optics',
    grades: [9, 11],
    subtopics: [
      { id: 'reflection', name: 'Reflection and mirrors' },
      { id: 'refraction', name: 'Refraction' },
      { id: 'lenses', name: 'Lenses and image formation' },
      { id: 'optical-instruments', name: 'Optical instruments' },
      { id: 'interference', name: 'Interference', grades: [11] },
      { id: 'diffraction', name: 'Diffraction', grades: [11] },
      { id: 'dispersion', name: 'Dispersion and polarisation', grades: [11] },
    ],
  },
  {
    id: 'modern-physics',
    name: 'Quantum, atomic and nuclear physics',
    grades: [9, 12],
    subtopics: [
      { id: 'atom-structure', name: 'Structure of the atom' },
      { id: 'radioactivity', name: 'Radioactivity' },
      { id: 'nuclear-reactions', name: 'Nuclear reactions' },
      { id: 'photoelectric', name: 'Photoelectric effect', grades: [12] },
      { id: 'photons', name: 'Photons and wave–particle duality', grades: [12] },
      { id: 'bohr-model', name: 'Bohr model and spectra', grades: [12] },
      { id: 'binding-energy', name: 'Mass defect and binding energy', grades: [12] },
    ],
  },
  {
    id: 'relativity',
    name: 'Special relativity',
    grades: [12],
    subtopics: [
      { id: 'postulates', name: 'Einstein’s postulates' },
      { id: 'time-dilation', name: 'Time dilation and length contraction' },
      { id: 'mass-energy', name: 'Mass–energy equivalence' },
    ],
  },
  {
    id: 'astrophysics',
    name: 'Astrophysics',
    grades: [12],
    subtopics: [
      { id: 'solar-system', name: 'The solar system' },
      { id: 'stars', name: 'Stars and their evolution' },
      { id: 'cosmology', name: 'Galaxies and cosmology' },
    ],
  },
]
