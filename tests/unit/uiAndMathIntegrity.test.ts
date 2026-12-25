import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { isOrthogonallyConnected } from '../../src/components/InteractiveGames/AreaPerimeterGrid';

const readSrc = (relPath: string) =>
  fs.readFileSync(path.resolve(__dirname, '../../', relPath), 'utf8');

describe('UI, Pedagogy & Math Integrity Remediation', () => {
  it('validates orthogonal tile connectivity accurately for Grade 3 area & perimeter shapes', () => {
    const empty = Array.from({ length: 6 }, () => Array(8).fill(false));
    expect(isOrthogonallyConnected(empty)).toBe(true);

    const singleTile = Array.from({ length: 6 }, () => Array(8).fill(false));
    singleTile[2][3] = true;
    expect(isOrthogonallyConnected(singleTile)).toBe(true);

    // Single L-shaped connected region
    const connected = Array.from({ length: 6 }, () => Array(8).fill(false));
    connected[1][1] = true;
    connected[1][2] = true;
    connected[2][2] = true;
    expect(isOrthogonallyConnected(connected)).toBe(true);

    // Two diagonally touching squares are NOT orthogonally connected
    const diagonalOnly = Array.from({ length: 6 }, () => Array(8).fill(false));
    diagonalOnly[1][1] = true;
    diagonalOnly[2][2] = true;
    expect(isOrthogonallyConnected(diagonalOnly)).toBe(false);

    // Separate scattered islands
    const islands = Array.from({ length: 6 }, () => Array(8).fill(false));
    islands[0][0] = true;
    islands[0][1] = true;
    islands[4][5] = true;
    expect(isOrthogonallyConnected(islands)).toBe(false);
  });

  it('fixes the Grade 3 addition arithmetic bug (534 + 248 = 782) in RegroupingGame', () => {
    const code = readSrc('src/components/InteractiveGames/RegroupingGame.tsx');
    expect(code).not.toContain('correct: 792');
    expect(code).toContain('correct: 782');
  });

  it('enforces LTR digit ordering in PlaceValueBuilder 4-column table', () => {
    const code = readSrc('src/components/InteractiveGames/PlaceValueBuilder.tsx');
    expect(code).toContain('dir="ltr" className="grid grid-cols-4');
  });

  it('removes fabricated chart scores and fake sinusoidal baselines from ProgressDashboard', () => {
    const code = readSrc('src/components/ProgressDashboard.tsx');
    expect(code).not.toContain('|| 40');
    expect(code).not.toContain('[60, 75, 90, 100]');
  });

  it('restores accessible pinch-to-zoom viewport settings in index.html', () => {
    const html = readSrc('index.html');
    expect(html).not.toContain('user-scalable=no');
    expect(html).not.toContain('maximum-scale=1.0');
  });
});
