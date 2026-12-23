/**
 * The photo behind a name: the most famous sight of the place. It is found by the name on the space, so
 * a space that the host calls Paris shows the Eiffel Tower on any board, and one with a name of their own
 * is plain. Every photo has its sky cut out, because the board draws one sky behind them all. Who took
 * them is in credits.ts.
 */
export interface Sight { file: string; sight: string }

export const SIGHTS: Readonly<Record<string, Sight>> = {
  Luxor: { file: 'luxor', sight: 'Luxor Temple' },
  Cairo: { file: 'cairo', sight: 'Great Sphinx of Giza' },
  Mumbai: { file: 'mumbai', sight: 'Gateway of India' },
  Delhi: { file: 'delhi', sight: 'India Gate' },
  Agra: { file: 'agra', sight: 'Taj Mahal' },
  Seville: { file: 'seville', sight: 'Plaza de España' },
  Madrid: { file: 'madrid', sight: 'Metropolis Building' },
  Barcelona: { file: 'barcelona', sight: 'Sagrada Família' },
  Osaka: { file: 'osaka', sight: 'Osaka Castle' },
  Kyoto: { file: 'kyoto', sight: 'Golden Pavilion' },
  Tokyo: { file: 'tokyo', sight: 'Tokyo Tower' },
  Pisa: { file: 'pisa', sight: 'Leaning Tower' },
  Venice: { file: 'venice', sight: 'Santa Maria della Salute' },
  Rome: { file: 'rome', sight: 'Colosseum' },
  Marseille: { file: 'marseille', sight: 'Notre-Dame de la Garde' },
  Lyon: { file: 'lyon', sight: 'Notre-Dame de Fourvière' },
  Paris: { file: 'paris', sight: 'Eiffel Tower' },
  Liverpool: { file: 'liverpool', sight: 'Royal Liver Building' },
  Edinburgh: { file: 'edinburgh', sight: 'Edinburgh Castle' },
  London: { file: 'london', sight: 'Big Ben' },
  'San Francisco': { file: 'sanfrancisco', sight: 'Golden Gate Bridge' },
  'New York': { file: 'newyork', sight: 'Statue of Liberty' },
  Warangal: { file: 'warangal', sight: 'Warangal Fort' },
  Hyderabad: { file: 'hyderabad', sight: 'Charminar' },
  Lucknow: { file: 'lucknow', sight: 'Rumi Darwaza' },
  Varanasi: { file: 'varanasi', sight: 'Ghats on the Ganges' },
  Jodhpur: { file: 'jodhpur', sight: 'Mehrangarh Fort' },
  Udaipur: { file: 'udaipur', sight: 'City Palace' },
  Jaipur: { file: 'jaipur', sight: 'Hawa Mahal' },
  Darjeeling: { file: 'darjeeling', sight: 'Himalayan Railway' },
  Howrah: { file: 'howrah', sight: 'Howrah Bridge' },
  Kolkata: { file: 'kolkata', sight: 'Victoria Memorial' },
  Thanjavur: { file: 'thanjavur', sight: 'Brihadisvara Temple' },
  Madurai: { file: 'madurai', sight: 'Meenakshi Temple' },
  Chennai: { file: 'chennai', sight: 'Chennai Central' },
  Hampi: { file: 'hampi', sight: 'Stone Chariot' },
  Mysuru: { file: 'mysuru', sight: 'Mysore Palace' },
  Bengaluru: { file: 'bengaluru', sight: 'Vidhana Soudha' },
  Nagpur: { file: 'nagpur', sight: 'Deekshabhoomi' },
  Pune: { file: 'pune', sight: 'Aga Khan Palace' },
  'Old Delhi': { file: 'olddelhi', sight: 'Red Fort' },
  'New Delhi': { file: 'delhi', sight: 'India Gate' },
  'Dubai Airport': { file: 'plane1', sight: '' },
  'Changi Airport': { file: 'plane2', sight: '' },
  'Heathrow Airport': { file: 'plane3', sight: '' },
  'JFK Airport': { file: 'plane4', sight: '' },
  'Secunderabad Junction': { file: 'train1', sight: 'Rajdhani Express' },
  'Howrah Junction': { file: 'train2', sight: 'Jan Shatabdi Express' },
  'Kanpur Central': { file: 'train3', sight: 'Jan Shatabdi Express' },
  'Mumbai CSMT': { file: 'mumbaicst', sight: 'Chhatrapati Shivaji Terminus' },
};

// Not even the small ones belong into the program: most matches show half of them.
const FILES = import.meta.glob<string>('../photos/*.webp', { eager: true, query: '?url&no-inline', import: 'default' });

export interface Photo {
  /** What it shows; empty for a plane, which could be anywhere. */
  sight: string;
  /** For the board, with room for the name in the sky. */
  small: string;
  /** Four by three, for the title deed. */
  large: string;
}
export function photoOf(name: string): Photo | null {
  const found = Object.hasOwn(SIGHTS, name) ? SIGHTS[name]! : null;
  return found && { sight: found.sight, small: FILES[`../photos/${found.file}.webp`]!, large: FILES[`../photos/${found.file}-large.webp`]! };
}
