/**
 * CENTRAL GAME REGISTRY
 * ---------------------
 * Edit `playUrl` here to point each teleporter to your live game URL
 * (for example, a GitHub Pages deployment, itch.io page, or custom domain).
 *
 * To add a new game & themed room later:
 * Append another object to the `GAMES` array below. The 3D Lobby Atrium
 * automatically scales its arcade bays, doorways, colliders, and
 * teleporters to fit entries in this list.
 */

export type RoomTheme =
  | 'biolab'
  | 'mario'
  | 'spaceship'
  | 'stickman'
  | 'kartlstubn'
  | 'ciphermesh'
  | 'stickman_fighter'
  | 'sunline_drift'
  | 'trash_cash'
  | 'kangaroo_city'
  | 'organhaendler'
  | 'kokser_king'
  | 'spannwerk'
  | 'arcade';

export interface GameEntry {
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  /** Destination URL loaded in the current tab after teleporter voxelization completes. */
  playUrl: string;
  /** Source repository URL shown as reference metadata in the quick-jump directory. */
  repoUrl: string;
  /** Visual architecture theme used to build the room behind this game's door. */
  theme: RoomTheme;
  /** Primary hex accent color used for doorway signage, teleporter glow, and voxelization cubes. */
  accentColor: string;
  /** Secondary hex accent color for subtle lighting contrast inside the room. */
  secondaryColor: string;
  /** Short badge code displayed above the doorway arch. */
  wingCode: string;
  /** Optional floor indicator badge for upper-level portal wings. */
  floorLabel?: string;
}

