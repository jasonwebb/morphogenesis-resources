#!/usr/bin/env node

const fs = require('node:fs');
const path = require('node:path');
const YAML = require('yaml');

const repositoryRoot = path.resolve(__dirname, '../');
const phenomenaDirectory = path.join(repositoryRoot, 'phenomena');
const readmePath = path.join(phenomenaDirectory, 'README.md');
const startMarker = '<!-- PHENOMENA-INDEX:START -->';
const endMarker = '<!-- PHENOMENA-INDEX:END -->';
const warnings = [];

function titleCase(value) {
  return value
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function escapeTableCell(value) {
  return String(value).replace(/\|/g, '\\|').replace(/[\r\n]+/g, ' ');
}

function formatList(value) {
  if (!Array.isArray(value) || value.length === 0) {
    return '—';
  }

  return value.map(escapeTableCell).join(' · ');
}

function formatLocation(metadata) {
  const location = ['city', 'region', 'country', 'continent']
    .map((field) => metadata[field])
    .filter((value) => typeof value === 'string' && value.trim())
    .map(escapeTableCell);

  return location.length > 0 ? location.join(', ') : '—';
}

function parseCollection(filePath) {
  try {
    const entries = YAML.parse(fs.readFileSync(filePath, 'utf8'));
    if (!Array.isArray(entries)) {
      warnings.push(`${path.relative(repositoryRoot, filePath)}: collection must be a YAML list.`);
      return [];
    }
    return entries;
  } catch (error) {
    warnings.push(`${path.relative(repositoryRoot, filePath)}: malformed YAML (${error.message}).`);
    return [];
  }
}

function tableMarkdown(entries, categoryName, includeLocation) {
  const includesDescription = entries.some((entry) => entry.description !== '—');
  const rows = entries.map((entry) => {
    const photo = entry.image ? `<img src="${escapeTableCell(entry.image)}" width="160">` : '';
    const name = entry.url ? `[${escapeTableCell(entry.name)}](${entry.url})` : escapeTableCell(entry.name);
    const cells = [photo, name];
    if (includesDescription) {
      cells.push(entry.description);
    }
    if (includeLocation) {
      cells.push(entry.location);
    }
    cells.push(entry.relatedTopics);
    return `| ${cells.join(' | ')} |`;
  });

  const headers = ['Photo', 'Name'];
  if (includesDescription) {
    headers.push('Description');
  }
  if (includeLocation) {
    headers.push('Location');
  }
  headers.push('Related topics');

  return [`| ${headers.join(' | ')} |`, `|${headers.map(() => '---').join('|')}|`, ...rows].join('\n');
}

function generateCategory(categoryName) {
  const categoryPath = path.join(phenomenaDirectory, categoryName);
  const includeLocation = categoryName === 'places';
  const entries = fs.readdirSync(categoryPath, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && ['.yaml', '.yml'].includes(path.extname(entry.name).toLowerCase()))
    .flatMap((entry) => {
      const filePath = path.join(entry.parentPath, entry.name);
      const collectionPath = path.relative(categoryPath, filePath).replaceAll(path.sep, '/');
      const subcategory = path.posix.basename(collectionPath, path.posix.extname(collectionPath)) === 'index'
        ? ''
        : path.posix.join(path.posix.dirname(collectionPath), path.posix.basename(collectionPath, path.posix.extname(collectionPath))).replace(/^\.\/$/, '');
      return parseCollection(filePath).flatMap((metadata, index) => {
        if (metadata === null || Array.isArray(metadata) || typeof metadata !== 'object') {
          warnings.push(`${path.relative(repositoryRoot, filePath)}: entry ${index + 1} must be a YAML mapping.`);
          return [];
        }
        if (typeof metadata.name !== 'string' || !metadata.name.trim()) {
          warnings.push(`${path.relative(repositoryRoot, filePath)}: entry ${index + 1} is missing a name.`);
          return [];
        }
        return [{
          name: metadata.name.trim(),
          subcategory,
          description: typeof metadata.description === 'string' && metadata.description.trim()
            ? escapeTableCell(metadata.description.trim())
            : '—',
          location: formatLocation(metadata),
          relatedTopics: formatList(metadata.related_topics),
          image: typeof metadata.image === 'string' && metadata.image.trim() ? metadata.image.trim() : null,
          url: typeof metadata.url === 'string' && metadata.url.trim() ? metadata.url.trim() : null,
        }];
      });
    })
    .sort((left, right) => left.name.localeCompare(right.name, 'en', { sensitivity: 'base' }));

  const directEntries = entries.filter((entry) => !entry.subcategory);
  const subcategories = new Map();
  for (const entry of entries.filter((entry) => entry.subcategory)) {
    const subcategoryEntries = subcategories.get(entry.subcategory) || [];
    subcategoryEntries.push(entry);
    subcategories.set(entry.subcategory, subcategoryEntries);
  }

  const sections = [];
  if (directEntries.length > 0 || subcategories.size === 0) {
    sections.push(tableMarkdown(directEntries, categoryName, includeLocation));
  }

  for (const [subcategory, subcategoryEntries] of [...subcategories.entries()].sort(([left], [right]) => left.localeCompare(right, 'en', { sensitivity: 'base' }))) {
    sections.push([
      '<details>',
      `<summary>${subcategory.split('/').map(titleCase).join(' / ')}</summary>`,
      '',
      tableMarkdown(subcategoryEntries, categoryName, includeLocation),
      '',
      '</details>',
    ].join('\n'));
  }

  return {
    categoryName,
    entryCount: entries.length,
    markdown: [
      `## ${titleCase(categoryName)}`,
      '',
      ...sections,
    ].join('\n'),
  };
}

function findInsertionPoint(readme) {
  const categoryHeading = /^##\s+/m.exec(readme);
  return categoryHeading ? categoryHeading.index : readme.length;
}

function updateReadme(generatedContent) {
  const original = fs.readFileSync(readmePath, 'utf8');
  const startIndex = original.indexOf(startMarker);
  const endIndex = original.indexOf(endMarker);
  const replacement = `${startMarker}\n\n${generatedContent}\n\n${endMarker}`;
  let updated;
  let initialized = false;

  if (startIndex === -1 && endIndex === -1) {
    const insertionPoint = findInsertionPoint(original);
    const prefix = original.slice(0, insertionPoint).replace(/\s*$/, '');
    updated = `${prefix}\n\n${replacement}\n`;
    initialized = true;
  } else if (startIndex !== -1 && endIndex !== -1 && startIndex < endIndex) {
    updated = `${original.slice(0, startIndex)}${replacement}${original.slice(endIndex + endMarker.length)}`;
  } else {
    throw new Error(`README markers are missing or out of order in ${path.relative(repositoryRoot, readmePath)}.`);
  }

  fs.writeFileSync(readmePath, updated.replace(/\r?\n/g, '\n'), 'utf8');
  return initialized;
}

try {
  const categories = fs.readdirSync(phenomenaDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !['images', 'node_modules'].includes(entry.name))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right, 'en', { sensitivity: 'base' }));
  const results = categories.map(generateCategory);
  const initialized = updateReadme(results.map((result) => result.markdown).join('\n\n'));

  console.log('Generated phenomena index:');
  for (const result of results) {
    console.log(`  ${titleCase(result.categoryName)}: ${result.entryCount} entries`);
  }
  console.log(`\nTotal: ${results.reduce((total, result) => total + result.entryCount, 0)} entries`);
  if (initialized) {
    console.log('\nInitialized generated-content markers in phenomena/README.md.');
  }
  if (warnings.length > 0) {
    console.warn(`\nWarnings (${warnings.length}):`);
    for (const warning of warnings) {
      console.warn(`  ${warning}`);
    }
  }
} catch (error) {
  console.error(`Failed to generate phenomena index: ${error.message}`);
  process.exitCode = 1;
}