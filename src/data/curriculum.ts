/* Starting curriculum for grades 7–12 at Andria Razmadze Kutaisi physics-mathematics school №41.
   A physics-mathematics school runs about a year ahead of the national programme, so grades follow
   the school's own exams (razmadze41.edu.ge, autumn resit exams 2025 for grades 7, 8, 10 and 11, and
   the 2024 entrance exam to grade 10, which covers grade 9):
     7   uniform motion, forces (friction, springs), pressure and fluids, density
     8   work, energy and power, levers and torque, heat, charges and simple circuits
     9   full mechanics: accelerated motion, free fall, dynamics, gravitation, momentum, statics
     10  electrostatics, current, magnetism and induction; molecular physics and gases
     11  oscillations and waves, AC current, optics
     12  quantum, atomic and nuclear physics, relativity, astrophysics
   The school publishes no exam for grades 9 (beyond the entrance one) and 12, nor for molecular
   physics, so those placements are the best reading of the sequence; the tutor should check them.

   Firestore holds the live copy. `npm run seed` creates what is missing; `npm run sync-curriculum`
   brings the grades of existing topics and subtopics in line with this file. */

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
    grades: [7],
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
    grades: [7, 9],
    subtopics: [
      { id: 'uniform-motion', name: 'Uniform straight-line motion' },
      { id: 'relative-motion', name: 'Relative motion' },
      { id: 'accelerated-motion', name: 'Uniformly accelerated motion', grades: [9] },
      { id: 'free-fall', name: 'Free fall', grades: [9] },
      { id: 'projectile-motion', name: 'Projectile motion', grades: [9] },
      { id: 'circular-motion', name: 'Uniform circular motion', grades: [9] },
      { id: 'motion-graphs', name: 'Motion graphs' },
    ],
  },
  {
    id: 'dynamics',
    name: 'Dynamics',
    grades: [7, 9],
    subtopics: [
      { id: 'newtons-laws', name: 'Newton’s laws', grades: [9] },
      { id: 'friction', name: 'Friction' },
      { id: 'elastic-force', name: 'Elastic force and Hooke’s law' },
      { id: 'weight-normal', name: 'Weight and normal force' },
      { id: 'inclined-plane', name: 'Inclined plane', grades: [9] },
      { id: 'connected-bodies', name: 'Connected bodies', grades: [9] },
    ],
  },
  {
    id: 'gravitation',
    name: 'Gravitation',
    grades: [9],
    subtopics: [
      { id: 'universal-gravitation', name: 'Law of universal gravitation' },
      { id: 'orbits', name: 'Satellites and orbital motion' },
      { id: 'weightlessness', name: 'Weightlessness and overload' },
    ],
  },
  {
    id: 'statics',
    name: 'Statics',
    grades: [8, 9],
    subtopics: [
      { id: 'equilibrium', name: 'Equilibrium conditions' },
      { id: 'torque', name: 'Moment of force (torque)' },
      { id: 'levers', name: 'Levers and simple machines' },
      { id: 'centre-of-mass', name: 'Centre of mass', grades: [9] },
    ],
  },
  {
    id: 'conservation-laws',
    name: 'Work, energy and momentum',
    grades: [8, 9],
    subtopics: [
      { id: 'work-power', name: 'Work and power' },
      { id: 'kinetic-potential', name: 'Kinetic and potential energy' },
      { id: 'energy-conservation', name: 'Conservation of mechanical energy' },
      { id: 'momentum', name: 'Momentum and impulse', grades: [9] },
      { id: 'collisions', name: 'Collisions', grades: [9] },
      { id: 'efficiency', name: 'Efficiency' },
    ],
  },
  {
    id: 'fluids',
    name: 'Pressure and fluids',
    grades: [7],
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
    grades: [8, 10],
    subtopics: [
      { id: 'temperature-heat', name: 'Temperature and heat' },
      { id: 'specific-heat', name: 'Specific heat capacity' },
      { id: 'phase-changes', name: 'Melting, boiling and evaporation' },
      { id: 'ideal-gas', name: 'Ideal gas laws', grades: [10] },
      { id: 'first-law', name: 'First law of thermodynamics', grades: [10] },
      { id: 'heat-engines', name: 'Heat engines and efficiency' },
      { id: 'molecular-kinetic', name: 'Molecular-kinetic theory', grades: [10] },
    ],
  },
  {
    id: 'electricity',
    name: 'Electricity',
    grades: [8, 10],
    subtopics: [
      { id: 'electric-charge', name: 'Electric charge' },
      { id: 'coulombs-law', name: 'Coulomb’s law' },
      { id: 'electric-field', name: 'Electric field', grades: [10] },
      { id: 'electric-potential', name: 'Electric potential and voltage', grades: [10] },
      { id: 'capacitance', name: 'Electrical capacitance', grades: [10] },
      { id: 'capacitors', name: 'Capacitors', grades: [10] },
      { id: 'current-resistance', name: 'Current and resistance' },
      { id: 'ohms-law', name: 'Ohm’s law' },
      { id: 'circuits', name: 'Series and parallel circuits' },
      { id: 'electric-power', name: 'Electric work and power' },
      { id: 'emf', name: 'EMF and internal resistance', grades: [10] },
    ],
  },
  {
    id: 'magnetism',
    name: 'Magnetism and electromagnetic induction',
    grades: [8, 10, 11],
    subtopics: [
      { id: 'magnetic-field', name: 'Magnetic field', grades: [8, 10] },
      { id: 'ampere-force', name: 'Ampère force', grades: [10] },
      { id: 'lorentz-force', name: 'Lorentz force', grades: [10] },
      { id: 'induction', name: 'Electromagnetic induction', grades: [10] },
      { id: 'self-induction', name: 'Self-induction and inductance', grades: [10] },
      { id: 'ac-current', name: 'Alternating current', grades: [11] },
    ],
  },
  {
    id: 'oscillations-waves',
    name: 'Oscillations and waves',
    grades: [11],
    subtopics: [
      { id: 'mechanical-oscillations', name: 'Mechanical oscillations' },
      { id: 'pendulum', name: 'Pendulums' },
      { id: 'mechanical-waves', name: 'Mechanical waves' },
      { id: 'sound', name: 'Sound' },
      { id: 'em-oscillations', name: 'Electromagnetic oscillations' },
      { id: 'em-waves', name: 'Electromagnetic waves' },
    ],
  },
  {
    id: 'optics',
    name: 'Optics',
    grades: [11],
    subtopics: [
      { id: 'reflection', name: 'Reflection and mirrors' },
      { id: 'refraction', name: 'Refraction' },
      { id: 'lenses', name: 'Lenses and image formation' },
      { id: 'optical-instruments', name: 'Optical instruments' },
      { id: 'interference', name: 'Interference' },
      { id: 'diffraction', name: 'Diffraction' },
      { id: 'dispersion', name: 'Dispersion and polarisation' },
    ],
  },
  {
    id: 'modern-physics',
    name: 'Quantum, atomic and nuclear physics',
    grades: [12],
    subtopics: [
      { id: 'atom-structure', name: 'Structure of the atom' },
      { id: 'radioactivity', name: 'Radioactivity' },
      { id: 'nuclear-reactions', name: 'Nuclear reactions' },
      { id: 'photoelectric', name: 'Photoelectric effect' },
      { id: 'photons', name: 'Photons and wave–particle duality' },
      { id: 'bohr-model', name: 'Bohr model and spectra' },
      { id: 'binding-energy', name: 'Mass defect and binding energy' },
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