export const GAMES: GameEntry[] = [
  {
    id: 'pathogenesis',
    title: 'Pathogenesis',
    subtitle: 'Neon Bio-Containment',
    tagline: 'Microbial outbreak survival inside a glowing containment facility.',
    playUrl: 'https://kakteen.github.io/Pathogenesis/',
    repoUrl: 'https://github.com/Kakteen/Pathogenesis',
    theme: 'biolab',
    accentColor: '#22D3EE',
    secondaryColor: '#4ADE80',
    wingCode: 'WING 01',
  },
  {
    id: 'infinite-mario',
    title: 'Infinite Mario',
    subtitle: 'Web & Mobile Platformer',
    tagline: 'Endless procedural mushroom kingdom runs built for desktop and touch.',
    playUrl: 'https://kakteen.github.io/Infinite-Mario/',
    repoUrl: 'https://github.com/Kakteen/Infinite-Mario',
    theme: 'mario',
    accentColor: '#FACC15',
    secondaryColor: '#EF4444',
    wingCode: 'WING 02',
  },
  {
    id: 'gaslight-together',
    title: 'GaslightTogether',
    subtitle: 'Deep-Space Social Intrigue',
    tagline: 'Cooperative deception and sabotage aboard an orbital starship.',
    playUrl: 'https://kakteen.github.io/GaslightTogether',
    repoUrl: 'https://github.com/Kakteen/GaslightTogether',
    theme: 'spaceship',
    accentColor: '#818CF8',
    secondaryColor: '#F97316',
    wingCode: 'WING 03',
  },
  {
    id: 'stickman-2d',
    title: 'Stickman2DPlatformer',
    subtitle: 'Jeder Sprung zählt · Neon 2D',
    tagline: 'Leap across glowing mint-teal platforms to reach the golden goal flag.',
    playUrl: 'https://kakteen.github.io/Stickman2DPlatformer/',
    repoUrl: 'https://github.com/Kakteen/Stickman2DPlatformer',
    theme: 'stickman',
    accentColor: '#6EE7B7',
    secondaryColor: '#FACC15',
    wingCode: 'WING 04',
  },
  {
    id: 'kartlstubn',
    title: 'Kartlstubn',
    subtitle: 'Bavarian Online Card Game',
    tagline: 'Schafkopf & traditional Bavarian Wirtshaus card tables live with friends.',
    playUrl: 'https://kakteen.github.io/kartlstubn/',
    repoUrl: 'https://github.com/Kakteen/kartlstubn',
    theme: 'kartlstubn',
    accentColor: '#38BDF8',
    secondaryColor: '#F59E0B',
    wingCode: 'WING 05',
  },
  {
    id: 'ciphermesh',
    title: 'CipherMesh',
    subtitle: 'Secure P2P Web Messenger',
    tagline: 'End-to-end encrypted decentralized mesh messaging directly in your browser.',
    playUrl: 'https://kakteen.github.io/CipherMesh/',
    repoUrl: 'https://github.com/Kakteen/CipherMesh',
    theme: 'ciphermesh',
    accentColor: '#10B981',
    secondaryColor: '#06B6D4',
    wingCode: 'WING 06',
  },
  {
    id: 'stickman-fighter',
    title: 'Stickman Fighter',
    subtitle: 'Arena Brawler · 1st Floor',
    tagline: 'Fast-paced stickman combat showdown inside a crimson sparring arena.',
    playUrl: 'https://kakteen.github.io/Stickman-fighter/',
    repoUrl: 'https://github.com/Kakteen/Stickman-fighter',
    theme: 'stickman_fighter',
    accentColor: '#EF4444',
    secondaryColor: '#F59E0B',
    wingCode: 'WING 07',
    floorLabel: '1F',
  },
  {
    id: 'sunline-drift',
    title: 'Sunline Drift',
    subtitle: 'Cozy Coastal Drifter · 1st Floor',
    tagline: 'Sunset coastal highway cruising and smooth corner drifts by the sea.',
    playUrl: 'https://kakteen.github.io/Sunline-drift/',
    repoUrl: 'https://github.com/Kakteen/Sunline-drift',
    theme: 'sunline_drift',
    accentColor: '#FB923C',
    secondaryColor: '#38BDF8',
    wingCode: 'WING 08',
    floorLabel: '1F',
  },
  {
    id: 'trash-cash-casino',
    title: 'Trash Cash Casino',
    subtitle: 'Back-Alley Street Gambling · 1st Floor',
    tagline: 'High-stakes alley dice, dumpster jackpots, and neon street hustles.',
    playUrl: 'https://kakteen.github.io/Trash-Cash-Casino/',
    repoUrl: 'https://github.com/Kakteen/Trash-Cash-Casino',
    theme: 'trash_cash',
    accentColor: '#FACC15',
    secondaryColor: '#EC4899',
    wingCode: 'WING 09',
    floorLabel: '1F',
  },
  {
    id: 'kangaroo-city',
    title: 'Kangaroo City',
    subtitle: 'Grüne Stadt · Straßen-Parcours · 1st Floor',
    tagline: 'Springe als Känguru durch eine sonnige grüne Stadt voller Straßen, Parks und Hochhäuser.',
    playUrl: 'https://kakteen.github.io/Kangaroo-City/',
    repoUrl: 'https://github.com/Kakteen/Kangaroo-City',
    theme: 'kangaroo_city',
    accentColor: '#4ADE80',
    secondaryColor: '#F59E0B',
    wingCode: 'WING 10',
    floorLabel: '1F',
  },
  {
    id: 'organhaendler',
    title: 'Organhändler-Simulator',
    subtitle: 'Nachtschicht · Schwarzer Van & Diskrete Fracht',
    tagline: 'Übernimm diskrete Organtransporte im schwarzen Van durch die nächtliche Landschaft.',
    playUrl: 'https://kakteen.github.io/Organhaendler-simulator/',
    repoUrl: 'https://github.com/Kakteen/Organhaendler-simulator',
    theme: 'organhaendler',
    accentColor: '#E11D48',
    secondaryColor: '#F59E0B',
    wingCode: 'WING 11',
  },
  {
    id: 'kokser-king',
    title: 'Kokser-King',
    subtitle: 'Downtown Kartell & Straßen-Imperium',
    tagline: 'Baue in Downtown dein Straßen-Imperium auf – Kurier, Kraut-Samen, Deals & Reviere.',
    playUrl: 'https://kakteen.github.io/Kokser-King/',
    repoUrl: 'https://github.com/Kakteen/Kokser-King',
    theme: 'kokser_king',
    accentColor: '#22C55E',
    secondaryColor: '#F59E0B',
    wingCode: 'WING 12',
  },
  {
    id: 'spannwerk',
    title: 'Spannwerk',
    subtitle: 'Brückenbau- & Statik-Simulator',
    tagline: 'Konstruiere tragfähige Fachwerk-, Seil- und Bogenbrücken über tiefe Schluchten unter Echtzeit-Last.',
    playUrl: 'https://kakteen.github.io/Spannwerk/',
    repoUrl: 'https://github.com/Kakteen/Spannwerk',
    theme: 'spannwerk',
    accentColor: '#38BDF8',
    secondaryColor: '#F59E0B',
    wingCode: 'WING 13',
  },
];
