import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Use immutable upstream commits so a theme update cannot change the approved baseline.
export const communityThemes = [
  { name: 'Minimal', repo: 'kepano/obsidian-minimal', commit: '6d260b4e0ce60e9563b2d9a268310b88934d0384' },
  { name: 'Wasp', repo: 'santiyounger/Wasp-Obsidian-Theme', commit: '72b43074fcb9018092d9476cfd8e1a0604537053' },
  { name: 'Blue Topaz', repo: 'pkm-er/Blue-Topaz_Obsidian-css', commit: '25e98ad6eba1bf5c956898a09ef6fc9a4df48c56' },
  { name: 'Things', repo: 'colineckert/obsidian-things', commit: '98dd0d1de1cb02ad49390e3558ae82dd2c871200' },
  { name: 'Border', repo: 'akifyss/obsidian-border', commit: 'e78750f39410ba10492544c79a78ae3aa5ddefe5' },
  { name: 'AnuPpuccin', repo: 'anuppuccin/AnuPpuccin', commit: '88e6ab34d7fd762e7212865b9b8cffdd870ab285' },
  { name: 'ITS Theme', repo: 'slrvb/Obsidian--ITS-Theme', commit: 'd18211d8c17e935138aef9a5b39e964b0bf09eaf' },
  { name: 'GitHub Theme', repo: 'krios2146/obsidian-theme-github', commit: '0ec83a88de1161ed0311f76b2e962b6a233121da' },
  { name: 'Catppuccin', repo: 'catppuccin/obsidian', commit: '29cc65e01b486b898ce44985da48ad76f984f1bc' },
];

export async function prepareVisualThemes() {
  return Promise.all(communityThemes.map(async ({ name, repo, commit }) => {
    const directory = new URL(`../.obsidian-cache/visual-themes/${commit}/`, import.meta.url);
    await mkdir(directory, { recursive: true });
    await Promise.all(['manifest.json', 'theme.css'].map(async (file) => {
      const destination = new URL(file, directory);
      try {
        await readFile(destination);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        const response = await fetch(`https://raw.githubusercontent.com/${repo}/${commit}/${file}`);
        if (!response.ok) throw new Error(`Could not download ${name} ${file}: ${response.status}`);
        await writeFile(destination, new Uint8Array(await response.arrayBuffer()));
      }
    }));
    const manifest = JSON.parse(await readFile(new URL('manifest.json', directory), 'utf8'));
    if (manifest.name !== name) throw new Error(`Unexpected theme manifest for ${name}`);
    return { path: fileURLToPath(directory), enabled: false };
  }));
}
