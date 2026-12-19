/**
 * @fileoverview Class-wise CBSE/NCERT Maths problem bank for Classes 5 through 10.
 *
 * Provides curated, curriculum-aligned problems organized by class level (`Class 5`
 * to `Class 10`), complete with multi-line working starters, classic mistake lines,
 * CBSE step-marking schemes, expected mistake indices/categories, and known answers
 * for evaluation.
 */

import type { ClassLevel, MathProblem } from '../types/guru';

export const CURRICULUM_PROBLEMS: MathProblem[] = [
  // --- Class 5 ---
  {
    id: 'c5-borrowing-subtraction',
    title: '4-Digit Subtraction with Borrowing',
    statement: 'Subtract 1678 from 5032 step by step.',
    topic: 'Subtraction & Borrowing',
    classLevel: 'Class 5',
    sampleSteps: ['  5 0 3 2', '- 1 6 7 8', '---------'],
    sampleMistakeLine: '  4 6 4 6   (subtracted smaller digit from larger without borrowing across zero)',
    knownAnswer: '3354',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Correct arrangement & units/tens borrowing', marks: 1 },
        { label: 'Borrowing across hundreds zero (50 -> 49)', marks: 1 },
        { label: 'Final difference 3354', marks: 1 },
      ],
    },
  },
  {
    id: 'c5-place-value-multiplication',
    title: '2-Digit Multiplication & Place Value',
    statement: 'Multiply 34 × 26 step by step.',
    topic: 'Multiplication & Place Value',
    classLevel: 'Class 5',
    sampleSteps: ['34 × 6 = 204', '34 × 2 = 68'],
    sampleMistakeLine: '204 + 68 = 272   (missed place value 0 when multiplying by tens digit 2)',
    knownAnswer: '884',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Units partial product 34 × 6 = 204', marks: 1 },
        { label: 'Tens partial product 34 × 20 = 680', marks: 1 },
        { label: 'Final sum 884', marks: 1 },
      ],
    },
  },
  {
    id: 'c5-square-area-perimeter',
    title: 'Square Board Area vs Perimeter',
    statement: 'A square carrom board has side 12 cm. Find its area.',
    topic: 'Area vs Perimeter',
    classLevel: 'Class 5',
    sampleSteps: ['Side of square = 12 cm', 'Area = 4 × Side'],
    sampleMistakeLine: 'Area = 4 × 12 = 48 cm²   (used perimeter formula 4 × side instead of side × side)',
    knownAnswer: '144',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Recall Area of square = Side × Side', marks: 1 },
        { label: 'Substitute 12 × 12', marks: 1 },
        { label: 'Final area 144 sq cm with unit', marks: 1 },
      ],
    },
  },

  // --- Class 6 ---
  {
    id: 'c6-carry-addition',
    title: '3-Digit Addition with Carry',
    statement: 'Add 478 + 365 step by step.',
    topic: 'Whole Numbers & Carrying',
    classLevel: 'Class 6',
    sampleSteps: ['  4 7 8', '+ 3 6 5', '---------'],
    sampleMistakeLine: '  7 3 3   (forgot to carry 1 from tens & units)',
    expectedMistakeIndex: 3,
    expectedMistakeCategory: 'Carry-over omission',
    knownAnswer: '843',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Units column & carry 1', marks: 1 },
        { label: 'Tens column & carry 1', marks: 1 },
        { label: 'Hundreds sum & final answer', marks: 1 },
      ],
    },
  },
  {
    id: 'c6-hcf-lcm',
    title: 'LCM of Two Numbers',
    statement: 'Find the LCM of 12 and 18 using prime factorization.',
    topic: 'Playing with Numbers (LCM)',
    classLevel: 'Class 6',
    sampleSteps: ['12 = 2 × 2 × 3', '18 = 2 × 3 × 3'],
    sampleMistakeLine: 'LCM = 2 × 3 = 6   (computed HCF instead of LCM)',
    expectedMistakeIndex: 3,
    expectedMistakeCategory: 'LCM vs HCF confusion',
    knownAnswer: '36',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Prime factorization of 12 and 18', marks: 1 },
        { label: 'Highest powers of primes', marks: 1 },
        { label: 'Product & final LCM', marks: 1 },
      ],
    },
  },
  {
    id: 'c6-perimeter-rectangle',
    title: 'Perimeter of a Rectangular Park',
    statement: 'A rectangular park is 35 m long and 20 m wide. Find its perimeter.',
    topic: 'Mensuration',
    classLevel: 'Class 6',
    sampleSteps: ['Length = 35 m, Breadth = 20 m', 'Perimeter = 2 × (Length + Breadth)'],
    sampleMistakeLine: '= 2 × 35 + 20 = 90 m   (missing brackets around L + B)',
    expectedMistakeIndex: 3,
    expectedMistakeCategory: 'Missing brackets / order of operations',
    knownAnswer: '110',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Perimeter formula 2(L + B)', marks: 1 },
        { label: 'Substitution 2 × (35 + 20)', marks: 1 },
        { label: 'Final value with unit', marks: 1 },
      ],
    },
  },

  // --- Class 7 ---
  {
    id: 'c7-fractions-lcm',
    title: 'Adding Unlike Fractions',
    statement: 'Simplify: 2/3 + 3/4',
    topic: 'Fractions & Decimals',
    classLevel: 'Class 7',
    sampleSteps: ['2/3 + 3/4', 'LCM(3, 4) = 12'],
    sampleMistakeLine: '= (2 + 3) / 12 = 5/12   (skipped scaling numerators)',
    expectedMistakeIndex: 3,
    expectedMistakeCategory: 'Fraction numerator scaling omission',
    knownAnswer: '17/12',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Common denominator LCM(3, 4) = 12', marks: 1 },
        { label: 'Equivalent fractions 8/12 + 9/12', marks: 1 },
        { label: 'Final sum 17/12', marks: 1 },
      ],
    },
  },
  {
    id: 'c7-integers-signs',
    title: 'Integer Multiplication & Addition',
    statement: 'Evaluate: (-6) × 4 + (-8) × (-2)',
    topic: 'Integers',
    classLevel: 'Class 7',
    sampleSteps: ['(-6) × 4 = -24', '(-8) × (-2) = -16'],
    sampleMistakeLine: '= -24 + (-16) = -40   (check negative × negative sign)',
    expectedMistakeIndex: 2,
    expectedMistakeCategory: 'Sign flip error',
    knownAnswer: '-8',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'First product (-6) × 4 = -24', marks: 1 },
        { label: 'Second product (-8) × (-2) = +16', marks: 1 },
        { label: 'Final sum -8', marks: 1 },
      ],
    },
  },
  {
    id: 'c7-simple-equation',
    title: 'Simple Linear Equation',
    statement: 'Solve for p: 2p + 7 = 19',
    topic: 'Simple Equations',
    classLevel: 'Class 7',
    sampleSteps: ['2p + 7 = 19', '2p = 19 + 7'],
    sampleMistakeLine: '2p = 26 -> p = 13   (added 7 instead of subtracting)',
    expectedMistakeIndex: 2,
    expectedMistakeCategory: 'Transposition sign error',
    knownAnswer: '6',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Transposing +7 to RHS as -7', marks: 1 },
        { label: 'Simplifying 2p = 12', marks: 1 },
        { label: 'Final solution p = 6', marks: 1 },
      ],
    },
  },

  // --- Class 8 ---
  {
    id: 'c8-linear-transposition',
    title: 'Linear Equation in One Variable',
    statement: 'Solve for x: 3x - 7 = 14',
    topic: 'Linear Equations',
    classLevel: 'Class 8',
    sampleSteps: ['3x - 7 = 14', '3x = 14 - 7'],
    sampleMistakeLine: '3x = 7 -> x = 7/3   (sign error when transposing -7)',
    expectedMistakeIndex: 2,
    expectedMistakeCategory: 'Transposition sign error',
    knownAnswer: '7',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Transposing -7 to +7 on RHS', marks: 1 },
        { label: 'Simplifying 3x = 21', marks: 1 },
        { label: 'Final root x = 7', marks: 1 },
      ],
    },
  },
  {
    id: 'c8-brackets-distributive',
    title: 'Distributive Law with Negatives',
    statement: 'Solve for x: 2(x - 3) - 4(x + 1) = 6',
    topic: 'Algebraic Expressions',
    classLevel: 'Class 8',
    sampleSteps: ['2(x - 3) - 4(x + 1) = 6', '2x - 6 - 4x + 4 = 6'],
    sampleMistakeLine: '-2x - 2 = 6   (watch -4 times +1)',
    expectedMistakeIndex: 2,
    expectedMistakeCategory: 'Distributive sign error',
    knownAnswer: '-8',
    markingScheme: {
      totalMarks: 4,
      steps: [
        { label: 'Expand 2(x - 3) = 2x - 6', marks: 1 },
        { label: 'Expand -4(x + 1) = -4x - 4', marks: 1 },
        { label: 'Combine terms -2x - 10 = 6', marks: 1 },
        { label: 'Solve x = -8', marks: 1 },
      ],
    },
  },
  {
    id: 'c8-exponents-powers',
    title: 'Laws of Exponents',
    statement: 'Simplify and express as a power of 2: (2⁵ × 2³) ÷ 2⁴',
    topic: 'Exponents & Powers',
    classLevel: 'Class 8',
    sampleSteps: ['2⁵ × 2³ = 2^(5×3) = 2¹⁵'],
    sampleMistakeLine: '2¹⁵ ÷ 2⁴ = 2¹¹   (multiplied exponents instead of adding)',
    expectedMistakeIndex: 1,
    expectedMistakeCategory: 'Exponent law error',
    knownAnswer: '16',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Product rule 2^(5+3) = 2^8', marks: 1 },
        { label: 'Quotient rule 2^(8-4)', marks: 1 },
        { label: 'Final power 2^4', marks: 1 },
      ],
    },
  },

  // --- Class 9 ---
  {
    id: 'c9-pythagoras',
    title: 'Right Triangle Hypotenuse',
    statement: 'A right triangle has legs AB = 6 cm and BC = 8 cm. Find hypotenuse AC.',
    topic: 'Triangles & Pythagoras',
    classLevel: 'Class 9',
    sampleSteps: ['AC² = AB² + BC²', 'AC² = 6² + 8² = 36 + 64'],
    sampleMistakeLine: 'AC = 100 cm   (forgot square root at final step)',
    expectedMistakeIndex: 3,
    expectedMistakeCategory: 'Square root omission',
    knownAnswer: '10',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Pythagoras theorem AC² = AB² + BC²', marks: 1 },
        { label: 'Substitution & sum AC² = 100', marks: 1 },
        { label: 'Square root AC = 10 cm', marks: 1 },
      ],
    },
  },
  {
    id: 'c9-polynomial-identity',
    title: 'Algebraic Identity Expansion',
    statement: 'Expand using an identity: (2x - 3y)²',
    topic: 'Polynomials',
    classLevel: 'Class 9',
    sampleSteps: ['(a - b)² = a² - 2ab + b²', '= (2x)² - 2(2x)(3y) - (3y)²'],
    sampleMistakeLine: '= 4x² - 12xy - 9y²   (check sign of b² term)',
    expectedMistakeIndex: 2,
    expectedMistakeCategory: 'Sign flip error',
    knownAnswer: '4x² - 12xy + 9y²',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'State identity (a - b)² = a² - 2ab + b²', marks: 1 },
        { label: 'Substitute a = 2x, b = 3y', marks: 1 },
        { label: 'Simplified expansion 4x² - 12xy + 9y²', marks: 1 },
      ],
    },
  },
  {
    id: 'c9-linear-two-vars',
    title: 'Verify Solution of Linear Equation',
    statement: 'Find the value of k if x = 2, y = 1 is a solution of 2x + 3y = k.',
    topic: 'Linear Equations in Two Variables',
    classLevel: 'Class 9',
    sampleSteps: ['2x + 3y = k', 'Put x = 1, y = 2 -> 2(1) + 3(2) = k'],
    sampleMistakeLine: 'k = 2 + 6 = 8   (swapped x and y values)',
    expectedMistakeIndex: 2,
    expectedMistakeCategory: 'Variable substitution swap',
    knownAnswer: '7',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'Identify x = 2, y = 1', marks: 1 },
        { label: 'Substitute 2(2) + 3(1) = k', marks: 1 },
        { label: 'Compute k = 7', marks: 1 },
      ],
    },
  },

  // --- Class 10 ---
  {
    id: 'c10-quadratic-roots',
    title: 'Factoring a Quadratic Equation',
    statement: 'Find the roots of x² - 5x + 6 = 0 by splitting the middle term.',
    topic: 'Quadratic Equations',
    classLevel: 'Class 10',
    sampleSteps: ['x² - 5x + 6 = 0', 'x² - 2x - 3x + 6 = 0'],
    sampleMistakeLine: 'x(x - 2) + 3(x - 2) = 0   (check sign of common factor -3)',
    expectedMistakeIndex: 3,
    expectedMistakeCategory: 'Sign flip on factoring',
    knownAnswer: '2, 3',
    markingScheme: {
      totalMarks: 4,
      steps: [
        { label: 'Split middle term -5x = -2x - 3x', marks: 1 },
        { label: 'Factor x(x - 2) - 3(x - 2) = 0', marks: 1 },
        { label: 'Factored form (x - 2)(x - 3) = 0', marks: 1 },
        { label: 'Final roots x = 2, 3', marks: 1 },
      ],
    },
  },
  {
    id: 'c10-trig-identity',
    title: 'Trigonometric Ratio Evaluation',
    statement: 'If sin A = 3/5 for an acute angle A, find cos A and tan A.',
    topic: 'Trigonometry',
    classLevel: 'Class 10',
    sampleSteps: ['sin A = Opposite / Hypotenuse = 3 / 5', 'Base² = 5² - 3² = 25 - 9 = 16'],
    sampleMistakeLine: 'cos A = 4/3   (swapped Hypotenuse & Opposite)',
    expectedMistakeIndex: 3,
    expectedMistakeCategory: 'Ratio numerator/denominator swap',
    knownAnswer: '4/5',
    markingScheme: {
      totalMarks: 4,
      steps: [
        { label: 'Identify P = 3k, H = 5k', marks: 1 },
        { label: 'Find Base B = 4k via Pythagoras', marks: 1 },
        { label: 'Compute cos A = 4/5', marks: 1 },
        { label: 'Compute tan A = 3/4', marks: 1 },
      ],
    },
  },
  {
    id: 'c10-arithmetic-progression',
    title: 'Nth Term of an AP',
    statement: 'Find the 10th term of the AP: 3, 7, 11, 15, ...',
    topic: 'Arithmetic Progressions',
    classLevel: 'Class 10',
    sampleSteps: ['a = 3, d = 7 - 3 = 4, n = 10', 'a₁₀ = a + n × d'],
    sampleMistakeLine: 'a₁₀ = 3 + 10 × 4 = 43   (used n instead of n - 1)',
    expectedMistakeIndex: 2,
    expectedMistakeCategory: 'Formula index (n vs n-1) error',
    knownAnswer: '39',
    markingScheme: {
      totalMarks: 3,
      steps: [
        { label: 'State a = 3, d = 4, formula a + (n-1)d', marks: 1 },
        { label: 'Substitute 3 + (10 - 1) × 4', marks: 1 },
        { label: 'Final value a₁₀ = 39', marks: 1 },
      ],
    },
  },
];

/**
 * Returns all curriculum problems belonging to a specific class level.
 *
 * @param classLevel - Target school class (`Class 6` through `Class 10`).
 * @returns Filtered list of problems for that class.
 */
export function getProblemsByClass(classLevel: ClassLevel): MathProblem[] {
  return CURRICULUM_PROBLEMS.filter((p) => p.classLevel === classLevel);
}
